import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IDhikrCounter extends Document {
  userId: Types.ObjectId;
  clientId: string;
  title: string;
  arabicText: string;
  lapLimit: number;
  currentCount: number;
  isActive: boolean;
  customOrder: number;
  isDailyRoutine: boolean;
  isDefault: boolean;
  isDeleted: boolean;
  updatedAt: Date;
}

const DhikrCounterSchema = new Schema<IDhikrCounter>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    clientId: {
      type: String,
      required: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    arabicText: {
      type: String,
      default: '',
      trim: true,
    },
    lapLimit: {
      type: Number,
      required: true,
      min: 1,
      default: 33,
    },
    currentCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    customOrder: {
      type: Number,
      default: 0,
    },
    isDailyRoutine: {
      type: Boolean,
      default: false,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    versionKey: false,
  }
);

DhikrCounterSchema.index({ userId: 1, clientId: 1 }, { unique: true });

export const DhikrCounter = mongoose.model<IDhikrCounter>(
  'DhikrCounter',
  DhikrCounterSchema
);
