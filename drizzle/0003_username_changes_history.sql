CREATE TABLE username_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  old_username TEXT NOT NULL,
  new_username TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
