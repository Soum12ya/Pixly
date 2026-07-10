import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { stories as storiesApi, formatApiError } from "@/lib/api";
import { toast } from "sonner";
import { Film, Image as ImageIcon, X } from "lucide-react";

export default function CreateStory() {
  const nav = useNavigate();
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [kind, setKind] = useState(null); // "photo" | "video"
  const [duration, setDuration] = useState(null);
  const [busy, setBusy] = useState(false);
  const [durationError, setDurationError] = useState("");

  const pick = (f) => {
    if (!f) return;
    setDurationError("");
    setFile(null);
    setPreview(null);
    setDuration(null);
    setKind(null);
    const isImage = f.type.startsWith("image/");
    const isVideo = f.type.startsWith("video/");
    if (!isImage && !isVideo) {
      toast.error("Choose an image or video");
      return;
    }
    if (isVideo && f.size > 50 * 1024 * 1024) {
      toast.error("Video must be under 50 MB");
      return;
    }
    if (isImage && f.size > 8 * 1024 * 1024) {
      toast.error("Image must be under 8 MB");
      return;
    }
    const url = URL.createObjectURL(f);
    setFile(f);
    setPreview(url);
    setKind(isImage ? "photo" : "video");
    if (isVideo) {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.src = url;
      v.onloadedmetadata = () => {
        setDuration(v.duration);
        if (v.duration > 30.5) {
          setDurationError(
            `Video is ${v.duration.toFixed(1)}s. Max is 30 seconds.`
          );
        }
      };
    }
  };

  const clear = () => {
    if (preview) URL.revokeObjectURL(preview);
    setFile(null);
    setPreview(null);
    setKind(null);
    setDuration(null);
    setDurationError("");
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file || !kind) return;
    if (durationError) {
      toast.error(durationError);
      return;
    }
    setBusy(true);
    try {
      await storiesApi.create(file, kind, duration);
      toast.success("Story posted · expires in 24h");
      nav("/");
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 md:px-6 py-6 md:py-10">
      <div className="border-b border-border pb-4 mb-6">
        <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
          //// new · story
        </div>
        <h1 className="font-heading text-3xl md:text-5xl font-black tracking-tighter uppercase mt-1">
          A frame for a day
        </h1>
        <p className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground mt-2">
          Photo · or video up to 30 seconds · expires after 24 hours
        </p>
      </div>

      <form onSubmit={submit} className="space-y-6">
        <div
          onClick={() => !preview && inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            pick(e.dataTransfer.files?.[0]);
          }}
          data-testid="story-dropzone"
          className={`relative aspect-[9/16] max-h-[70vh] mx-auto md:mx-0 md:max-w-md border border-foreground bg-muted flex items-center justify-center overflow-hidden ${
            preview ? "cursor-default" : "cursor-pointer hover:bg-secondary"
          }`}
        >
          {preview ? (
            kind === "photo" ? (
              <>
                <img src={preview} alt="preview" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={clear}
                  data-testid="story-clear"
                  className="absolute top-2 right-2 p-2 bg-background border border-foreground hover:bg-accent hover:text-accent-foreground"
                  aria-label="Remove"
                >
                  <X size={16} />
                </button>
              </>
            ) : (
              <>
                <video
                  src={preview}
                  controls
                  playsInline
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={clear}
                  data-testid="story-clear"
                  className="absolute top-2 right-2 p-2 bg-background border border-foreground hover:bg-accent hover:text-accent-foreground"
                  aria-label="Remove"
                >
                  <X size={16} />
                </button>
                {duration != null && (
                  <div className="absolute bottom-2 left-2 px-2 py-1 bg-background border border-foreground font-mono text-[10px] tracking-widest uppercase">
                    {duration.toFixed(1)}s
                  </div>
                )}
              </>
            )
          ) : (
            <div className="text-center px-6">
              <div className="flex items-center justify-center gap-4 mb-3">
                <ImageIcon size={32} strokeWidth={1.5} />
                <Film size={32} strokeWidth={1.5} />
              </div>
              <div className="font-heading font-black text-xl uppercase tracking-tight">Drop / Click</div>
              <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground mt-1">
                Photo · Video (30s max)
              </div>
            </div>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/*,video/mp4,video/webm"
            hidden
            data-testid="story-file-input"
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </div>

        {durationError && (
          <div className="border border-accent bg-accent/10 text-accent font-mono text-xs uppercase tracking-widest px-3 py-2">
            {durationError}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy || !file || !!durationError}
            data-testid="story-submit"
            className="btn-brut"
          >
            {busy ? "Uploading…" : "Publish story →"}
          </button>
        </div>
      </form>
    </div>
  );
}
