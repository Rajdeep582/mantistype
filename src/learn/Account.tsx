import { available } from "./availability";
import { Loading } from "../components/Loading";
import { useState, useEffect } from "react";
import { account, forgetAccount, privateRequest, request } from "../account";
import { loadSettings, schema, saveSettings } from "../settings";
import { history } from "../history/db";
import { portable } from "../history/sync";
import { passwordHint } from "../password";
import { PlayerProfile } from "../components/Leaderboard";
import { clear, flush, pending } from "../history/outbox";
import { emptyJournal, journal, read, write, store, reconcile } from "./progress";
import { challenge } from "./Community";
import { defaults } from "./options";
import Trainer from "./Trainer";
import { openDB } from "idb";
import type { Best } from "../history/leaderboard";
function Shared({ id, cert }: { id: string; cert: boolean }) {
  const [v, show] = useState<Best & { displayName: string }>(),
    [qr, set] = useState(""),
    [error, warn] = useState("");
  useEffect(() => {
    request<Best & { displayName: string }>("shared/" + encodeURIComponent(id))
      .then(show)
      .catch((e) => warn(e.message));
    if (cert && available("Exams"))
      void import("qrcode")
        .then((m) => m.default.toDataURL(location.origin + "/cert/" + encodeURIComponent(id)))
        .then(set)
        .catch(() => set(""));
  }, [id, cert]);
  if (!v) return error ? <p role="alert">{error}</p> : <Loading>Opening score…</Loading>;
  const eligible = v.elapsed >= 30000 && v.accuracy >= 95 && v.wpm >= 40;
  if (cert && !eligible) return <p>Certificates require 30 seconds, 95% accuracy and 40 WPM.</p>;
  return (
    <div className="single">
      <small>
        {new Date(v.date).toLocaleDateString()} · {v.mode} · {v.detail}
      </small>
      <h2>{v.displayName}</h2>
      <div className="big-count">{v.wpm.toFixed(1)} WPM</div>
      <p>
        {v.accuracy.toFixed(1)}% accuracy · {v.raw.toFixed(1)} raw WPM · {v.consistency.toFixed(1)}%
        consistency · {(v.elapsed / 1000).toFixed(1)} s
      </p>
      {cert ? (
        <>
          <h3>
            {v.wpm >= 100 ? "Platinum" : v.wpm >= 80 ? "Gold" : v.wpm >= 60 ? "Silver" : "Bronze"} practice
            certificate
          </h3>
          <p>
            Issued exclusively by mantistype. This practice certificate carries no official, professional,
            academic or accredited recognition. It records a score and does not verify identity.
          </p>
          {qr && <img src={qr} alt="QR code to this practice record" />}
          <button onClick={() => window.print()}>Print</button>
        </>
      ) : (
        available("Exams") && eligible && <a href={"/cert/" + id}>Practice certificate →</a>
      )}
    </div>
  );
}
type Info = {
  following?: string[];
  keys?: { _id: string; created?: string }[];
  admin?: boolean;
  verified?: boolean;
  handle?: string;
  avatar?: string;
  bio?: string;
  country?: string;
  email: string;
  private?: boolean;
  best: number;
  createdAt: string;
  devices: { device?: string; expires: string }[];
};
function Manage() {
  const [rank, place] = useState<number | null>(null);
  useEffect(() => {
    if (account())
      void privateRequest<{ me?: { rank: number | null } }>("leaderboard")
        .then((v) => place(v.me?.rank ?? null))
        .catch(() => {});
  }, []);
  const [info, show] = useState<Info>(),
    [msg, notice] = useState(""),
    [action, choose] = useState("recovery");
  const [automatic, mirror] = useState<boolean>(() => read("automatic", false));
  const [busy, setBusy] = useState(false),
    [sync, toggle] = useState<boolean>(() => read("sync", false)),
    [guest, set] = useState(() => {
      try {
        return localStorage.getItem("mantis.guest") === "yes";
      } catch {
        return false;
      }
    }),
    [count, number] = useState(0);
  const owner = account()?.id;
  function refresh() {
    if (owner)
      void privateRequest<Info>("account")
        .then(show)
        .catch((e) => notice(e.message));
    void pending("guest")
      .then((v) => number(v.length))
      .catch(() => {});
  }
  useEffect(refresh, [owner]);
  const notify = (e: unknown) => notice(String(e));
  return (
    <section className="single">
      <h2>Account & privacy</h2>
      <p role="status" className="account-message">
        {msg}
        {msg && <button onClick={() => notice("")}>Dismiss</button>}
      </p>
      {owner && !info && !msg && <Loading>Opening account…</Loading>}
      {owner && !info && msg && <button onClick={refresh}>Retry opening account</button>}
      <Access owner={owner} verified={info?.verified} notice={notice} refresh={refresh} />
      <details>
        <summary>Local practice</summary>
        <label>
          <input
            type="checkbox"
            checked={guest}
            onChange={() => {
              try {
                localStorage.setItem("mantis.guest", guest ? "no" : "yes");
                set(!guest);
              } catch {
                notice("Cannot save preferences on this device.");
              }
            }}
          />{" "}
          Keep up to 60 guest results on this device
        </label>
        <div className="line">
          <small>{count} saved</small>
          {owner && (
            <button disabled={!count} onClick={() => flush(owner, true).then(refresh).catch(notify)}>
              Transfer to private history
            </button>
          )}
          <button
            disabled={!count}
            onClick={() => {
              if (confirm("Clear guest scores from this device?"))
                void clear("guest").then(refresh).catch(notify);
            }}
          >
            Clear guest scores
          </button>
        </div>
        <small>Lesson progress is saved separately on this device.</small>
        {owner && journal("guest").updated > 0 && (
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                if (sync) await reconcile(owner);
                if (
                  journal(owner).updated &&
                  !confirm("Replace your current learning progress with this device's guest progress?")
                )
                  return;
                const copy = journal("guest");
                copy.updated = Math.max(journal(owner).updated, copy.updated);
                if (!store(copy, owner))
                  throw Error("Could not save progress. The guest copy is still available.");
                notice("Copied guest progress. The guest copy is still available.");
              } catch (e) {
                notify(e);
              } finally {
                setBusy(false);
              }
            }}
          >
            Copy guest learning progress
          </button>
        )}
        <button
          onClick={() => {
            if (confirm("Clear progress for this profile?")) {
              const reset = emptyJournal();
              reset.updated = journal().updated;
              if (!store(reset) || !write("excerpts", [])) {
                notice("Could not complete the reset. Check device storage.");
                return;
              }
              notice("Learning progress and bookmarks reset. Test history is unchanged.");
            }
          }}
        >
          Reset learning progress
        </button>
      </details>
      {!owner ? (
        <>
          <a href="/#signin">Sign in or register →</a>
          <h3>Recover with a code</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const body = Object.fromEntries(new FormData(form));
              if (body.password !== body.repeat) return notice("Passwords don’t match.");
              void request("recover", body)
                .then(() => {
                  form.reset();
                  notice("Password changed. Sign in again.");
                })
                .catch(notify);
            }}
          >
            <p>{passwordHint}</p>
            <div className="line">
              <input required type="email" name="email" placeholder="Email" />
              <input required name="code" placeholder="Recovery code" />
              <input
                required
                type="password"
                minLength={6}
                maxLength={128}
                autoComplete="new-password"
                name="password"
                placeholder="New password"
              />
              <input
                required
                type="password"
                autoComplete="new-password"
                name="repeat"
                placeholder="Repeat password"
              />
              <button className="primary">Reset password</button>
            </div>
          </form>
        </>
      ) : (
        info && (
          <>
            {info.admin && <Moderation />}
            <p>
              {info.email} · Joined {new Date(info.createdAt).toLocaleDateString()} · {info.devices.length}{" "}
              active {info.devices.length === 1 ? "device" : "devices"} · {rank ? "Global #" + rank : "Unranked"}
            </p>
            <p>
              {[40, 60, 80, 100, 120, 150]
                .filter((v) => info.best >= v)
                .map((v) => v + " WPM")
                .join(" · ")}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const body = Object.fromEntries(new FormData(e.currentTarget));
                void privateRequest("identity", {
                  ...body,
                  hidden: !!body.hidden,
                })
                  .then(() => {
                    refresh();
                    notice("Profile saved.");
                  })
                  .catch(notify);
              }}
            >
              <h3>Public profile</h3>
              <div className="line profile-fields">
                <label>
                  Handle
                  <input
                    name="handle"
                    pattern={"[a-z0-9_\\-]{3,22}"}
                    aria-label="Handle"
                    defaultValue={info.handle}
                    placeholder="handle"
                  />
                </label>
                <label>
                  Avatar
                  <input
                    name="avatar"
                    maxLength={8}
                    aria-label="Avatar"
                    defaultValue={info.avatar}
                    placeholder="Emoji"
                  />
                </label>
                <label>
                  Country
                  <input
                    name="country"
                    maxLength={40}
                    aria-label="Country"
                    defaultValue={info.country}
                    placeholder="Country"
                  />
                </label>
              </div>
              <textarea
                maxLength={180}
                name="bio"
                aria-label="Bio"
                defaultValue={info.bio}
                placeholder="A few words about you"
              />
              <div className="line">
                <label>
                  <input type="checkbox" name="hidden" defaultChecked={info.private} /> Hide profile and
                  shared scores
                </label>
                <button className="primary">Save profile</button>
                {info.handle && <a href={"/u/" + info.handle}>Public page →</a>}
              </div>
            </form>
            <button
              onClick={() =>
                privateRequest("shares", {}, "DELETE")
                  .then(() => notice("All score links revoked."))
                  .catch(notify)
              }
            >
              Revoke score links
            </button>
            <details>
              <summary>Sync & backup</summary>
              <button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const [profile, results, progress, preferences, queue] = await Promise.all([
                      privateRequest<Info>("account", undefined, "GET", owner),
                      history(true),
                      privateRequest("vault/progress", undefined, "GET", owner),
                      privateRequest("vault/settings", undefined, "GET", owner),
                      pending(owner),
                    ]);
                    const current = account();
                    if (current?.id !== owner) throw Error("Account changed. Please try again.");
                    const { email, verified, handle, avatar, bio, country, createdAt, devices, following } =
                      profile;
                    const file = {
                      account: {
                        ...current,
                        email,
                        verified,
                        handle,
                        avatar,
                        bio,
                        country,
                        createdAt,
                        devices,
                        following,
                        private: profile.private,
                      },
                      results,
                      cloud: { progress, preferences },
                      device: {
                        progress: journal(owner),
                        pending: queue.map(({ row }) => row),
                      },
                    };
                    const link = document.createElement("a");
                    link.href = URL.createObjectURL(
                      new Blob([JSON.stringify(file)], {
                        type: "application/json",
                      }),
                    );
                    link.download = "mantistype-account.json";
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(link.href), 3000);
                  } catch (e) {
                    notify(e);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Download account data
              </button>
              <p>
                Includes your email, profile, session details, scores, learning progress and cloud
                preferences. Keep the JSON file private.
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={automatic}
                  onChange={() => {
                    if (write("automatic", !automatic, owner)) mirror(!automatic);
                    else notice("Cannot save sync preferences on this device.");
                  }}
                />{" "}
                Automatically sync test preferences
              </label>
              <p>
                Restores the cloud copy on your next idle visit to Test. Save changes from Settings to update
                it.
              </p>
              <p>
                When enabled, newer course progress replaces the older copy on opening Learn. Settings backups
                leave sound and physical layout choices on this device.
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={sync}
                  disabled={busy}
                  onChange={() => {
                    if (sync) {
                      if (write("sync", false, owner)) toggle(false);
                      else notice("Cannot save sync preferences on this device.");
                      return;
                    }
                    setBusy(true);
                    void reconcile(owner)
                      .then(() => {
                        if (!write("sync", true, owner)) throw Error("Cannot save preferences.");
                        toggle(true);
                        notice("Learning progress synced.");
                      })
                      .catch(notify)
                      .finally(() => setBusy(false));
                  }}
                />{" "}
                Sync course progress
              </label>
              <div className="line">
                <button
                  onClick={() =>
                    privateRequest("vault/settings", {
                      value: portable(loadSettings()),
                    })
                      .then(() => notice("Settings uploaded."))
                      .catch(notify)
                  }
                >
                  Upload preferences
                </button>
                <button
                  onClick={() =>
                    privateRequest("vault/settings")
                      .then((v) => {
                        if (!confirm("Restore synced preferences on this device?")) return;
                        const { displayName, goal, layout, muted, volume, iso, sound, ambient, saveHistory } =
                          loadSettings();
                        const saved = saveSettings({
                          ...schema.parse(v),
                          displayName,
                          goal,
                          layout,
                          muted,
                          volume,
                          iso,
                          sound,
                          ambient,
                          saveHistory,
                        });
                        notice(
                          saved ? "Preferences restored." : "Preferences could not be saved on this device.",
                        );
                      })
                      .catch(() => notice("No usable backup."))
                  }
                >
                  Restore preferences
                </button>
              </div>
            </details>
            <details>
              <summary>Devices & security</summary>
              {info.devices.map((v, i) => (
                <p key={i}>
                  {v.device || "Earlier session"} · expires {new Date(v.expires).toLocaleDateString()}
                </p>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    body = Object.fromEntries(new FormData(form));
                  if (action === "password" && body.value !== body.repeat)
                    return notice("Passwords don’t match.");
                  const secure = async () => {
                    let proof: string | undefined;
                    if (action === "delete" && !body.password) {
                      if (body.value !== "DELETE") throw Error("Type DELETE to confirm.");
                      const { startAuthentication } = await import("@simplewebauthn/browser");
                      const prompt = await privateRequest<{
                        id: string;
                        options: Parameters<typeof startAuthentication>[0]["optionsJSON"];
                      }>("passkey/options", { purpose: "delete" });
                      const response = await startAuthentication({
                        optionsJSON: prompt.options,
                      });
                      proof = (
                        await privateRequest<{ proof: string }>("passkey/finish", {
                          purpose: "delete",
                          id: prompt.id,
                          response,
                        })
                      ).proof;
                    }
                    return privateRequest<string | boolean>(
                      "security",
                      { action, ...body, proof },
                      "POST",
                      owner,
                    );
                  };
                  void secure()
                    .then(async (v) => {
                      if (action === "delete") {
                        forgetAccount();
                        await clear(owner).catch(() => {});
                        for (const k of Object.keys(localStorage))
                          if (k.startsWith("mt." + owner + ".")) localStorage.removeItem(k);
                        const db = await openDB("mantis-library", 1, {
                          upgrade(db) {
                            db.createObjectStore("shelves");
                          },
                        });
                        await db.delete("shelves", owner);
                        db.close();
                        location.replace("/");
                        return;
                      }
                      form.reset();
                      refresh();
                      notice(
                        typeof v === "string"
                          ? "Keep this one-time recovery code somewhere safe. " + v
                          : "Changes saved.",
                      );
                    })
                    .catch(notify);
                }}
              >
                <div className="line">
                  <select
                    aria-label="Security action"
                    onChange={(e) => choose(e.target.value)}
                    value={action}
                  >
                    <option value="recovery">Generate recovery code</option>
                    {!!info.keys?.length && <option value="removeKey">Remove one passkey</option>}
                    <option value="removeKeys">Remove passkeys</option>
                    <option value="revoke">Sign out other devices</option>
                    <option value="password">Change password</option>
                    <option value="email">Change email</option>
                    <option value="delete">Delete account</option>
                  </select>
                  {action === "removeKey" && (
                    <select name="value" aria-label="Passkey">
                      {info.keys?.map((k, i) => (
                        <option key={k._id} value={k._id}>
                          Passkey {i + 1} ·{" "}
                          {k.created ? new Date(k.created).toLocaleString() : "Earlier enrollment"}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="password"
                    autoComplete="current-password"
                    required={action !== "delete" || !info.keys?.length}
                    name="password"
                    placeholder="Current password"
                  />
                  {action === "delete" && !!info.keys?.length && (
                    <small>Leave the password blank to verify deletion with a passkey.</small>
                  )}
                  {["password", "email", "delete"].includes(action) && (
                    <input
                      required
                      key={action}
                      minLength={action === "password" ? 6 : undefined}
                      maxLength={action === "password" ? 128 : undefined}
                      name="value"
                      type={action === "password" ? "password" : action === "email" ? "email" : "text"}
                      placeholder={action === "delete" ? "Type DELETE" : "New " + action}
                    />
                  )}
                  {action === "password" && (
                    <input
                      required
                      name="repeat"
                      type="password"
                      placeholder="Repeat password"
                      autoComplete="new-password"
                    />
                  )}
                  <button>Confirm</button>
                </div>
                <p>
                  {["email", "password"].includes(action) &&
                    "Changing credentials removes your passkeys and signs out other devices. "}
                  {action === "delete"
                    ? "Permanently removes your account, history, cloud documents and hosted rooms."
                    : action === "password"
                      ? passwordHint
                      : "New credentials invalidate older recovery codes."}
                </p>
              </form>
            </details>
          </>
        )
      )}
    </section>
  );
}
export default function Account() {
  const [, page, id = ""] = location.pathname.split("/");
  const section = page === "cert" ? "Exams" : page === "c" ? "Together" : "";
  if (!available(section))
    return (
      <section className="single">
        <small>{section}</small>
        <h2>Coming Soon</h2>
        <a href="/learn">← Back to Learn</a>
      </section>
    );
  if (page === "u")
    return (
      <div className="rank-view single">
        <PlayerProfile
          id={encodeURIComponent(id)}
          mine={id === account()?.id}
          back={() => location.assign("/")}
          backLabel="Back to test"
        />
      </div>
    );
  if (page === "r" || page === "cert") return <Shared id={id} cert={page === "cert"} />;
  const params = new URLSearchParams(location.search);
  const level = params.get("level");
  const pace = params
    .get("pace")
    ?.split(",")
    .slice(0, 180)
    .map((v) => Math.max(-50, Math.min(50, Number(v) || 0)));
  if (page === "c")
    return (
      <Trainer
        task={{
          title: "Shared challenge",
          difficulty: level === "Expert" || level === "Master" ? level : "Normal",
          ghost: pace,
          hint:
            "Share this page’s address to send the same words and pace. " +
            (level === "Master" || level === "Expert" ? level : "Normal") +
            " difficulty.",
          text: challenge(id),
          id: "challenge" + id,
        }}
        s={loadSettings()}
        o={defaults}
        next={() => location.reload()}
        exit={() => location.assign("/learn#together")}
      />
    );
  if (page === "privacy")
    return (
      <section className="single">
        <h2>Privacy</h2>
        <p>
          Preferences, lessons and saved passages live in your browser. Guest score storage is optional.
          Signed-in tests can save timing, key and letter-group statistics and missed words. Custom passages
          are excluded from word recall. Your account holds your email, password hash, active sessions and
          saved results.
        </p>
        <p>
          Public profiles display eligible scores and profile fields you supply. Hide them in Account. Profile
          visibility applies to new leaderboard requests. Previously opened pages can still show an older
          view. Test history and optional learning backups remain until cleared or the account is deleted.
        </p>
        <p>
          Account sessions expire after 30 days. Failed uploads can remain on this device for later sync.
          Deleting an account cannot erase copies on other devices. Browser speech services and external
          article links may contact their own providers.
        </p>
      </section>
    );
  if (page === "terms")
    return (
      <section className="single">
        <h2>Practice terms</h2>
        <a className="underline" href="/THIRD_PARTY_NOTICES.txt">
          Third-party notices and licenses ↗
        </a>
        <p>
          Only share text you have permission to use. Keep personal information out of public fields and
          shared rooms. Use your own typing for ranked sessions. Manipulated scores may be withheld. Practice
          reports are informal records with no official, professional, academic or accredited recognition.
        </p>
      </section>
    );
  return <Manage />;
}

function Access({
  owner,
  verified,
  notice,
  refresh,
}: {
  owner?: string;
  verified?: boolean;
  notice: (text: string) => void;
  refresh: () => void;
}) {
  const [mail, enabled] = useState(false),
    [value, edit] = useState("");
  useEffect(() => {
    void request<{ mail: boolean }>("access")
      .then((v) => enabled(v.mail))
      .catch(() => {});
  }, []);
  const [keyPassword, setPassword] = useState("");
  async function promptKey() {
    try {
      const enroll = !!owner;
      const { startRegistration, startAuthentication } = await import("@simplewebauthn/browser");
      const data = await request<{
        id: string;
        options: Parameters<typeof startRegistration>[0]["optionsJSON"] &
          Parameters<typeof startAuthentication>[0]["optionsJSON"];
      }>("passkey/options", { enroll, password: enroll ? keyPassword : undefined }, "POST", owner);
      const response = enroll
        ? await startRegistration({ optionsJSON: data.options })
        : await startAuthentication({ optionsJSON: data.options });
      await request("passkey/finish", { id: data.id, enroll, response }, "POST", owner);
      setPassword("");
      if (enroll) {
        notice("Passkey added.");
        refresh();
      } else location.replace("/");
    } catch {
      notice("Passkey unavailable or cancelled.");
    }
  }
  const submit = (verify: boolean) =>
    request("mail", { verify, email: value }, "POST", owner)
      .then(() => notice("If the address is registered, a code will arrive shortly."))
      .catch(() => notice("Could not send code."));
  return (
    <div className="line">
      {owner && window.PublicKeyCredential && (
        <input
          aria-label="Confirm password to add passkey"
          type="password"
          autoComplete="current-password"
          value={keyPassword}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Current password"
        />
      )}
      <button disabled={!window.PublicKeyCredential || (!!owner && !keyPassword)} onClick={promptKey}>
        {owner ? "Add a passkey" : "Sign in with passkey"}
      </button>
      {verified ? (
        <span>Verified email</span>
      ) : (
        mail && (
          <>
            <input
              value={value}
              placeholder={owner ? "Verification code" : "Your email"}
              onChange={(e) => edit(e.target.value)}
            />
            {owner ? (
              <>
                <button onClick={() => submit(true)}>Email code</button>
                <button
                  onClick={() =>
                    privateRequest("confirm", { code: value })
                      .then(() => {
                        edit("");
                        refresh();
                        notice("Email confirmed.");
                      })
                      .catch(() => notice("Invalid verification code."))
                  }
                >
                  Confirm email
                </button>
              </>
            ) : (
              <button
                disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())}
                onClick={() => submit(false)}
              >
                Send reset code
              </button>
            )}
          </>
        )
      )}
    </div>
  );
}

