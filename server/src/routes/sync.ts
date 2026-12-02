import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import {
  BioSignatureTemplate,
  DailyLog,
  DhikrCounter,
  DIAL_STYLES,
  HardwareDevice,
  LAP_VIBRATION_MODES,
  LIST_SORT_MODES,
  RESET_GESTURE_MODES,
  TAP_VIBRATION_MODES,
  TERMINOLOGY_MODES,
  THEME_IDS,
  User,
} from '../models';

const router = Router();

const audioHapticsSchema = z
  .object({
    tapSoundOn: z.boolean().optional(),
    tapSoundType: z.string().min(1).max(64).optional(),
    tapVolume: z.number().min(5).max(100).optional(),
    tapVibration: z.enum(TAP_VIBRATION_MODES as [string, ...string[]]).optional(),
    lapChimeOn: z.boolean().optional(),
    lapChimeType: z.string().min(1).max(64).optional(),
    lapVolume: z.number().min(10).max(100).optional(),
    lapVibration: z.enum(LAP_VIBRATION_MODES as [string, ...string[]]).optional(),
  })
  .optional();

const preferencesPatchSchema = z
  .object({
    theme: z.enum(THEME_IDS as [string, ...string[]]).optional(),
    dialStyle: z.enum(DIAL_STYLES as [string, ...string[]]).optional(),
    terminology: z.enum(TERMINOLOGY_MODES as [string, ...string[]]).optional(),
    listSortMode: z.enum(LIST_SORT_MODES as [string, ...string[]]).optional(),
    showNavButtons: z.boolean().optional(),
    resetGestureMode: z
      .enum(RESET_GESTURE_MODES as [string, ...string[]])
      .optional(),
    lapEndLock: z.boolean().optional(),
    audioHaptics: audioHapticsSchema,
    tutorialCompleted: z.boolean().optional(),
    updatedAt: z.string().datetime().optional(),
  })
  .optional();

const counterSyncItemSchema = z.object({
  clientId: z.string().min(1).max(120),
  title: z.string().min(1).max(120),
  arabicText: z.string().max(240).optional().default(''),
  lapLimit: z.number().int().min(1).max(100000),
  currentCount: z.number().int().min(0),
  isActive: z.boolean(),
  customOrder: z.number().int().min(0),
  isDailyRoutine: z.boolean().optional().default(false),
  isDefault: z.boolean().optional().default(false),
  isDeleted: z.boolean().optional().default(false),
  updatedAt: z.string().datetime(),
});

// Additive delta entry (safe for multi-device + offline Smart Ring sync)
const dailyLogDeltaSchema = z.object({
  dhikrClientId: z.string().min(1).max(120),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  countDelta: z.number().int().min(0).default(0),
  roundsDelta: z.number().int().min(0).default(0),
  durationSecDelta: z.number().int().min(0).default(0),
  updatedAt: z.string().datetime().optional(),
});

// Snapshot log entry — merged with non-decrementing $max so resets never erase DailyLog
const dailyLogSnapshotSchema = z.object({
  dhikrClientId: z.string().min(1).max(120),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  count: z.number().int().min(0),
  rounds: z.number().int().min(0).default(0),
  durationSec: z.number().int().min(0).default(0),
  updatedAt: z.string().datetime().optional(),
});

const bioSignatureSyncSchema = z.object({
  dhikrClientId: z.string().min(1).max(120),
  sensorType: z.enum(['piezo', 'emg']),
  dtwVectorBase64: z.string().min(1).max(512),
  sampleCount: z.number().int().min(1).max(50).optional().default(3),
  trainedAt: z.string().datetime(),
});

const syncPushSchema = z.object({
  preferences: preferencesPatchSchema,
  counters: z.array(counterSyncItemSchema).optional().default([]),
  dailyLogDeltas: z.array(dailyLogDeltaSchema).optional().default([]),
  dailyLogs: z.array(dailyLogSnapshotSchema).optional().default([]),
  bioSignatures: z.array(bioSignatureSyncSchema).optional().default([]),
});

