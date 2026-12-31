// Made-up pictures: red above and blue below when they are the right way up.
import { readFileSync } from "node:fs";
import sharp from "sharp";

const RED = { r: 230, g: 20, b: 20 };
const BLUE = { r: 20, g: 20, b: 230 };

export async function picture(width = 300, height = 400): Promise<Buffer> {
  const top = await sharp({ create: { width, height: height / 2, channels: 3, background: RED } }).png().toBuffer();
  return sharp({ create: { width, height, channels: 3, background: BLUE } })
    .composite([{ input: top, left: 0, top: 0 }])
    .png()
    .toBuffer();
}

export const jpeg = async (width?: number, height?: number) =>
  sharp(await picture(width, height)).jpeg({ quality: 95 }).toBuffer();

export const cameraName = "Made-up camera";

/** As a phone saves it: lying on its side, with notes that say to turn it, where it was and with what. */
export async function phoneJpeg(): Promise<Buffer> {
  const onItsSide = await sharp(await picture()).rotate(270).toBuffer();
  return sharp(onItsSide)
    .withExif({
      IFD0: { Make: cameraName },
      // In the middle of the ocean.
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "0/1 30/1 0/1", GPSLongitudeRef: "W", GPSLongitude: "0/1 30/1 0/1" },
    })
    .withMetadata({ orientation: 6 })
    .jpeg({ quality: 95 })
    .toBuffer();
}

/** The same picture and notes in the iPhone format, made from `phoneJpeg` with `sips -s format heic` on a Mac. */
export const phoneHeic = () => readFileSync(new URL("../fixtures/sideways.heic", import.meta.url));

/** What the picture is of, however it was turned or resized. */
export async function look(image: Buffer) {
  const { data, info } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (part: number) => {
    const start = (Math.floor(info.height * part) * info.width + Math.floor(info.width / 2)) * info.channels;
    const [red = 0, , blue = 0] = data.subarray(start, start + 3);
    return red > 150 && blue < 100 ? "red" : blue > 150 && red < 100 ? "blue" : `${red}, ${blue}`;
  };
  return { width: info.width, height: info.height, top: at(0.2), bottom: at(0.8) };
}
