import { iconShape, type IconName } from '../icons.ts';

export function Icon({ name, size, className }: { name: IconName; size?: number; className?: string }) {
  const shape = iconShape(name);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={shape.viewBox}
      width={size}
      height={size}
      fill={shape.fill}
      stroke={shape.stroke}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: iconos estáticos definidos en el repositorio
      dangerouslySetInnerHTML={{ __html: shape.body }}
    />
  );
}
