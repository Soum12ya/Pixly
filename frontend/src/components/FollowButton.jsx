import { useState, useRef } from "react";
import { follows, formatApiError } from "@/lib/api";
import { toast } from "sonner";

export default function FollowButton({
  username,
  isFollowing,
  onChange,
  size = "md",
  testId,
}) {
  const [state, setState] = useState(Boolean(isFollowing));
  const [pending, setPending] = useState(false);
  const lockRef = useRef(false);

  const cls =
    size === "sm"
      ? "px-3 py-1.5 text-[10px]"
      : "px-5 py-2.5 text-xs";

  const handleClick = async () => {
    if (lockRef.current) return;
    lockRef.current = true;
    setPending(true);
    const prev = state;
    const next = !prev;
    setState(next);
    onChange?.(next);
    try {
      if (next) await follows.follow(username);
      else await follows.unfollow(username);
    } catch (e) {
      setState(prev);
      onChange?.(prev);
      toast.error(formatApiError(e));
    } finally {
      setPending(false);
      setTimeout(() => (lockRef.current = false), 250);
    }
  };

  return (
    <button
      data-testid={testId || "follow-button"}
      onClick={handleClick}
      disabled={pending}
      aria-pressed={state}
      className={`btn-brut ${cls} ${state ? "btn-brut-outline" : ""}`}
    >
      {state ? "Following" : "Follow"}
    </button>
  );
}
