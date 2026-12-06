// Firma de pases de Apple (docs/06 §3). Adaptado del firmador probado de PoloLoyalty (copia, no dependencia):
// valida la cadena hoja → WWDR G4 → raíz de Apple, la vigencia y que el certificado sea del Pass Type ID configurado.
// La clave privada se lee del disco al arrancar y nunca se registra ni se devuelve.
import { createHash, createPrivateKey, X509Certificate } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { zipSync } from 'fflate';
import forge from 'node-forge';

/** Huellas SHA-256 de los certificados públicos de Apple incluidos en ./certs (verificadas el 30 nov 2026). */
const APPLE_ROOT_SHA256 = 'b0b1730ecbc7ff4505142c49f1295e6eda6bcaed7e2c68c5be91b5a11001f024';
const APPLE_WWDR_G4_SHA256 = 'ea4757885538dd8cb59ff4556f676087d83c85e70902c122e42c0808b5bce14c';

export type AppleIdentityInput = {
  passTypeId: string;
  teamId: string;
  certificatePem: string;
  privateKeyPem: string;
  wwdrPem: string;
  rootPem: string;
  /** Solo pruebas: acepta una cadena sintética en lugar de la de Apple. */
  allowTestChain?: boolean;
};

const sha256 = (raw: Uint8Array) => createHash('sha256').update(raw).digest('hex');

/** Acepta un .cer en DER o en PEM y devuelve PEM. */
export function toPem(bytes: Uint8Array): string {
  const text = Buffer.from(bytes).toString('utf8');
  if (text.includes('-----BEGIN CERTIFICATE-----')) return text;
  return new X509Certificate(Buffer.from(bytes)).toString();
}

export class AppleSigner {
  readonly passTypeId: string;
  readonly teamId: string;
  readonly expiresAt: Date;
  readonly #certPem: string;
  readonly #wwdrPem: string;
  readonly #key: forge.pki.rsa.PrivateKey;

  constructor(input: AppleIdentityInput, now = Date.now()) {
    const cert = new X509Certificate(input.certificatePem);
    const wwdr = new X509Certificate(input.wwdrPem);
    const root = new X509Certificate(input.rootPem);
    const key = createPrivateKey(input.privateKeyPem);
    const fail = (why: string) => new Error(`Identidad de Apple no válida: ${why}`);

    if (!input.allowTestChain) {
      if (sha256(root.raw) !== APPLE_ROOT_SHA256) throw fail('raíz desconocida');
      if (sha256(wwdr.raw) !== APPLE_WWDR_G4_SHA256) throw fail('intermedio WWDR G4 desconocido');
    }
    if (key.asymmetricKeyType !== 'rsa' || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) {
      throw fail('la clave debe ser RSA de 2048 bits o más');
    }
    if (!cert.checkPrivateKey(key)) throw fail('la clave no corresponde al certificado');
    if (cert.ca || !wwdr.ca || !root.ca) throw fail('cadena mal formada');
    if (!cert.checkIssued(wwdr) || !cert.verify(wwdr.publicKey)) throw fail('el certificado no lo emitió el WWDR');
    if (!wwdr.checkIssued(root) || !wwdr.verify(root.publicKey)) throw fail('el WWDR no lo emitió la raíz');
    for (const c of [cert, wwdr, root]) {
      if (now < Date.parse(c.validFrom) || now >= Date.parse(c.validTo))
        throw fail('certificado vencido o aún no vigente');
    }
    const subject = cert.toLegacyObject().subject as Record<string, string>;
    if (subject.UID !== input.passTypeId || subject.OU !== input.teamId) {
      throw fail('el certificado no es del Pass Type ID y Team ID configurados');
    }

    this.passTypeId = input.passTypeId;
    this.teamId = input.teamId;
    this.expiresAt = new Date(cert.validTo);
    this.#certPem = input.certificatePem;
    this.#wwdrPem = input.wwdrPem;
    this.#key = forge.pki.privateKeyFromPem(input.privateKeyPem) as forge.pki.rsa.PrivateKey;
  }

  /** PKCS#7 desacoplada del manifest, con el WWDR incluido (lo exige Wallet). */
  signManifest(manifest: Uint8Array, at = new Date()): Uint8Array {
    if (Date.now() >= this.expiresAt.getTime()) throw new Error('El certificado de Apple venció');
    const signed = forge.pkcs7.createSignedData();
    signed.content = forge.util.createBuffer(Buffer.from(manifest).toString('binary'));
    signed.addCertificate(this.#certPem);
    signed.addCertificate(this.#wwdrPem);
    signed.addSigner({
      key: this.#key,
      certificate: this.#certPem,
      digestAlgorithm: forge.pki.oids.sha256!,
      authenticatedAttributes: [
        { type: forge.pki.oids.contentType!, value: forge.pki.oids.data! },
        { type: forge.pki.oids.messageDigest! },
        { type: forge.pki.oids.signingTime!, value: at.toISOString() },
      ],
    });
    signed.sign({ detached: true });
    return Buffer.from(forge.asn1.toDer(signed.toAsn1()).getBytes(), 'binary');
  }

  /** Arma el .pkpass: pass.json + imágenes + manifest (SHA-1, como exige Apple) + firma, en un ZIP. */
  buildPkpass(pass: Record<string, unknown>, images: Record<string, Uint8Array>): Uint8Array {
    if (pass.passTypeIdentifier !== this.passTypeId || pass.teamIdentifier !== this.teamId) {
      throw new Error('El pase no corresponde a la identidad de firma');
    }
    const files: Record<string, Uint8Array> = { 'pass.json': Buffer.from(JSON.stringify(pass)) };
    for (const [name, bytes] of Object.entries(images)) {
      if (!/^(icon|logo|thumbnail)(@[23]x)?\.png$/.test(name)) throw new Error(`Imagen de pase no permitida: ${name}`);
      files[name] = bytes;
    }
    if (!files['icon.png']) throw new Error('El pase necesita icon.png');
    const manifest = Buffer.from(
      JSON.stringify(
        Object.fromEntries(
          Object.entries(files)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([name, bytes]) => [name, createHash('sha1').update(bytes).digest('hex')]),
        ),
      ),
    );
    return zipSync({ ...files, 'manifest.json': manifest, signature: this.signManifest(manifest) }, { level: 6 });
  }
}

/** Carga la identidad desde los archivos configurados. null si faltan datos o archivos (not_configured). */
export async function loadAppleSigner(cfg: {
  passTypeId: string;
  teamId: string;
  certFile: string;
  keyFile: string;
}): Promise<AppleSigner | null> {
  if (!cfg.passTypeId || !cfg.teamId || !cfg.certFile || !cfg.keyFile) return null;
  let cert: Uint8Array;
  let key: string;
  try {
    [cert, key] = await Promise.all([readFile(cfg.certFile), readFile(cfg.keyFile, 'utf8')]);
  } catch {
    return null;
  }
  const dir = new URL('./certs/', import.meta.url);
  const [wwdr, root] = await Promise.all([
    readFile(new URL('AppleWWDRCAG4.cer', dir)),
    readFile(new URL('AppleIncRootCertificate.cer', dir)),
  ]);
  return new AppleSigner({
    passTypeId: cfg.passTypeId,
    teamId: cfg.teamId,
    certificatePem: toPem(cert),
    privateKeyPem: key,
    wwdrPem: toPem(wwdr),
    rootPem: toPem(root),
  });
}
