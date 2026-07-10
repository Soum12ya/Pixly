import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { comments as commentsApi, formatApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import Avatar from "@/components/Avatar";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);

export default function Comments({ postId, postAuthorId, onCountChange }) {
  const { user } = useAuth();
  const [list, setList] = useState(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const { comments } = await commentsApi.list(postId);
      setList(comments);
      onCountChange?.(comments.length);
    } catch {
      setList([]);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId]);

  const submit = async (e) => {
    e.preventDefault();
    if (!text.trim() || !user || user === false) return;
    setBusy(true);
    try {
      const { comment, comment_count } = await commentsApi.add(postId, text.trim());
      setList((l) => [...(l || []), comment]);
      setText("");
      onCountChange?.(comment_count);
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c) => {
    try {
      const { comment_count } = await commentsApi.remove(postId, c.id);
      setList((l) => l.filter((x) => x.id !== c.id));
      onCountChange?.(comment_count);
    } catch (err) {
      toast.error(formatApiError(err));
    }
  };

  return (
    <div data-testid="comments-section">
      <div className="border-t border-border pt-4 mb-3 flex items-baseline justify-between">
        <h3 className="font-heading font-bold uppercase tracking-tight">
          Comments {list ? `· ${list.length}` : ""}
        </h3>
      </div>

      {list === null && (
        <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground py-4">
          loading…
        </div>
      )}

      {list && list.length === 0 && (
        <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground py-4">
          Be the first to comment.
        </div>
      )}

      {list && list.length > 0 && (
        <ul className="divide-y divide-border">
          {list.map((c) => {
            const canDelete =
              user && user !== false &&
              (c.author_id === user.id || postAuthorId === user.id);
            return (
              <li key={c.id} className="flex gap-3 py-3">
                <Link to={`/u/${c.author?.username}`}>
                  <Avatar user={c.author} size={32} />
                </Link>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <Link
                      to={`/u/${c.author?.username}`}
                      className="font-heading font-bold hover:text-accent transition-colors duration-75"
                    >
                      {c.author?.username}
                    </Link>
                    <span className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
                      {dayjs(c.created_at).fromNow()}
                    </span>
                  </div>
                  <div className="font-sans text-sm mt-0.5 break-words">{c.text}</div>
                </div>
                {canDelete && (
                  <button
                    onClick={() => remove(c)}
                    data-testid={`comment-delete-${c.id}`}
                    className="p-1 text-muted-foreground hover:text-accent transition-colors duration-75"
                    aria-label="Delete comment"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {user && user !== false && (
        <form onSubmit={submit} className="mt-4 flex gap-2 border-t border-border pt-4">
          <input
            data-testid="comment-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Add a comment…"
            maxLength={500}
            className="input-brut flex-1"
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            data-testid="comment-submit"
            className="btn-brut px-4"
          >
            {busy ? "…" : "Post"}
          </button>
        </form>
      )}
    </div>
  );
}
