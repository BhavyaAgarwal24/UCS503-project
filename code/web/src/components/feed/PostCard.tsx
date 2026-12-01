import { useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  Clock3,
  MapPin,
  MoreHorizontal,
  Users,
} from "lucide-react";
import type { Post } from "../../types/social";
import { ContentMenuModal } from "../modals/ContentMenuModal";
import { MotionBackdrop, MotionReveal, useInViewMotion } from "../ui/Motion";

type Props = {
  post: Post;
  isLiked: boolean;
  isSaved: boolean;
  onLike: () => void;
  onSave: () => void;
  onShare: () => void;
  currentUsername: string;
  archived: boolean;
  connected: boolean;
  onOpen: () => void;
  onOpenProfile: () => void;
  onEdit: (caption: string) => void;
  onArchive: () => void;
  onDelete: () => void;
  onUnfollow: () => void;
};

export function PostCard({
  post,
  isLiked,
  isSaved,
  onLike,
  onSave,
  onShare,
  currentUsername,
  archived,
  connected,
  onOpen,
  onOpenProfile,
  onEdit,
  onArchive,
  onDelete,
  onUnfollow,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [caption, setCaption] = useState(post.caption);
  const category = post.tags[0]?.replace("#", "") || "Campus";
  const isStudent = post.authorType === "student";
  const cardRef = useInViewMotion<HTMLElement>(10);

  return (
    <article ref={cardRef} className="group grid overflow-hidden border-b border-[#171719]/10 py-8 dark:border-white/10 sm:grid-cols-[minmax(210px,.8fr)_minmax(0,1.2fr)] sm:gap-8">
      <button
        className="relative min-h-56 overflow-hidden rounded-sm bg-neutral-200 transition duration-150 ease-out active:scale-[.99] sm:min-h-64 motion-reduce:transform-none motion-reduce:transition-none"
        onClick={onOpen}
      >
        <img
          className="absolute inset-0 size-full object-cover saturate-[.78] transition duration-500 ease-out group-hover:scale-[1.025] motion-reduce:transition-none"
          src={post.image}
          alt={`${post.place} campus update`}
          loading={post.id <= 2 ? "eager" : "lazy"}
        />
        <span className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[520%] motion-reduce:hidden" />
        <span
          className={`absolute left-4 top-4 px-3 py-2 text-[9px] font-bold tracking-[.12em] backdrop-blur-md ${isStudent ? "bg-[#ed111c] text-white" : "bg-[#f5f5ef]/90 text-[#171719]"}`}
        >
          {isStudent
            ? "STUDENT UPDATE"
            : post.featured
              ? "HAPPENING TODAY"
              : "SOCIETY UPDATE"}
        </span>
      </button>

      <div className="flex min-w-0 flex-col py-5 sm:py-3">
        <div className="flex items-start justify-between gap-4">
          <button className="text-left" onClick={onOpenProfile}>
            <p className="mb-2 text-[9px] font-bold uppercase tracking-[.16em] text-[#b4742f]">
              {isStudent ? "Student" : category} · {post.time}
            </p>
            <span className="flex items-center gap-3">
              {isStudent ? (
                <img
                  className="size-9 rounded-full object-cover"
                  src={post.avatar}
                  alt=""
                />
              ) : null}
              <span>
                <h2 className="font-serif text-[28px] font-normal leading-[1.05] tracking-[-.025em] sm:text-[34px]">
                  {post.author}
                </h2>
                {post.context ? (
                  <small className="mt-1 block text-[10px] text-neutral-500">
                    {post.context}
                  </small>
                ) : null}
              </span>
            </span>
          </button>
          <button
            className="grid size-9 shrink-0 place-items-center rounded-full transition duration-150 hover:bg-black/5 active:scale-90 dark:hover:bg-white/5 motion-reduce:transform-none motion-reduce:transition-none"
            onClick={() => setMenuOpen(true)}
            aria-label="More options"
          >
            <MoreHorizontal size={18} />
          </button>
        </div>

        <p className="mt-4 line-clamp-3 text-[12px] leading-6 text-neutral-500">
          {caption}
        </p>
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[9px] text-neutral-500">
          <span className="flex items-center gap-1.5">
            <MapPin size={13} /> {post.place}
          </span>
          <span className="flex items-center gap-1.5">
            <Users size={13} /> {post.likes.toLocaleString()} interested
          </span>
          <span className="flex items-center gap-1.5">
            <Clock3 size={13} /> {post.comments} conversations
          </span>
        </div>
        <div className="mt-auto flex items-center gap-2 pt-6">
          <button
            className={`flex h-10 items-center gap-2 rounded-md px-4 text-[11px] font-semibold transition duration-150 active:scale-[.96] motion-reduce:transform-none motion-reduce:transition-none ${isLiked ? "bg-[#ed111c] text-white shadow-[0_8px_24px_rgba(237,17,28,.18)]" : "bg-[#171719] text-white dark:bg-white dark:text-[#171719]"}`}
            onClick={onLike}
          >
            <MotionReveal key={isLiked ? "liked" : "idle"} className="grid place-items-center" distance={0} scale={0.72}>
              {isLiked ? <Check size={15} /> : <Users size={15} />}
            </MotionReveal>
            {isLiked ? "Interested" : "I’m interested"}
          </button>
          <button
            className={`grid size-10 place-items-center rounded-md border border-black/10 transition duration-150 active:scale-90 dark:border-white/10 motion-reduce:transform-none motion-reduce:transition-none ${isSaved ? "border-[#ed111c]/30 bg-[#ed111c]/5 text-[#ed111c]" : "text-neutral-500 hover:border-black/25 dark:hover:border-white/25"}`}
            onClick={onSave}
            aria-label="Save"
          >
            <Bookmark size={17} fill={isSaved ? "currentColor" : "none"} />
          </button>
          <button
            className="ml-auto flex items-center gap-1 text-[10px] text-neutral-500 transition duration-150 hover:text-[#ed111c] active:scale-[.96] motion-reduce:transform-none motion-reduce:transition-none"
            onClick={onShare}
          >
            Share <ArrowUpRight size={14} />
          </button>
        </div>
      </div>

      {editing ? (
        <MotionBackdrop className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm">
          <MotionReveal className="w-full max-w-md rounded-sm bg-white p-6 text-[#171719] shadow-[0_30px_100px_rgba(0,0,0,.3)] dark:bg-[#111113] dark:text-white" role="dialog" aria-modal="true">
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-neutral-500">
              Edit update
            </p>
            <textarea
              className="mt-4 min-h-36 w-full border-y border-black/10 bg-transparent py-4 font-serif text-xl outline-none dark:border-white/10"
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
            />
            <div className="mt-5 flex justify-end gap-2">
              <button className="rounded-md px-4 py-2 text-xs" onClick={() => setEditing(false)}>
                Cancel
              </button>
              <button
                className="rounded-md bg-[#171719] px-4 py-2 text-xs font-semibold text-white"
                onClick={() => {
                  onEdit(caption);
                  setEditing(false);
                }}
              >
                Save
              </button>
            </div>
          </MotionReveal>
        </MotionBackdrop>
      ) : null}
      {menuOpen ? (
        <ContentMenuModal
          own={post.handle === currentUsername}
          connected={connected}
          archived={archived}
          onEdit={() => setEditing(true)}
          onArchive={onArchive}
          onDelete={onDelete}
          onUnfollow={onUnfollow}
          onClose={() => setMenuOpen(false)}
        />
      ) : null}
    </article>
  );
}
