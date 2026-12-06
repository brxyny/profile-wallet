// Pases Wallet sin red ni identidades reales (fase D): firma de Apple con cadena sintética y JSON de Google.
import './support-env.ts';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { unzipSync } from 'fflate';
import forge from 'node-forge';
import sharp from 'sharp';
import type { PublicProfile } from '../src/modules/profiles/types.ts';
import { applePassJson } from '../src/modules/wallet/apple/pass.ts';
import { genericClass, genericObject } from '../src/modules/wallet/google.ts';
import { appleThumbnails, brandImages } from '../src/modules/wallet/images.ts';
import { passModel } from '../src/modules/wallet/model.ts';
import { loadConfig } from '../src/platform/config.ts';
import { TEST_PASS_TYPE, TEST_TEAM, testAppleSigner } from './support-apple.ts';

const cfg = loadConfig({ NODE_ENV: 'test', PUBLIC_BASE_URL: 'http://localhost:4321', DEMO_MODE: 'false' });
const profile: PublicProfile = {
  id: 'p1',
  slug: 'ana-prueba',
  shortCode: 'abcdefgh',
  displayName: 'Ana Prueba',
  headline: 'Diseñadora',
  bio: null,
  organization: 'Estudio Norte',
  locationText: null,
  avatar: null,
  template: 'general',
  theme: { preset: 'tinta', mode: 'auto', avatarShape: 'circle' },
  indexable: false,
  acceptsContacts: true,
  email: null,
  phoneE164: null,
  whatsapp: false,
  links: [],
  isSample: false,
};

test('Apple: identidad que no corresponde al Pass Type ID se rechaza', () => {
  testAppleSigner();
  assert.throws(() => testAppleSigner({ passTypeId: 'pass.otro.id' }), /Pass Type ID/);
  assert.throws(() => testAppleSigner({ allowTestChain: false }), /raíz desconocida/);
});

test('Apple: el .pkpass trae pass.json, imágenes, manifest SHA-1 y firma PKCS#7 desacoplada', async () => {
  const signer = testAppleSigner();
  const model = passModel(profile, cfg);
  const pass = applePassJson(
    model,
    { passTypeId: TEST_PASS_TYPE, teamId: TEST_TEAM, serial: 's-1' },
    { preview: true },
  );
  const photo = await sharp({ create: { width: 600, height: 400, channels: 3, background: '#468' } })
    .webp()
    .toBuffer();
  const images = { ...(await brandImages()), ...(await appleThumbnails(new Uint8Array(photo), 'circle')) };
  const files = unzipSync(signer.buildPkpass(pass, images));

  for (const f of [
    'pass.json',
    'manifest.json',
    'signature',
    'icon.png',
    'icon@2x.png',
    'logo.png',
    'thumbnail@3x.png',
  ]) {
    assert.ok(files[f], `falta ${f}`);
  }
  const manifest = JSON.parse(Buffer.from(files['manifest.json']!).toString()) as Record<string, string>;
  for (const [name, hash] of Object.entries(manifest)) {
    assert.equal(createHash('sha1').update(files[name]!).digest('hex'), hash, name);
  }
  assert.equal(manifest.signature, undefined, 'la firma no va en el manifest');

  const p7 = forge.pkcs7.messageFromAsn1(
    forge.asn1.fromDer(Buffer.from(files.signature!).toString('binary')),
  ) as unknown as {
    certificates: forge.pki.Certificate[];
  };
  assert.equal(p7.certificates.length, 2, 'certificado del pase + WWDR');

  const json = JSON.parse(Buffer.from(files['pass.json']!).toString());
  assert.equal(json.generic.primaryFields[0].value, 'Ana Prueba');
  assert.equal(json.generic.headerFields[0].value, 'VISTA PREVIA');
  assert.equal(json.barcodes[0].message, 'http://localhost:4321/c/abcdefgh');
  assert.equal(json.webServiceURL, undefined);

  const thumb = await sharp(Buffer.from(files['thumbnail@3x.png']!)).metadata();
  assert.equal(thumb.width, 270);
  assert.equal(thumb.hasAlpha, true, 'recorte circular con transparencia');

  assert.throws(() => signer.buildPkpass({ ...pass, passTypeIdentifier: 'pass.otro' }, images), /identidad/);
  assert.throws(() => signer.buildPkpass(pass, { 'evil.png': new Uint8Array(1) }), /no permitida/);
});

test('Google: la foto privada va en imageModulesData y la clase la ubica en el frente', () => {
  const model = passModel(profile, cfg);
  const withPhoto = genericObject(
    model,
    { issuerId: '123', objectSuffix: 'card_x' },
    {
      privateImageId: 'img-1',
      profileUrl: 'https://contact.example.com/ana',
      displayName: 'Ana Prueba',
      preview: false,
    },
  ) as Record<string, any>;
  assert.equal(withPhoto.id, '123.card_x');
  assert.equal(withPhoto.classId, '123.profile_card_v1');
  assert.equal(withPhoto.imageModulesData[0].mainImage.privateImageId, 'img-1');
  assert.equal(withPhoto.heroImage, undefined, 'la imagen privada no puede ser heroImage');
  assert.equal(withPhoto.barcode.value, 'http://localhost:4321/c/abcdefgh');
  assert.equal(withPhoto.linksModuleData.uris[0].uri, 'https://contact.example.com/ana');

  const noPhoto = genericObject(
    model,
    { issuerId: '123', objectSuffix: 'card_x' },
    { privateImageId: null, profileUrl: 'http://localhost:4321/ana', displayName: 'Ana', preview: true },
  ) as Record<string, any>;
  assert.equal(noPhoto.imageModulesData, undefined);
  assert.equal(noPhoto.linksModuleData, undefined, 'sin enlaces http');
  assert.match(noPhoto.cardTitle.defaultValue.value, /VISTA PREVIA/);

  const cls = genericClass('123.profile_card_v1') as Record<string, any>;
  const row = cls.classTemplateInfo.cardTemplateOverride.cardRowTemplateInfos[0].twoItems;
  assert.equal(row.endItem.firstValue.fields[0].fieldPath, "object.imageModulesData['photo']");
});
