import { useEffect, useState } from "react";
import { ArrowRight, MessageCircle, UserPlus } from "lucide-react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import type { Post, UserProfile } from "../../types/social";
import { loadBackendProfile } from "../../api";
import type { ConnectionResult } from "../../api";
import { PageHeader } from "../ui/PageHeader";
import { StatePanel } from "../ui/StatePanel";

type Props = {
  currentUser: UserProfile;
  posts: Post[];
  following: Set<string>;
  onFollow: (handle: string) => Promise<ConnectionResult | null>;
};

export function OtherProfileView({ currentUser, posts, following, onFollow }: Props) {
  const { username = "" } = useParams();
  const navigate = useNavigate();
  const [serverPerson, setServerPerson] = useState<UserProfile | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      loadBackendProfile(username)
        .then((profile) => {
          if (active) setServerPerson(profile);
        })
        .catch(() => undefined)
        .finally(() => {
          if (active) setLoaded(true);
        });
    };
    setLoaded(false);
    setServerPerson(null);
    refresh();
    const timer = window.setInterval(refresh, 4000);
    return () => { active = false; window.clearInterval(timer); };
  }, [username]);

  if (username.toLowerCase() === currentUser.username.toLowerCase()) {
    return <Navigate to="/profile" replace />;
  }

  const person = serverPerson;
  if (!person && !loaded) {
    return <StatePanel type="loading" title="Loading profile..." />;
  }
  if (!person) {
    return <StatePanel type="error" title="Person not found" message="This person is not in the campus directory." actionLabel="Explore people" onAction={() => navigate("/people")} />;
  }

  const handle = `@${person.username}`;
  const connected = following.has(handle);
  return (
    <section className="mx-auto min-h-screen w-full max-w-5xl">
      <PageHeader
        title={person.name}
        eyebrow="Campus profile"
      />
      <div className="px-4 py-8 sm:px-8">
        <div className="grid gap-8 rounded-md border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-white/[.035] sm:grid-cols-[150px_1fr] sm:p-9">
          <img className="size-32 rounded-md bg-neutral-100 object-cover dark:bg-neutral-800" src={person.avatar || "/avatar-blank.svg"} alt={person.name} />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#ed111c]">@{person.username}</p>
            <h1 className="mt-2 text-4xl font-semibold tracking-[-.045em]">{person.name}</h1>
            <p className="mt-3 text-sm text-neutral-500">{person.branch} · {person.year}</p>
            <p className="mt-5 max-w-xl text-sm leading-6">{person.bio}</p>
            <div className="mt-7 flex flex-wrap gap-2">
              <button className={`flex h-11 items-center gap-2 rounded-sm px-5 text-xs font-semibold ${connected ? "bg-black text-white dark:bg-white dark:text-black" : "bg-[#ed111c] text-white"}`} onClick={async () => { const result = await onFollow(handle); if (result) setServerPerson(result.target); }}>
                {connected ? <ArrowRight size={16} /> : <UserPlus size={16} />}{connected ? "Connected" : "Connect"}
              </button>
              <button className="flex h-11 items-center gap-2 rounded-sm border border-black/10 px-5 text-xs font-semibold dark:border-white/10" onClick={() => navigate("/inbox")}><MessageCircle size={16} />Message</button>
            </div>
          </div>
        </div>
        <div className="mt-10">
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#ed111c]">Recent work</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-[-.03em]">What they’ve contributed</h2>
          {posts.filter((post) => post.handle === person.username).length ? <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{posts.filter((post) => post.handle === person.username).map((post) => <img className="aspect-[4/3] size-full rounded-sm object-cover" key={post.id} src={post.image} alt={post.caption}/>)}</div> : <p className="mt-5 rounded-sm border border-dashed border-black/10 p-8 text-center text-sm text-neutral-500 dark:border-white/10">No posts yet.</p>}
        </div>
      </div>
    </section>
  );
}
