import { assetUrl } from "@/lib/api";

export default function Avatar({ user, size = 40, className = "", testId }) {
  const s = typeof size === "number" ? `${size}px` : size;
  const initial = (user?.display_name || user?.username || "?")
    .trim()
    .charAt(0)
    .toUpperCase();
  const url = assetUrl(user?.avatar_url);
  return (
    <div
      data-testid={testId}
      className={`inline-flex items-center justify-center overflow-hidden border border-foreground bg-muted text-foreground font-heading font-black uppercase select-none ${className}`}
      style={{ width: s, height: s, fontSize: `calc(${s} * 0.4)` }}
    >
      {url ? (
        <img
          src={url}
          alt={user?.username || "avatar"}
          className="w-full h-full object-cover"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
}
