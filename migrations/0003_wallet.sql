-- Pases Wallet (fase D, docs/02 y docs/06). Un pase vigente por perfil y plataforma.
CREATE TYPE wallet_platform AS ENUM ('apple', 'google');
CREATE TYPE pass_status AS ENUM ('issued', 'saved', 'revoked');

CREATE TABLE wallet_pass (
  id uuid PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE RESTRICT,
  platform wallet_platform NOT NULL,
  serial uuid NOT NULL UNIQUE,
  -- Token del web service de Apple: en claro solo dentro del .pkpass; aquí, su hash.
  apple_auth_token_hash bytea,
  google_object_id text UNIQUE,
  -- El titular decide en la vista previa si su foto va en el pase (D-W3).
  include_photo boolean NOT NULL DEFAULT true,
  status pass_status NOT NULL DEFAULT 'issued',
  content_version integer NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  saved_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  CHECK ((platform = 'google') = (google_object_id IS NOT NULL))
);
CREATE UNIQUE INDEX wallet_pass_one_active ON wallet_pass (profile_id, platform) WHERE status <> 'revoked';

-- Dispositivos Apple que instalaron el pase (web service de actualizaciones).
CREATE TABLE apple_device_registration (
  device_library_id text NOT NULL,
  pass_id uuid NOT NULL REFERENCES wallet_pass(id) ON DELETE CASCADE,
  push_token text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (device_library_id, pass_id)
);