// POST /api/sync/push
router.post(
  '/push',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.userId!;
      const payload = syncPushSchema.parse(req.body);
      const now = new Date();

      let preferencesApplied = false;
      let countersUpserted = 0;
      let countersSkippedStale = 0;
      let dailyLogsMerged = 0;
      let bioSignaturesUpserted = 0;

      // 1. Preferences merge (last-write-wins by updatedAt)
      if (payload.preferences) {
        const user = await User.findById(userId);
        if (!user) {
          throw new HttpError(404, 'User not found');
        }
        const incomingUpdatedAt = payload.preferences.updatedAt
          ? new Date(payload.preferences.updatedAt)
          : now;
        const currentUpdatedAt = user.preferences?.updatedAt
          ? new Date(user.preferences.updatedAt)
          : new Date(0);

        if (incomingUpdatedAt >= currentUpdatedAt) {
          const { audioHaptics, updatedAt: _u, ...topLevel } =
            payload.preferences;
          Object.assign(user.preferences, topLevel);
          if (audioHaptics) {
            Object.assign(user.preferences.audioHaptics, audioHaptics);
          }
          user.preferences.updatedAt = incomingUpdatedAt;
          user.markModified('preferences');
          await user.save();
          preferencesApplied = true;
        }
      }

      // 2. DhikrCounter merge (last-write-wins using updatedAt; resetting sets currentCount=0 without touching DailyLog)
      for (const item of payload.counters) {
        const incomingDate = new Date(item.updatedAt);
        const existing = await DhikrCounter.findOne({
          userId,
          clientId: item.clientId,
        });

        if (existing && existing.updatedAt > incomingDate) {
          countersSkippedStale += 1;
          continue;
        }

        await DhikrCounter.findOneAndUpdate(
          { userId, clientId: item.clientId },
          {
            $set: {
              title: item.title,
              arabicText: item.arabicText,
              lapLimit: item.lapLimit,
              currentCount: item.currentCount,
              isActive: item.isActive,
              customOrder: item.customOrder,
              isDailyRoutine: item.isDailyRoutine,
              isDefault: item.isDefault,
              isDeleted: item.isDeleted,
              updatedAt: incomingDate,
            },
          },
          { upsert: true, new: true }
        );
        countersUpserted += 1;
      }

      // 3a. DailyLog additive delta merging ($inc — never deletes or decrements)
      for (const delta of payload.dailyLogDeltas) {
        if (
          delta.countDelta === 0 &&
          delta.roundsDelta === 0 &&
          delta.durationSecDelta === 0
        ) {
          continue;
        }

        const updatedAt = delta.updatedAt ? new Date(delta.updatedAt) : now;
        await DailyLog.findOneAndUpdate(
          {
            userId,
            dhikrClientId: delta.dhikrClientId,
            dateKey: delta.dateKey,
          },
          {
            $inc: {
              count: delta.countDelta,
              rounds: delta.roundsDelta,
              durationSec: delta.durationSecDelta,
            },
            $max: { updatedAt },
          },
          { upsert: true, new: true }
        );
        dailyLogsMerged += 1;
      }

      // 3b. DailyLog snapshot merging (non-decrementing $max)
      for (const log of payload.dailyLogs) {
        const updatedAt = log.updatedAt ? new Date(log.updatedAt) : now;
        await DailyLog.findOneAndUpdate(
          {
            userId,
            dhikrClientId: log.dhikrClientId,
            dateKey: log.dateKey,
          },
          {
            $max: {
              count: log.count,
              rounds: log.rounds,
              durationSec: log.durationSec,
              updatedAt,
            },
          },
          { upsert: true, new: true }
        );
        dailyLogsMerged += 1;
      }

      // 4. BioSignatureTemplate merge (last-write-wins by trainedAt)
      for (const sig of payload.bioSignatures) {
        const trainedAt = new Date(sig.trainedAt);
        const existing = await BioSignatureTemplate.findOne({
          userId,
          dhikrClientId: sig.dhikrClientId,
          sensorType: sig.sensorType,
        });

        if (existing && existing.trainedAt > trainedAt) {
          continue;
        }

        await BioSignatureTemplate.findOneAndUpdate(
          {
            userId,
            dhikrClientId: sig.dhikrClientId,
            sensorType: sig.sensorType,
          },
          {
            $set: {
              dtwVectorBase64: sig.dtwVectorBase64,
              sampleCount: sig.sampleCount,
              trainedAt,
            },
          },
          { upsert: true, new: true }
        );
        bioSignaturesUpserted += 1;
      }

      res.json({
        serverTime: now.toISOString(),
        summary: {
          preferencesApplied,
          countersUpserted,
          countersSkippedStale,
          dailyLogsMerged,
          bioSignaturesUpserted,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/sync/pull?since=<ISO>
router.get(
  '/pull',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.userId!;
      const sinceParam =
        typeof req.query.since === 'string' ? req.query.since.trim() : '';

      let sinceDate: Date | null = null;
      if (sinceParam) {
        const parsedDate = new Date(sinceParam);
        if (Number.isNaN(parsedDate.getTime())) {
          throw new HttpError(400, 'Invalid "since" ISO timestamp');
        }
        sinceDate = parsedDate;
      }

      const user = await User.findById(userId);
      if (!user) {
        throw new HttpError(404, 'User not found');
      }

      const counterFilter = sinceDate
        ? { userId, updatedAt: { $gt: sinceDate } }
        : { userId };

      const dailyLogFilter = sinceDate
        ? { userId, updatedAt: { $gt: sinceDate } }
        : { userId };

      const bioFilter = sinceDate
        ? { userId, trainedAt: { $gt: sinceDate } }
        : { userId };

      const [counters, dailyLogs, bioSignatures, devices] = await Promise.all([
        DhikrCounter.find(counterFilter).sort({ customOrder: 1 }).lean(),
        DailyLog.find(dailyLogFilter).sort({ dateKey: 1 }).lean(),
        BioSignatureTemplate.find(bioFilter).lean(),
        HardwareDevice.find({ userId }).lean(),
      ]);

      const shouldIncludePrefs =
        !sinceDate ||
        (user.preferences?.updatedAt &&
          new Date(user.preferences.updatedAt) > sinceDate);

      res.json({
        serverTime: new Date().toISOString(),
        preferences: shouldIncludePrefs ? user.preferences : null,
        subscription: user.subscription,
        counters,
        dailyLogs,
        bioSignatures,
        devices,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
