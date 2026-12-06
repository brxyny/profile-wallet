import { PLATFORMS, type Platform } from '../../../modules/profiles/catalog.ts';
import { t } from '../../../platform/i18n.ts';
import { linkIcon } from '../icons.ts';
import { IconPicker, type IconOption } from './IconPicker.tsx';

export function platformLabel(platform: Platform) {
  return t(`common.platforms.${platform}`);
}

export function PlatformPicker({
  label,
  value,
  url,
  onChange,
}: {
  label: string;
  value: Platform | '';
  url?: string;
  onChange: (value: Platform | '') => void;
}) {
  const options: IconOption<Platform | ''>[] = [
    { value: '', label: t('common.iconPicker.auto'), icon: linkIcon('link', null, url) },
    ...PLATFORMS.map((platform) => ({
      value: platform,
      label: platformLabel(platform),
      icon: linkIcon('link', platform),
    })),
  ];
  return <IconPicker label={label} value={value} options={options} onChange={onChange} />;
}
