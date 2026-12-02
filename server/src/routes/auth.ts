import bcrypt from 'bcryptjs';
import { Router, Request, Response, NextFunction } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import { env } from '../config/env';
import {
  AuthenticatedRequest,
  requireAuth,
  signAuthToken,
} from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { User } from '../models';
import { seedDefaultCountersForUser } from '../utils/defaults';

const router = Router();
const googleClient = new OAuth2Client(env.googleClientId || undefined);

const registerSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(1).max(80).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const googleAuthSchema = z.object({
  idToken: z.string().min(10),
});

function serializeUser(user: InstanceType<typeof User>) {
  return {
    id: user._id.toString(),
    email: user.email,
    displayName: user.displayName,
    googleId: user.googleId ?? null,
    createdAt: user.createdAt,
    preferences: user.preferences,
    subscription: user.subscription,
  };
}

// POST /api/auth/register
router.post(
  '/register',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = registerSchema.parse(req.body);
      const email = parsed.email.toLowerCase().trim();

      const existing = await User.findOne({ email });
      if (existing) {
        throw new HttpError(409, 'An account with this email already exists');
      }

      const passwordHash = await bcrypt.hash(parsed.password, 12);
      const displayName =
        parsed.displayName || email.split('@')[0] || 'Noor User';

      const user = await User.create({
        email,
        passwordHash,
        displayName,
      });

      await seedDefaultCountersForUser(user._id);

      const token = signAuthToken({
        userId: user._id.toString(),
        email: user.email,
      });

      res.status(201).json({
        token,
        user: serializeUser(user),
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/auth/login
router.post(
  '/login',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = loginSchema.parse(req.body);
      const email = parsed.email.toLowerCase().trim();

      const user = await User.findOne({ email }).select('+passwordHash');
      if (!user || !user.passwordHash) {
        throw new HttpError(401, 'Invalid email or password');
      }

      const valid = await bcrypt.compare(parsed.password, user.passwordHash);
      if (!valid) {
        throw new HttpError(401, 'Invalid email or password');
      }

      const token = signAuthToken({
        userId: user._id.toString(),
        email: user.email,
      });

      res.json({
        token,
        user: serializeUser(user),
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/auth/google
router.post(
  '/google',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { idToken } = googleAuthSchema.parse(req.body);
      if (!env.googleClientId) {
        throw new HttpError(
          503,
          'Google Sign-In is not configured on this server'
        );
      }

      const ticket = await googleClient.verifyIdToken({
        idToken,
        audience: env.googleClientId,
      });
      const payload = ticket.getPayload();
      if (!payload || !payload.email || !payload.sub) {
        throw new HttpError(401, 'Invalid Google ID token');
      }

      const email = payload.email.toLowerCase().trim();
      const googleId = payload.sub;
      const displayName = payload.name || email.split('@')[0] || 'Noor User';

      let user = await User.findOne({ $or: [{ googleId }, { email }] });
      if (!user) {
        user = await User.create({
          email,
          googleId,
          displayName,
        });
        await seedDefaultCountersForUser(user._id);
      } else if (!user.googleId) {
        user.googleId = googleId;
        if (!user.displayName) {
          user.displayName = displayName;
        }
        await user.save();
      }

      const token = signAuthToken({
        userId: user._id.toString(),
        email: user.email,
      });

      res.json({
        token,
        user: serializeUser(user),
      });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/auth/me
router.get(
  '/me',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = await User.findById(req.userId);
      if (!user) {
        throw new HttpError(404, 'User not found');
      }
      res.json({ user: serializeUser(user) });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
