// Cadena sintética raíz → intermedio → hoja para probar la firma de pases sin la identidad real de Apple.
import forge from 'node-forge';
import { AppleSigner } from '../src/modules/wallet/apple/signer.ts';

export const TEST_PASS_TYPE = 'pass.test.profilewallet';
export const TEST_TEAM = 'TESTTEAM01';

function cert(opts: {
  subject: forge.pki.CertificateField[];
  issuer: forge.pki.CertificateField[];
  publicKey: forge.pki.PublicKey;
  signKey: forge.pki.rsa.PrivateKey;
  ca: boolean;
  serial: string;
}) {
  const c = forge.pki.createCertificate();
  c.publicKey = opts.publicKey;
  c.serialNumber = opts.serial;
  c.validity.notBefore = new Date(Date.now() - 86_400_000);
  c.validity.notAfter = new Date(Date.now() + 365 * 86_400_000);
  c.setSubject(opts.subject);
  c.setIssuer(opts.issuer);
  c.setExtensions([{ name: 'basicConstraints', cA: opts.ca }]);
  c.sign(opts.signKey, forge.md.sha256.create());
  return forge.pki.certificateToPem(c);
}

let cached: { signer: AppleSigner; input: ConstructorParameters<typeof AppleSigner>[0] } | null = null;

export function testAppleSigner(overrides: Partial<ConstructorParameters<typeof AppleSigner>[0]> = {}) {
  if (!cached) {
    const gen = () => forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 });
    const [root, wwdr, leaf] = [gen(), gen(), gen()];
    const rootName = [{ name: 'commonName', value: 'Test Root' }];
    const wwdrName = [{ name: 'commonName', value: 'Test WWDR' }];
    const leafName = [
      { type: '0.9.2342.19200300.100.1.1', value: TEST_PASS_TYPE },
      { name: 'commonName', value: `Pass Type ID: ${TEST_PASS_TYPE}` },
      { name: 'organizationalUnitName', value: TEST_TEAM },
    ];
    const input = {
      passTypeId: TEST_PASS_TYPE,
      teamId: TEST_TEAM,
      rootPem: cert({
        subject: rootName,
        issuer: rootName,
        publicKey: root.publicKey,
        signKey: root.privateKey,
        ca: true,
        serial: '01',
      }),
      wwdrPem: cert({
        subject: wwdrName,
        issuer: rootName,
        publicKey: wwdr.publicKey,
        signKey: root.privateKey,
        ca: true,
        serial: '02',
      }),
      certificatePem: cert({
        subject: leafName,
        issuer: wwdrName,
        publicKey: leaf.publicKey,
        signKey: wwdr.privateKey,
        ca: false,
        serial: '03',
      }),
      privateKeyPem: forge.pki.privateKeyToPem(leaf.privateKey),
      allowTestChain: true,
    };
    cached = { signer: new AppleSigner(input), input };
  }
  return Object.keys(overrides).length ? new AppleSigner({ ...cached.input, ...overrides }) : cached.signer;
}
