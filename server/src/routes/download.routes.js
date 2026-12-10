import express from "express";
import {
 extractVideoInfo,
  startDownload,
  downloadFile,
  getDownloadStatus
} from "../controllers/download.controller.js";


const router = express.Router();

router.post("/info", extractVideoInfo);
router.post("/start", startDownload);
router.get("/file/:jobId", downloadFile);
router.get("/progress/:jobId", getDownloadStatus);

export default router;
