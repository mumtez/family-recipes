import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import sharp, { type Sharp } from "sharp";
import type { PhotoFiles } from "#lib/photo-files.ts";
import { photoSizes, type PhotoProblem } from "#lib/photo-rules.ts";

const PIXELS_MAX = 50_000_000;
const SECONDS_MAX = 20;

// Keeping decoded pictures around would only cost memory: none is read twice.
sharp.cache(false);
// One thread for each picture, because there may be two at once beside everyone else's pages.
sharp.concurrency(1);

const run = promisify(execFile);

export type MadePhoto = { files: PhotoFiles; width: number; height: number; bytes: number };

/** What a file is, by how it starts. Its name and stated type can say anything. */
function formatOf(bytes: Buffer): "jpeg" | "png" | "webp" | "heif" | undefined {
  const text = (start: number, end: number) => bytes.toString("latin1", start, end);
  if (text(0, 3) === "\xff\xd8\xff") return "jpeg";
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return "png";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "webp";
  // AVIF is in the same family. What it holds is checked below.
  if (text(4, 8) === "ftyp" && /^(hei[cxms]|mif1)$/.test(text(8, 12))) return "heif";
  return undefined;
}

/** Turns an upload into fresh copies in each size, with nothing from the original but the picture. */
export async function makePhoto(original: Buffer): Promise<MadePhoto | PhotoProblem> {
  const format = formatOf(original);
  if (!format) return "not-a-photo";
  try {
    // This reads only the start of the file, so nothing large is unpacked before the checks.
    const about = await sharp(original, { limitInputPixels: false, failOn: "error" }).metadata();
    if (about.format !== format || (format === "heif" && about.compression !== "hevc")) return "not-a-photo";
    if (about.width * about.height > PIXELS_MAX) return "too-many-pixels";
    if ((about.pages ?? 1) > 1) return "moving";
    return await makeSizes(format === "heif" ? await decodeHeic(original) : sharp(original, reading).autoOrient());
  } catch {
    // Whatever is wrong with it, the person can only choose another file.
    return "damaged";
  }
}

const reading = { limitInputPixels: PIXELS_MAX, failOn: "error" } as const;

async function makeSizes(picture: Sharp): Promise<MadePhoto> {
  const largest = photoSizes[photoSizes.length - 1] as number;
  const fit = (size: number) => ({ width: size, height: size, fit: "inside", withoutEnlargement: true }) as const;
  // Sharp leaves out location, camera and every other note unless told to keep them.
  const { data, info } = await picture
    .resize(fit(largest))
    .flatten({ background: "white" })
    .toColourspace("srgb")
    .timeout({ seconds: SECONDS_MAX })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const raw = { width: info.width, height: info.height, channels: info.channels };

  const files = {} as PhotoFiles;
  for (const size of photoSizes) {
    files[size] = await sharp(data, { raw })
      .resize(fit(size))
      .webp({ quality: 80 })
      .timeout({ seconds: SECONDS_MAX })
      .toBuffer();
  }
  const bytes = photoSizes.reduce((sum, size) => sum + files[size].length, 0);
  return { files, width: info.width, height: info.height, bytes };
}

/**
 * Sharp cannot read iPhone photos. This decoder can, in a process of its own with limits on time,
 * memory and what it writes, so a hostile file can at worst stop that process.
 */
async function decodeHeic(original: Buffer): Promise<Sharp> {
  const folder = await mkdtemp(path.join(tmpdir(), "heic-"));
  try {
    const [from, to] = [path.join(folder, `${randomUUID()}.heic`), path.join(folder, `${randomUUID()}.jpg`)];
    await writeFile(from, original, { mode: 0o600 });
    const limits = ["--as=1500000000", `--cpu=${SECONDS_MAX}`, "--fsize=100000000", "--core=0"];
    await run("/usr/bin/prlimit", [...limits, "/usr/bin/heif-dec", "--quiet", "-q", "95", from, to], {
      timeout: SECONDS_MAX * 1000,
      killSignal: "SIGKILL",
      // Empty, so it gets none of the site's secrets.
      env: {} as NodeJS.ProcessEnv,
    });
    // It is the right way up already, even if a note in the file still says to turn it.
    return sharp(await readFile(to), reading);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
