import { ChangeEvent, FormEvent, useState } from "react";
import { Bell, Lock, LogOut, Shield, UserRound } from "lucide-react";
import type { UserProfile } from "../../types/social";
import { Avatar } from "../ui/Avatar";
import { PageHeader } from "../ui/PageHeader";
import { ThemeToggle } from "../ui/ThemeToggle";
import { MotionBackdrop, MotionReveal } from "../ui/Motion";

type SettingsViewProps = {
  user: UserProfile;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onUpdate: (user: UserProfile) => Promise<UserProfile>;
  onLogout: () => void;
  onPasswordReset: () => void;
  onDeleteAccount: () => void;
};

export function SettingsView({
  user,
  theme,
  onToggleTheme,
  onUpdate,
  onLogout,
  onPasswordReset,
  onDeleteAccount,
}: SettingsViewProps) {
  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState(user.avatar);
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio);
  const [privateAccount, setPrivateAccount] = useState(true);
  const [notifications, setNotifications] = useState(true);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setSaveError("");
    try {
      const updated = await onUpdate({
        ...user,
        name: name.trim(),
        username: username.trim().replace(/^@/, ""),
        bio: bio.trim(),
        avatar,
      });
      setName(updated.name);
      setUsername(updated.username);
      setBio(updated.bio);
      setAvatar(updated.avatar);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1800);
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "Profile changes could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const toggleClass = (enabled: boolean) =>
    `relative h-6 w-11 rounded-full transition duration-200 ease-in-out active:scale-95 ${enabled ? "bg-[#ed111c]" : "bg-neutral-300"} motion-reduce:transform-none motion-reduce:transition-none after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform after:duration-200 after:ease-in-out after:content-[''] motion-reduce:after:transition-none ${enabled ? "after:translate-x-5" : "after:translate-x-0"}`;
  const changePhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 4 * 1024 * 1024) {
      setSaveError("Choose an image smaller than 4 MB.");
      event.target.value = "";
      return;
    }
    setSaveError("");
    const reader = new FileReader();
    reader.onload = () => {
      const image = String(reader.result);
      if (image.length > 6_000_000) {
        setSaveError("Choose an image smaller than 4 MB.");
        return;
      }
      setAvatar(image);
    };
    reader.readAsDataURL(file);
  };

  return (
    <section className="mx-auto min-h-screen w-full max-w-4xl">
      <PageHeader title="Settings" eyebrow="Your titalks" />
      <div className="p-4 sm:p-7">
        <form
          className="rounded-md border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[.035] sm:p-7"
          onSubmit={submit}
        >
          <div className="flex items-center gap-4">
            <Avatar src={avatar} size="lg" />
            <div>
              <strong className="block">{user.username}</strong>
              <label className="mt-1 block cursor-pointer text-xs font-semibold text-[#ed111c]">
                Change profile photo
                <input
                  className="sr-only"
                  type="file"
                  accept="image/*"
                  onChange={changePhoto}
                />
              </label>
            </div>
          </div>
          <div className="mt-7 grid gap-5">
            <label className="grid gap-1.5 text-sm font-semibold">
              Name
              <input
                className="h-11 rounded-sm border border-neutral-300 bg-transparent px-3 font-normal outline-none focus:border-neutral-500 dark:border-white/15"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold">
              Username
              <input
                className="h-11 rounded-sm border border-neutral-300 bg-transparent px-3 font-normal outline-none focus:border-neutral-500 dark:border-white/15"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold">
              Bio
              <textarea
                className="min-h-24 rounded-sm border border-neutral-300 bg-transparent p-3 font-normal outline-none focus:border-neutral-500 dark:border-white/15"
                maxLength={150}
                value={bio}
                onChange={(event) => setBio(event.target.value)}
              />
              <small className="text-right font-normal text-neutral-400">
                {bio.length}/150
              </small>
            </label>
          </div>
          <button
            className="mt-6 rounded-sm bg-[#ed111c] px-5 py-2.5 text-sm font-semibold text-white transition duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[.97] disabled:cursor-wait disabled:opacity-60 motion-reduce:transform-none motion-reduce:transition-none"
            type="submit"
            disabled={saving}
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
          {saved ? (
            <span className="ml-3 text-sm font-medium text-green-600">
              Saved
            </span>
          ) : null}
          {saveError ? <p className="mt-3 text-sm text-red-600" role="alert">{saveError}</p> : null}
        </form>

        <div className="mt-5 overflow-hidden rounded-sm border border-black/10 dark:border-white/10">
          <div className="border-b border-black/10 dark:border-white/10 p-2">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
          <div className="flex items-center gap-3 border-b border-black/10 dark:border-white/10 p-4">
            <Shield size={20} />
            <div className="flex-1">
              <strong className="text-sm">Private account</strong>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Only approved students can follow you.
              </p>
            </div>
            <button
              className={toggleClass(privateAccount)}
              onClick={() => setPrivateAccount((current) => !current)}
              aria-label="Toggle private account"
            />
          </div>
          <div className="flex items-center gap-3 border-b border-black/10 dark:border-white/10 p-4">
            <Bell size={20} />
            <div className="flex-1">
              <strong className="text-sm">Push notifications</strong>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Invites, replies, connections and messages.
              </p>
            </div>
            <button
              className={toggleClass(notifications)}
              onClick={() => setNotifications((current) => !current)}
              aria-label="Toggle notifications"
            />
          </div>
          <div className="flex items-center gap-3 border-b border-black/10 dark:border-white/10 p-4">
            <Lock size={20} />
            <div className="flex-1">
              <strong className="text-sm">Account privacy</strong>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Verified Thapar members only
              </p>
            </div>
            <span className="text-xs font-medium text-green-600">
              Protected
            </span>
          </div>
          <div className="flex items-center gap-3 p-4">
            <UserRound size={20} />
            <div className="flex-1">
              <strong className="text-sm">Personal details</strong>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {user.email}
              </p>
            </div>
            <span className="text-xs text-neutral-400">Verified</span>
          </div>
        </div>
        <button
          className="mt-5 flex w-full items-center justify-between rounded-sm border border-black/10 p-4 text-left transition duration-150 hover:border-black/25 hover:bg-white active:scale-[.995] dark:border-white/10 dark:hover:border-white/25 dark:hover:bg-white/5 motion-reduce:transform-none motion-reduce:transition-none"
          onClick={onPasswordReset}
        >
          <span>
            <b className="block text-sm">Change password</b>
            <small className="text-neutral-500 dark:text-neutral-400">
              Send a reset link to your TIET email
            </small>
          </span>
          <Lock size={19} />
        </button>
        <button
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-sm border border-red-200 p-4 text-sm font-semibold text-red-500 hover:bg-red-50"
          onClick={onLogout}
        >
          <LogOut size={19} />
          Log out of titalks
        </button>
        <button
          className="mt-3 w-full py-3 text-xs font-semibold text-red-500"
          onClick={() => setConfirmDelete(true)}
        >
          Deactivate or delete account
        </button>
      </div>
      {confirmDelete ? (
        <MotionBackdrop className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
          <MotionReveal className="w-full max-w-sm rounded-sm bg-white p-6 text-center shadow-[0_30px_100px_rgba(0,0,0,.3)] dark:bg-neutral-950" role="dialog" aria-modal="true">
            <h2 className="text-lg font-semibold">Delete account?</h2>
            <p className="mt-2 text-sm leading-5 text-neutral-500 dark:text-neutral-400">
              This mock removes your local session and returns to sign in. A
              real backend will add a recovery period.
            </p>
            <div className="mt-6 grid gap-2">
              <button
                className="rounded-sm bg-red-500 py-3 text-sm font-semibold text-white"
                onClick={onDeleteAccount}
              >
                Delete account
              </button>
              <button
                className="rounded-sm bg-neutral-100 dark:bg-neutral-800 py-3 text-sm font-semibold"
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </button>
            </div>
          </MotionReveal>
        </MotionBackdrop>
      ) : null}
    </section>
  );
}
