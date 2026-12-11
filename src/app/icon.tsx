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
          background: "#05040A",
          border: "1.5px solid #7B5CFA",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#2EE6C5",
          fontSize: "14px",
          fontWeight: 700,
          fontFamily: "sans-serif",
        }}
      >
        CL
      </div>
    ),
    { ...size }
  );
}
