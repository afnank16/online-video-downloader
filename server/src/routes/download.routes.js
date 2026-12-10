import express from "express";
import { extractVideoInfo } from "../controllers/download.controller.js";
import { startDownload } from "../controllers/download.controller.js";
import { downloadFile } from "../controllers/download.controller.js";


const router = express.Router();

router.post("/info", extractVideoInfo);
router.post("/start", startDownload);
router.get("/file/:jobId", downloadFile);

export default router;
