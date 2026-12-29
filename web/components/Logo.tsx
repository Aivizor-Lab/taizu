import type { SVGProps } from "react";

// The TAIZU glasses mark: two round lenses joined by a soft bridge.
export const LOGO_PATH =
  "M80 30 C73 30 70.4 18.3 60 12.3 A32 32 0 1 0 64 65 C71 59.4 74 53 80 53 C86 53 89 59.4 96 65 A32 32 0 1 0 100 12.3 C89.6 18.3 87 30 80 30 Z";

type LogoProps = SVGProps<SVGSVGElement> & { weight?: number; glow?: boolean };

export function Logo({ weight = 7, glow = true, className = "", ...rest }: LogoProps) {
  return (
    <svg viewBox="0 0 160 80" className={`logo ${glow ? "glow" : ""} ${className}`} {...rest}>
      <path d={LOGO_PATH} strokeWidth={weight} pathLength={100} />
    </svg>
  );
}
