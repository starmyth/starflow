CREATE TABLE accounts (
  github_id INTEGER PRIMARY KEY,
  login TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  github_id INTEGER NOT NULL REFERENCES accounts(github_id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE INDEX sessions_owner ON sessions(github_id);

CREATE TABLE favorites (
  github_id INTEGER NOT NULL REFERENCES accounts(github_id) ON DELETE CASCADE,
  repo_key TEXT NOT NULL,
  item TEXT NOT NULL CHECK (json_valid(item) AND length(item) <= 4096),
  saved_at INTEGER NOT NULL,
  PRIMARY KEY (github_id, repo_key)
);
CREATE INDEX favorites_owner_time ON favorites(github_id,saved_at DESC);