function Moderation() {
  type Data = {
    notes: { _id: string; note: string }[];
    flags: { _id: string; reports: number }[];
    review: {
      owner: string;
      id: string;
      mode: string;
      detail: string;
      wpm: number;
    }[];
  };
  const [list, set] = useState<Data>();
  const [issue, warn] = useState("");
  const load = () =>
    privateRequest<Data>("moderation")
      .then((data) => {
        set(data);
        warn("");
      })
      .catch((e) => warn(e.message));
  const act = (player: string, action: string, id?: string) => {
    if (!confirm("Confirm " + action + " for " + player + "?")) return;
    void privateRequest("moderation", { player, action, id })
      .then(load)
      .catch((e) => warn(e.message));
  };
  const [id, select] = useState("");
  return (
    <details>
      <summary>Moderation</summary>
      {issue && <p role="alert">{issue}</p>}
      <button onClick={load}>Refresh</button>
      {list?.notes.map((v) => (
        <div key={v._id}>
          <p>{v.note}</p>
          <button onClick={() => act(account()!.id, "close", v._id)}>Close submission</button>
        </div>
      ))}
      {list?.flags.map((v) => (
        <div key={v._id} className="line">
          <a href={"/u/" + v._id}>
            {v._id} · {v.reports} reports
          </a>
          <button onClick={() => act(v._id, "hide")}>Hide</button>
          <button onClick={() => act(v._id, "dismiss")}>Dismiss</button>
        </div>
      ))}
      {list?.review.map((v) => (
        <div key={v.id} className="line">
          {v.owner} · {v.mode} {v.detail} · {v.wpm.toFixed(1)} WPM
          <button onClick={() => act(v.owner, "approve", v.id)}>Approve</button>
          <button onClick={() => act(v.owner, "reject", v.id)}>Keep private</button>
        </div>
      ))}
      <input placeholder="Player ID" value={id} onChange={(e) => select(e.target.value)} />
      <button onClick={() => act(id, "restore")}>Restore visibility</button>
    </details>
  );
}
