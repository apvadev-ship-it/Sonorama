import { Database } from "bun:sqlite";

export function openChurchDatabase(path: string) {
  const db = new Database(path, { strict: true });
  db.exec(
    "PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 3000;",
  );
  const schema = db
    .query<{ user_version: number }, []>("PRAGMA user_version")
    .get()?.user_version;
  if (schema === 7) return db;
  if (schema === undefined || schema < 0 || schema > 7)
    throw Error("Versión de base de datos desconocida.");
  if (schema === 0)
    db.transaction(() => {
      db.exec(`
      CREATE TABLE accounts (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password TEXT NOT NULL, recovery TEXT NOT NULL);
      CREATE TABLE sessions (digest TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
      CREATE INDEX sessions_user ON sessions(user_id);
      CREATE INDEX sessions_expiry ON sessions(expires);
      CREATE TABLE churches (id TEXT PRIMARY KEY, name TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 0, desk TEXT NOT NULL);
      CREATE TABLE memberships (
        church_id TEXT REFERENCES churches(id) ON DELETE CASCADE,
        user_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK(role IN ('owner','director','musician','operator')),
        PRIMARY KEY(church_id,user_id)
      );
      CREATE INDEX memberships_user ON memberships(user_id);
      CREATE UNIQUE INDEX one_owner_per_church ON memberships(church_id) WHERE role='owner';
      CREATE TABLE invitations (
        id TEXT PRIMARY KEY,
        church_id TEXT NOT NULL REFERENCES churches(id) ON DELETE CASCADE,
        digest TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL CHECK(role IN ('director','musician','operator')),
        expires INTEGER NOT NULL
      );
      CREATE INDEX invites_church ON invitations(church_id);
      CREATE TABLE practice (
        church_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        service_id TEXT NOT NULL,
        entry_id TEXT NOT NULL,
        arrangement TEXT NOT NULL,
        PRIMARY KEY(church_id,user_id,service_id,entry_id),
        FOREIGN KEY(church_id,user_id) REFERENCES memberships(church_id,user_id) ON DELETE CASCADE
      );
      PRAGMA user_version = 1;
    `);
    }).immediate();
  if (schema === 0 || schema === 1)
    db.transaction(() => {
      db.exec(`
      CREATE TABLE live (
        church_id TEXT PRIMARY KEY REFERENCES churches(id) ON DELETE CASCADE,
        service_id TEXT NOT NULL,
        entry_id TEXT NOT NULL,
        fragment INTEGER NOT NULL,
        seq INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      PRAGMA user_version = 2;
    `);
    }).immediate();
  if (schema < 3)
    db.transaction(() => {
      db.exec(`
      ALTER TABLE accounts ADD COLUMN instrument TEXT NOT NULL DEFAULT '';
      CREATE TABLE church_messages (
        sequence INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        church_id TEXT NOT NULL REFERENCES churches(id) ON DELETE CASCADE,
        author_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('message','announcement')),
        service_id TEXT,
        created INTEGER NOT NULL
      );
      CREATE INDEX church_message_order ON church_messages(church_id,sequence DESC);
      CREATE TABLE church_reactions (
        message_id TEXT NOT NULL REFERENCES church_messages(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        PRIMARY KEY(message_id,user_id)
      );
      CREATE TABLE church_seen (
        church_id TEXT NOT NULL, user_id TEXT NOT NULL, sequence INTEGER NOT NULL,
        PRIMARY KEY(church_id,user_id),
        FOREIGN KEY(church_id,user_id) REFERENCES memberships(church_id,user_id) ON DELETE CASCADE
      );
      CREATE TABLE private_notes (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        title TEXT NOT NULL, body TEXT NOT NULL, pinned INTEGER NOT NULL, updated INTEGER NOT NULL
      );
      CREATE INDEX user_note_order ON private_notes(user_id,pinned DESC,updated DESC);
      PRAGMA user_version = 3;
    `);
    }).immediate();
  if (schema < 4)
    db.transaction(() => {
      db.exec(`
      CREATE TABLE billing_checkouts (
        ref TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        period TEXT NOT NULL CHECK(period IN ('month','year','once')),
        environment TEXT NOT NULL CHECK(environment IN ('test','live')),
        provider_id TEXT UNIQUE, url TEXT, state TEXT NOT NULL, created INTEGER NOT NULL
      );
      CREATE INDEX billing_by_account ON billing_checkouts(account_id,created DESC);
      CREATE TABLE billing_payments (
        id TEXT PRIMARY KEY, checkout_ref TEXT NOT NULL REFERENCES billing_checkouts(ref) ON DELETE CASCADE,
        state TEXT NOT NULL, paid_through INTEGER, verified INTEGER NOT NULL
      );
      CREATE INDEX payments_by_checkout ON billing_payments(checkout_ref);
      PRAGMA user_version = 4;
    `);
    }).immediate();
  if (schema < 5)
    db.transaction(() => {
      db.exec(`
      ALTER TABLE accounts ADD COLUMN photo TEXT;
      ALTER TABLE accounts ADD COLUMN photo_rev INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE accounts ADD COLUMN google_subject TEXT;
      CREATE UNIQUE INDEX linked_google_accounts ON accounts(google_subject) WHERE google_subject IS NOT NULL;
      PRAGMA user_version = 5;
    `);
    }).immediate();
  if (schema < 6)
    db.transaction(() => {
      db.exec(`
      CREATE TABLE shared_catalog (
        id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL UNIQUE,
        owner TEXT NOT NULL REFERENCES accounts(id), score TEXT NOT NULL, created INTEGER NOT NULL
      );
      PRAGMA user_version = 6;
    `);
    }).immediate();
  db.exec("PRAGMA foreign_keys = OFF");
  try {
    db.transaction(() => {
      if (
        db.query<{ user_version: number }, []>("PRAGMA user_version").get()
          ?.user_version === 7
      )
        return;
      db.exec(`
        CREATE TABLE new_memberships (
          church_id TEXT REFERENCES churches(id) ON DELETE CASCADE,
          user_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
          role TEXT NOT NULL CHECK(role IN ('owner','director','musician','operator','pastor')),
          PRIMARY KEY(church_id,user_id)
        );
        INSERT INTO new_memberships SELECT * FROM memberships;
        DROP TABLE memberships;
        ALTER TABLE new_memberships RENAME TO memberships;
        CREATE INDEX memberships_user ON memberships(user_id);
        CREATE UNIQUE INDEX one_owner_per_church ON memberships(church_id) WHERE role='owner';
        CREATE TABLE new_invitations (
          id TEXT PRIMARY KEY,
          church_id TEXT NOT NULL REFERENCES churches(id) ON DELETE CASCADE,
          digest TEXT NOT NULL UNIQUE,
          role TEXT NOT NULL CHECK(role IN ('director','musician','operator','pastor')),
          expires INTEGER NOT NULL
        );
        INSERT INTO new_invitations SELECT * FROM invitations;
        DROP TABLE invitations;
        ALTER TABLE new_invitations RENAME TO invitations;
        CREATE INDEX invites_church ON invitations(church_id);
      `);
      if (db.query("PRAGMA foreign_key_check").get())
        throw Error("No se pudieron conservar los vínculos de la iglesia.");
      db.exec("PRAGMA user_version = 7");
    }).immediate();
  } finally {
    db.exec("PRAGMA foreign_keys = ON");
  }
  return db;
}
