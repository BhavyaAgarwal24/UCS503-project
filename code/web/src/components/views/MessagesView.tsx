import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  Edit,
  Image as ImageIcon,
  Info,
  MessageCircle,
  Phone,
  Search,
  Send,
  Smile,
  Video,
  X,
} from "lucide-react";
import type { Conversation, UserProfile } from "../../types/social";
import {
  createBackendConversation,
  loadBackendConversations,
  loadBackendMessages,
  loadBackendPeople,
  sendBackendMessage,
} from "../../api";
import { Avatar } from "../ui/Avatar";
import { MotionBackdrop, MotionReveal } from "../ui/Motion";

function NewConversationModal({
  contacts,
  onCreate,
  onClose,
}: {
  contacts: UserProfile[];
  onCreate: (usernames: string[], name: string) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [groupName, setGroupName] = useState("");
  const [query, setQuery] = useState("");
  const filteredContacts = contacts.filter((person) =>
    `${person.name} ${person.username} ${person.branch}`.toLowerCase().includes(query.toLowerCase()),
  );
  const create = () => {
    const usernames = contacts.filter((person) => selected.has(person.id)).map((person) => person.username);
    if (usernames.length) onCreate(usernames, groupName.trim());
  };
  return (
    <MotionBackdrop
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
      onMouseDown={onClose}
    >
      <MotionReveal
        className="w-full max-w-md rounded-md bg-white p-6 shadow-lg dark:bg-[#111113]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between">
          <div><p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#ed111c]">Inbox</p><h2 className="mt-1 text-xl font-semibold">New conversation</h2></div>
          <button onClick={onClose}>
            <X />
          </button>
        </header>
        {selected.size > 1 ? (
          <input
            className="mt-4 h-10 w-full rounded-sm border border-neutral-300 bg-transparent px-3 text-sm outline-none dark:border-white/15"
            value={groupName}
            onChange={(event) => setGroupName(event.target.value)}
            placeholder="Group name"
          />
        ) : null}
        <input
          className="mt-4 h-10 w-full rounded-sm border border-neutral-300 bg-transparent px-3 text-sm outline-none dark:border-white/15"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search registered accounts"
        />
        <div className="mt-4 max-h-80 overflow-y-auto">
          {filteredContacts.map((person) => (
            <label
              className="flex cursor-pointer items-center gap-3 rounded-sm p-2 transition-colors duration-150 hover:bg-neutral-50 dark:hover:bg-neutral-800 motion-reduce:transition-none"
              key={person.id}
            >
              <Avatar src={person.avatar} />
              <span className="min-w-0 flex-1">
                <b className="block truncate text-sm">{person.username}</b>
                <small className="text-neutral-500 dark:text-neutral-400">
                  {person.name}
                </small>
              </span>
              <input
                className="size-4 accent-[#ed111c]"
                type="checkbox"
                checked={selected.has(person.id)}
                onChange={() =>
                  setSelected((current) => {
                    const next = new Set(current);
                    next.has(person.id)
                      ? next.delete(person.id)
                      : next.add(person.id);
                    return next;
                  })
                }
              />
            </label>
          ))}
          {!filteredContacts.length ? <p className="p-4 text-center text-sm text-neutral-500">No other registered accounts yet.</p> : null}
        </div>
        <button
          className="mt-4 h-11 w-full rounded-sm bg-[#ed111c] text-sm font-semibold text-white transition duration-150 active:scale-[.98] disabled:opacity-40 motion-reduce:transform-none motion-reduce:transition-none"
          disabled={!selected.size}
          onClick={create}
        >
          {selected.size > 1 ? "Create group chat" : "Start chat"}
        </button>
      </MotionReveal>
    </MotionBackdrop>
  );
}

export function MessagesView({
  username,
  onPreview,
}: {
  username: string;
  onPreview: (label: string) => void;
}) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [contacts, setContacts] = useState<UserProfile[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const selected = conversations.find((item) => item.id === selectedId);
  const filtered = useMemo(
    () =>
      conversations.filter((item) =>
        `${item.name} ${item.username}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [conversations, query],
  );

  const refreshConversations = useCallback(async () => {
    const [latest, latestContacts] = await Promise.all([loadBackendConversations(), loadBackendPeople()]);
    setContacts(latestContacts);
    setConversations((current) => latest.map((conversation) => ({
      ...conversation,
      messages: current.find((item) => item.id === conversation.id)?.messages ?? [],
    })));
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([loadBackendPeople(), loadBackendConversations()])
      .then(([people, inbox]) => {
        if (!active) return;
        setContacts(people);
        setConversations(inbox);
        setError("");
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load your inbox.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [username]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void refreshConversations().catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [refreshConversations]);

  useEffect(() => {
    if (selectedId === null) return;
    let active = true;
    const refreshMessages = () => loadBackendMessages(selectedId)
      .then((messages) => {
        if (active) setConversations((current) => current.map((conversation) =>
          conversation.id === selectedId ? { ...conversation, messages } : conversation,
        ));
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load messages.");
      });
    void refreshMessages();
    const timer = window.setInterval(() => { void refreshMessages(); }, 1500);
    return () => { active = false; window.clearInterval(timer); };
  }, [selectedId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "end",
    });
  }, [selectedId, selected?.messages.length]);

  const appendMessage = async (text: string, image?: string) => {
    if (!selectedId) return;
    try {
      const savedMessage = await sendBackendMessage(selectedId, { text, image });
      setConversations((current) => current.map((conversation) => conversation.id === selectedId
        ? { ...conversation, lastMessage: image ? "Photo" : text, time: "Now", messages: [...conversation.messages, savedMessage] }
        : conversation,
      ));
      setError("");
      void refreshConversations();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Message could not be sent.");
    }
  };
  const sendMessage = (event: FormEvent) => {
    event.preventDefault();
    const text = message.trim();
    if (!text) return;
    appendMessage(text);
    setMessage("");
  };
  const sendImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => appendMessage("", String(reader.result));
    reader.readAsDataURL(file);
  };
  const createConversation = async (usernames: string[], name: string) => {
    try {
      const conversation = await createBackendConversation(usernames, name);
      setConversations((current) => [conversation, ...current.filter((item) => item.id !== conversation.id)]);
      setSelectedId(conversation.id);
      setNewOpen(false);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Conversation could not be created.");
    }
  };

  return (
    <section className="mx-auto h-[calc(100dvh-76px)] w-full max-w-6xl overflow-hidden bg-[#f7f7f5] dark:bg-[#050505] lg:h-[calc(100dvh-48px)] lg:translate-y-6 lg:rounded-md lg:border lg:border-black/10 lg:bg-white lg:shadow-md dark:lg:border-white/10 dark:lg:bg-[#0b0b0c]">
      <div className="grid h-full min-h-0 md:grid-cols-[350px_1fr]">
        <aside
          className={`${selectedId ? "hidden md:flex" : "flex"} min-h-0 flex-col border-r border-black/10 dark:border-white/10`}
        >
          <header className="flex h-[60px] items-center justify-between border-b border-black/10 dark:border-white/10 px-5">
            <div><p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#ed111c]">titalks</p><strong>Inbox</strong></div>
            <button className="grid size-9 place-items-center rounded-full transition duration-150 hover:bg-black/5 active:scale-90 dark:hover:bg-white/5 motion-reduce:transform-none motion-reduce:transition-none" onClick={() => setNewOpen(true)} aria-label="New message">
              <Edit size={22} />
            </button>
          </header>
          {error ? <p className="mx-3 rounded-sm bg-red-50 p-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-200">{error}</p> : null}
          {loading ? <p className="px-5 py-4 text-sm text-neutral-500">Loading your inbox…</p> : null}
          <div className="p-3">
            <label className="flex h-10 items-center gap-2 rounded-sm bg-neutral-100 dark:bg-neutral-800 px-3">
              <Search
                size={17}
                className="text-neutral-500 dark:text-neutral-400"
              />
              <input
                className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search messages"
              />
            </label>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {filtered.map((conversation) => (
              <button
                className={`flex w-full items-center gap-3 border-l-2 px-5 py-3 text-left transition-colors duration-150 hover:bg-neutral-50 dark:hover:bg-neutral-800 motion-reduce:transition-none ${selectedId === conversation.id ? "border-[#ed111c] bg-neutral-100 dark:bg-neutral-800" : "border-transparent"}`}
                onClick={() => setSelectedId(conversation.id)}
                key={conversation.id}
              >
                <span className="relative">
                  <Avatar src={conversation.avatar} size="lg" />
                  {conversation.unread ? (
                    <i className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-white bg-[#ed111c]" />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm font-medium">
                    {conversation.name}
                  </b>
                  <small className="block truncate text-neutral-500 dark:text-neutral-400">
                    {conversation.lastMessage} · {conversation.time}
                  </small>
                </span>
              </button>
            ))}
            {!loading && !filtered.length ? <p className="px-5 py-8 text-center text-sm text-neutral-500">No conversations yet. Start one with another registered account.</p> : null}
          </div>
        </aside>
        {selected ? (
          <div className="flex h-full min-h-0 flex-col">
            <header className="flex h-[60px] shrink-0 items-center gap-3 border-b border-black/10 dark:border-white/10 px-3 sm:px-5">
              <button className="md:hidden" onClick={() => setSelectedId(null)}>
                <ChevronLeft />
              </button>
              <Avatar src={selected.avatar} size="sm" />
              <div className="min-w-0 flex-1">
                <strong className="block truncate text-sm">
                  {selected.name}
                </strong>
                <span className="text-xs text-neutral-500 dark:text-neutral-400">
                  {selected.group ? "Group chat" : "Active now"}
                </span>
              </div>
              <button onClick={() => onPreview("Audio call")}>
                <Phone size={21} />
              </button>
              <button onClick={() => onPreview("Video call")}>
                <Video size={22} />
              </button>
              <button onClick={() => onPreview("Conversation info")}>
                <Info size={22} />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
              <div className="mb-8 flex flex-col items-center">
                <Avatar src={selected.avatar} size="lg" />
                <strong className="mt-2">{selected.name}</strong>
                <span className="text-sm text-neutral-500 dark:text-neutral-400">
                  @{selected.username}
                </span>
              </div>
              <div className="grid gap-2">
                {selected.messages.map((item) => (
                  <MotionReveal
                    className={`flex ${item.mine ? "justify-end" : "justify-start"}`}
                    key={item.id}
                    distance={5}
                    scale={0.995}
                  >
                    <div
                      className={`max-w-[72%] overflow-hidden rounded-md text-sm ${item.image ? "" : "px-4 py-2.5"} ${item.mine ? "bg-[#ed111c] text-white shadow-md shadow-red-600/10" : "bg-neutral-100 dark:bg-white/10"}`}
                    >
                      {item.image ? (
                        <img
                          className="max-h-64 max-w-full object-cover"
                          src={item.image}
                          alt="Shared attachment"
                        />
                      ) : (
                        item.text
                      )}
                      <span
                        className={`block px-3 pb-1 pt-1 text-[9px] ${item.mine ? "text-white/70" : "text-neutral-400"}`}
                      >
                        {item.time}
                      </span>
                    </div>
                  </MotionReveal>
                ))}
                <div ref={messagesEndRef} />
              </div>
            </div>
            <form
              className="m-4 flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-neutral-300 dark:border-white/15 px-3"
              onSubmit={sendMessage}
            >
              <Smile size={21} />
              <input
                className="min-w-0 flex-1 border-0 bg-transparent text-sm outline-none"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Message…"
              />
              <label className="cursor-pointer">
                <ImageIcon size={21} />
                <input
                  className="sr-only"
                  type="file"
                  accept="image/*"
                  onChange={sendImage}
                />
              </label>
              {message.trim() ? (
                <button
                  className="grid size-8 place-items-center rounded-full font-semibold text-[#ed111c] transition duration-150 hover:bg-[#ed111c]/10 active:scale-90 motion-reduce:transform-none motion-reduce:transition-none"
                  aria-label="Send"
                >
                  <Send size={20} />
                </button>
              ) : null}
            </form>
          </div>
        ) : (
          <div className="hidden place-items-center md:grid">
            <div className="text-center">
              <span className="mx-auto grid size-20 place-items-center rounded-full border-2 border-black dark:border-white">
                <MessageCircle size={38} />
              </span>
              <h2 className="mt-4 text-2xl font-semibold tracking-[-.03em]">Conversations with context</h2>
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                Talk privately with people and spaces across campus.
              </p>
              <button
                className="mt-5 rounded-sm bg-[#ed111c] px-4 py-2 text-sm font-semibold text-white transition duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[.97] motion-reduce:transform-none motion-reduce:transition-none"
                onClick={() => setNewOpen(true)}
              >
                Send message
              </button>
            </div>
          </div>
        )}
      </div>
      {newOpen ? (
        <NewConversationModal
          contacts={contacts}
          onCreate={createConversation}
          onClose={() => setNewOpen(false)}
        />
      ) : null}
    </section>
  );
}
