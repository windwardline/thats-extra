import { ImageResponse } from "next/og";
import { SAMPLE_EXTRA } from "@/lib/sample";
import { PREVIEW_IMAGE } from "@/lib/site";

export const alt = PREVIEW_IMAGE.alt;
export const size = { width: PREVIEW_IMAGE.width, height: PREVIEW_IMAGE.height };
export const contentType = "image/png";

const sheet = (offset: number, background: string) => ({
  position: "absolute" as const,
  top: 96 + offset,
  left: 690 + offset,
  width: 410,
  height: 410,
  background,
  border: "1px solid #9aa5a4",
});

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#e4e8e7", color: "#1a2225" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 650, padding: "88px 0 80px 72px" }}>
          <div style={{ display: "flex", fontSize: 66, lineHeight: 1.08, letterSpacing: -2 }}>{alt}</div>
          <div style={{ display: "flex", fontSize: 34 }}>That’s Extra</div>
        </div>
        <div style={sheet(36, "#f9d5da")} />
        <div style={sheet(18, "#fdf0a6")} />
        <div style={{ ...sheet(0, "#ffffff"), display: "flex", flexDirection: "column", padding: 34 }}>
          <div style={{ display: "flex", fontSize: 20, color: "#465154" }}>Extra work requested</div>
          <div style={{ display: "flex", marginTop: 8, fontSize: 30, lineHeight: 1.25, color: "#1d3d9c" }}>{SAMPLE_EXTRA.request}</div>
          <div style={{ display: "flex", marginTop: 24, fontSize: 20, color: "#465154" }}>Asked for by</div>
          <div style={{ display: "flex", marginTop: 6, fontSize: 30, color: "#1d3d9c" }}>{SAMPLE_EXTRA.askedBy}</div>
          <div
            style={{
              display: "flex",
              alignSelf: "flex-end",
              marginTop: 30,
              padding: "8px 18px",
              border: "4px solid #1d3d9c",
              color: "#1d3d9c",
              fontSize: 32,
              transform: "rotate(-4deg)",
            }}
          >
            Confirmed
          </div>
        </div>
      </div>
    ),
    size,
  );
}
