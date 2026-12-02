import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { DailyLog } from '../models';
import {
  buildDateKeyRange,
  calculateStreak,
  formatUtcDateKey,
  getPeriodDaysCount,
  StatsPeriod,
} from '../utils/dateKeys';

const router = Router();

const statsQuerySchema = z.object({
  period: z
    .enum(['today', 'week', 'month', '3m', '6m'])
    .optional()
    .default('week'),
  dhikrId: z.string().trim().min(1).optional().default('all'),
});

// GET /api/stats/summary?period=today|week|month|3m|6m&dhikrId=all|<id>
router.get(
  '/summary',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.userId!;
      const { period, dhikrId } = statsQuerySchema.parse(req.query);

      const filter: Record<string, unknown> = { userId };
      if (dhikrId !== 'all') {
        filter.dhikrClientId = dhikrId;
      }

      const logs = await DailyLog.find(filter).lean();

      const byDate = new Map<
        string,
        { count: number; rounds: number; durationSec: number }
      >();

      let lifetimeCount = 0;
      let lifetimeRounds = 0;
      let lifetimeDurationSec = 0;

      for (const log of logs) {
        lifetimeCount += log.count;
        lifetimeRounds += log.rounds;
        lifetimeDurationSec += log.durationSec;

        const prev = byDate.get(log.dateKey) ?? {
          count: 0,
          rounds: 0,
          durationSec: 0,
        };
        prev.count += log.count;
        prev.rounds += log.rounds;
        prev.durationSec += log.durationSec;
        byDate.set(log.dateKey, prev);
      }

      const now = new Date();
      const todayKey = formatUtcDateKey(now);
      const todayEntry = byDate.get(todayKey) ?? {
        count: 0,
        rounds: 0,
        durationSec: 0,
      };

      const activeDateSet = new Set<string>();
      for (const [dateKey, entry] of byDate.entries()) {
        if (entry.count > 0) {
          activeDateSet.add(dateKey);
        }
      }
      const streak = calculateStreak(activeDateSet, now);

      const periodDays = getPeriodDaysCount(period as StatsPeriod);
      const periodKeys = buildDateKeyRange(now, periodDays);

      let periodTotalCount = 0;
      let periodTotalRounds = 0;
      let periodTotalDurationSec = 0;
      let periodActiveDays = 0;

      const series = periodKeys.map((dateKey) => {
        const entry = byDate.get(dateKey) ?? {
          count: 0,
          rounds: 0,
          durationSec: 0,
        };
        periodTotalCount += entry.count;
        periodTotalRounds += entry.rounds;
        periodTotalDurationSec += entry.durationSec;
        if (entry.count > 0) {
          periodActiveDays += 1;
        }
        return {
          dateKey,
          count: entry.count,
          rounds: entry.rounds,
          durationSec: entry.durationSec,
        };
      });

      const calendar14Keys = buildDateKeyRange(now, 14);
      const calendar14Days = calendar14Keys.map((dateKey) => {
        const entry = byDate.get(dateKey) ?? {
          count: 0,
          rounds: 0,
          durationSec: 0,
        };
        return {
          dateKey,
          count: entry.count,
          rounds: entry.rounds,
        };
      });

      const avgPerDay =
        periodDays > 0 ? Math.round(periodTotalCount / periodDays) : 0;

      res.json({
        period,
        dhikrId,
        kpis: {
          today: todayEntry.count,
          streak,
          lifetime: lifetimeCount,
          lifetimeRounds,
          lifetimeDurationSec,
        },
        derived: {
          avgPerDay,
          activeDays: periodActiveDays,
          totalCount: periodTotalCount,
          rounds: periodTotalRounds,
          durationSec: periodTotalDurationSec,
        },
        series,
        calendar14Days,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
