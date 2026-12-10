import downloadRoutes from "./routes/download.routes.js";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());
app.use("/api/download", downloadRoutes);

app.get("/", (req, res) => {
  res.json({
    message: "Online Video Downloader API is running!"
  });
});

app.get("/test", (req, res) => {
  res.send("Test route working!");
});


const PORT = process.env.PORT || 5000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
