ALTER TABLE media DROP CONSTRAINT media_kind_check;
ALTER TABLE media ADD CONSTRAINT media_kind_check CHECK (kind IN ('avatar', 'cover', 'background'));
ALTER TABLE profile ADD COLUMN cover_media_id uuid REFERENCES media(id) ON DELETE SET NULL;
ALTER TABLE profile ADD COLUMN background_media_id uuid REFERENCES media(id) ON DELETE SET NULL;
