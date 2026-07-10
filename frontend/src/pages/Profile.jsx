import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { users as usersApi, posts as postsApi, stories as storiesApi, chat as chatApi, formatApiError } from "@/lib/api";
import Avatar from "@/components/Avatar";
import FollowButton from "@/components/FollowButton";
import PostGrid from "@/components/PostGrid";
import { StoryViewer } from "@/components/Stories";
import { useAuth } from "@/context/AuthContext";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";

function Stat({ label, value, to, testId }) {
  const inner = (
    <div className="flex flex-col items-start">
      <span data-testid={`${testId}-value`} className="font-heading text-2xl md:text-3xl font-black tracking-tight">{value}</span>
      <span className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground mt-1">
        {label}
      </span>
    </div>
  );
  return to ? (
    <Link to={to} data-testid={testId} className="hover:text-accent transition-colors duration-75">
      {inner}
    </Link>
  ) : (
    <div data-testid={testId}>{inner}</div>
  );
}

export default function Profile() {
  const { username } = useParams();
  const { user: me } = useAuth();
  const nav = useNavigate();
  const [profile, setProfile] = useState(null);
  const [postList, setPostList] = useState(null);
  const [err, setErr] = useState("");
  const [userStories, setUserStories] = useState([]);
  const [viewer, setViewer] = useState(null);

  useEffect(() => {
    let alive = true;
    setProfile(null);
    setPostList(null);
    setErr("");
    usersApi
      .get(username)
      .then((p) => alive && setProfile(p))
      .catch((e) =>
        alive && setErr(e?.response?.data?.detail || "Profile not found")
      );
    postsApi
      .byUser(username)
      .then((d) => alive && setPostList(d.posts))
      .catch(() => alive && setPostList([]));
    storiesApi
      .ofUser(username)
      .then((d) => alive && setUserStories(d.stories || []))
      .catch(() => alive && setUserStories([]));
    return () => {
      alive = false;
    };
  }, [username]);

  const openStories = () => {
    if (!userStories.length) return;
    setViewer({
      initial: { author: profile, stories: userStories, count: userStories.length },
      all: [{ author: profile, stories: userStories, count: userStories.length }],
    });
  };

  const startDM = async () => {
    try {
      const c = await chatApi.start(profile.username);
      nav(`/chat/${c.id}`);
    } catch (e) {
      toast.error(formatApiError(e));
    }
  };

  if (err) {
    return (
      <div className="max-w-4xl mx-auto px-4 md:px-6 py-16">
        <div className="border border-border p-10 text-center">
          <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">404</div>
          <h2 className="font-heading text-3xl font-black tracking-tighter uppercase mt-2">
            No frame found for @{username}
          </h2>
          <div className="mt-6">
            <Link to="/explore" className="btn-brut">Back to Explore</Link>
          </div>
        </div>
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center font-mono text-xs uppercase tracking-widest text-muted-foreground">
        loading…
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-6 md:py-10">
      {/* Header */}
      <div
        data-testid="profile-header"
        className="border border-border p-6 md:p-10 mb-6"
      >
        <div className="flex flex-col md:flex-row gap-6 md:gap-10 items-start">
          <button
            type="button"
            onClick={openStories}
            data-testid="profile-avatar-btn"
            className={`shrink-0 ${userStories.length ? "ring-2 ring-accent ring-offset-2 ring-offset-background" : ""}`}
          >
            <Avatar user={profile} size={160} testId="profile-avatar" className="!w-32 !h-32 md:!w-40 md:!h-40" />
          </button>
          <div className="flex-1 min-w-0">
            <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
              //// user file
            </div>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2 mt-1">
              <h1 data-testid="profile-display-name" className="font-heading text-3xl md:text-5xl font-black tracking-tighter uppercase leading-none">
                {profile.display_name || profile.username}
              </h1>
              <div data-testid="profile-username" className="font-mono text-sm tracking-widest text-muted-foreground">
                @{profile.username}
              </div>
            </div>
            {profile.bio && (
              <p data-testid="profile-bio" className="mt-4 font-sans text-base leading-relaxed max-w-xl">
                {profile.bio}
              </p>
            )}
            <div className="mt-6 flex items-center gap-8">
              <Stat testId="stat-posts" label="Posts" value={profile.posts_count} />
              <Stat
                testId="stat-followers"
                label="Followers"
                value={profile.followers_count}
                to={`/u/${profile.username}/followers`}
              />
              <Stat
                testId="stat-following"
                label="Following"
                value={profile.following_count}
                to={`/u/${profile.username}/following`}
              />
            </div>
            <div className="mt-6 flex items-center gap-3">
              {profile.is_me ? (
                <Link to="/settings" data-testid="profile-edit" className="btn-brut btn-brut-outline">
                  Edit profile
                </Link>
              ) : me && me !== false ? (
                <>
                  <FollowButton
                    testId="profile-follow-btn"
                    username={profile.username}
                    isFollowing={profile.is_following}
                    onChange={(now) =>
                      setProfile((p) => ({
                        ...p,
                        is_following: now,
                        followers_count: p.followers_count + (now ? 1 : -1),
                      }))
                    }
                  />
                  <button
                    type="button"
                    onClick={startDM}
                    data-testid="profile-dm-btn"
                    className="btn-brut btn-brut-outline inline-flex items-center gap-2"
                    title="Available only for mutual followers"
                  >
                    <MessageCircle size={14} strokeWidth={2} />
                    Message
                  </button>
                </>
              ) : (
                <Link to="/login" className="btn-brut">Sign in to follow</Link>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Grid */}
      <div className="flex items-baseline justify-between border-b border-border pb-3 mb-3">
        <h2 className="font-heading text-xl font-bold tracking-tight uppercase">
          The Grid
        </h2>
        <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
          {postList ? `${postList.length} entries` : "…"}
        </div>
      </div>
      {postList === null ? (
        <div className="py-8 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">
          loading…
        </div>
      ) : (
        <PostGrid
          posts={postList}
          emptyLabel={
            profile.is_me
              ? "You haven't posted yet. Head to Create."
              : "This account has no posts."
          }
        />
      )}

      {viewer && (
        <StoryViewer
          initialReel={viewer.initial}
          allReels={viewer.all}
          onClose={() => setViewer(null)}
        />
      )}
    </div>
  );
}
