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
          background: "#000000",
          color: "#ffffff",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          position: "relative",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            position: "absolute",
            right: "-90px",
            top: "-80px",
            width: "520px",
            height: "520px",
            borderRadius: "9999px",
            background:
              "radial-gradient(circle, rgba(91,108,255,0.55) 0%, rgba(0,0,0,0) 70%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: "320px",
            bottom: "-140px",
            width: "520px",
            height: "520px",
            borderRadius: "9999px",
            background:
              "radial-gradient(circle, rgba(255,122,69,0.5) 0%, rgba(0,0,0,0) 70%)",
          }}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "14px",
              fontSize: "24px",
              fontWeight: 700,
              letterSpacing: "0.2em",
            }}
          >
            <div
              style={{
                width: "18px",
                height: "18px",
                borderRadius: "6px",
                background: "linear-gradient(135deg, #FF7A45, #5B6CFF)",
              }}
            />
            SAI DONGARE
          </div>
          <div
            style={{
              fontSize: "18px",
              color: "#A1A1AA",
              border: "1px solid rgba(255,255,255,0.18)",
              borderRadius: "9999px",
              padding: "10px 22px",
            }}
          >
            CYBERSECURITY PORTFOLIO &amp; LAB
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "84px",
              fontWeight: 800,
              lineHeight: 1.02,
              letterSpacing: "-0.03em",
            }}
          >
            Protect Your Data
          </div>
          <div
            style={{
              fontSize: "28px",
              color: "#D4D4D8",
              maxWidth: "820px",
            }}
          >
            Network Security · Web AppSec · SOC Monitoring · Incident Response · Interactive Security Lab
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "16px",
            fontSize: "18px",
            color: "#FF7A45",
          }}
        >
          <span>Wireshark</span>
          <span style={{ color: "#52525B" }}>·</span>
          <span>Nmap</span>
          <span style={{ color: "#52525B" }}>·</span>
          <span>Burp Suite</span>
          <span style={{ color: "#52525B" }}>·</span>
          <span style={{ color: "#5B6CFF" }}>Splunk</span>
          <span style={{ color: "#52525B" }}>·</span>
          <span style={{ color: "#5B6CFF" }}>Kali Linux</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
