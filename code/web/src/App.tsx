import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { AuthScreen } from "./components/auth/AuthScreen";
import { PasswordResetScreen } from "./components/auth/PasswordResetScreen";
import { FeedHeader } from "./components/feed/FeedHeader";
import { PostCard } from "./components/feed/PostCard";
import { Stories } from "./components/feed/Stories";
import { MobileNavigation } from "./components/layout/MobileNavigation";
import { RightRail } from "./components/layout/RightRail";
import { Sidebar } from "./components/layout/Sidebar";
import { ComposerModal } from "./components/modals/ComposerModal";
import { SocialListModal } from "./components/modals/SocialListModal";
import { StoryManagerModal } from "./components/modals/StoryManagerModal";
import { StoryViewer } from "./components/modals/StoryViewer";
import {
  demoUser,
} from "./data/mockData";
import type { ContentKind, NewContentInput, Post, Reel, Story, UserProfile } from "./types/social";
import { StatePanel } from "./components/ui/StatePanel";
import { LiveWeather } from "./components/ui/LiveWeather";
import { MotionReveal } from "./components/ui/Motion";
import { ScrollProgress } from "./components/ui/ScrollProgress";
import { Footer } from "./components/layout/Footer";
import {
  authenticate as authenticateWithApi,
  apiUrl,
  createBackendPost,
  createBackendReel,
  createBackendStory,
  deleteBackendPost,
  deleteBackendReel,
  deleteBackendStory,
  loadBackendArchivedPosts,
  loadBackendHighlights,
  loadBackendPosts,
  loadBackendReels,
  loadBackendSavedPosts,
  loadBackendSession,
  loadBackendStories,
  loadBackendConnections,
  loadBackendPeople,
  updateBackendPost,
  updateBackendProfile,
  toggleBackendConnection,
  toggleBackendReelLike,
  toggleBackendReelBookmark,
  toggleBackendStoryHighlight,
  togglePostArchive,
  togglePostBookmark,
  togglePostLike,
  updateBackendReel,
  updateBackendStory,
  viewBackendStory,
  type AuthCredentials,
} from "./api";

const ExploreView = lazy(() =>
  import("./components/views/ExploreView").then((module) => ({
    default: module.ExploreView,
  })),
);
const SearchView = lazy(() =>
  import("./components/views/SearchView").then((module) => ({
    default: module.SearchView,
  })),
);
const ReelsView = lazy(() =>
  import("./components/views/ReelsView").then((module) => ({
    default: module.ReelsView,
  })),
);
const MessagesView = lazy(() =>
  import("./components/views/MessagesView").then((module) => ({
    default: module.MessagesView,
  })),
);
const NotificationsView = lazy(() =>
  import("./components/views/NotificationsView").then((module) => ({
    default: module.NotificationsView,
  })),
);
const ProfileView = lazy(() =>
  import("./components/views/ProfileView").then((module) => ({
    default: module.ProfileView,
  })),
);
const OtherProfileView = lazy(() =>
  import("./components/views/OtherProfileView").then((module) => ({
    default: module.OtherProfileView,
  })),
);
const SettingsView = lazy(() =>
  import("./components/views/SettingsView").then((module) => ({
    default: module.SettingsView,
  })),
);
const PostDetailView = lazy(() =>
  import("./components/views/PostDetailView").then((module) => ({
    default: module.PostDetailView,
  })),
);
const ArchivedPostsView = lazy(() =>
  import("./components/views/ArchivedPostsView").then((module) => ({
    default: module.ArchivedPostsView,
  })),
);

const SESSION_KEY = "titalks-session-v1";
const THEME_KEY = "titalks-theme-v1";
const routeMap: Record<string, string> = {
  Today: "/",
  People: "/people",
  Pulse: "/pulse",
  Reels: "/reels",
  Inbox: "/inbox",
  Activity: "/activity",
  Profile: "/profile",
  Settings: "/settings",
  More: "/settings",
};

