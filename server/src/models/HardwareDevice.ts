import mongoose, { Document, Schema, Types } from 'mongoose';

export type HardwareDeviceType =
  | 'xiao_esp32c3_ring'
  | 'xiao_esp32s3_biochip';

export interface IHardwareDevice extends Document {
  userId: Types.ObjectId;
  deviceType: HardwareDeviceType;
  bleName: string;
  hardwareSerial: string;
  lastQueueSyncedAt: Date | null;
  pairedAt: Date;
}

const HardwareDeviceSchema = new Schema<IHardwareDevice>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    deviceType: {
      type: String,
      enum: ['xiao_esp32c3_ring', 'xiao_esp32s3_biochip'],
      required: true,
    },
    bleName: {
      type: String,
      required: true,
      trim: true,
      default: 'Noor Ring',
    },
    hardwareSerial: {
      type: String,
      required: true,
      trim: true,
    },
    lastQueueSyncedAt: {
      type: Date,
      default: null,
    },
    pairedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

HardwareDeviceSchema.index({ userId: 1, hardwareSerial: 1 }, { unique: true });

export const HardwareDevice = mongoose.model<IHardwareDevice>(
  'HardwareDevice',
  HardwareDeviceSchema
);
