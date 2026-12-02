import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IDailyLog extends Document {
  userId: Types.ObjectId;
  dhikrClientId: string;
  dateKey: string;
  count: number;
  rounds: number;
  durationSec: number;
  updatedAt: Date;
}

const DailyLogSchema = new Schema<IDailyLog>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    dhikrClientId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    count: {
      type: Number,
      min: 0,
      default: 0,
    },
    rounds: {
      type: Number,
      min: 0,
      default: 0,
    },
    durationSec: {
      type: Number,
      min: 0,
      default: 0,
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

// Permanent historical log; survives counter resets & disabling.
DailyLogSchema.index(
  { userId: 1, dhikrClientId: 1, dateKey: 1 },
  { unique: true }
);

export const DailyLog = mongoose.model<IDailyLog>('DailyLog', DailyLogSchema);
