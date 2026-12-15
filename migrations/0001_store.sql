CREATE TABLE IF NOT EXISTS msd_catalog (
 id INTEGER PRIMARY KEY CHECK(id=1),
 version INTEGER NOT NULL,
 data TEXT NOT NULL
);
INSERT OR IGNORE INTO msd_catalog VALUES (1,0,'{}');
CREATE TABLE IF NOT EXISTS msd_contact (id INTEGER PRIMARY KEY CHECK(id=1), url TEXT NOT NULL);
INSERT OR IGNORE INTO msd_contact VALUES (1,'');
CREATE TABLE IF NOT EXISTS msd_sessions (
 id TEXT PRIMARY KEY, csrf TEXT NOT NULL, expires INTEGER NOT NULL, credential TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS msd_session_expiry ON msd_sessions(expires);
CREATE TABLE IF NOT EXISTS msd_attempts (
 id TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS msd_attempt_expiry ON msd_attempts(expires);
