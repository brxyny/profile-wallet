CREATE TYPE contact_status AS ENUM ('new', 'read', 'archived');

CREATE TABLE contact_exchange (
  id uuid PRIMARY KEY,
  recipient_profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  sender_user_id uuid REFERENCES "user"(id) ON DELETE SET NULL,
  sender_verified boolean NOT NULL DEFAULT false,
  name text NOT NULL,
  email citext,
  phone_e164 text,
  organization text,
  headline text,
  message text,
  private_note text,
  consent_version text NOT NULL,
  status contact_status NOT NULL DEFAULT 'new',
  received_at timestamptz NOT NULL DEFAULT now(),
  CHECK (email IS NOT NULL OR phone_e164 IS NOT NULL),
  CHECK (phone_e164 IS NULL OR phone_e164 ~ '^\+[1-9][0-9]{6,14}$')
);
CREATE INDEX contact_exchange_recipient_date_idx ON contact_exchange (recipient_profile_id, received_at DESC);
CREATE INDEX contact_exchange_email_idx ON contact_exchange (email) WHERE email IS NOT NULL;
CREATE INDEX contact_exchange_phone_idx ON contact_exchange (phone_e164) WHERE phone_e164 IS NOT NULL;
