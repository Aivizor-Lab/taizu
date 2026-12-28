import { ImageResponse } from "next/og";
import { AIVIZOR_PATH } from "@/components/AivizorLogo";

export const alt = "AIVIZOR: AI products for everyday problems";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1348 1000" width="270" height="200"><path d="${AIVIZOR_PATH}" fill="#ffffff"/></svg>`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "linear-gradient(180deg, #0f100f 40%, #2c4a1c 100%)", color: "#f4f4f5" }}>
        <img src={`data:image/svg+xml;base64,${Buffer.from(logo).toString("base64")}`} alt="" width={270} height={200} />
        <div style={{ fontSize: 84, marginTop: 40, letterSpacing: 6 }}>AIVIZOR</div>
        <div style={{ fontSize: 34, marginTop: 14, color: "#c9cdc4" }}>AI products for everyday problems.</div>
      </div>
    ),
    size,
  );
}
