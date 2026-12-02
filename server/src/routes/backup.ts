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

const backupRestoreSchema = z.object({
  schemaVersion: z.number().int().min(1).optional().default(1),
  mergeStrategy: z.enum(['merge', 'replace']).optional().default('merge'),
  preferences: z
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
      audioHaptics: z
        .object({
          tapSoundOn: z.boolean().optional(),
          tapSoundType: z.string().optional(),
          tapVolume: z.number().min(5).max(100).optional(),
          tapVibration: z
            .enum(TAP_VIBRATION_MODES as [string, ...string[]])
            .optional(),
          lapChimeOn: z.boolean().optional(),
          lapChimeType: z.string().optional(),
          lapVolume: z.number().min(10).max(100).optional(),
          lapVibration: z
            .enum(LAP_VIBRATION_MODES as [string, ...string[]])
            .optional(),
        })
        .optional(),
      tutorialCompleted: z.boolean().optional(),
    })
    .optional(),
  counters: z
    .array(
      z.object({
        clientId: z.string().min(1),
        title: z.string().min(1),
        arabicText: z.string().optional().default(''),
        lapLimit: z.number().int().min(1),
        currentCount: z.number().int().min(0).default(0),
        isActive: z.boolean().default(true),
        customOrder: z.number().int().min(0).default(0),
        isDailyRoutine: z.boolean().optional().default(false),
        isDefault: z.boolean().optional().default(false),
        updatedAt: z.string().datetime().optional(),
      })
    )
    .optional()
    .default([]),
  dailyLogs: z
    .array(
      z.object({
        dhikrClientId: z.string().min(1),
        dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        count: z.number().int().min(0),
        rounds: z.number().int().min(0).default(0),
        durationSec: z.number().int().min(0).default(0),
        updatedAt: z.string().datetime().optional(),
      })
    )
    .optional()
    .default([]),
  bioSignatures: z
    .array(
      z.object({
        dhikrClientId: z.string().min(1),
        sensorType: z.enum(['piezo', 'emg']),
        dtwVectorBase64: z.string().min(1),
        sampleCount: z.number().int().min(1).optional().default(3),
        trainedAt: z.string().datetime().optional(),
      })
    )
    .optional()
    .default([]),
});

// GET /api/backup/export
// JSON snapshot compatible with Google Drive & local mobile .json files
router.get(
  '/export',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.userId!;
      const user = await User.findById(userId).lean();
      if (!user) {
        throw new HttpError(404, 'User not found');
      }

      const [counters, dailyLogs, bioSignatures, devices] = await Promise.all([
        DhikrCounter.find({ userId, isDeleted: { $ne: true } })
          .sort({ customOrder: 1 })
          .lean(),
        DailyLog.find({ userId }).sort({ dateKey: 1 }).lean(),
        BioSignatureTemplate.find({ userId }).lean(),
        HardwareDevice.find({ userId }).lean(),
      ]);

      const snapshot = {
        app: 'Noor Tasbih',
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        preferences: user.preferences,
        counters: counters.map((c) => ({
          clientId: c.clientId,
          title: c.title,
          arabicText: c.arabicText,
          lapLimit: c.lapLimit,
          currentCount: c.currentCount,
          isActive: c.isActive,
          customOrder: c.customOrder,
          isDailyRoutine: c.isDailyRoutine,
          isDefault: c.isDefault,
          updatedAt: c.updatedAt,
        })),
        dailyLogs: dailyLogs.map((l) => ({
          dhikrClientId: l.dhikrClientId,
          dateKey: l.dateKey,
          count: l.count,
          rounds: l.rounds,
          durationSec: l.durationSec,
          updatedAt: l.updatedAt,
        })),
        bioSignatures: bioSignatures.map((b) => ({
          dhikrClientId: b.dhikrClientId,
          sensorType: b.sensorType,
          dtwVectorBase64: b.dtwVectorBase64,
          sampleCount: b.sampleCount,
          trainedAt: b.trainedAt,
        })),
        devices: devices.map((d) => ({
          deviceType: d.deviceType,
          bleName: d.bleName,
          hardwareSerial: d.hardwareSerial,
          lastQueueSyncedAt: d.lastQueueSyncedAt,
          pairedAt: d.pairedAt,
        })),
      };

      res.setHeader(
        'Content-Disposition',
        'attachment; filename="noor-tasbih-backup.json"'
      );
      res.json(snapshot);
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/backup/restore
router.post(
  '/restore',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.userId!;
      const payload = backupRestoreSchema.parse(req.body);
      const now = new Date();

      const user = await User.findById(userId);
      if (!user) {
        throw new HttpError(404, 'User not found');
      }

      if (payload.preferences) {
        const { audioHaptics, ...topLevel } = payload.preferences;
        Object.assign(user.preferences, topLevel);
        if (audioHaptics) {
          Object.assign(user.preferences.audioHaptics, audioHaptics);
        }
        user.preferences.updatedAt = now;
        user.markModified('preferences');
        await user.save();
      }

      if (payload.mergeStrategy === 'replace' && payload.counters.length > 0) {
        const incomingClientIds = payload.counters.map((c) => c.clientId);
        await DhikrCounter.updateMany(
          { userId, clientId: { $nin: incomingClientIds } },
          { $set: { isDeleted: true, isActive: false, updatedAt: now } }
        );
      }

      let restoredCounters = 0;
      for (const counter of payload.counters) {
        await DhikrCounter.findOneAndUpdate(
          { userId, clientId: counter.clientId },
          {
            $set: {
              title: counter.title,
              arabicText: counter.arabicText,
              lapLimit: counter.lapLimit,
              currentCount: counter.currentCount,
              isActive: counter.isActive,
              customOrder: counter.customOrder,
              isDailyRoutine: counter.isDailyRoutine,
              isDefault: counter.isDefault,
              isDeleted: false,
              updatedAt: counter.updatedAt ? new Date(counter.updatedAt) : now,
            },
          },
          { upsert: true }
        );
        restoredCounters += 1;
      }

      // DailyLog is permanent history: always merge non-destructively using $max
      let restoredLogs = 0;
      for (const log of payload.dailyLogs) {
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
              updatedAt: log.updatedAt ? new Date(log.updatedAt) : now,
            },
          },
          { upsert: true }
        );
        restoredLogs += 1;
      }

      let restoredSignatures = 0;
      for (const sig of payload.bioSignatures) {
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
              trainedAt: sig.trainedAt ? new Date(sig.trainedAt) : now,
            },
          },
          { upsert: true }
        );
        restoredSignatures += 1;
      }

      res.json({
        restoredAt: now.toISOString(),
        summary: {
          counters: restoredCounters,
          dailyLogs: restoredLogs,
          bioSignatures: restoredSignatures,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
