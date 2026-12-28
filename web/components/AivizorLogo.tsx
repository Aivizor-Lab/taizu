import type { SVGProps } from "react";

// The AIVIZOR mark: an A and the same shape turned upside down as the V.
export const AIVIZOR_PATH =
  "M628 0 L494 0 L0 1000 L428 1000 L428 876 L208 876 L495 294 L495 1000 L628 1000 Z M720 1000 L854 1000 L1348 0 L920 0 L920 124 L1140 124 L853 706 L853 0 L720 0 Z";

export function AivizorLogo(props: SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 1348 1000" fill="currentColor" {...props}><path d={AIVIZOR_PATH} /></svg>;
}
