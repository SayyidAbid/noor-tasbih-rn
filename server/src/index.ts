import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/db';
import { env } from './config/env';

async function start(): Promise<void> {
  await connectDatabase(env.mongodbUri);
  const app = createApp();

  const server = app.listen(env.port, () => {
    console.log(`Noor Tasbih server listening on port ${env.port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to start Noor Tasbih server:', err);
  process.exit(1);
});
