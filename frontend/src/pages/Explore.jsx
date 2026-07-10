import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { posts as postsApi, assetUrl } from "@/lib/api";

export default function Explore() {
  const [posts, setPosts] = useState(null);
  useEffect(() => {
    postsApi.explore().then((d) => setPosts(d.posts)).catch(() => setPosts([]));
  }, []);
  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 py-6 md:py-10">
      <div className="flex items-baseline justify-between border-b border-border pb-4 mb-6">
        <div>
          <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
            //// discover · public
          </div>
          <h1 className="font-heading text-3xl md:text-4xl font-black tracking-tighter uppercase mt-1">
            Explore
          </h1>
        </div>
      </div>
      {posts === null && (
        <div className="py-16 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">loading…</div>
      )}
      {posts && posts.length === 0 && (
        <div className="border border-border p-10 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">
          The archive is empty. Be the first.
        </div>
      )}
      {posts && posts.length > 0 && (
        <div data-testid="explore-grid" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-px bg-border border border-border">
          {posts.map((p) => (
            <Link
              key={p.id}
              to={`/p/${p.id}`}
              data-testid={`explore-item-${p.id}`}
              className="relative aspect-square block bg-background overflow-hidden group"
            >
              <img
                src={assetUrl(p.thumb_url || p.image_url)}
                alt={p.caption || "post"}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-foreground/0 group-hover:bg-foreground/60 transition-colors duration-150 flex items-end p-3">
                <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 text-background font-mono text-[10px] tracking-widest uppercase">
                  @{p.author?.username}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
