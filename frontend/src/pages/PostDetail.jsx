import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { posts as postsApi, assetUrl } from "@/lib/api";
import Avatar from "@/components/Avatar";
import LikeButton from "@/components/LikeButton";
import Comments from "@/components/Comments";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);

export default function PostDetail() {
  const { id } = useParams();
  const [post, setPost] = useState(null);
  const [err, setErr] = useState("");
  const [commentCount, setCommentCount] = useState(0);

  useEffect(() => {
    postsApi.get(id).then((p) => {
      setPost(p);
      setCommentCount(p.comment_count || 0);
    }).catch((e) => setErr(e?.response?.data?.detail || "Post not found"));
  }, [id]);

  if (err) {
    return (
      <div className="max-w-2xl mx-auto p-10 text-center">
        <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">404</div>
        <h2 className="font-heading text-3xl font-black tracking-tighter uppercase mt-2">Post not found</h2>
      </div>
    );
  }
  if (!post) {
    return <div className="min-h-[50vh] flex items-center justify-center font-mono text-xs uppercase tracking-widest text-muted-foreground">loading…</div>;
  }

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-6 md:py-10">
      <article data-testid={`post-detail-${post.id}`} className="border border-border">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <Link to={`/u/${post.author?.username}`} className="flex items-center gap-3 group">
            <Avatar user={post.author} size={40} />
            <div>
              <div className="font-heading font-bold leading-none group-hover:text-accent transition-colors duration-75">
                {post.author?.display_name || post.author?.username}
              </div>
              <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground mt-1">
                @{post.author?.username}
              </div>
            </div>
          </Link>
          <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
            {dayjs(post.created_at).fromNow()}
          </div>
        </div>
        <img
          src={assetUrl(post.image_url)}
          alt={post.caption || "post"}
          className="w-full max-h-[85vh] object-contain bg-muted"
        />
        <div className="p-6 border-t border-border">
          <div className="flex items-center gap-6 mb-4">
            <LikeButton
              postId={post.id}
              liked={post.liked_by_me}
              count={post.like_count}
              testId={`detail-like-${post.id}`}
            />
            <div className="font-mono text-xs tracking-widest uppercase text-muted-foreground">
              {commentCount} comments
            </div>
          </div>
          {post.caption && (
            <p className="font-sans text-base leading-relaxed mb-4">
              <Link to={`/u/${post.author?.username}`} className="font-heading font-bold mr-2">
                {post.author?.username}
              </Link>
              {post.caption}
            </p>
          )}
          <Comments postId={post.id} postAuthorId={post.author_id} onCountChange={setCommentCount} />
        </div>
      </article>
    </div>
  );
}
