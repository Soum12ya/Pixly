import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { users as usersApi } from "@/lib/api";
import Avatar from "@/components/Avatar";
import FollowButton from "@/components/FollowButton";
import { useAuth } from "@/context/AuthContext";

export default function UserList({ mode }) {
  const { username } = useParams();
  const { user: me } = useAuth();
  const [list, setList] = useState(null);
  const label = mode === "followers" ? "Followers" : "Following";

  useEffect(() => {
    const fn = mode === "followers" ? usersApi.followers : usersApi.following;
    fn(username).then((d) => setList(d.users)).catch(() => setList([]));
  }, [mode, username]);

  return (
    <div className="max-w-2xl mx-auto px-4 md:px-6 py-6 md:py-10">
      <div className="border-b border-border pb-3 mb-2 flex items-baseline justify-between">
        <div>
          <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
            //// @{username}
          </div>
          <h1 className="font-heading text-3xl md:text-4xl font-black tracking-tighter uppercase mt-1">
            {label}
          </h1>
        </div>
        <Link to={`/u/${username}`} className="font-mono text-[10px] tracking-widest uppercase hover:text-accent">
          ← Profile
        </Link>
      </div>

      {list === null && (
        <div className="py-10 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">
          loading…
        </div>
      )}
      {list && list.length === 0 && (
        <div className="border border-border p-10 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">
          No {label.toLowerCase()} yet.
        </div>
      )}
      {list && list.length > 0 && (
        <ul data-testid={`${mode}-list`} className="divide-y divide-border border border-border">
          {list.map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-3 p-4">
              <Link to={`/u/${u.username}`} className="flex items-center gap-3 flex-1 min-w-0 group">
                <Avatar user={u} size={44} />
                <div className="min-w-0">
                  <div className="font-heading font-bold truncate group-hover:text-accent transition-colors duration-75">
                    {u.display_name || u.username}
                  </div>
                  <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
                    @{u.username}
                  </div>
                </div>
              </Link>
              {me && me !== false && !u.is_me && (
                <FollowButton
                  testId={`follow-${u.username}`}
                  username={u.username}
                  isFollowing={u.is_following}
                  size="sm"
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
