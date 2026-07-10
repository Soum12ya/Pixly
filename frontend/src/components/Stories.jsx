import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { stories as storiesApi, assetUrl, formatApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import Avatar from "@/components/Avatar";
import { Plus, X, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { toast } from "sonner";

// A horizontal reel bar at the top of the feed. Click an avatar → open viewer.
export function StoryBar({ onOpen }) {
  const { user } = useAuth();
  const [reels, setReels] = useState([]);
  const nav = useNavigate();

  const load = async () => {
    try {
      const { reels } = await storiesApi.feed();
      setReels(reels);
    } catch {
      setReels([]);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const myReel = reels.find((r) => r.author?.id === user?.id);
  const others = reels.filter((r) => r.author?.id !== user?.id);

  const items = [
    {
      isMe: true,
      author: user,
      count: myReel?.count || 0,
      reel: myReel,
    },
    ...others.map((r) => ({ isMe: false, author: r.author, count: r.count, reel: r })),
  ];

  return (
    <div data-testid="story-bar" className="border border-border p-4 mb-6 overflow-x-auto no-scrollbar">
      <div className="flex items-start gap-5">
        {items.map((it, idx) => (
          <button
            key={it.author?.id || idx}
            onClick={() => {
              if (it.isMe && !it.reel) nav("/stories/new");
              else onOpen(it.reel, reels);
            }}
            data-testid={it.isMe ? "story-mine" : `story-${it.author?.username}`}
            className="flex flex-col items-center gap-2 shrink-0 group"
          >
            <div
              className={`relative w-16 h-16 md:w-20 md:h-20 ${
                it.reel ? "ring-2 ring-accent ring-offset-2 ring-offset-background" : "ring-2 ring-border ring-offset-2 ring-offset-background"
              } transition-all duration-100 group-hover:ring-foreground`}
            >
              <Avatar user={it.author} size={"100%"} className="!w-full !h-full !border-0" />
              {it.isMe && (
                <span className="absolute -bottom-1 -right-1 w-6 h-6 bg-foreground text-background border border-background flex items-center justify-center">
                  <Plus size={14} strokeWidth={2.5} />
                </span>
              )}
            </div>
            <span className="font-mono text-[10px] tracking-widest uppercase max-w-[80px] truncate">
              {it.isMe ? "Your story" : `@${it.author?.username}`}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// Fullscreen story viewer modal
export function StoryViewer({ initialReel, allReels, onClose }) {
  const { user } = useAuth();
  const [reelIdx, setReelIdx] = useState(
    Math.max(0, allReels.findIndex((r) => r.author?.id === initialReel?.author?.id))
  );
  const [storyIdx, setStoryIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const videoRef = useRef(null);
  const timerRef = useRef(null);

  const reel = allReels[reelIdx];
  const story = reel?.stories?.[storyIdx];

  const goNext = () => {
    if (!reel) return;
    if (storyIdx < reel.stories.length - 1) {
      setStoryIdx((i) => i + 1);
      setProgress(0);
    } else if (reelIdx < allReels.length - 1) {
      setReelIdx((i) => i + 1);
      setStoryIdx(0);
      setProgress(0);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (storyIdx > 0) {
      setStoryIdx((i) => i - 1);
      setProgress(0);
    } else if (reelIdx > 0) {
      setReelIdx((i) => i - 1);
      setStoryIdx(0);
      setProgress(0);
    }
  };

  useEffect(() => {
    setProgress(0);
    if (!story) return;
    if (story.kind === "photo") {
      const duration = 5000;
      const start = Date.now();
      timerRef.current = setInterval(() => {
        const p = Math.min(100, ((Date.now() - start) / duration) * 100);
        setProgress(p);
        if (p >= 100) {
          clearInterval(timerRef.current);
          goNext();
        }
      }, 50);
    }
    return () => timerRef.current && clearInterval(timerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyIdx, reelIdx]);

  const onVideoTime = (e) => {
    const v = e.currentTarget;
    setProgress((v.currentTime / v.duration) * 100);
  };

  const removeStory = async () => {
    if (!story || story.author_id !== user?.id) return;
    if (!window.confirm("Delete this story?")) return;
    try {
      await storiesApi.remove(story.id);
      toast.success("Story removed");
      goNext();
    } catch (e) {
      toast.error(formatApiError(e));
    }
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reelIdx, storyIdx]);

  if (!story) return null;
  const isMine = story.author_id === user?.id;

  return (
    <div
      data-testid="story-viewer"
      className="fixed inset-0 z-50 bg-black flex items-center justify-center"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md h-full md:h-[90vh] md:aspect-[9/16] md:max-w-[420px] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Progress bars */}
        <div className="p-3 flex gap-1">
          {reel.stories.map((_, i) => (
            <div key={i} className="flex-1 h-0.5 bg-white/25">
              <div
                className="h-full bg-white transition-[width] duration-100"
                style={{ width: `${i < storyIdx ? 100 : i === storyIdx ? progress : 0}%` }}
              />
            </div>
          ))}
        </div>
        {/* Header */}
        <div className="px-4 flex items-center justify-between text-white">
          <Link to={`/u/${reel.author?.username}`} className="flex items-center gap-2">
            <Avatar user={reel.author} size={32} className="!border-white" />
            <span className="font-heading font-bold text-sm">@{reel.author?.username}</span>
          </Link>
          <div className="flex items-center gap-2">
            {isMine && (
              <button onClick={removeStory} data-testid="story-delete" className="p-2 hover:text-accent" aria-label="Delete story">
                <Trash2 size={16} />
              </button>
            )}
            <button onClick={onClose} data-testid="story-close" className="p-2 hover:text-accent" aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </div>
        {/* Media */}
        <div className="flex-1 flex items-center justify-center overflow-hidden">
          {story.kind === "photo" ? (
            <img
              src={assetUrl(story.media_url)}
              alt="story"
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            <video
              ref={videoRef}
              src={assetUrl(story.media_url)}
              autoPlay
              playsInline
              controls={false}
              onTimeUpdate={onVideoTime}
              onEnded={goNext}
              className="max-h-full max-w-full"
            />
          )}
        </div>
        {/* Nav taps */}
        <button
          className="absolute left-0 top-0 bottom-0 w-1/3"
          onClick={goPrev}
          aria-label="Previous"
        />
        <button
          className="absolute right-0 top-0 bottom-0 w-1/3"
          onClick={goNext}
          aria-label="Next"
        />
        <div className="absolute top-1/2 left-2 -translate-y-1/2 hidden md:block">
          <button onClick={goPrev} className="p-2 text-white/60 hover:text-white">
            <ChevronLeft size={28} />
          </button>
        </div>
        <div className="absolute top-1/2 right-2 -translate-y-1/2 hidden md:block">
          <button onClick={goNext} className="p-2 text-white/60 hover:text-white">
            <ChevronRight size={28} />
          </button>
        </div>
      </div>
    </div>
  );
}
