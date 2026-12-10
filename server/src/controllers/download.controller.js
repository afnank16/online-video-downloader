import { getVideoInfo } from "../services/ytdlp.service.js";
import { downloadVideo } from "../services/ytdlp.service.js";
import { getDownloadProgress } from "../services/ytdlp.service.js";
import fs from "fs";
import path from "path";
import { DOWNLOADS_DIR, ensureDownloadsDir } from "../config/downloads.js";


//function to get video information
export async function extractVideoInfo(req, res) {
  try {
    const { url } = req.body;

    if (!url) {
      return res.status(400).json({
        message: "Video URL is required"
      });
    }

    const videoInfo = await getVideoInfo(url);

    res.json({
      success: true,
      data: videoInfo
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to extract video information"
    });
  }
}

//function to download video
export async function startDownload(req, res) {
  try {
    const { url, quality } = req.body;

    const allowedQualities = [360, 480, 720, 1080, 1440, 2160];

    if (!url || !allowedQualities.includes(Number(quality))) {
      return res.status(400).json({
        success: false,
        message: "Invalid URL or quality"
      });
    }

    // const result = await downloadVideo(
    //   url,
    //   Number(quality)
    // );
    
    const result = downloadVideo(url, quality);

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
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) {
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