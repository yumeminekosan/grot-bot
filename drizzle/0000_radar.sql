CREATE TABLE desks (
 owner TEXT PRIMARY KEY, keywords TEXT NOT NULL DEFAULT '人工智能,创作,工作',
 client_id TEXT NOT NULL DEFAULT '', client_secret TEXT NOT NULL DEFAULT '',
 model_key TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT '', token TEXT NOT NULL DEFAULT '',
 x_id TEXT NOT NULL DEFAULT '', handle TEXT NOT NULL DEFAULT '', expires INTEGER NOT NULL DEFAULT 0,
 refresh_lock INTEGER NOT NULL DEFAULT 0, enabled INTEGER NOT NULL DEFAULT 0,
 scan_lock INTEGER NOT NULL DEFAULT 0, last_attempt INTEGER NOT NULL DEFAULT 0,
 last_ok INTEGER NOT NULL DEFAULT 0, issue TEXT NOT NULL DEFAULT '',
 topic_cursor TEXT NOT NULL DEFAULT '', blue_cursor TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE oauth_pending (
 state TEXT PRIMARY KEY, owner TEXT NOT NULL, verifier TEXT NOT NULL, client_id TEXT NOT NULL, expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE signals (
 owner TEXT NOT NULL, id TEXT NOT NULL, conversation TEXT NOT NULL, kind TEXT NOT NULL,
 body TEXT NOT NULL, handle TEXT NOT NULL, blue INTEGER NOT NULL DEFAULT 0,
 score INTEGER NOT NULL DEFAULT 0, replies INTEGER NOT NULL DEFAULT 0, quotes INTEGER NOT NULL DEFAULT 0,
 likes INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, observed INTEGER NOT NULL,
 people_loaded INTEGER NOT NULL DEFAULT 0, people_cursor TEXT NOT NULL DEFAULT '', people_lock INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(owner,id)
);
--> statement-breakpoint
CREATE TABLE people (
 owner TEXT NOT NULL, root TEXT NOT NULL, uid TEXT NOT NULL, handle TEXT NOT NULL, name TEXT NOT NULL,
 blue INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(owner,root,uid)
);
--> statement-breakpoint
CREATE TABLE drafts (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, source TEXT NOT NULL, title TEXT NOT NULL,
 body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', x_post TEXT NOT NULL DEFAULT '',
 created INTEGER NOT NULL, updated INTEGER NOT NULL, UNIQUE(owner,source)
);
--> statement-breakpoint
CREATE INDEX desk_signals ON signals(owner,created DESC);
--> statement-breakpoint
CREATE INDEX desk_drafts ON drafts(owner,updated DESC);
