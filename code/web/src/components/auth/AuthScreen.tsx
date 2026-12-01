import { FormEvent, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  GraduationCap,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { demoUser } from "../../data/mockData";
import type { UserProfile } from "../../types/social";
import { apiUrl } from "../../api";
import { Brand } from "../ui/Brand";
import { ThemeToggle } from "../ui/ThemeToggle";
import { isTietEmail } from "../../utils/institutionalEmail";
import { MotionReveal, SpotlightSurface } from "../ui/Motion";
import { loadGoogleRegistration } from "../../api";

type AuthScreenProps = {
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onAuthenticated: (user: UserProfile, credentials: AuthCredentials) => void | Promise<void>;
};
type AuthStep = "signin" | "signup" | "onboarding";
type AuthCredentials =
  | { mode: "login"; email: string; password: string }
  | { mode: "register"; password: string }
  | { mode: "google-register"; password: string };

export function AuthScreen({
  theme,
  onToggleTheme,
  onAuthenticated,
}: AuthScreenProps) {
  const navigate = useNavigate();
  const [step, setStep] = useState<AuthStep>("signin");
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [branch, setBranch] = useState("Computer Science");
  const [year, setYear] = useState("First year");
  const [googleVerified, setGoogleVerified] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authError = params.get("authError");
    if (authError) {
      const errors: Record<string, string> = {
        google_not_configured: "Google sign-up needs OAuth client credentials in api/.env.",
        google_failed: "Google sign-up could not be completed. Please try again.",
        google_domain: "Use a verified Google account with an @thapar.edu email address.",
        account_exists: "An account already exists for that email. Sign in with your password.",
      };
      setError(errors[authError] ?? "Google sign-up could not be completed.");
      if (authError !== "account_exists") setStep("signup");
      window.history.replaceState({}, "", window.location.pathname);
      return;
    }
    if (params.get("google_registration") !== "complete") return;
    loadGoogleRegistration()
      .then((registration) => {
        setName(registration.name);
        setEmail(registration.email);
        setGoogleVerified(true);
        setUsername(registration.email.split("@")[0].replace(/[^a-zA-Z0-9._]/g, "").toLowerCase());
        setStep("signup");
        window.history.replaceState({}, "", window.location.pathname);
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : "Google verification expired. Please try again.");
      });
  }, []);

  const validateThaparEmail = () => {
    if (!isTietEmail(email)) {
      setError("Enter a valid Thapar ID ending exactly in @thapar.edu.");
      return false;
    }
    setError("");
    return true;
  };

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    if (!validateThaparEmail()) return;
    if (password.length < 6) {
      setError("Enter a password with at least 6 characters.");
      return;
    }
    try {
      await onAuthenticated(
        { ...demoUser, email: email.trim().toLowerCase() },
        { mode: "login", email: email.trim().toLowerCase(), password },
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign in failed. Please try again.");
    }
  };

  const startSignup = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("Enter your full name.");
      return;
    }
    if (!validateThaparEmail()) return;
    if (password.length < 6) {
      setError("Password must contain at least 6 characters.");
      return;
    }
    setUsername(
      email
        .split("@")[0]
        .replace(/[^a-zA-Z0-9._]/g, "")
        .toLowerCase(),
    );
    setStep("onboarding");
  };

  const finishSignup = async (event: FormEvent) => {
    event.preventDefault();
    if (username.trim().length < 3) {
      setError("Choose a username with at least 3 characters.");
      return;
    }
    const profile = {
      id: `user-${Date.now()}`,
      name: name.trim(),
      username: username.trim().replace(/^@/, "").toLowerCase(),
      email: email.trim().toLowerCase(),
      avatar: "/avatar-blank.svg",
      bio: `${branch} · ${year}`,
      branch,
      year,
      followers: 0,
      following: 0,
    };
    try {
      await onAuthenticated(profile, { mode: googleVerified ? "google-register" : "register", password });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Account creation failed. Please try again.");
    }
  };

  const startGoogleRegistration = () => {
    window.location.assign(apiUrl("/auth/google/register"));
  };

  const inputClass =
    "h-11 w-full rounded-md border border-neutral-300 dark:border-white/15 bg-neutral-50 dark:bg-neutral-900 px-3 text-sm outline-none transition focus:border-neutral-500 focus:bg-white motion-reduce:transition-none";
  const primaryButton =
    "flex h-12 w-full items-center justify-center gap-2 rounded-sm bg-[#ed111c] px-4 text-sm font-semibold text-white shadow-lg shadow-red-600/15 transition duration-150 ease-out hover:-translate-y-0.5 hover:bg-[#c70d16] active:scale-[.98] disabled:opacity-40 motion-reduce:transition-none";

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f7f7f5] px-5 py-8 font-sans text-[#171719] dark:bg-[#050505] dark:text-white sm:grid sm:place-items-center">
      <div className="absolute right-5 top-4">
        <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />
      </div>
      <div className="mx-auto grid w-full max-w-[1080px] overflow-hidden rounded-md border border-black/10 bg-white shadow-[0_40px_120px_rgba(0,0,0,.14)] dark:border-white/10 dark:bg-[#0b0b0c] md:grid-cols-[1.08fr_.92fr]">
        <SpotlightSurface className="hidden min-h-[700px] bg-black p-10 text-white md:block" glow="rgba(237,17,28,.2)">
          <div className="absolute -right-32 -top-32 size-96 rounded-full bg-[#ed111c]/25 blur-3xl" />
          <div className="absolute -bottom-28 -left-20 size-80 rounded-full bg-[#ed111c]/15 blur-3xl" />
          <div className="relative z-10">
            <img className="h-16 w-auto" src="/titalks-wordmark.webp" alt="titalks" />
            <span className="mt-10 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs">
              <ShieldCheck size={14} /> Verified campus community
            </span>
            <h1 className="mt-7 max-w-md text-5xl font-bold leading-[1.05] tracking-[-0.045em]">
              Campus life, without the noise.
            </h1>
            <p className="mt-4 max-w-sm text-sm leading-6 text-white/65">
              Find people, spaces, and things worth showing up for. Verified
              TIET access keeps the network focused and useful.
            </p>
          </div>
          <div className="absolute bottom-9 left-10 right-10 grid grid-cols-3 gap-2">
            {[
              "/images/campus.webp",
              "/images/friends.webp",
              "/images/event.webp",
            ].map((image, index) => (
              <img
                className={`h-44 w-full rounded-sm object-cover ${index === 1 ? "-translate-y-7" : ""}`}
                src={image}
                alt="TIET community preview"
                key={image}
              />
            ))}
          </div>
        </SpotlightSurface>

        <section className="flex min-h-[620px] flex-col justify-center px-6 py-10 sm:px-12">
          <div className="mx-auto w-full max-w-[340px]">
            <div className="mb-9 flex justify-center">
              <Brand />
            </div>

            {step === "signin" ? (
              <MotionReveal key="signin" distance={7} scale={0.995}>
                <h2 className="text-center text-xl font-semibold">
                  Welcome back to titalks
                </h2>
                <p className="mt-2 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  Only verified TIET institutional accounts can join.
                </p>
                <form className="mt-7 grid gap-2.5" onSubmit={signIn}>
                  <label className="relative">
                    <Mail
                      className="absolute left-3 top-3 text-neutral-400"
                      size={18}
                    />
                    <input
                      className={`${inputClass} pl-10`}
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      onBlur={() => email.trim() && validateThaparEmail()}
                      placeholder="TIET email"
                    />
                  </label>
                  <label className="relative">
                    <Lock
                      className="absolute left-3 top-3 text-neutral-400"
                      size={18}
                    />
                    <input
                      className={`${inputClass} pl-10`}
                      type="password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Password"
                    />
                  </label>
                  {error ? (
                    <p className="text-xs font-medium text-red-500">{error}</p>
                  ) : null}
                  <button className={`${primaryButton} mt-2`} type="submit">
                    Sign in <ArrowRight size={17} />
                  </button>
                </form>
                <button
                  className="mt-4 w-full text-center text-xs text-[#00376b]"
                  onClick={() => navigate("/reset-password")}
                >
                  Forgot password?
                </button>
                <p className="mt-8 text-center text-sm">
                  New to titalks?{" "}
                  <button
                    className="font-semibold text-[#ed111c]"
                    onClick={() => {
                      setStep("signup");
                      setError("");
                    }}
                  >
                    Create an account
                  </button>
                </p>
              </MotionReveal>
            ) : null}

            {step === "signup" ? (
              <MotionReveal key="signup" distance={7} scale={0.995}>
                <button
                  className="mb-5 flex items-center gap-1 text-sm text-neutral-500 dark:text-neutral-400"
                  onClick={() => {
                    setStep("signin");
                    setError("");
                  }}
                >
                  <ArrowLeft size={16} /> Back
                </button>
                <h2 className="text-xl font-semibold">Create your account</h2>
                <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
                  Verify your TIET identity with Google or enter your institute details.
                </p>
                {!googleVerified ? (
                  <>
                    <button
                      className={`${primaryButton} mt-6 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 ring-1 ring-neutral-300 dark:ring-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800`}
                      type="button"
                      onClick={startGoogleRegistration}
                    >
                      <span className="text-lg font-bold text-[#4285f4]">G</span>
                      Continue with Google
                    </button>
                    <div className="my-5 flex items-center gap-3 text-xs font-semibold text-neutral-400">
                      <span className="h-px flex-1 bg-neutral-200" />OR<span className="h-px flex-1 bg-neutral-200" />
                    </div>
                  </>
                ) : (
                  <p className="mt-5 rounded-sm bg-green-50 px-3 py-2 text-xs text-green-800">
                    Google verified: {email}
                  </p>
                )}
                <form className="mt-7 grid gap-3" onSubmit={startSignup}>
                  {!googleVerified ? <>
                    <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="Full name" />
                    <input className={inputClass} type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} onBlur={() => email.trim() && validateThaparEmail()} placeholder="name@thapar.edu" />
                  </> : null}
                  <input
                    className={inputClass}
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Create password"
                  />
                  {error ? (
                    <p className="text-xs font-medium text-red-500">{error}</p>
                  ) : null}
                  <button className={`${primaryButton} mt-2`} type="submit">
                    {googleVerified ? "Set password and continue" : "Verify and continue"} <ArrowRight size={17} />
                  </button>
                </form>
                <p className="mt-6 text-center text-xs leading-5 text-neutral-400">
                  By continuing, you agree to the campus community guidelines
                  and privacy policy.
                </p>
              </MotionReveal>
            ) : null}

            {step === "onboarding" ? (
              <MotionReveal key="onboarding" distance={7} scale={0.995}>
                <div className="mb-5 grid size-11 place-items-center rounded-full bg-red-50 text-[#ed111c]">
                  <GraduationCap />
                </div>
                <h2 className="text-xl font-semibold">Complete your profile</h2>
                <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
                  This is how other students will find you.
                </p>
                <form className="mt-7 grid gap-3" onSubmit={finishSignup}>
                  <label className="text-xs font-semibold text-neutral-600">
                    Username
                    <input
                      className={`${inputClass} mt-1.5`}
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      placeholder="username"
                    />
                  </label>
                  <label className="text-xs font-semibold text-neutral-600">
                    Branch
                    <select
                      className={`${inputClass} mt-1.5`}
                      value={branch}
                      onChange={(event) => setBranch(event.target.value)}
                    >
                      <option>Computer Science</option>
                      <option>Electronics</option>
                      <option>Mechanical</option>
                      <option>Civil</option>
                      <option>Biotechnology</option>
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-neutral-600">
                    Year
                    <select
                      className={`${inputClass} mt-1.5`}
                      value={year}
                      onChange={(event) => setYear(event.target.value)}
                    >
                      <option>First year</option>
                      <option>Second year</option>
                      <option>Third year</option>
                      <option>Final year</option>
                    </select>
                  </label>
                  {error ? (
                    <p className="text-xs font-medium text-red-500">{error}</p>
                  ) : null}
                  <button className={`${primaryButton} mt-2`} type="submit">
                    Create account
                  </button>
                </form>
              </MotionReveal>
            ) : null}

            <p className="mt-8 text-center text-[11px] text-neutral-400">
              Registration is limited to verified TIET email accounts.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
