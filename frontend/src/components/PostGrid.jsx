import { Link } from "react-router-dom";
import { assetUrl } from "@/lib/api";

export default function PostGrid({ posts, emptyLabel = "No posts yet." }) {
  if (!posts || posts.length === 0) {
    return (
      <div
        data-testid="post-grid-empty"
        className="border border-border p-12 text-center font-mono uppercase text-xs tracking-widest text-muted-foreground"
      >
        {emptyLabel}
      </div>
    );
  }
  return (
    <div
      data-testid="post-grid"
      className="grid grid-cols-3 gap-px bg-border border border-border"
    >
      {posts.map((p) => {
        const src = assetUrl(p.thumb_url || p.image_url);
        return (
          <Link
            key={p.id}
            to={`/p/${p.id}`}
            data-testid={`post-grid-item-${p.id}`}
            className="relative aspect-square block bg-background overflow-hidden group"
          >
            <img
              src={src}
              alt={p.caption || "post"}
              loading="lazy"
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            {!p.thumb_url && (
              <span className="absolute top-1 right-1 px-1.5 py-0.5 bg-background/80 border border-foreground font-mono text-[9px] tracking-widest uppercase">
                Processing
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}
