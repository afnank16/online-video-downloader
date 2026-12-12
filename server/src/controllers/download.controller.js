import { getVideoInfo } from "../services/ytdlp.service.js";
import { downloadVideo } from "../services/ytdlp.service.js";
import { getDownloadProgress, streamVideo } from "../services/ytdlp.service.js";
import fs from "fs";
import path from "path";
import { DOWNLOADS_DIR, ensureDownloadsDir } from "../config/downloads.js";

function isValidVideoUrl(value) {
  if (typeof value !== "string") return false;

  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isValidJobId(value) {
  return typeof value === "string" &&
    value.length === 36 &&
    /^[0-9a-f-]{36}$/i.test(value);
}

//function to get video information
export async function extractVideoInfo(req, res) {
  try {
    const { url } = req.body || {};

    if (!isValidVideoUrl(url)) {
      return res.status(400).json({
        success: false,
        message: "A valid HTTP or HTTPS video URL is required"
      });
    }

    const videoInfo = await getVideoInfo(url);

    res.json({
      success: true,
      data: videoInfo
    });

  } catch (error) {
    res.status(502).json({
      success: false,
      message: error.message || "Failed to extract video information"
    });
  }
}

//function to download video
export async function startDownload(req, res) {
  try {
    const { url, quality } = req.body || {};

    const allowedQualities = [360, 480, 720, 1080, 1440, 2160];
    const numericQuality = Number(quality);

    if (!isValidVideoUrl(url) || !allowedQualities.includes(numericQuality)) {
      return res.status(400).json({
        success: false,
        message: "A valid HTTP or HTTPS URL and supported quality are required"
      });
    }

    const result = downloadVideo(url, numericQuality);

    res.json({
      success: true,
      data: result
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Video download failed"
    });
  }
}

//function to
export function downloadFile(req, res) {
  const { jobId } = req.params;

  // Validate job ID
  if (!isValidJobId(jobId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid job ID"
    });
  }

  // Find the file belonging to this job
  ensureDownloadsDir();
  const files = fs.readdirSync(DOWNLOADS_DIR);

  const filename = files.find(file =>
    file.startsWith(jobId + ".")
  );

  if (!filename) {
    return res.status(404).json({
      success: false,
      message: "File not found"
    });
  }

  const filePath = path.join(DOWNLOADS_DIR, filename);

  res.download(filePath, filename, error => {
    if (error) {
      console.error("File delivery error:", error);
    }
  });
}

export function getDownloadStatus(req, res) {
  const { jobId } = req.params;

  res.setHeader("Cache-Control", "no-store");
  const job = getDownloadProgress(jobId);

  if (!job) {
    return res.status(404).json({
      success: false,
      message: "Download job not found"
    });
  }

  res.json({
    success: true,
    data: job
  });
}

// export function streamDownload(req, res) {
//   const { jobId } = req.params;
//   const { url, quality } = req.query;
//   const numericQuality = Number(quality);
//   const allowedQualities = [360, 480, 720, 1080, 1440, 2160];

//   if (!isValidJobId(jobId)) {
//     return res.status(400).json({
//       success: false,
//       message: "Invalid job ID"
//     });
//   }

//   if (!isValidVideoUrl(url) || !allowedQualities.includes(numericQuality)) {
//     return res.status(400).json({
//       success: false,
//       message: "A valid HTTP or HTTPS URL and supported quality are required"
//     });
//   }

//   try {
//     streamVideo(url, numericQuality, jobId, res);
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message || "Video download failed"
//     });
//   }
// }
const allowedQualities = new Set([360, 480, 720, 1080, 1440, 2160]);

export function streamDownload(req, res) {
  const { jobId } = req.params;
  const { url, quality } = req.query;

  if (!isValidJobId(jobId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid job ID"
    });
  }

  // Query values can be strings, arrays (?url=a&url=b) or objects (?url[x]=y),
  // so check the type before validating or coercing anything
  const numericQuality =
    typeof quality === "string" && /^\d+$/.test(quality) ? Number(quality) : NaN;

  if (
    typeof url !== "string" ||
    !isValidVideoUrl(url) ||
    !allowedQualities.has(numericQuality)
  ) {
    return res.status(400).json({
      success: false,
      message: "A valid HTTP or HTTPS URL and supported quality are required"
    });
  }

  try {
    const started = streamVideo(url, numericQuality, jobId, res);

    // streamVideo returns false without touching the response (e.g. duplicate job ID).
    // Previously nothing was sent here, so the request hung until it timed out.
    if (!started) {
      return res.status(409).json({
        success: false,
        message: "A download with this job ID already exists"
      });
    }
  } catch (error) {
    console.error(`Download ${jobId} failed to start:`, error);

    if (res.headersSent) {
      // Headers and possibly body bytes are already out, so we can't send JSON.
      // Destroying the socket makes the client see a failed download.
      res.destroy();
    } else {
      res.status(500).json({
        success: false,
        message: "Video download failed"
      });
    }
  }
}