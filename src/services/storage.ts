import { openDB, IDBPDatabase } from 'idb';
import { Recording } from '../types';

const DB_NAME = 'nexus_cam_db';
const STORE_NAME = 'recordings';
const VERSION = 1;

class StorageService {
  private dbPromise: Promise<IDBPDatabase>;

  constructor() {
    this.dbPromise = openDB(DB_NAME, VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      },
    });
  }

  async saveRecording(recording: Recording): Promise<void> {
    const db = await this.dbPromise;
    await db.put(STORE_NAME, recording);
  }

  async getAllRecordings(): Promise<Recording[]> {
    const db = await this.dbPromise;
    const recordings = await db.getAll(STORE_NAME);
    return recordings.sort((a, b) => b.timestamp - a.timestamp);
  }

  async deleteRecording(id: string): Promise<void> {
    const db = await this.dbPromise;
    await db.delete(STORE_NAME, id);
  }

  async clearAll(): Promise<void> {
    const db = await this.dbPromise;
    await db.clear(STORE_NAME);
  }
}

export const storage = new StorageService();
