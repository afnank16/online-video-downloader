import express from "express";
import {
 extractVideoInfo,
  startDownload,
  downloadFile,
  getDownloadStatus,
  streamDownload
} from "../controllers/download.controller.js";


const router = express.Router();

router.post("/info", extractVideoInfo);
router.post("/start", startDownload);
router.get("/file/:jobId", downloadFile);
router.get("/stream/:jobId", streamDownload);
router.get("/progress/:jobId", getDownloadStatus);

export default router;
