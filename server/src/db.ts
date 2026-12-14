// MongoDB: typed collections, versioned migrations (validators and indexes), and the audit log.
// The catalogue is not here: it is versioned app data shipped with the frontend, not user data.
import { MongoClient, type Collection, type Db, type ObjectId } from 'mongodb';

export interface UserDoc {
  _id: string;          // the account id (a UUID); also the profile uid on every device
  email: string;        // lower-cased, unique
  username: string;
  passwordHash: string; // argon2id
  emailVerified: boolean;
  seq: number;          // last change number handed out for this user's data (the sync cursor)
  createdAt: Date;
  updatedAt: Date;
}

/** One thing a user keeps: their profile, a saved look, a like, a wishlist entry or a wardrobe piece. Deletes leave a tombstone for sync. */
export interface ItemDoc {
  _id?: ObjectId;
  uid: string;
  ref: string;       // the thing's id on the client: profile uid, look key, feedback key, catalogue id, wardrobe item id
  data: Record<string, unknown> | null;
  at: number;        // ms; when the user made the change on their device (last write wins)
  seq: number;       // the user's change number, for pulls
  deleted: boolean;
  updatedAt: Date;
  photo?: { key: string; type: string; bytes: number }; // wardrobe pieces only
}

export interface AuditDoc { event: string; uid?: string; ip?: string; ua?: string; requestId?: string; detail?: Record<string, unknown>; at: Date }
export interface SyncKeyDoc { uid: string; key: string; at: Date }
export interface HistoryDoc { uid: string; kind: 'chat' | 'describe'; model: string; ok: boolean; pieces: string[]; at: Date }
export interface SettingDoc { _id: string; value: unknown }

export const KINDS = ['profile', 'saved', 'feedback', 'wishlist', 'wardrobe'] as const;
export type Kind = (typeof KINDS)[number];
const KIND_COLLECTION: Record<Kind, string> = { profile: 'profiles', saved: 'saved_looks', feedback: 'feedback', wishlist: 'wishlist', wardrobe: 'wardrobe_items' };

export interface Mongo {
  client: MongoClient;
  db: Db;
  users: Collection<UserDoc>;
  items: (kind: Kind) => Collection<ItemDoc>;
  syncKeys: Collection<SyncKeyDoc>;
  history: Collection<HistoryDoc>;
  audit: Collection<AuditDoc>;
  settings: Collection<SettingDoc>;
}

export async function connectMongo(url: string): Promise<Mongo> {
  const client = await new MongoClient(url, { serverSelectionTimeoutMS: 5000 }).connect();
  const db = client.db();
  return {
    client, db,
    users: db.collection('users'),
    items: kind => db.collection(KIND_COLLECTION[kind]),
    syncKeys: db.collection('sync_keys'),
    history: db.collection('recommendation_history'),
    audit: db.collection('audit_log'),
    settings: db.collection('settings'),
  };
}

const itemValidator = (extra: Record<string, unknown> = {}) => ({
  $jsonSchema: {
    bsonType: 'object',
    required: ['uid', 'ref', 'at', 'seq', 'deleted'],
    properties: {
      uid: { bsonType: 'string' }, ref: { bsonType: 'string', maxLength: 4096 }, at: { bsonType: ['double', 'long', 'int'] },
      seq: { bsonType: ['int', 'long', 'double'] }, deleted: { bsonType: 'bool' }, data: { bsonType: ['object', 'null'] }, ...extra,
    },
  },
});

interface Migration { id: string; up: (db: Db) => Promise<void> }

/** Append only. Each runs once, in order; the `migrations` collection records which have run. */
export const MIGRATIONS: Migration[] = [
  {
    id: '001-collections-and-indexes',
    async up(db) {
      const create = async (name: string, validator?: object) => {
        if (!(await db.listCollections({ name }).hasNext())) await db.createCollection(name, validator ? { validator } : {});
      };
      await create('users', { $jsonSchema: { bsonType: 'object', required: ['email', 'username', 'passwordHash', 'emailVerified', 'seq'],
        properties: { email: { bsonType: 'string', pattern: '^[^\\s@A-Z]+@[^\\s@A-Z]+$' }, username: { bsonType: 'string', minLength: 2, maxLength: 30 },
          passwordHash: { bsonType: 'string', pattern: '^\\$argon2id\\$' }, emailVerified: { bsonType: 'bool' }, seq: { bsonType: ['int', 'long', 'double'] } } } });
      await db.collection('users').createIndex({ email: 1 }, { unique: true });
      for (const kind of KINDS) {
        const name = KIND_COLLECTION[kind];
        await create(name, itemValidator(kind === 'wardrobe' ? { photo: { bsonType: 'object', required: ['key', 'type', 'bytes'] } } : {}));
        await db.collection(name).createIndex({ uid: 1, ref: 1 }, { unique: true });
        await db.collection(name).createIndex({ uid: 1, seq: 1 });
      }
      await create('sync_keys');
      await db.collection('sync_keys').createIndex({ uid: 1, key: 1 }, { unique: true });
      await db.collection('sync_keys').createIndex({ at: 1 }, { expireAfterSeconds: 30 * 86400 }); // a resend after a month is a new change
      await create('recommendation_history');
      await db.collection('recommendation_history').createIndex({ uid: 1, at: -1 });
      await db.collection('recommendation_history').createIndex({ at: 1 }, { expireAfterSeconds: 90 * 86400 });
      await create('audit_log');
      await db.collection('audit_log').createIndex({ uid: 1, at: -1 });
      await db.collection('audit_log').createIndex({ at: 1 }, { expireAfterSeconds: 365 * 86400 });
      await create('settings');
    },
  },
  {
    id: '002-default-settings',
    async up(db) {
      // Runtime switch: set { _id: 'cloudAi', value: false } to turn Gemini off without a redeploy.
      await db.collection<SettingDoc>('settings').updateOne({ _id: 'cloudAi' }, { $setOnInsert: { value: true } }, { upsert: true });
    },
  },
];

/** Runs migrations that have not run yet. ponytail: no lock; run with one instance (or `npm run migrate`) when deploying several. */
export async function migrate(db: Db, list = MIGRATIONS): Promise<string[]> {
  const done = db.collection<{ _id: string; at: Date }>('migrations');
  const ran: string[] = [];
  for (const m of list) {
    if (await done.findOne({ _id: m.id })) continue;
    await m.up(db);
    await done.insertOne({ _id: m.id, at: new Date() });
    ran.push(m.id);
  }
  return ran;
}
