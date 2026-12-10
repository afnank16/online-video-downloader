import { useState } from "react";

function App() {

  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [video, setVideo] = useState(null);
  const [error, setError] = useState("");
  const [quality, setQuality] = useState(720);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadSpeed, setDownloadSpeed] = useState(null);
  const [eta, setEta] = useState(null);
  const [downloadStatus, setDownloadStatus] = useState("");

  const handleFetch = async () => {
    if (!url.trim()) {
      setError("Please enter a video URL");
      return;
    }

    setLoading(true);
    setError("");
    setVideo(null);

    try {
      const response = await fetch(
        "http://localhost:5000/api/download/info",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ url }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Something went wrong");
      }

      setVideo(result.data);

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };


const handleDownload = async () => {
  setDownloading(true);
  setProgress(0);
  setDownloadStatus("downloading");
  setError("");

  try {
    // Start the download
    const response = await fetch(
      "http://localhost:5000/api/download/start",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ url, quality }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Could not start download");
    }

    const jobId = result.data.jobId;

    // Check progress every second
    while (true) {
      await new Promise((resolve) => setTimeout(resolve, 1000));

      const progressResponse = await fetch(
        `http://localhost:5000/api/download/progress/${jobId}`
      );

      const progressResult = await progressResponse.json();

      if (!progressResponse.ok) {
        throw new Error(progressResult.message || "Could not fetch progress");
      }

      const job = progressResult.data;

      setProgress(job.progress);
      setDownloadSpeed(job.speed);
      setEta(job.eta);
      setDownloadStatus(job.status);

      if (job.status === "failed") {
        throw new Error(job.error || "Download failed");
      }

      if (job.status === "completed") {
        window.location.href =
          `http://localhost:5000/api/download/file/${jobId}`;
        break;
      }
    }
  } catch (error) {
    setError(error.message);
    setDownloading(false);
    setDownloadStatus("failed");
  }
};



  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">

      {/* Navbar */}
      <nav className="flex items-center justify-between px-8 py-5 border-b bg-white">
        <h1 className="text-xl font-bold">
          Video Downloader
        </h1>

        <span className="text-sm text-slate-500">
          Fast. Simple. Free.
        </span>
      </nav>

      {/* Main Section */}
      <main className="max-w-3xl mx-auto px-6 py-24 text-center">

        <h2 className="text-4xl font-bold tracking-tight">
          Download videos effortlessly.
        </h2>

        <p className="mt-4 text-slate-500">
          Paste your video URL and download it in your
          preferred quality.
        </p>

        {/* URL Input */}
        <div className="flex gap-3 mt-10 p-2 bg-white border rounded-xl shadow-sm">

          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste your video URL here..."
            className="flex-1 px-4 py-3 outline-none"
          />

          <button
            onClick={handleFetch}
            disabled={loading}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-6 py-3 rounded-lg font-medium"
          >
            {loading ? "Fetching..." : "Fetch Video"}
          </button>

        </div>
        {error && (
          <p className="mt-4 text-red-500">
            {error}
          </p>
        )}

        {video && (
          <div className="mt-10 p-5 bg-white border rounded-xl text-left shadow-sm">
            <div className="mt-6">

  <label className="block text-sm font-medium mb-2">
    Select video quality
  </label>

  <select
    value={quality}
    onChange={(e) => setQuality(Number(e.target.value))}
    className="w-full border rounded-lg p-3 bg-white outline-none focus:ring-2 focus:ring-blue-500"
  >
    <option value={360}>360p</option>
    <option value={480}>480p</option>
    <option value={720}>720p</option>
    <option value={1080}>1080p</option>
    <option value={1440}>1440p</option>
    <option value={2160}>2160p (4K)</option>
  </select>

</div>
<div>
  
<button
  onClick={handleDownload}
  disabled={downloading}
  className="w-full mt-6 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white font-semibold py-3 rounded-lg transition"
>
  {downloading ? "Preparing Download..." : "Download Video"}
</button>

</div>

            <img
              src={video.thumbnail}
              alt={video.title}
              className="w-full rounded-lg"
            />

            <h2 className="mt-4 text-xl font-bold">
              {video.title}
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              Uploaded by: {video.uploader}
            </p>

            <p className="mt-1 text-sm text-slate-500">
              Duration: {video.duration} seconds
            </p>

          </div>
        )}
        {downloading && (
  <div className="mt-6 space-y-3">

    <div className="flex justify-between text-sm">
      <span className="font-medium text-gray-700">
        {downloadStatus === "downloading"
          ? "Downloading..."
          : "Processing..."}
      </span>

      <span className="font-semibold text-blue-600">
        {progress.toFixed(1)}%
      </span>
    </div>

    <div className="h-3 w-full overflow-hidden rounded-full bg-gray-200">
      <div
        className="h-full rounded-full bg-blue-600 transition-all duration-500"
        style={{ width: `${progress}%` }}
      />
    </div>

    <div className="flex justify-between text-xs text-gray-500">
      <span>{downloadSpeed || "Calculating speed..."}</span>
      <span>{eta ? `ETA: ${eta}` : "Calculating time..."}</span>
    </div>

  </div>
)}

        <p className="mt-4 text-xs text-slate-400">
          Supported platforms depend on yt-dlp.
        </p>

      </main>

    </div>
  )
}

export default App
