import { execFile } from "child_process";
import path from "path";
import { randomUUID } from "crypto";
import { DOWNLOADS_DIR, ensureDownloadsDir } from "../config/downloads.js";
import { spawn } from "child_process";

export function getVideoInfo(url) {
  return new Promise((resolve, reject) => {
    execFile(
      "yt-dlp",
      ["--dump-single-json", "--no-playlist", url],
      { maxBuffer: 10 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(stderr || error.message));
          return;
        }

        try {
          const info = JSON.parse(stdout);

          resolve({
            title: info.title,
            thumbnail: info.thumbnail,
            duration: info.duration,
            uploader: info.uploader,
            formats: info.formats
              ?.filter(format => format.vcodec !== "none")
              .map(format => ({
                formatId: format.format_id,
                extension: format.ext,
                resolution: format.resolution,
                height: format.height,
                filesize: format.filesize,
                videoCodec: format.vcodec,
                audioCodec: format.acodec
              }))
          });
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

const downloadJobs = new Map();

export function downloadVideo(url, quality) {
  const jobId = randomUUID();

  ensureDownloadsDir();

  const outputPath = path.join(
    DOWNLOADS_DIR,
    `${jobId}.%(ext)s`
  );

  const format =
    `bv*[height<=${quality}][ext=mp4]+ba[ext=m4a]/` +
    `b[height<=${quality}][ext=mp4]/bv*[height<=${quality}]+ba/b[height<=${quality}]/b`;

  downloadJobs.set(jobId, {
    progress: 0,
    status: "downloading",
    speed: null,
    eta: null,
    error: null
  });

  const process = spawn("yt-dlp", [
    "--newline",
    "--no-playlist",
    "-f", format,
    "--merge-output-format", "mp4",
    "-o", outputPath,
    url
  ], {
    windowsHide: true
  });

  let output = "";

  const updateProgress = (chunk) => {
    output += chunk.toString();

    const lines = output.split(/[\r\n]+/);
    output = lines.pop() || "";

    for (const line of lines) {
      const match = line.match(/(\d+(?:\.\d+)?)%/);

      if (match) {
        const currentJob = downloadJobs.get(jobId);

        if (currentJob) {
          currentJob.progress = Math.min(
            100,
            Math.max(0, Number(match[1]))
          );
        }
      }

      const speedMatch = line.match(/at\s+(\S+)/);
      const etaMatch = line.match(/ETA\s+(\S+)/);

      const currentJob = downloadJobs.get(jobId);

      if (currentJob) {
        if (speedMatch) currentJob.speed = speedMatch[1];
        if (etaMatch) currentJob.eta = etaMatch[1];
      }
    }
  };

  process.stdout.on("data", updateProgress);
  process.stderr.on("data", updateProgress);

  process.on("error", (error) => {
    const job = downloadJobs.get(jobId);

    if (job) {
      job.status = "failed";
      job.error = error.message;
    }
  });

  process.on("close", (code) => {
    const job = downloadJobs.get(jobId);

    if (!job) return;

    if (code === 0) {
      job.progress = 100;
      job.status = "completed";
    } else {
      job.status = "failed";
      job.error = "Video download failed";
    }
  });

  return {
    jobId,
    message: "Download started"
  };
}

export function getDownloadProgress(jobId) {
  return downloadJobs.get(jobId) || null;
}
