import { useState } from "react";
import { Heart } from "lucide-react";
import { likes as likesApi, formatApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

export default function LikeButton({ postId, liked, count, onChange, size = 22, testId }) {
  const { user } = useAuth();
  const nav = useNavigate();
  const [state, setState] = useState({ liked: !!liked, count: count || 0 });
  const [pop, setPop] = useState(false);

  const click = async () => {
    if (!user || user === false) {
      nav("/login");
      return;
    }
    const prev = { ...state };
    const next = {
      liked: !prev.liked,
      count: prev.count + (prev.liked ? -1 : 1),
    };
    setState(next);
    setPop(true);
    setTimeout(() => setPop(false), 320);
    onChange?.(next);
    try {
      if (next.liked) await likesApi.like(postId);
      else await likesApi.unlike(postId);
    } catch (e) {
      setState(prev);
      onChange?.(prev);
      toast.error(formatApiError(e));
    }
  };

  return (
    <button
      type="button"
      onClick={click}
      data-testid={testId || `like-btn-${postId}`}
      aria-pressed={state.liked}
      aria-label={state.liked ? "Unlike" : "Like"}
      className="inline-flex items-center gap-2 group"
    >
      <Heart
        size={size}
        strokeWidth={1.75}
        className={`transition-colors duration-100 ${pop ? "heart-pop" : ""} ${
          state.liked ? "text-accent fill-accent" : "text-foreground group-hover:text-accent"
        }`}
        fill={state.liked ? "currentColor" : "none"}
      />
      <span className="font-mono text-xs tracking-widest uppercase">
        {state.count}
      </span>
    </button>
  );
}
