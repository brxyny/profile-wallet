-- Fotos de perfil (P-04, ADR-0010): la URL pública es /media/{sha256}-{tamaño}.webp y se resuelve por el hash.
-- Dos cuentas pueden subir la misma imagen: el hash no es único, la clave de almacenamiento sí (va por id).
CREATE INDEX media_sha256_idx ON media (sha256);
