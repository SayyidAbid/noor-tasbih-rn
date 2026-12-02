import mongoose, { Document, Schema, Types } from 'mongoose';

export type BioSensorType = 'piezo' | 'emg';

export interface IBioSignatureTemplate extends Document {
  userId: Types.ObjectId;
  dhikrClientId: string;
  sensorType: BioSensorType;
  dtwVectorBase64: string;
  sampleCount: number;
  trainedAt: Date;
}

const BioSignatureTemplateSchema = new Schema<IBioSignatureTemplate>(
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
    sensorType: {
      type: String,
      enum: ['piezo', 'emg'],
      required: true,
    },
    dtwVectorBase64: {
      type: String,
      required: true,
    },
    sampleCount: {
      type: Number,
      min: 1,
      default: 3,
    },
    trainedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

BioSignatureTemplateSchema.index(
  { userId: 1, dhikrClientId: 1, sensorType: 1 },
  { unique: true }
);

export const BioSignatureTemplate = mongoose.model<IBioSignatureTemplate>(
  'BioSignatureTemplate',
  BioSignatureTemplateSchema
);
