import fs from "fs";
import { fileURLToPath } from "url";

export const DOWNLOADS_DIR = fileURLToPath(
  new URL("../../downloads/", import.meta.url)
);

export function ensureDownloadsDir() {
  fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
}
