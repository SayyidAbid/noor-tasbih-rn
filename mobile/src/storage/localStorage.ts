import type { StateStorage } from 'zustand/middleware';

interface MMKVLike {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  delete(key: string): void;
}

const memoryFallback = new Map<string, string>();
let mmkvInstance: MMKVLike | null = null;

const isTestEnv =
  typeof process !== 'undefined' &&
  typeof process.env === 'object' &&
  Boolean(process.env.JEST_WORKER_ID);

if (!isTestEnv) {
  try {
    // Use react-native-mmkv for synchronous zero-latency local storage natively.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { MMKV } = require('react-native-mmkv') as {
      MMKV: new (opts: { id: string }) => MMKVLike;
    };
    mmkvInstance = new MMKV({ id: 'noor-tasbih-storage' });
  } catch {
    mmkvInstance = null;
  }
}

async function getAsyncStorage(): Promise<{
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
} | null> {
  if (isTestEnv) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('@react-native-async-storage/async-storage');
    return mod.default ?? mod;
  } catch {
    return null;
  }
}

export const offlineStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    if (mmkvInstance) {
      return mmkvInstance.getString(name) ?? null;
    }
    const asyncStorage = await getAsyncStorage();
    if (asyncStorage) {
      try {
        return await asyncStorage.getItem(name);
      } catch {
        return memoryFallback.get(name) ?? null;
      }
    }
    return memoryFallback.get(name) ?? null;
  },

  setItem: async (name: string, value: string): Promise<void> => {
    if (mmkvInstance) {
      mmkvInstance.set(name, value);
      return;
    }
    const asyncStorage = await getAsyncStorage();
    if (asyncStorage) {
      try {
        await asyncStorage.setItem(name, value);
        return;
      } catch {
        memoryFallback.set(name, value);
        return;
      }
    }
    memoryFallback.set(name, value);
  },

  removeItem: async (name: string): Promise<void> => {
    if (mmkvInstance) {
      mmkvInstance.delete(name);
      return;
    }
    const asyncStorage = await getAsyncStorage();
    if (asyncStorage) {
      try {
        await asyncStorage.removeItem(name);
        return;
      } catch {
        memoryFallback.delete(name);
        return;
      }
    }
    memoryFallback.delete(name);
  },
};
