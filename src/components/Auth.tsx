import { useState } from "react";
import { ArrowRight, Eye, EyeOff, Mail, LockKeyhole, UserRound } from "lucide-react";
import { signIn } from "../account";
import type { Actions } from "./actions";
import { saveAll } from "../history/db";
import { passwordHint, passwordIssue, passwordMax, passwordMin } from "../password";

export default function Auth({ a }: { a: Actions }) {
  const [register, mode] = useState(false);
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  const [visible, reveal] = useState(false);
  const save = a.panel === "Save result" && a.current;
  function switchMode(next: boolean) {
    mode(next);
    report("");
    reveal(false);
  }
  return (
    <section className="auth">
      <span className="brand-mark" aria-hidden="true" />
      <h2>{register ? "Create your account" : "Sign in to mantistype"}</h2>
      <p>
        {save
          ? "Keep this result and track your progress across devices."
          : "Save your tests and see your history, personal records and progress."}
      </p>
      <div className="switcher">
        <button
          aria-label="Switch to sign in"
          aria-pressed={!register}
          disabled={busy}
          onClick={() => switchMode(false)}
        >
          Sign in
        </button>
        <button aria-pressed={register} disabled={busy} onClick={() => switchMode(true)}>
          Register
        </button>
      </div>
      {!register && (
        <a className="block my-4" href="/account">
          Passkey or password recovery
        </a>
      )}
      <form
        method="post"
        onInput={() => error && report("")}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const fields = new FormData(e.currentTarget);
          const password = String(fields.get("password"));
          const issue = register && passwordIssue(password);
          if (issue) return report(issue);
          if (register && password !== fields.get("repeat")) return report("Passwords don’t match.");
          wait(true);
          report("");
          try {
            const user = await signIn(register, {
              email: String(fields.get("email")).trim(),
              password,
              displayName: register ? String(fields.get("displayName")).trim() : undefined,
            });
            if (save) {
              a.open(null);
              const ok = await saveAll([save], user.id);
              a.notice(
                ok ? "Result saved in private history · unranked" : "Signed in. Unable to save this result.",
              );
            }
          } catch (e) {
            report((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        {register && (
          <label>
            Display name
            <div>
              <UserRound />
              <input
                name="displayName"
                placeholder="Your name"
                autoComplete="nickname"
                maxLength={32}
                required
                pattern=".*\S.*"
              />
            </div>
          </label>
        )}
        <label>
          Email
          <div>
            <Mail />
            <input
              name="email"
              type="email"
              placeholder="you@example.com"
              autoComplete="username"
              maxLength={254}
              required
            />
          </div>
        </label>
        <label>
          Password
          <div>
            <LockKeyhole />
            <input
              key={String(register)}
              name="password"
              aria-label="Password"
              type={visible ? "text" : "password"}
              placeholder={register ? "Create a password" : "Enter your password"}
              aria-describedby={register ? "password-hint" : undefined}
              minLength={passwordMin}
              maxLength={passwordMax * 2}
              autoComplete={register ? "new-password" : "current-password"}
              required
            />
            <button
              type="button"
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => reveal(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {register && <small id="password-hint">{passwordHint}</small>}
        </label>
        {register && (
          <label>
            Confirm password
            <div>
              <LockKeyhole />
              <input
                name="repeat"
                type={visible ? "text" : "password"}
                placeholder="Repeat your password"
                autoComplete="new-password"
                required
                maxLength={passwordMax * 2}
              />
            </div>
          </label>
        )}
        {register && (
          <small>Your display name and score summaries will appear on the public leaderboard.</small>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? "Please wait…" : register ? "Create account" : "Sign in"} <ArrowRight size={17} />
        </button>
      </form>
      <button className="guest" disabled={busy} onClick={() => a.open(null)}>
        {a.current ? "Back to results" : "Continue as guest"}
      </button>
    </section>
  );
}
