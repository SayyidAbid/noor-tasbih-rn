import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { HardwareDevice, HardwareUnlockPlan, User } from '../models';

const router = Router();

const registerDeviceSchema = z.object({
  deviceType: z.enum(['xiao_esp32c3_ring', 'xiao_esp32s3_biochip']),
  bleName: z.string().trim().min(1).max(32).default('Noor Ring'),
  hardwareSerial: z.string().trim().min(4).max(128),
  unlockHardwarePlan: z.boolean().optional().default(true),
});

function computeUpgradedHardwarePlan(
  currentPlan: HardwareUnlockPlan,
  deviceType: 'xiao_esp32c3_ring' | 'xiao_esp32s3_biochip'
): HardwareUnlockPlan {
  // Bio-Chip (+126 +126) permanently unlocks both Bio-Chip & Smart Ring + Ad-Free
  if (
    currentPlan === 'biochip_plus_252' ||
    deviceType === 'xiao_esp32s3_biochip'
  ) {
    return 'biochip_plus_252';
  }
  return 'ring_plus_126';
}

// POST /api/devices/register
// Links Smart Ring or Bio-Chip hardware unlock (zero recurring subscription)
router.post(
  '/register',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.userId!;
      const parsed = registerDeviceSchema.parse(req.body);
      const now = new Date();

      const device = await HardwareDevice.findOneAndUpdate(
        { userId, hardwareSerial: parsed.hardwareSerial },
        {
          $set: {
            deviceType: parsed.deviceType,
            bleName: parsed.bleName,
          },
          $setOnInsert: {
            pairedAt: now,
            lastQueueSyncedAt: null,
          },
        },
        { upsert: true, new: true }
      );

      const user = await User.findById(userId);
      if (!user) {
        throw new HttpError(404, 'User not found');
      }

      if (parsed.unlockHardwarePlan) {
        user.subscription.hardwareUnlockPlan = computeUpgradedHardwarePlan(
          user.subscription.hardwareUnlockPlan,
          parsed.deviceType
        );
        // Hardware unlock grants permanent ad-free & feature access with no expiry
        user.subscription.expiresAt = null;
        user.markModified('subscription');
        await user.save();
      }

      res.status(201).json({
        device,
        subscription: user.subscription,
      });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/devices
router.get(
  '/',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const devices = await HardwareDevice.find({ userId: req.userId! })
        .sort({ pairedAt: -1 })
        .lean();
      res.json({ devices });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/devices/:id/queue-synced
router.patch(
  '/:id/queue-synced',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const device = await HardwareDevice.findOneAndUpdate(
        { _id: req.params.id, userId: req.userId! },
        { $set: { lastQueueSyncedAt: new Date() } },
        { new: true }
      );
      if (!device) {
        throw new HttpError(404, 'Hardware device not found');
      }
      res.json({ device });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
