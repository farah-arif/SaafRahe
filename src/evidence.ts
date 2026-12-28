import sharp from "sharp";
import { Issue, ensure, type Site, type Input } from "./model.ts";
sharp.cache(false);
export async function wash(image: string, consent?: true) {
  ensure(consent && /^[a-zA-Z0-9+/]+={0,2}$/.test(image), "photo", 400);
  try {
    const bytes = Buffer.from(image, "base64");
    const pic = sharp(bytes, { limitInputPixels: 12000000, failOn: "warning" });
    const info = await pic.metadata();
    if (
      !["jpeg", "webp", "png"].includes(info.format) ||
      (info.pages ?? 1) !== 1 ||
      !info.width ||
      !info.height
    )
      throw Error();
    const clean = await pic
      .rotate()
      .resize({
        width: 1280,
        height: 1280,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 78 })
      .toBuffer();
    if (clean.length > 850000) throw Error();
    return clean;
  } catch {
    throw new Issue("photo", 400);
  }
}
export function band(site: Site, gps: Input<"observe">["gps"]) {
  const point = site.point;
  if (!gps || !point) return;
  if (gps.accuracy > 100) return "uncertain";
  const metres = Math.hypot(
    (point.lat - gps.lat) * 111320,
    (point.lon - gps.lon) * 111320 * Math.cos((point.lat * Math.PI) / 180),
  );
  return metres <= 200 + gps.accuracy ? "near" : "far";
}
