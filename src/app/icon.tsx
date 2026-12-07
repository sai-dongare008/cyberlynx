import { ImageResponse } from "next/og";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          borderRadius: "8px",
          background: "#000000",
          border: "1.5px solid #FF7A45",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#ffffff",
          fontSize: "16px",
          fontWeight: 800,
          fontFamily: "sans-serif",
        }}
      >
        SD
      </div>
    ),
    { ...size }
  );
}
