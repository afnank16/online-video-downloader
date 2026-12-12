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
    `b[height<=${quality}][ext=mp4]/` +
    `b[height<=${quality}]/bv*[height<=${quality}][ext=mp4]/b`;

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

// export function streamVideo(url, quality, jobId, response) {
//   if (downloadJobs.has(jobId)) {
//     return false;
//   }

//   downloadJobs.set(jobId, {
//     progress: 0,
//     status: "starting",
//     speed: null,
//     eta: null,
//     bytesDownloaded: 0,
//     error: null
//   });

//   const format =
//     `bv*[height<=${quality}][ext=mp4]+ba[ext=m4a]/` +
//     `b[height<=${quality}][ext=mp4]/bv*[height<=${quality}]+ba/b[height<=${quality}]/b`;

//   response.status(200);
//   response.setHeader("Content-Type", "video/mp4");
//   response.setHeader(
//     "Content-Disposition",
//     `attachment; filename="video-${quality}p.mp4"`
//   );
//   response.setHeader("Cache-Control", "no-store");
//   response.flushHeaders();

//   const process = spawn("yt-dlp", [
//     "--newline",
//     "--progress",
//     "--progress-delta", "0.1",
//     "--progress-template",
//     "download:%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s",
//     "--no-colors",
//     "--no-playlist",
//     "--no-cache-dir",
//     "-f", format,
//     "-o", "-",
//     url
//   ], {
//     windowsHide: true
//   });

//   const startupTimeout = setTimeout(() => {
//     const job = downloadJobs.get(jobId);
//     if (!job || job.status !== "starting") return;

//     job.status = "failed";
//     job.error = "The video source did not begin streaming in time. Please try again.";
//     process.kill();
//     if (!response.destroyed) response.end();
//   }, 90000);
//   startupTimeout.unref();

//   let output = "";

//   const applyProgress = (line) => {
//     const progressLine = line
//       .replace(/\u001b\[[0-9;]*m/g, "")
//       .replace(/^\[download\]\s*/, "")
//       .trim();
//     const templateLine = progressLine.startsWith("download:")
//       ? progressLine.slice("download:".length)
//       : progressLine;
//     if (!templateLine.includes("|")) return;

//     const [percentText, speedText, etaText] = templateLine
//       .split("|")
//       .map((value) => value.trim());
//     const match = percentText?.match(/(\d+(?:\.\d+)?)%/);
//     const job = downloadJobs.get(jobId);

//     if (job && match) {
//       clearTimeout(startupTimeout);
//       job.status = "downloading";
//       job.progress = Math.min(100, Math.max(0, Number(match[1])));
//       job.speed = speedText && !/^(?:NA|unknown(?:\s|$))/i.test(speedText)
//         ? speedText
//         : null;
//       job.eta = etaText && !/^(?:NA|unknown(?:\s|$))/i.test(etaText)
//         ? etaText
//         : null;
//     }
//   };

//   const updateProgress = (chunk) => {
//     output += chunk.toString();
//     const lines = output.split(/[\r\n]+/);
//     output = lines.pop() || "";

//     lines.forEach(applyProgress);

//     if ((output.match(/\|/g) || []).length >= 2) {
//       applyProgress(output);
//       output = "";
//     }
//   };

//   process.stderr.on("data", updateProgress);
//   let lastSpeedBytes = 0;
//   let lastSpeedUpdate = Date.now();
//   process.stdout.on("data", (chunk) => {
//     const job = downloadJobs.get(jobId);
//     if (!job) return;

//     clearTimeout(startupTimeout);
//     job.status = "downloading";
//     job.bytesDownloaded += chunk.length;

//     const now = Date.now();
//     const elapsed = now - lastSpeedUpdate;
//     if (elapsed >= 500) {
//       const bytesPerSecond = (job.bytesDownloaded - lastSpeedBytes) * 1000 / elapsed;
//       job.speed = `${(bytesPerSecond / (1024 * 1024)).toFixed(1)} MB/s`;
//       lastSpeedBytes = job.bytesDownloaded;
//       lastSpeedUpdate = now;
//     }
//   });
//   process.stdout.pipe(response);

//   process.on("error", (error) => {
//     clearTimeout(startupTimeout);
//     const job = downloadJobs.get(jobId);
//     if (job) {
//       job.status = "failed";
//       job.error = error.message;
//     }
//     if (!response.headersSent) {
//       response.status(500).json({
//         success: false,
//         message: error.message
//       });
//     } else if (!response.destroyed) {
//       response.end();
//     }
//   });

//   process.on("close", (code) => {
//     updateProgress(Buffer.from("\n"));
//     clearTimeout(startupTimeout);
//     const job = downloadJobs.get(jobId);
//     if (!job) return;

//     if (job.status === "failed") {
//       return;
//     }

//     if (code === 0) {
//       job.progress = 100;
//       job.status = "completed";
//     } else {
//       job.status = "failed";
//       job.error = "Video download failed";
//     }
//   });

//   response.on("close", () => {
//     if (!response.writableEnded && process.exitCode === null) {
//       process.kill();
//     }
//   });

//   return true;
// }

