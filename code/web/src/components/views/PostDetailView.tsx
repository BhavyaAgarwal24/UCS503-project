import { FormEvent, useEffect, useState } from "react";
import { ArrowLeft, Bookmark, Check, MapPin, MoreHorizontal, Send, Users, X, Pencil, Trash2, Reply } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import type { Post, UserProfile } from "../../types/social";
import { createBackendComment, deleteBackendComment, loadBackendComments, updateBackendComment, type BackendComment } from "../../api";
import { ContentMenuModal } from "../modals/ContentMenuModal";
import { Avatar } from "../ui/Avatar";
import { StatePanel } from "../ui/StatePanel";

type Props = {
  user: UserProfile;
  posts: Post[];
  liked: Set<number>;
  saved: Set<number>;
  archived: Set<number>;
  onLike: (id: number) => void;
  onSave: (id: number) => void;
  onUpdate: (id: number, caption: string) => void;
  onDelete: (id: number) => void;
  onArchive: (id: number) => void;
  onCommentChange: (id: number, delta: number) => void;
};

export function PostDetailView({ user, posts, liked, saved, archived, onLike, onSave, onUpdate, onDelete, onArchive, onCommentChange }: Props) {
  const { postId } = useParams();
  const navigate = useNavigate();
  const post = posts.find((item) => item.id === Number(postId));
  const [comments, setComments] = useState<BackendComment[]>([]);
  const [commentText, setCommentText] = useState("");
  const [replyTo, setReplyTo] = useState<number | undefined>();
  const [editingComment, setEditingComment] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [error, setError] = useState("");
  const [menu, setMenu] = useState(false);
  const [editingPost, setEditingPost] = useState(false);
  const [caption, setCaption] = useState(post?.caption ?? "");

  useEffect(() => {
    if (!post) return;
    let active = true;
    loadBackendComments(post.id).then((items) => { if (active) setComments(items); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Comments could not be loaded."); });
    return () => { active = false; };
  }, [post?.id]);

  if (!post) return <StatePanel type="error" title="Update unavailable" message="This campus update may have been removed." actionLabel="Return home" onAction={() => navigate("/")} />;

  const submitComment = async (event: FormEvent) => {
    event.preventDefault();
    const text = commentText.trim();
    if (!text) return;
    try {
      const created = await createBackendComment(post.id, text, replyTo);
      setComments((current) => [...current, created]);
      onCommentChange(post.id, 1);
      setCommentText(""); setReplyTo(undefined); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Comment could not be sent."); }
  };
  const saveCommentEdit = async (id: number) => {
    try {
      const updated = await updateBackendComment(id, editText);
      setComments((current) => current.map((comment) => comment.id === id ? { ...comment, ...updated } : comment));
      setEditingComment(null); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Comment could not be updated."); }
  };
  const removeComment = async (id: number) => {
    try {
      await deleteBackendComment(id);
      const removed = new Set([id]);
      let changed = true;
      while (changed) {
        changed = false;
        comments.forEach((comment) => { if (comment.parentId && removed.has(comment.parentId) && !removed.has(comment.id)) { removed.add(comment.id); changed = true; } });
      }
      const amount = removed.size;
      setComments((current) => current.filter((comment) => !removed.has(comment.id)));
      onCommentChange(post.id, -amount); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Comment could not be deleted."); }
  };

  const own = post.handle === user.username;
  return (
    <section className="mx-auto min-h-screen w-full max-w-6xl">
      <header className="flex h-[76px] items-center gap-3 border-b border-black/10 px-4 dark:border-white/10">
        <button className="grid size-10 place-items-center rounded-full border border-black/10 dark:border-white/10" onClick={() => navigate(-1)} aria-label="Go back"><ArrowLeft size={18} /></button>
        <div><p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#ed111c]">Campus update</p><h1 className="font-semibold">Details</h1></div>
      </header>
      <article className="grid gap-0 p-4 sm:p-8 lg:grid-cols-[1.1fr_.9fr]">
        <div className="min-h-[420px] overflow-hidden rounded-t-2xl bg-black lg:rounded-l-2xl lg:rounded-tr-none"><img className="size-full object-cover" src={post.image} alt={post.caption} /></div>
        <div className="flex min-h-[520px] flex-col rounded-b-2xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-white/[.035] lg:rounded-r-2xl lg:rounded-bl-none">
          <div className="flex items-center gap-3"><Avatar src={post.avatar} /><button className="min-w-0 flex-1 text-left" onClick={() => navigate(`/profile/${post.handle}`)}><b className="block truncate">{post.author}</b><small className="text-neutral-500">@{post.handle}</small></button>{own ? <button className="grid size-9 place-items-center rounded-full border border-black/10 dark:border-white/10" onClick={() => setMenu(true)} aria-label="Post options"><MoreHorizontal size={17} /></button> : null}</div>
          <p className="mt-7 text-2xl font-semibold leading-tight tracking-[-.035em]">{post.caption}</p>
          <div className="mt-5 flex flex-wrap gap-4 text-[11px] text-neutral-500"><span className="flex items-center gap-2"><MapPin size={15} />{post.place}</span><span className="flex items-center gap-2"><Users size={15} />{post.likes.toLocaleString()} likes</span></div>
          <div className="mt-7 flex-1 border-t border-black/10 pt-5 dark:border-white/10">
            <div className="flex items-center justify-between"><p className="text-[9px] font-bold uppercase tracking-[.18em] text-neutral-500">Comments ({post.comments})</p>{error ? <small className="text-red-600" role="alert">{error}</small> : null}</div>
            <div className="mt-4 grid max-h-[340px] gap-4 overflow-y-auto">
              {comments.map((comment) => (
                <div className={`flex gap-3 ${comment.parentId ? "ml-8" : ""}`} key={comment.id}>
                  <Avatar src={comment.author.avatar} size="sm" />
                  <div className="min-w-0 flex-1 text-sm">
                    <div className="flex items-center gap-2"><b>{comment.author.username}</b><small className="text-neutral-500">{comment.time}</small></div>
                    {editingComment === comment.id ? <><textarea className="mt-2 w-full rounded-sm border border-black/10 bg-transparent p-2 dark:border-white/10" value={editText} onChange={(event) => setEditText(event.target.value)} maxLength={2000}/><button className="mt-1 text-xs font-semibold text-[#ed111c]" onClick={() => void saveCommentEdit(comment.id)}>Save edit</button></> : <p className="mt-1 leading-5">{comment.text}</p>}
                    <div className="mt-2 flex gap-3 text-[10px] text-neutral-500"><button className="flex items-center gap-1" onClick={() => { setReplyTo(comment.id); setCommentText(`@${comment.author.username} `); }}><Reply size={12}/>Reply</button>{comment.author.id === user.id ? <><button onClick={() => { setEditingComment(comment.id); setEditText(comment.text); }}><Pencil size={12}/></button><button className="text-red-500" onClick={() => void removeComment(comment.id)}><Trash2 size={12}/></button></> : null}</div>
                  </div>
                </div>
              ))}
              {!comments.length && !error ? <p className="py-8 text-center text-sm text-neutral-500">No comments yet. Start the conversation.</p> : null}
            </div>
          </div>
          <form className="mt-5 flex items-center gap-2 border-t border-black/10 pt-5 dark:border-white/10" onSubmit={submitComment}>
            {replyTo ? <button type="button" className="text-xs text-neutral-500" onClick={() => setReplyTo(undefined)} aria-label="Cancel reply"><X size={15}/></button> : null}
            <input className="h-11 min-w-0 flex-1 rounded-sm bg-black/[.04] px-4 text-sm outline-none focus:ring-2 focus:ring-[#ed111c]/30 dark:bg-white/[.06]" value={commentText} onChange={(event) => setCommentText(event.target.value)} placeholder={replyTo ? "Write a reply" : "Add a comment"} maxLength={2000}/>
            <button className="grid size-11 place-items-center rounded-sm bg-[#ed111c] text-white disabled:opacity-40" disabled={!commentText.trim()} aria-label="Send comment"><Send size={17}/></button>
          </form>
          <div className="mt-4 flex gap-2"><button className={`flex h-11 flex-1 items-center justify-center gap-2 rounded-sm text-xs font-semibold ${liked.has(post.id) ? "bg-black text-white dark:bg-white dark:text-black" : "bg-[#ed111c] text-white"}`} onClick={() => onLike(post.id)}>{liked.has(post.id) ? <Check size={15}/> : <Users size={15}/>} {liked.has(post.id) ? "Liked" : "Like"}</button><button className="grid size-11 place-items-center rounded-sm border border-black/10 dark:border-white/10" onClick={() => onSave(post.id)} aria-label={saved.has(post.id) ? "Remove bookmark" : "Bookmark post"}><Bookmark size={17} fill={saved.has(post.id) ? "currentColor" : "none"}/></button></div>
        </div>
      </article>
      {editingPost ? <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"><section className="w-full max-w-md rounded-md bg-white p-6 dark:bg-[#111113]"><h2 className="text-xl font-semibold">Edit update</h2><textarea className="mt-4 min-h-32 w-full border-y border-black/10 bg-transparent py-4 outline-none dark:border-white/10" value={caption} onChange={(event) => setCaption(event.target.value)}/><button className="mt-4 w-full rounded-sm bg-[#ed111c] py-3 text-sm font-semibold text-white" onClick={() => { void onUpdate(post.id, caption); setEditingPost(false); }}>Save update</button></section></div> : null}
      {menu ? <ContentMenuModal own archived={archived.has(post.id)} onEdit={() => setEditingPost(true)} onArchive={() => onArchive(post.id)} onDelete={() => { void onDelete(post.id); navigate("/"); }} onClose={() => setMenu(false)}/> : null}
    </section>
  );
}
