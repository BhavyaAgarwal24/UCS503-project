import { useCallback, useEffect, useState } from "react";
import { Bell, Check, Trash2 } from "lucide-react";
import { deleteBackendNotification, loadBackendNotifications, markAllBackendNotificationsRead, markBackendNotificationRead } from "../../api";
import type { BackendNotification, ConnectionResult } from "../../api";
import { Avatar } from "../ui/Avatar";
import { PageHeader } from "../ui/PageHeader";
import { StatePanel } from "../ui/StatePanel";
import { MotionReveal } from "../ui/Motion";

type Props = { onFollow: (handle: string) => Promise<ConnectionResult | null>; following: Set<string> };

export function NotificationsView({ onFollow, following }: Props) {
  const [items, setItems] = useState<BackendNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [connecting, setConnecting] = useState<Set<number>>(() => new Set());
  const [connected, setConnected] = useState<Set<string>>(() => new Set());
  const refresh = useCallback(async () => {
    try { setItems(await loadBackendNotifications()); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Activity could not be loaded."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 8000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const markRead = async (item: BackendNotification) => {
    if (item.read) return;
    try { await markBackendNotificationRead(item.id); setItems((all) => all.map((row) => row.id === item.id ? { ...row, read: true } : row)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not mark activity as read."); }
  };
  const markAllRead = async () => {
    try { await markAllBackendNotificationsRead(); setItems((all) => all.map((row) => ({ ...row, read: true }))); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update activity."); }
  };
  const remove = async (id: number) => {
    try { await deleteBackendNotification(id); setItems((all) => all.filter((row) => row.id !== id)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not remove activity."); }
  };
  const connect = async (item: BackendNotification) => {
    if (!item.username || connecting.has(item.id)) return;
    const handle = `@${item.username}`;
    if (following.has(handle) || connected.has(handle)) return;
    setConnecting((current) => new Set(current).add(item.id));
    setError("");
    try {
      const result = await onFollow(handle);
      if (result?.connected) setConnected((current) => new Set(current).add(`@${result.target.username}`));
      else setError("Could not connect to this person. Please try again.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not connect to this person.");
    } finally {
      setConnecting((current) => { const next = new Set(current); next.delete(item.id); return next; });
    }
  };

  return <section className="mx-auto min-h-screen w-full max-w-3xl">
    <PageHeader title="Activity" eyebrow="What changed" />
    <div className="px-4 py-7 sm:px-8">
      {items.some((item) => !item.read) && <div className="mb-4 flex justify-end"><button className="flex items-center gap-2 text-xs font-semibold text-neutral-500 hover:text-black dark:hover:text-white" onClick={() => void markAllRead()}><Check size={14}/>Mark all as read</button></div>}
      {error && <p role="alert" className="mb-4 rounded-sm bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p>}
      {loading ? <StatePanel type="loading" title="Loading activity..." /> : items.length ? <div className="grid gap-1">{items.map((item, index) => <MotionReveal className={`flex items-center gap-3 rounded-sm border px-3 py-4 transition duration-150 hover:bg-white dark:hover:bg-white/5 ${item.read ? "border-transparent" : "border-[#ed111c]/20 bg-[#ed111c]/[.035]"}`} key={item.id} delay={Math.min(index * 30, 150)} distance={5} scale={0.997}>
        <Avatar src={item.avatar} />
        <button className="min-w-0 flex-1 text-left text-sm" onClick={() => void markRead(item)}><b>{item.user}</b> {item.text} <span className="text-neutral-500 dark:text-neutral-400">{item.time}</span></button>
        {item.image && <img className="size-11 rounded object-cover" src={item.image} alt="Related campus update" />}
        {item.follow && item.username && <button className="rounded-sm bg-[#ed111c] px-4 py-2 text-xs font-semibold text-white disabled:cursor-default disabled:bg-neutral-400" disabled={connecting.has(item.id) || following.has(`@${item.username}`) || connected.has(`@${item.username}`)} onClick={() => void connect(item)}>{connecting.has(item.id) ? "Connecting…" : following.has(`@${item.username}`) || connected.has(`@${item.username}`) ? "Connected" : "Connect"}</button>}
        {!item.read && <i aria-label="Unread" className="size-2 shrink-0 rounded-full bg-[#ed111c]" />}
        <button aria-label="Delete notification" className="rounded p-2 text-neutral-400 hover:text-red-600" onClick={() => void remove(item.id)}><Trash2 size={15}/></button>
      </MotionReveal>)}</div> : <div className="py-14 text-center text-neutral-400"><Bell className="mx-auto" size={32}/><p className="mt-3 text-sm">You’re all caught up</p></div>}
    </div>
  </section>;
}
