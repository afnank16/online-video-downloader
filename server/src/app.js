import downloadRoutes from "./routes/download.routes.js";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();

app.disable("x-powered-by");
app.use(cors({
  origin: process.env.CORS_ORIGIN || "*"
}));
app.use(express.json({ limit: "1mb" }));
app.use("/api/download", downloadRoutes);

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Online Video Downloader API is running!"
  });
});

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found"
  });
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  console.error(error);
  res.status(error.status || 500).json({
    success: false,
    message: error.status ? error.message : "Internal server error"
  });
});

const PORT = Number(process.env.PORT) || 5000;

if (process.argv[1]?.endsWith("app.js")) {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

export default app;