function loadSession(): UserProfile | null {
  try {
    const stored = window.localStorage.getItem(SESSION_KEY);
    if (!stored) return null;
    const profile = JSON.parse(stored) as UserProfile;
    if (profile.id === "user-riya" || profile.username === "riyasharma") {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(demoUser));
      return demoUser;
    }
    return profile;
  } catch {
    return null;
  }
}

function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState<UserProfile | null>(loadSession);
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    window.localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light",
  );
  const [feedPosts, setFeedPosts] = useState<Post[]>([]);
  const [archivedPosts, setArchivedPosts] = useState<Post[]>([]);
  const [storyItems, setStoryItems] = useState<Story[]>([]);
  const [reelItems, setReelItems] = useState<Reel[]>([]);
  const [highlightItems, setHighlightItems] = useState<Story[]>([]);
  const [liked, setLiked] = useState<Set<number>>(() => new Set());
  const [saved, setSaved] = useState<Set<number>>(() => new Set());
  const [archived, setArchived] = useState<Set<number>>(() => new Set());
  const [following, setFollowing] = useState<Set<string>>(() => new Set());
  const [directory, setDirectory] = useState<UserProfile[]>([]);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerKind, setComposerKind] = useState<ContentKind>("post");
  const [storyIndex, setStoryIndex] = useState<number | null>(null);
  const [storyManagerOpen, setStoryManagerOpen] = useState(false);
  const [socialList, setSocialList] = useState<
    "Followers" | "Following" | null
  >(null);
  const [toast, setToast] = useState("");
  const [rightRailOpen, setRightRailOpen] = useState(true);
  const toastTimer = useRef<number | undefined>(undefined);
  const todayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(new Date()),
    [],
  );

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  useEffect(() => {
    let active = true;
    loadBackendSession()
      .then((serverUser) => {
        if (!active) return;
        if (serverUser) {
          window.localStorage.setItem(SESSION_KEY, JSON.stringify(serverUser));
          setUser(serverUser);
        } else {
          window.localStorage.removeItem(SESSION_KEY);
          setUser(null);
        }
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!user) {
      setDirectory([]);
      setFollowing(new Set());
      return;
    }
    let active = true;
    Promise.all([loadBackendPeople(), loadBackendConnections()])
      .then(([people, connections]) => {
        if (!active) return;
        setDirectory(people);
        setFollowing(new Set(connections.map((handle) => `@${handle}`)));
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [user?.id]);
  useEffect(() => {
    if (!user) {
      setFeedPosts([]); setArchivedPosts([]); setStoryItems([]); setReelItems([]); setHighlightItems([]);
      setLiked(new Set()); setSaved(new Set()); setArchived(new Set());
      return;
    }
    let active = true;
    const refresh = async () => {
      const results = await Promise.allSettled([
        loadBackendPosts(), loadBackendSavedPosts(), loadBackendArchivedPosts(),
        loadBackendStories(), loadBackendReels(), loadBackendHighlights(),
      ]);
      if (!active) return;
      const [postsResult, savedResult, archivedResult, storiesResult, reelsResult, highlightsResult] = results;
      if (postsResult.status === "fulfilled") {
        setFeedPosts(postsResult.value);
        setLiked(new Set(postsResult.value.filter((post) => post.liked).map((post) => post.id)));
      }
      if (savedResult.status === "fulfilled") setSaved(new Set(savedResult.value.map((post) => post.id)));
      if (archivedResult.status === "fulfilled") {
        setArchived(new Set(archivedResult.value.map((post) => post.id)));
        setArchivedPosts(archivedResult.value);
      }
      if (storiesResult.status === "fulfilled") setStoryItems(storiesResult.value);
      if (reelsResult.status === "fulfilled") setReelItems(reelsResult.value.reels);
      if (highlightsResult.status === "fulfilled") setHighlightItems(highlightsResult.value);
    };
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 6000);
    return () => { active = false; window.clearInterval(timer); };
  }, [user?.id]);
  useEffect(() => {
    if (!user) return;
    let active = true;
    const refresh = () => {
      void Promise.all([loadBackendSession(), loadBackendPeople()]).then(([latestUser, people]) => {
        if (!active) return;
        if (latestUser) {
          setUser(latestUser);
          window.localStorage.setItem(SESSION_KEY, JSON.stringify(latestUser));
        }
        setDirectory(people);
      }).catch(() => undefined);
    };
    const timer = window.setInterval(refresh, 4000);
    return () => { active = false; window.clearInterval(timer); };
  }, [user?.id]);
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [location.pathname]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#050505" : "#f7f7f5");
    window.localStorage.setItem(THEME_KEY, theme);
  }, [theme]);
  const flash = useCallback((message: string) => {
    window.clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = window.setTimeout(() => setToast(""), 2200);
  }, []);
  const toggleSetItem = <T,>(
    setter: Dispatch<SetStateAction<Set<T>>>,
    item: T,
  ) =>
    setter((current) => {
      const next = new Set(current);
      next.has(item) ? next.delete(item) : next.add(item);
      return next;
    });
  const activeNav = location.pathname.startsWith("/profile")
    ? "Profile"
    : location.pathname.startsWith("/settings") ||
        location.pathname.startsWith("/archive")
      ? "Settings"
      : (Object.entries(routeMap).find(
          ([, path]) => path !== "/" && location.pathname.startsWith(path),
        )?.[0] ?? "Today");
  const go = (label: string) => {
    navigate(routeMap[label] ?? "/");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const openComposer = (kind: ContentKind) => {
    setComposerKind(kind);
    setComposerOpen(true);
  };

  const authenticate = async (profile: UserProfile, credentials: AuthCredentials) => {
    const serverProfile = await authenticateWithApi(profile, credentials);
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(serverProfile));
    setUser(serverProfile);
    navigate("/");
  };
  const updateUser = async (profile: UserProfile) => {
    try {
      const updated = await updateBackendProfile(profile);
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
      setUser(updated);
      setDirectory((current) => current.map((person) => person.id === updated.id ? updated : person));
      setFeedPosts((current) => current.map((post) => post.handle === profile.username || post.handle === user?.username
        ? { ...post, author: updated.name, handle: updated.username, avatar: updated.avatar }
        : post));
      setReelItems((current) => current.map((reel) => reel.creator === profile.username || reel.creator === user?.username
        ? { ...reel, avatar: updated.avatar, creator: updated.username }
        : reel));
      flash("Profile updated for everyone");
      return updated;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Profile could not be saved.";
      flash(message);
      throw cause;
    }
  };
  const logout = () => {
    void fetch(apiUrl("/auth/logout"), { method: "POST", credentials: "include" }).catch(() => undefined);
    window.localStorage.removeItem(SESSION_KEY);
    setUser(null);
    navigate("/");
  };
  const updatePost = async (id: number, caption: string) => {
    try {
      const updated = await updateBackendPost(id, caption);
      setFeedPosts((current) => current.map((post) => post.id === id ? updated : post));
      flash("Post updated");
    } catch (cause) { flash(cause instanceof Error ? cause.message : "Could not update post"); }
  };
  const deletePost = async (id: number) => {
    try {
      await deleteBackendPost(id);
      setFeedPosts((current) => current.filter((post) => post.id !== id));
      setArchived((current) => { const next = new Set(current); next.delete(id); return next; });
      setArchivedPosts((current) => current.filter((post) => post.id !== id));
      flash("Post deleted");
    } catch (cause) { flash(cause instanceof Error ? cause.message : "Could not delete post"); }
  };
  const archivePost = async (id: number) => {
    const wasArchived = archived.has(id);
    try {
      await togglePostArchive(id, wasArchived);
      setArchived((current) => { const next = new Set(current); wasArchived ? next.delete(id) : next.add(id); return next; });
      if (!wasArchived) {
        const post = feedPosts.find((item) => item.id === id);
        if (post) setArchivedPosts((current) => [post, ...current]);
        setFeedPosts((current) => current.filter((post) => post.id !== id));
      } else {
        setArchivedPosts((current) => current.filter((post) => post.id !== id));
        setFeedPosts(await loadBackendPosts());
      }
      flash(wasArchived ? "Update restored" : "Update archived");
    } catch (cause) { flash(cause instanceof Error ? cause.message : "Archive could not be updated"); }
  };
  const updateReel = async (id: number, caption: string) => {
    try {
      const updated = await updateBackendReel(id, caption);
      setReelItems((current) => current.map((reel) => reel.id === id ? updated : reel));
      flash("Reel updated");
    } catch (cause) { flash(cause instanceof Error ? cause.message : "Reel could not be updated"); }
  };
  const deleteReel = async (id: number) => {
    try {
      await deleteBackendReel(id);
      setReelItems((current) => current.filter((reel) => reel.id !== id));
      flash("Reel deleted");
    } catch (cause) { flash(cause instanceof Error ? cause.message : "Reel could not be deleted"); }
  };
  const likePost = async (id: number) => {
    try {
      const result = await togglePostLike(id, liked.has(id));
      setLiked((current) => { const next = new Set(current); result.liked ? next.add(id) : next.delete(id); return next; });
      setFeedPosts((current) => current.map((post) => post.id === id ? { ...post, likes: result.likes, liked: result.liked } : post));
    } catch (cause) { flash(cause instanceof Error ? cause.message : "Like could not be updated"); }
  };
  const savePost = async (id: number) => {
    const wasSaved = saved.has(id);
    try {
      await togglePostBookmark(id, wasSaved);
      setSaved((current) => { const next = new Set(current); wasSaved ? next.delete(id) : next.add(id); return next; });
      flash(wasSaved ? "Removed from saved" : "Saved to your collection");
    } catch (cause) { flash(cause instanceof Error ? cause.message : "Bookmark could not be updated"); }
  };
  const toggleReelLike = async (id: number) => {
    const current = reelItems.find((reel) => reel.id === id);
    if (!current) return;
    try {
      const result = await toggleBackendReelLike(id, Boolean(current.liked));
      setReelItems((items) => items.map((reel) => reel.id === id ? { ...reel, liked: result.liked, likes: String(result.likes) } : reel));
    } catch (cause) { flash(cause instanceof Error ? cause.message : "Reel like could not be updated"); }
  };
  const toggleReelBookmark = async (id: number) => {
    const current = reelItems.find((reel) => reel.id === id);
    if (!current) return;
    try {
      const result = await toggleBackendReelBookmark(id, Boolean(current.saved));
      setReelItems((items) => items.map((reel) => reel.id === id ? { ...reel, saved: result.active } : reel));
    } catch (cause) { flash(cause instanceof Error ? cause.message : "Reel bookmark could not be updated"); }
  };
  const toggleFollow = async (handle: string) => {
    const username = handle.replace(/^@/, "");
    try {
      const result = await toggleBackendConnection(username);
      setFollowing((current) => {
        const next = new Set(current);
        result.connected ? next.add(`@${result.target.username}`) : next.delete(`@${result.target.username}`);
        return next;
      });
      setUser(result.user);
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(result.user));
      setDirectory((current) => current.map((person) => person.id === result.target.id ? result.target : person));
      return result;
    } catch (cause) {
      flash(cause instanceof Error ? cause.message : "Connection could not be updated.");
      return null;
    }
  };

  const createContent = async (input: NewContentInput) => {
    if (!user) return;
    if (input.kind === "post") {
      try {
        const post = await createBackendPost(input);
        setFeedPosts((current) => [post, ...current]);
        setComposerOpen(false); navigate("/"); flash("Post saved"); return;
      } catch (cause) { flash(cause instanceof Error ? cause.message : "Post could not be published"); return; }
    }
    try {
      if (input.kind === "story") {
        const story = await createBackendStory({ image: input.image, mediaType: input.mediaType });
        setStoryItems((current) => [story, ...current]);
      } else {
        if (input.mediaType !== "video") throw new Error("Reels must be uploaded as a video.");
        const reel = await createBackendReel({ video: input.image, caption: input.caption });
        setReelItems((current) => [reel, ...current]);
      }
      setComposerOpen(false); navigate(input.kind === "reel" ? "/reels" : "/");
      flash(`${input.kind[0].toUpperCase()}${input.kind.slice(1)} published`);
    } catch (cause) { flash(cause instanceof Error ? cause.message : `${input.kind} could not be published`); }
  };

  const shareLink = async (id?: number) => {
    try {
      await navigator.clipboard.writeText(
        id ? `${window.location.origin}/post/${id}` : window.location.href,
      );
      flash("Link copied to clipboard");
    } catch {
      flash("Ready to share");
    }
  };
  const closeStory = useCallback(() => setStoryIndex(null), []);
  const nextStory = useCallback(
    () =>
      setStoryIndex((current) =>
        current !== null && current < storyItems.length - 1
          ? current + 1
          : null,
      ),
    [storyItems.length],
  );
  const previousStory = useCallback(() => setStoryIndex((current) => current !== null && current > 0 ? current - 1 : current), []);
  const markStoryViewed = useCallback((id: number) => {
    void viewBackendStory(id)
      .then((result) => setStoryItems((current) => current.map((story) => story.id === id ? { ...story, viewed: true, views: result.views } : story)))
      .catch((cause) => flash(cause instanceof Error ? cause.message : "Story view could not be saved."));
  }, [flash]);
  const userStories = storyItems;
  const highlights = highlightItems;
  const visiblePosts = feedPosts.filter((post) => !archived.has(post.id));

  if (!user)
    return (
      <Routes>
        <Route
          path="/reset-password"
          element={
            <PasswordResetScreen
              theme={theme}
              onToggleTheme={() =>
                setTheme((current) => (current === "light" ? "dark" : "light"))
              }
            />
          }
        />
        <Route
          path="*"
          element={
            <AuthScreen
              theme={theme}
              onToggleTheme={() =>
                setTheme((current) => (current === "light" ? "dark" : "light"))
              }
              onAuthenticated={authenticate}
            />
          }
        />
      </Routes>
    );
  if (location.pathname === "/reset-password")
    return (
      <PasswordResetScreen
        theme={theme}
        onToggleTheme={() =>
          setTheme((current) => (current === "light" ? "dark" : "light"))
        }
      />
    );

  const home = (
    <div className={`mx-auto grid min-h-screen w-full max-w-[1380px] transition-[grid-template-columns,gap] duration-200 ease-in-out motion-reduce:transition-none xl:px-12 ${rightRailOpen?"xl:grid-cols-[minmax(0,1fr)_342px] xl:gap-10":"xl:grid-cols-[minmax(0,1fr)_48px] xl:gap-4"}`}>
      <main className="min-w-0 pb-24 pt-16 lg:px-10 lg:pt-12 xl:px-0">
        <FeedHeader
          theme={theme}
          onToggleTheme={() =>
            setTheme((current) => (current === "light" ? "dark" : "light"))
          }
          onPreview={go}
        />
        <section className="px-4 pb-9 pt-8 sm:px-0 lg:pt-0">
          <p className="mb-3 text-[10px] font-bold uppercase tracking-[.18em] text-neutral-500">
            {todayLabel}
          </p>
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <h1 className="font-serif text-[42px] font-normal leading-none tracking-[-.045em] text-[#171719] dark:text-[#f5f5f5] sm:text-[58px]">
                Good afternoon, {user.name.split(" ")[0]}.
              </h1>
              <p className="mt-4 text-sm text-neutral-500">
                Your campus feels unusually alive today.
              </p>
            </div>
            <LiveWeather />
          </div>
        </section>
        <Stories stories={userStories} onSelect={setStoryIndex} onCreate={() => openComposer("story")} />
        <div className="px-4 pt-10 sm:px-0">
          <div className="mb-1 flex items-end justify-between">
            <div>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[.18em] text-neutral-500">Worth showing up for</p>
              <h2 className="font-serif text-2xl font-normal tracking-[-.025em]">Around campus today</h2>
            </div>
            <span className="hidden text-[10px] text-neutral-500 sm:block">Selected for your interests</span>
          </div>
          {visiblePosts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUsername={user.username}
              archived={archived.has(post.id)}
              connected={following.has(`@${post.handle}`)}
              isLiked={liked.has(post.id)}
              isSaved={saved.has(post.id)}
              onLike={() => likePost(post.id)}
              onSave={() => savePost(post.id)}
              onShare={() => void shareLink(post.id)}
              onOpen={() => navigate(`/update/${post.id}`)}
              onOpenProfile={() =>
                navigate(
                  post.handle === user.username
                    ? "/profile"
                    : `/profile/${post.handle}`,
                )
              }
              onEdit={(caption) => updatePost(post.id, caption)}
              onArchive={() => { void archivePost(post.id); }}
              onDelete={() => deletePost(post.id)}
              onUnfollow={() => toggleFollow(`@${post.handle}`)}
            />
          ))}
        </div>
      </main>
      <RightRail
        user={user}
        expanded={rightRailOpen}
        onToggle={() => setRightRailOpen((current) => !current)}
        onPreview={(label) => flash(`${label} preview opened`)}
      />
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-[#f7f7f5] font-sans text-[#171719] selection:bg-[#ed111c] selection:text-white dark:bg-[#050505] dark:text-[#f5f5f5] lg:pl-[76px]">
      <ScrollProgress />
      <Sidebar
        activeNav={activeNav}
        user={user}
        theme={theme}
        onToggleTheme={() =>
          setTheme((current) => (current === "light" ? "dark" : "light"))
        }
        onNavigate={go}
        onCreate={() => openComposer("post")}
      />
      <Suspense fallback={<StatePanel type="loading" title="Loading page..." />}>
        <MotionReveal key={location.pathname} className="min-h-[100dvh]" distance={6} scale={1}>
        <Routes location={location}>
          <Route path="/" element={home} />
          <Route
            path="/people"
            element={
              <SearchView people={directory} following={following} onFollow={toggleFollow} />
            }
          />
          <Route path="/pulse" element={<ExploreView />} />
          <Route
            path="/reels"
            element={
              <ReelsView
                username={user.username}
                reels={reelItems}
                following={following}
                onFollow={(username) => { void toggleFollow(`@${username}`); }}
                onLike={toggleReelLike}
                onSave={toggleReelBookmark}
                onCommentCreated={(id) => setReelItems((items) => items.map((reel) => reel.id === id ? { ...reel, comments: String(Number(reel.comments) + 1) } : reel))}
                onShare={() => void shareLink()}
                onEdit={updateReel}
                onDelete={deleteReel}
              />
            }
          />
          <Route path="/spaces" element={<Navigate to="/reels" replace />} />
          <Route
            path="/inbox"
            element={
              <MessagesView username={user.username} onPreview={flash} />
            }
          />
          <Route path="/activity" element={<NotificationsView onFollow={toggleFollow} following={following} />} />
          <Route
            path="/profile"
            element={
              <ProfileView
                user={user}
                posts={visiblePosts}
                savedIds={saved}
                highlights={highlights}
                onSettings={() => navigate("/settings")}
                onOpenPost={(postId) => navigate(`/update/${postId}`)}
                onFollowers={() => setSocialList("Followers")}
                onFollowing={() => setSocialList("Following")}
                onManageStories={() => setStoryManagerOpen(true)}
              />
            }
          />
          <Route
            path="/profile/:username"
            element={
              <OtherProfileView
                currentUser={user}
                posts={feedPosts}
                following={following}
                onFollow={toggleFollow}
              />
            }
          />
          <Route
            path="/update/:postId"
            element={
              <PostDetailView
                user={user}
                posts={feedPosts}
                liked={liked}
                saved={saved}
                archived={archived}
                onLike={likePost}
                onSave={savePost}
                onUpdate={updatePost}
                onDelete={deletePost}
                onArchive={archivePost}
                onCommentChange={(id, delta) => setFeedPosts((current) => current.map((post) => post.id === id ? { ...post, comments: Math.max(0, post.comments + delta) } : post))}
              />
            }
          />
          <Route
            path="/archive"
            element={
              <ArchivedPostsView
                posts={archivedPosts}
                onRestore={archivePost}
                onDelete={deletePost}
              />
            }
          />
          <Route
            path="/settings"
            element={
              <SettingsView
                user={user}
                theme={theme}
                onToggleTheme={() =>
                  setTheme((current) =>
                    current === "light" ? "dark" : "light",
                  )
                }
                onUpdate={updateUser}
                onLogout={logout}
                onDeleteAccount={logout}
              />
            }
          />
          <Route
            path="*"
            element={
              <StatePanel
                type="error"
                title="Page not found"
                message="This page does not exist in titalks."
                actionLabel="Return home"
                onAction={() => navigate("/")}
              />
            }
          />
        </Routes>
        </MotionReveal>
      </Suspense>
      <Footer />
      <MobileNavigation
        activeNav={activeNav}
        user={user}
        onCreate={() => openComposer("post")}
        onNavigate={go}
      />
      {composerOpen ? (
        <ComposerModal
          initialKind={composerKind}
          onClose={() => setComposerOpen(false)}
          onShare={createContent}
        />
      ) : null}
      {storyIndex !== null ? (
        <StoryViewer
          story={userStories[storyIndex]}
          index={storyIndex}
          total={userStories.length}
          onClose={closeStory}
          onNext={nextStory}
          onPrevious={previousStory}
          onView={markStoryViewed}
        />
      ) : null}
      {storyManagerOpen ? (
        <StoryManagerModal
          stories={storyItems}
          onCreate={() => {
            setStoryManagerOpen(false);
            openComposer("story");
          }}
          onDelete={(index) => {
            const story = storyItems[index];
            if (!story?.id) return;
            void deleteBackendStory(story.id).then(() => {
              setStoryItems((current) => current.filter((item) => item.id !== story.id));
              setHighlightItems((current) => current.filter((item) => item.id !== story.id));
            }).catch((cause) => flash(cause instanceof Error ? cause.message : "Story could not be deleted."));
          }}
          onEdit={(index, image) => {
            const story = storyItems[index];
            if (!story?.id) return;
            void updateBackendStory(story.id, image).then((updated) => setStoryItems((current) => current.map((item) => item.id === story.id ? updated : item))).catch((cause) => flash(cause instanceof Error ? cause.message : "Story could not be updated."));
          }}
          onToggleHighlight={(index) => {
            const story = storyItems[index];
            if (!story?.id) return;
            const highlighted = Boolean(story.highlighted);
            void toggleBackendStoryHighlight(story.id, highlighted).then(async () => {
              setStoryItems((current) => current.map((item) => item.id === story.id ? { ...item, highlighted: !highlighted } : item));
              setHighlightItems(await loadBackendHighlights());
            }).catch((cause) => flash(cause instanceof Error ? cause.message : "Story highlight could not be updated."));
          }}
          onClose={() => setStoryManagerOpen(false)}
        />
      ) : null}
      {socialList ? (
        <SocialListModal
          user={user}
          title={socialList}
          following={following}
          onToggleFollow={toggleFollow}
          onClose={() => setSocialList(null)}
          onOpenProfile={(username) => {
            setSocialList(null);
            navigate(`/profile/${username}`);
          }}
        />
      ) : null}
      <div
        className={`fixed bottom-16 left-1/2 z-[60] -translate-x-1/2 rounded-md bg-neutral-800 px-[18px] py-3 text-[13px] text-white shadow-md transition duration-200 ease-out motion-reduce:transition-none lg:bottom-6 ${toast ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"}`}
        role="status"
        aria-live="polite"
      >
        {toast}
      </div>
    </div>
  );
}

export default App;
