import { ImageResponse } from "next/og";
import { LOGO_PATH } from "@/components/Logo";

export const alt = "TAIZU AI by AIVIZOR";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 172 90" width="420" height="220"><path d="${LOGO_PATH}" fill="none" stroke="#ff3b4e" stroke-width="7" stroke-linejoin="round"/></svg>`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", backgroundColor: "#07080c", backgroundImage: "radial-gradient(circle at 0% 115%, rgba(255, 70, 40, 0.6), rgba(255, 70, 40, 0) 52%), radial-gradient(circle at 104% 70%, rgba(34, 100, 255, 0.6), rgba(34, 100, 255, 0) 52%)", color: "#f5f6f8" }}>
        <img src={`data:image/svg+xml;base64,${Buffer.from(logo).toString("base64")}`} alt="" width={420} height={220} />
        <div style={{ fontSize: 84, marginTop: 24, letterSpacing: 4 }}>TAIZU AI</div>
        <div style={{ fontSize: 34, marginTop: 14, color: "#b4b4bb" }}>One assistant. The right AI model for every question.</div>
      </div>
    ),
    size,
  );
}
