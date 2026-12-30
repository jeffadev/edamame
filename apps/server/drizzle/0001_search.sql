CREATE VIRTUAL TABLE `messages_fts` USING fts5(text, tokenize = 'porter unicode61 remove_diacritics 2');
--> statement-breakpoint
CREATE TRIGGER `thread_items_fts_insert` AFTER INSERT ON `thread_items`
WHEN new.type = 'message' AND new.role <> 'system' AND new.text <> ''
BEGIN
  INSERT INTO messages_fts(rowid, text) VALUES (new.seq, new.text);
END;
--> statement-breakpoint
CREATE TRIGGER `thread_items_fts_update` AFTER UPDATE OF text ON `thread_items`
WHEN new.type = 'message' AND new.role <> 'system'
BEGIN
  DELETE FROM messages_fts WHERE rowid = old.seq;
  INSERT INTO messages_fts(rowid, text) VALUES (new.seq, new.text);
END;
--> statement-breakpoint
CREATE TRIGGER `thread_items_fts_delete` AFTER DELETE ON `thread_items`
WHEN old.type = 'message'
BEGIN
  DELETE FROM messages_fts WHERE rowid = old.seq;
END;
