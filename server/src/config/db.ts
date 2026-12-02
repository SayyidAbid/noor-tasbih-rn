import mongoose from 'mongoose';
import { env } from './env';

export async function connectDatabase(uri: string = env.mongodbUri): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  const connection = await mongoose.connect(uri);
  const { host, name } = connection.connection;
  console.log(`Connected to MongoDB (${host}/${name})`);
  return connection;
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
