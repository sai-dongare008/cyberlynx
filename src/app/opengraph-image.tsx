import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#05040A",
          color: "#ffffff",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ fontSize: "24px", fontWeight: 600, color: "#2EE6C5" }}>
          CyberLynx · cyberlynx.com
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div style={{ fontSize: "76px", fontWeight: 300, lineHeight: 1.05 }}>
            Unlock your cyber defence.
          </div>
          <div style={{ fontSize: "22px", color: "#F2B84B", letterSpacing: "0.14em" }}>
            STOP READING ABOUT HACKS. START STOPPING THEM.
          </div>
        </div>
        <div style={{ fontSize: "20px", color: "#B8B6C8" }}>
          Live Zoom &amp; Google Meet Attack Labs · Recorded Courses · Verified Certificates
        </div>
      </div>
    ),
    { ...size }
  );
}
