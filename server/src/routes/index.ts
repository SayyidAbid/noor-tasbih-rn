import { Router } from 'express';
import authRoutes from './auth';
import backupRoutes from './backup';
import deviceRoutes from './devices';
import statsRoutes from './stats';
import syncRoutes from './sync';

const router = Router();

router.use('/auth', authRoutes);
router.use('/sync', syncRoutes);
router.use('/stats', statsRoutes);
router.use('/backup', backupRoutes);
router.use('/devices', deviceRoutes);

export default router;
