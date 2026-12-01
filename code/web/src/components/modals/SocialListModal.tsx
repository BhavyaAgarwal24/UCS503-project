import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import type { UserProfile } from "../../types/social";
import { loadBackendConnectionPeople } from "../../api";
import { Avatar } from "../ui/Avatar";
import { MotionBackdrop, MotionReveal } from "../ui/Motion";

type SocialListModalProps = {
  user: UserProfile;
  title: "Followers" | "Following";
  following: Set<string>;
  onToggleFollow: (handle: string) => void;
  onClose: () => void;
  onOpenProfile: (username: string) => void;
};

export function SocialListModal({
  user,
  title,
  following,
  onToggleFollow,
  onClose,
  onOpenProfile,
}: SocialListModalProps) {
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<UserProfile[]>([]);
  useEffect(() => {
    let active = true;
    loadBackendConnectionPeople(user.username, title === "Followers" ? "followers" : "following")
      .then((accounts) => { if (active) setPeople(accounts); })
      .catch(() => { if (active) setPeople([]); });
    return () => { active = false; };
  }, [title, user.username]);
  const list = people.filter((person) =>
    `${person.name} ${person.username}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <MotionBackdrop
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
      onMouseDown={onClose}
    >
      <MotionReveal
        className="w-full max-w-md overflow-hidden rounded-sm bg-white dark:bg-neutral-950"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="relative flex h-12 items-center justify-center border-b border-black/10 dark:border-white/10">
          <strong>{title === "Followers" ? "Connections" : "People you know"}</strong>
          <button
            className="absolute right-2 grid size-9 place-items-center"
            onClick={onClose}
          >
            <X />
          </button>
        </header>
        <label className="m-3 flex h-10 items-center gap-2 rounded-sm bg-neutral-100 dark:bg-neutral-800 px-3">
          <Search size={17} className="text-neutral-400" />
          <input
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search"
          />
        </label>
        <div className="max-h-[430px] overflow-y-auto px-2 pb-3">
          {list.map((person) => {
            const handle = `@${person.username}`;
            return (
              <div
                className="flex items-center gap-3 rounded-sm p-2 transition-colors duration-150 hover:bg-neutral-50 dark:hover:bg-neutral-800 motion-reduce:transition-none"
                key={person.id}
              >
                <button onClick={() => onOpenProfile(person.username)}>
                  <Avatar src={person.avatar} />
                </button>
                <button
                  className="min-w-0 flex-1 text-left"
                  onClick={() => onOpenProfile(person.username)}
                >
                  <strong className="block truncate text-sm">
                    {person.username}
                  </strong>
                  <span className="block truncate text-sm text-neutral-500 dark:text-neutral-400">
                    {person.name}
                  </span>
                </button>
                <button
                  className={`rounded-sm px-3 py-2 text-xs font-semibold transition duration-150 active:scale-[.96] motion-reduce:transform-none motion-reduce:transition-none ${following.has(handle) ? "bg-neutral-100 dark:bg-neutral-800" : "bg-[#ed111c] text-white"}`}
                  onClick={() => onToggleFollow(handle)}
                >
                  {following.has(handle) ? "Connected" : "Connect"}
                </button>
              </div>
            );
          })}
        </div>
      </MotionReveal>
    </MotionBackdrop>
  );
}
