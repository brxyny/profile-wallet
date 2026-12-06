// Puerto MediaStore (ADR-0010): guardar, leer y borrar archivos por clave. El dominio no sabe dónde viven.
// Adaptadores: disco local (desarrollo y pruebas) y Cloudflare R2 por su API compatible con S3.
// Las claves llevan el prefijo del entorno (`development/`, `test/`, `prod/`) para no mezclar objetos.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { AwsClient } from 'aws4fetch';
import type { AppConfig } from '../config.ts';

export interface MediaStore {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  /** null si no existe. */
  get(key: string): Promise<Uint8Array | null>;
  /** Idempotente: borrar algo que no existe no es un error. */
  delete(key: string): Promise<void>;
}

const SAFE_KEY = /^[a-z0-9-]+\/[a-z0-9/-]+\.webp$/;

function checkKey(key: string): string {
  // Defensa en profundidad: las claves las arma el servidor, nunca el cliente.
  if (!SAFE_KEY.test(key) || key.includes('..')) throw new Error(`Clave de medio inválida: ${key}`);
  return key;
}

export class DiskStore implements MediaStore {
  readonly root: string;
  constructor(root: string) {
    this.root = resolve(root);
  }
  private path(key: string) {
    return join(this.root, checkKey(key));
  }
  async put(key: string, body: Uint8Array): Promise<void> {
    const p = this.path(key);
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, body);
  }
  async get(key: string): Promise<Uint8Array | null> {
    try {
      return new Uint8Array(await readFile(this.path(key)));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }
  async delete(key: string): Promise<void> {
    await rm(this.path(key), { force: true });
  }
}

export class R2Store implements MediaStore {
  private readonly client: AwsClient;
  private readonly base: string;
  constructor(r2: NonNullable<AppConfig['media']['r2']>) {
    this.client = new AwsClient({
      accessKeyId: r2.accessKeyId,
      secretAccessKey: r2.secretAccessKey,
      service: 's3',
      region: r2.region,
    });
    this.base = `${r2.endpoint}/${encodeURIComponent(r2.bucket)}`;
  }
  private url(key: string) {
    return `${this.base}/${checkKey(key)}`;
  }
  async put(key: string, body: Uint8Array, contentType: string): Promise<void> {
    const res = await this.client.fetch(this.url(key), {
      method: 'PUT',
      body: body as Uint8Array<ArrayBuffer>,
      headers: { 'content-type': contentType },
    });
    if (!res.ok) throw new Error(`R2 put ${res.status}`);
  }
  async get(key: string): Promise<Uint8Array | null> {
    const res = await this.client.fetch(this.url(key));
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`R2 get ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }
  async delete(key: string): Promise<void> {
    const res = await this.client.fetch(this.url(key), { method: 'DELETE' });
    if (!res.ok && res.status !== 404) throw new Error(`R2 delete ${res.status}`);
  }
}

export function createMediaStore(cfg: AppConfig): MediaStore {
  return cfg.media.store === 'r2' ? new R2Store(cfg.media.r2!) : new DiskStore(cfg.media.dir);
}
