-- 0001 · Esquema inicial (F-02). Fuente: docs/02-modelo-de-datos.md y ADR-0003/0004/0006/0013/0014.
-- Revisado a mano. Una vez aplicada, esta migración no se edita: los cambios van en una nueva.

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ── Tipos ────────────────────────────────────────────────────────────────
CREATE TYPE user_role AS ENUM ('user', 'moderator', 'admin');
CREATE TYPE user_status AS ENUM ('active', 'suspended', 'pending_deletion');
CREATE TYPE profile_status AS ENUM ('draft', 'published', 'unpublished', 'suspended');
CREATE TYPE slug_kind AS ENUM ('current', 'previous', 'reserved', 'tombstone');
CREATE TYPE link_kind AS ENUM ('link', 'social', 'project', 'portfolio', 'document', 'cta');
CREATE TYPE outbox_status AS ENUM ('pending', 'done', 'dead');

-- ── Identidad (tablas de Better Auth, columnas en snake_case) ────────────
CREATE TABLE "user" (
  id uuid PRIMARY KEY,
  email citext NOT NULL UNIQUE,
  email_verified boolean NOT NULL DEFAULT false,
  name text NOT NULL DEFAULT '' CHECK (char_length(name) <= 80),
  image text,
  role user_role NOT NULL DEFAULT 'user',
  status user_status NOT NULL DEFAULT 'active',
  -- La cuenta nace al verificar el OTP o volver de Google; el alta (ADR-0016) se completa después en /bienvenida.
  -- Sin estas marcas no se puede crear un perfil (lo exige el servicio de perfiles).
  age_confirmed_at timestamptz,
  terms_version text,
  privacy_version text,
  locale text NOT NULL DEFAULT 'es-419',
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((age_confirmed_at IS NULL) = (terms_version IS NULL))
);

CREATE TABLE session (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX session_user_idx ON session (user_id);

CREATE TABLE account (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  account_id text NOT NULL,
  provider_id text NOT NULL,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_id, account_id)
);
CREATE INDEX account_user_idx ON account (user_id);

CREATE TABLE verification (
  id uuid PRIMARY KEY,
  identifier text NOT NULL,
  value text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX verification_identifier_idx ON verification (identifier);

-- Límites de Better Auth (ventanas por ruta e IP). Los límites propios usan rate_limit_counter.
CREATE TABLE rate_limit (
  id uuid PRIMARY KEY,
  key text NOT NULL UNIQUE,
  count integer NOT NULL,
  last_request bigint NOT NULL
);

-- ── Medios ───────────────────────────────────────────────────────────────
CREATE TABLE media (
  id uuid PRIMARY KEY,
  owner_user_id uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('avatar')),
  storage_key text NOT NULL UNIQUE,
  sha256 text NOT NULL,
  mime text NOT NULL,
  width integer NOT NULL,
  height integer NOT NULL,
  bytes integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ── Perfil ───────────────────────────────────────────────────────────────
CREATE TABLE profile (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE REFERENCES "user"(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 60),
  headline text CHECK (char_length(headline) <= 80),
  bio text CHECK (char_length(bio) <= 280),
  organization text CHECK (char_length(organization) <= 80),
  location_text text CHECK (char_length(location_text) <= 60),
  avatar_media_id uuid REFERENCES media(id) ON DELETE SET NULL,
  template text NOT NULL DEFAULT 'general'
    CHECK (template IN ('general', 'desarrollador', 'fotografo', 'disenador', 'estudiante', 'emprendedor', 'independiente')),
  theme jsonb NOT NULL DEFAULT '{"preset":"arcilla","mode":"auto","avatarShape":"circle"}',
  status profile_status NOT NULL DEFAULT 'draft',
  indexable boolean NOT NULL DEFAULT false,
  accepts_contacts boolean NOT NULL DEFAULT true,
  contact_email citext,
  show_email boolean NOT NULL DEFAULT false,
  phone_e164 text CHECK (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  show_phone boolean NOT NULL DEFAULT false,
  whatsapp_enabled boolean NOT NULL DEFAULT false,
  content_version integer NOT NULL DEFAULT 1,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT show_email OR contact_email IS NOT NULL),
  CHECK (NOT show_phone OR phone_e164 IS NOT NULL),
  CHECK (NOT whatsapp_enabled OR phone_e164 IS NOT NULL),
  CHECK (jsonb_typeof(theme) = 'object')
);
CREATE INDEX profile_sitemap_idx ON profile (updated_at) WHERE status = 'published' AND indexable;

-- Espacio de nombres único (ADR-0006): vigente, anterior, reservado o lápida. Un slug jamás se reasigna.
CREATE TABLE slug_registry (
  slug citext PRIMARY KEY CHECK (slug ~ '^[a-z0-9](?:[a-z0-9]|-(?!-)){1,28}[a-z0-9]$'),
  profile_id uuid REFERENCES profile(id) ON DELETE SET NULL,
  kind slug_kind NOT NULL,
  skeleton text NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  retired_at timestamptz,
  CHECK ((kind IN ('current', 'previous')) = (profile_id IS NOT NULL))
);
CREATE UNIQUE INDEX slug_registry_one_current ON slug_registry (profile_id) WHERE kind = 'current';
CREATE INDEX slug_registry_skeleton_idx ON slug_registry (skeleton);
CREATE INDEX slug_registry_profile_idx ON slug_registry (profile_id, created_at);

-- Código corto inmutable impreso en QR y pases. Nunca se borra.
CREATE TABLE share_code (
  code text PRIMARY KEY CHECK (code ~ '^[a-hj-km-np-z2-9]{8}$'),
  profile_id uuid REFERENCES profile(id) ON DELETE SET NULL,
  variant_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE UNIQUE INDEX share_code_one_primary ON share_code (profile_id)
  WHERE variant_id IS NULL AND revoked_at IS NULL;

CREATE TABLE profile_link (
  id uuid PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  kind link_kind NOT NULL,
  platform text,
  label text NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 60),
  description text CHECK (char_length(description) <= 140),
  url text NOT NULL CHECK (char_length(url) <= 2048 AND url ~ '^https://'),
  position integer NOT NULL,
  visible boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profile_link_position_uq UNIQUE (profile_id, position) DEFERRABLE INITIALLY DEFERRED
);

-- ── Operación ────────────────────────────────────────────────────────────
-- Tareas diferidas (ADR-0014): se insertan en la misma transacción que el cambio que las origina.
CREATE TABLE outbox_job (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}',
  run_after timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0,
  status outbox_status NOT NULL DEFAULT 'pending',
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  done_at timestamptz
);
CREATE INDEX outbox_job_ready_idx ON outbox_job (run_after) WHERE status = 'pending';

-- Contadores de ventana fija para los límites de ADR-0013.
CREATE TABLE rate_limit_counter (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

-- Auditoría sin datos personales; actor_id sin FK para que sobreviva a la eliminación (seudónimo).
CREATE TABLE audit_event (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_type text NOT NULL CHECK (actor_type IN ('user', 'admin', 'system')),
  actor_id uuid,
  action text NOT NULL,
  target_type text,
  target_id text,
  metadata jsonb NOT NULL DEFAULT '{}',
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_event_target_idx ON audit_event (target_type, target_id, created_at);
CREATE INDEX audit_event_actor_idx ON audit_event (actor_id, created_at);

CREATE TABLE blocked_domain (
  domain citext PRIMARY KEY,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE protected_term (
  term citext PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('brand', 'institution', 'system')),
  created_at timestamptz NOT NULL DEFAULT now()
);
