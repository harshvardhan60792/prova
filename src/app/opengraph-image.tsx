import { ImageResponse } from "next/og";

export const alt = "Prova. Research you can verify.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The picture shown when the site is shared in a chat or post. */
export default function Image() {
  const bar = (w: number, c = "#d8d8de", h = 12) => <div style={{ width: w, height: h, background: c, marginTop: 14 }} />;
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 90px", background: "#1b1b1e", color: "#f5f5f7" }}>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 40, opacity: 0.8 }}>Prova</div>
        <div style={{ fontSize: 88, lineHeight: 1.04, letterSpacing: -4, marginTop: 18, width: 620 }}>Research you can verify.</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", width: 330, height: 440, background: "#fff", padding: 36, transform: "rotate(5deg)" }}>
        {bar(240, "#1d1d1f", 24)}{bar(170, "#1d1d1f", 24)}
        <div style={{ height: 14 }} />
        {bar(250)}{bar(250, "#f6cb6a", 26)}{bar(250)}{bar(210)}{bar(250)}{bar(190, "#f6cb6a", 26)}{bar(250)}
      </div>
    </div>,
    size,
  );
}
