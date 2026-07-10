import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { assetUrl, posts as postsApi } from "@/lib/api";
import Avatar from "@/components/Avatar";
import LikeButton from "@/components/LikeButton";
import { StoryBar, StoryViewer } from "@/components/Stories";
import { MessageCircle } from "lucide-react";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);

function PostRow({ post }) {
  const src = assetUrl(post.image_url);
  return (
    <article data-testid={`feed-post-${post.id}`} className="ledger-row py-8 md:py-12">
      <div className="flex items-center justify-between gap-4 mb-4">
        <Link to={`/u/${post.author?.username}`} className="flex items-center gap-3 group">
          <Avatar user={post.author} size={40} />
          <div>
            <div className="font-heading font-bold text-lg leading-none group-hover:text-accent transition-colors duration-75">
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

      <Link to={`/p/${post.id}`} className="block border-y border-border -mx-4 md:mx-0">
        <img
          src={src}
          alt={post.caption || "post"}
          className="w-full max-h-[85vh] object-contain bg-muted"
          loading="lazy"
        />
      </Link>

      <div className="mt-3 flex items-center gap-5">
        <LikeButton
          postId={post.id}
          liked={post.liked_by_me}
          count={post.like_count}
          testId={`feed-like-${post.id}`}
        />
        <Link
          to={`/p/${post.id}`}
          data-testid={`feed-comment-${post.id}`}
          className="inline-flex items-center gap-2 hover:text-accent transition-colors duration-75"
        >
          <MessageCircle size={22} strokeWidth={1.75} />
          <span className="font-mono text-xs tracking-widest uppercase">{post.comment_count}</span>
        </Link>
      </div>

      {post.caption && (
        <p className="mt-3 font-sans text-base leading-relaxed">
          <Link to={`/u/${post.author?.username}`} className="font-heading font-bold mr-2">
            {post.author?.username}
          </Link>
          {post.caption}
        </p>
      )}
    </article>
  );
}

export default function Feed() {
  const [posts, setPosts] = useState(null);
  const [err, setErr] = useState("");
  const [viewer, setViewer] = useState(null); // { initial, all }

  useEffect(() => {
    postsApi
      .feed()
      .then((d) => setPosts(d.posts))
      .catch((e) => setErr(e?.response?.data?.detail || "Failed to load feed"));
  }, []);

  return (
    <>
      <div className="max-w-2xl mx-auto px-4 md:px-6 py-6 md:py-10">
        <div className="flex items-baseline justify-between border-b border-border pb-4 mb-6">
          <div>
            <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
              //// dispatch · latest
            </div>
            <h1 className="font-heading text-3xl md:text-4xl font-black tracking-tighter uppercase mt-1">
              Your Feed
            </h1>
          </div>
          <Link
            to="/explore"
            data-testid="feed-explore-link"
            className="font-mono text-[10px] tracking-widest uppercase hover:text-accent"
          >
            Explore →
          </Link>
        </div>

        <StoryBar onOpen={(reel, all) => reel && setViewer({ initial: reel, all })} />

        {err && (
          <div className="mt-6 border border-accent p-4 font-mono text-xs uppercase tracking-widest text-accent">
            {err}
          </div>
        )}

        {posts === null && (
          <div className="py-16 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">
            loading…
          </div>
        )}

        {posts && posts.length === 0 && (
          <div data-testid="feed-empty" className="mt-4 border border-border p-10 md:p-14 text-center">
            <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
              /// nothing here yet
            </div>
            <h3 className="font-heading text-2xl md:text-3xl font-black tracking-tighter uppercase mt-2">
              Follow photographers,
              <br /> or post the first frame.
            </h3>
            <div className="mt-6 flex justify-center gap-3">
              <Link to="/explore" className="btn-brut btn-brut-outline">Explore</Link>
              <Link to="/create" className="btn-brut">Create post</Link>
            </div>
          </div>
        )}

        {posts && posts.length > 0 && (
          <div>
            {posts.map((p) => (
              <PostRow key={p.id} post={p} />
            ))}
          </div>
        )}
      </div>
      {viewer && (
        <StoryViewer
          initialReel={viewer.initial}
          allReels={viewer.all}
          onClose={() => setViewer(null)}
        />
      )}
    </>
  );
}
