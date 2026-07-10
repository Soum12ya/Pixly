import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { posts as postsApi, formatApiError } from "@/lib/api";
import { toast } from "sonner";
import { UploadCloud, X } from "lucide-react";

export default function Create() {
  const nav = useNavigate();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  const pick = (f) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      toast.error("Only image files are allowed");
      return;
    }
    setFile(f);
    const url = URL.createObjectURL(f);
    setPreview(url);
  };

  const clear = () => {
    setFile(null);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file) {
      toast.error("Please choose an image");
      return;
    }
    setBusy(true);
    try {
      const post = await postsApi.create(file, caption);
      toast.success("Posted. Thumbnail is being generated.");
      nav(`/p/${post.id}`);
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-6 md:py-10">
      <div className="border-b border-border pb-4 mb-6">
        <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
          //// new · frame
        </div>
        <h1 className="font-heading text-3xl md:text-5xl font-black tracking-tighter uppercase mt-1">
          Add to the archive
        </h1>
      </div>

      <form onSubmit={submit} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Upload area */}
          <div
            onClick={() => !preview && inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              pick(e.dataTransfer.files?.[0]);
            }}
            data-testid="create-dropzone"
            className={`relative aspect-square border border-foreground bg-muted flex items-center justify-center cursor-pointer overflow-hidden ${
              preview ? "cursor-default" : "hover:bg-secondary"
            }`}
          >
            {preview ? (
              <>
                <img src={preview} alt="preview" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={clear}
                  data-testid="create-clear"
                  className="absolute top-2 right-2 p-2 bg-background border border-foreground hover:bg-accent hover:text-accent-foreground transition-colors duration-75"
                  aria-label="Remove image"
                >
                  <X size={16} strokeWidth={2} />
                </button>
              </>
            ) : (
              <div className="text-center px-6">
                <UploadCloud size={40} strokeWidth={1.5} className="mx-auto mb-3" />
                <div className="font-heading font-black text-xl uppercase tracking-tight">Drop / Click</div>
                <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground mt-1">
                  JPG · PNG · WebP · up to 15MB
                </div>
              </div>
            )}
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              hidden
              data-testid="create-file-input"
              onChange={(e) => pick(e.target.files?.[0])}
            />
          </div>

          {/* Right column */}
          <div className="flex flex-col">
            <label className="block font-mono text-[10px] tracking-widest uppercase mb-2">
              Caption ({caption.length}/500)
            </label>
            <textarea
              data-testid="create-caption"
              rows={10}
              maxLength={500}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write a caption. Or don't."
              className="input-brut resize-none flex-1 min-h-[220px]"
            />
            <button
              type="submit"
              data-testid="create-submit"
              disabled={busy || !file}
              className="btn-brut mt-4"
            >
              {busy ? "Uploading…" : "Publish →"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