const JOB_TTL_MS = 5 * 60 * 1000;
const NO_VALUE = /^(?:NA|N\/A|unknown)(?:\s|$)/i;
const cleanValue = (v) => (v && !NO_VALUE.test(v) ? v : null);

export function streamVideo(url, quality, jobId, response) {
  if (downloadJobs.has(jobId)) return false;

  // Validate input before touching any state or spawning anything
  const height = Number.parseInt(quality, 10);
  if (!Number.isInteger(height) || height < 1 || height > 4320) return false;

  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    return false;
  }
  if (!["http:", "https:"].includes(parsedUrl.protocol)) return false;

  const job = {
    progress: 0,
    status: "starting",
    speed: null,
    eta: null,
    bytesDownloaded: 0,
    error: null
  };
  downloadJobs.set(jobId, job);

  const format =
    `bv*[height<=${height}][ext=mp4]+ba[ext=m4a]/` +
    `b[height<=${height}][ext=mp4]/bv*[height<=${height}]+ba/b[height<=${height}]/b`;

  response.status(200);
  response.setHeader("Content-Type", "video/mp4");
  response.setHeader("Content-Disposition", `attachment; filename="video-${height}p.mp4"`);
  response.setHeader("Cache-Control", "no-store");
  response.flushHeaders();

  const child = spawn("yt-dlp", [
    "--newline",
    "--progress",
    "--progress-delta", "0.1",
    "--progress-template",
    "download:%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s",
    "--no-colors",
    "--no-playlist",
    "--no-cache-dir",
    "--merge-output-format", "mp4",
    "-f", format,
    "-o", "-",
    "--",                       // stop option parsing so the URL can never be read as a flag
    parsedUrl.href
  ], { windowsHide: true });

  let finished = false;
  let lastError = null;
  let sawProgress = false;
  let stderrBuffer = "";

  function finish(status, error = null) {
    if (finished) return;
    finished = true;
    clearTimeout(startupTimeout);
    job.status = status;
    job.error = error;
    if (status === "completed") job.progress = 100;
    // Don't leak jobs forever (and don't block the jobId permanently)
    setTimeout(() => downloadJobs.delete(jobId), JOB_TTL_MS).unref();
  }

  function fail(message) {
    finish("failed", message);
    if (child.exitCode === null && child.signalCode === null) child.kill();
    // destroy (not end) so the client sees a failed download, not a "successful" truncated file
    if (!response.destroyed) response.destroy();
  }

  const startupTimeout = setTimeout(() => {
    if (job.status === "starting") {
      fail("The video source did not begin streaming in time. Please try again.");
    }
  }, 90000);
  startupTimeout.unref();

  const applyLine = (line) => {
    if (finished) return;

    const clean = line
      .replace(/\u001b\[[0-9;]*m/g, "")
      .replace(/^\[download\]\s*/, "")
      .trim();

    if (clean.startsWith("ERROR:")) {
      lastError = clean.replace(/^ERROR:\s*/, "");
      return;
    }

    const templateLine = clean.startsWith("download:")
      ? clean.slice("download:".length)
      : clean;
    if (!templateLine.includes("|")) return;

    const [percentText, speedText, etaText] = templateLine.split("|").map((v) => v.trim());
    const match = percentText?.match(/(\d+(?:\.\d+)?)%/);
    if (!match) return;

    sawProgress = true;
    clearTimeout(startupTimeout);
    job.status = "downloading";
    job.progress = Math.min(100, Math.max(0, Number(match[1])));
    job.speed = cleanValue(speedText);
    job.eta = cleanValue(etaText);
  };

  child.stderr.on("data", (chunk) => {
    stderrBuffer += chunk.toString();
    const lines = stderrBuffer.split(/[\r\n]+/);
    stderrBuffer = (lines.pop() || "").slice(-8192); // cap buffer size
    lines.forEach(applyLine);
  });

  let lastSpeedBytes = 0;
  let lastSpeedUpdate = Date.now();
  child.stdout.on("data", (chunk) => {
    if (finished) return;

    clearTimeout(startupTimeout);
    job.status = "downloading";
    job.bytesDownloaded += chunk.length;

    // Fallback speed estimate, only if yt-dlp isn't reporting its own
    if (!sawProgress) {
      const now = Date.now();
      const elapsed = now - lastSpeedUpdate;
      if (elapsed >= 500) {
        const bps = ((job.bytesDownloaded - lastSpeedBytes) * 1000) / elapsed;
        job.speed = `${(bps / (1024 * 1024)).toFixed(1)} MB/s`;
        lastSpeedBytes = job.bytesDownloaded;
        lastSpeedUpdate = now;
      }
    }
  });

  // end:false so we decide when the response ends, based on yt-dlp's exit code
  child.stdout.pipe(response, { end: false });

  child.on("error", (error) => fail(error.message));

  child.on("close", (code) => {
    if (stderrBuffer) applyLine(stderrBuffer);
    if (finished) return;

    if (code === 0) {
      finish("completed");
      response.end();
    } else {
      fail(lastError || "Video download failed");
    }
  });

  response.on("close", () => {
    if (!response.writableFinished) {
      finish("failed", "Download cancelled");
      if (child.exitCode === null && child.signalCode === null) child.kill();
    }
  });

  return true;
}
