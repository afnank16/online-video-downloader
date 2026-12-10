import { useRef, useState } from "react";
import "./App.css";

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
  const apiBase = import.meta.env.VITE_API_URL || "";
  const pollingCancelled = useRef(false);

  const handleFetch = async () => {
    const trimmedUrl = url.trim();

    if (!trimmedUrl) {
      setError("Please enter a video URL.");
      return;
    }

    setLoading(true);
    setError("");
    setVideo(null);
    pollingCancelled.current = true;
    setDownloading(false);
    setDownloadStatus("");
    setProgress(0);
    setDownloadSpeed(null);
    setEta(null);

    try {
      const response = await fetch(`${apiBase}/api/download/info`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmedUrl }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.message || "Could not fetch this video.");
      }

      setVideo(result.data);
    } catch (err) {
      setError(err.message || "Could not fetch this video.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    if (!url.trim() || !video) return;

    setDownloading(true);
    setProgress(0);
    setDownloadStatus("starting");
    setDownloadSpeed(null);
    setEta(null);
    setError("");
    pollingCancelled.current = false;

    try {
      const response = await fetch(`${apiBase}/api/download/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, quality }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.message || "Could not start the download.");
      }

      const jobId = result.data?.jobId;
      if (!jobId) throw new Error("The download job could not be created.");

      while (!pollingCancelled.current) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        if (pollingCancelled.current) break;

        const progressResponse = await fetch(
          `${apiBase}/api/download/progress/${jobId}`
        );
        const progressResult = await progressResponse.json().catch(() => ({}));

        if (!progressResponse.ok) {
          throw new Error(progressResult.message || "Could not fetch download progress.");
        }

        const job = progressResult.data;
        const safeProgress = Number.isFinite(Number(job?.progress))
          ? Math.min(100, Math.max(0, Number(job.progress)))
          : 0;

        setProgress(safeProgress);
        setDownloadSpeed(job?.speed || null);
        setEta(job?.eta || null);
        setDownloadStatus(job?.status || "downloading");

        if (job?.status === "failed") {
          throw new Error(job.error || "The download failed.");
        }

        if (job?.status === "completed") {
          const fileResponse = await fetch(
            `${apiBase}/api/download/file/${jobId}`
          );

          if (!fileResponse.ok) {
            throw new Error("The completed file could not be downloaded.");
          }

          const blob = await fileResponse.blob();
          const objectUrl = window.URL.createObjectURL(blob);
          const link = document.createElement("a");
          const invalidFilenameCharacters = '<>:"/\\|?*';
          const safeTitle = Array.from(video.title || "video")
            .filter((character) => (
              character.charCodeAt(0) >= 32 &&
              !invalidFilenameCharacters.includes(character)
            ))
            .join("")
            .slice(0, 120);

          link.href = objectUrl;
          link.download = `${safeTitle || "video"}.mp4`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.URL.revokeObjectURL(objectUrl);
          setDownloading(false);
          setDownloadStatus("completed");
          break;
        }
      }
    } catch (err) {
      setError(err.message || "The download failed.");
      setDownloading(false);
      setDownloadStatus("failed");
    }
  };

  const handleUrlChange = (event) => {
    pollingCancelled.current = true;
    setUrl(event.target.value);
    setVideo(null);
    setError("");
    setDownloading(false);
    setDownloadStatus("");
    setProgress(0);
  };

  const formatDuration = (duration) => {
    if (!Number.isFinite(Number(duration))) return "Unknown";

    const totalSeconds = Math.max(0, Math.floor(Number(duration)));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return hours
      ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
      : `${minutes}:${String(seconds).padStart(2, "0")}`;
  };

  return (
    <div className="app-shell">
      <nav className="navbar" aria-label="Primary navigation">
        <a className="brand" href="/" aria-label="Video Downloader home">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
          <span>Video Downloader</span>
        </a>
        <span className="navbar-note">Fast. Simple. Free.</span>
      </nav>

      <main className="main-content">
        <div className="hero-copy">
          <span className="eyebrow">Online video downloader</span>
          <h1>Save videos for later.</h1>
          <p>Paste a supported video URL, choose a quality, and download.</p>
        </div>

        <form
          className="url-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!loading) handleFetch();
          }}
        >
          <label className="sr-only" htmlFor="video-url">Video URL</label>
          <input
            id="video-url"
            type="url"
            value={url}
            onChange={handleUrlChange}
            placeholder="Paste a video URL..."
            autoComplete="url"
            spellCheck="false"
            disabled={downloading}
          />
          <button type="submit" disabled={loading || downloading}>
            {loading ? (
              <>
                <span className="button-spinner" aria-hidden="true" />
                Fetching
              </>
            ) : (
              "Fetch video"
            )}
          </button>
        </form>

        {error && (
          <div className="notice error-notice" role="alert">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 9v4m0 4h.01M10.3 4.3 2.8 17a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z" />
            </svg>
            {error}
          </div>
        )}

        {video && (
          <article className="video-card">
            <div className="thumbnail-wrap">
              {video.thumbnail ? (
                <img src={video.thumbnail} alt="" />
              ) : (
                <div className="thumbnail-placeholder">Video preview unavailable</div>
              )}
              {video.duration && (
                <span className="duration">{formatDuration(video.duration)}</span>
              )}
            </div>

            <div className="video-details">
              <div className="video-heading">
                <h2>{video.title || "Untitled video"}</h2>
                {video.uploader && <p>Uploaded by {video.uploader}</p>}
              </div>

              <div className="download-controls">
                <label htmlFor="quality">Quality</label>
                <select
                  id="quality"
                  value={quality}
                  onChange={(event) => setQuality(Number(event.target.value))}
                  disabled={downloading}
                >
                  <option value={360}>360p</option>
                  <option value={480}>480p</option>
                  <option value={720}>720p</option>
                  <option value={1080}>1080p</option>
                  <option value={1440}>1440p</option>
                  <option value={2160}>2160p (4K)</option>
                </select>

                <button
                  className="download-button"
                  type="button"
                  onClick={handleDownload}
                  disabled={downloading}
                >
                  {downloading ? (
                    <>
                      <span className="button-spinner" aria-hidden="true" />
                      Processing
                    </>
                  ) : (
                    <>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M12 3v12m0 0 5-5m-5 5-5-5M5 21h14" />
                      </svg>
                      Download
                    </>
                  )}
                </button>
              </div>

              {downloading && (
                <div className="progress-section" aria-live="polite">
                  <div className="progress-label">
                    <span>
                      {downloadStatus === "starting"
                        ? "Starting download..."
                        : "Downloading..."}
                    </span>
                    <strong>{progress.toFixed(0)}%</strong>
                  </div>
                  <div
                    className="progress-track"
                    role="progressbar"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    aria-valuenow={progress}
                  >
                    <div
                      className="progress-fill"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <div className="progress-meta">
                    <span>{downloadSpeed || "Calculating speed..."}</span>
                    <span>{eta ? `ETA ${eta}` : "Calculating ETA..."}</span>
                  </div>
                </div>
              )}

              {downloadStatus === "completed" && (
                <div className="notice success-notice" role="status">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="m5 12 4 4L19 6" />
                  </svg>
                  Download complete.
                </div>
              )}
            </div>
          </article>
        )}

        <p className="platform-note">Supported platforms depend on yt-dlp.</p>
      </main>
    </div>
  );
}

export default App
