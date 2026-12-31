import { ImageResponse } from "next/og";
import { PREVIEW_IMAGE } from "@/lib/site";

export const alt = PREVIEW_IMAGE.alt;
export const size = { width: PREVIEW_IMAGE.width, height: PREVIEW_IMAGE.height };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          background: "#0b0e13",
          color: "#e8ecf2",
        }}
      >
        <div style={{ display: "flex", fontSize: 76, lineHeight: 1.15 }}>{alt}</div>
        <div style={{ display: "flex", fontSize: 40, letterSpacing: 1 }}>
          THAT&apos;S EXTRA<span style={{ color: "#f5a524" }}>.</span>
        </div>
      </div>
    ),
    size,
  );
}
