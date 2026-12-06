// pass.json del pase genérico de Apple (docs/06 §3) a partir del modelo compartido con la vista previa (B-05).
// La foto va en `thumbnail` (a la derecha del nombre). El formato póster de iOS 27 se evaluará después de probar este.
import { t } from '../../../platform/i18n.ts';
import type { PassModel } from '../model.ts';

const rgb = (hex: string) => {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

const fields = (list: { key: string; label: string; value: string }[]) =>
  list.map((f) => ({ key: f.key, label: f.label, value: f.value }));

export function applePassJson(
  model: PassModel,
  ids: { passTypeId: string; teamId: string; serial: string },
  opts: { preview: boolean },
): Record<string, unknown> {
  // Mientras el dominio corto no sea definitivo, el pase lo dice en la cabecera (igual que la banda del QR imprimible).
  const header = opts.preview ? [{ key: 'preview', label: '', value: t('wallet.pass.previewBadge') }] : [];
  return {
    formatVersion: 1,
    passTypeIdentifier: ids.passTypeId,
    teamIdentifier: ids.teamId,
    serialNumber: ids.serial,
    organizationName: model.appName,
    description: model.apple.description,
    logoText: model.appName,
    foregroundColor: rgb(model.colors.fg),
    backgroundColor: rgb(model.colors.bg),
    labelColor: rgb(model.colors.label),
    generic: {
      headerFields: header,
      primaryFields: fields(model.apple.primary),
      secondaryFields: fields(model.apple.secondary),
      auxiliaryFields: fields(model.apple.auxiliary),
      backFields: fields(model.apple.back),
    },
    ...(model.revoked
      ? { voided: true }
      : {
          barcodes: [
            {
              format: 'PKBarcodeFormatQR',
              message: model.qrMessage,
              messageEncoding: 'iso-8859-1',
              altText: model.qrAltText,
            },
          ],
        }),
  };
}
