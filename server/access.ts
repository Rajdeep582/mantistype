import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { ObjectId } from "mongodb";
import express, { type Router, type Request, type Response } from "express";
import type { createStorage } from "./database.ts";
type DB = ReturnType<typeof createStorage>;
type Owner = (req: Request) => Promise<string | undefined>;
const digest = (input: string) => createHash("sha256").update(input).digest("hex");
const code = () => randomBytes(32).toString("hex");
export function access(
  api: Router,
  storage: DB,
  origin: string | undefined,
  owner: Owner,
  signIn: (id: string, req: Request, res: Response) => Promise<void>,
  confirmPassword: (user: import("./database.ts").User, password: unknown) => Promise<boolean>,
) {
  const configured = !!(process.env.SMTP_HOST && process.env.SMTP_FROM);
  api.get("/access", (_req, res) => res.json({ mail: configured }));
  api.post("/passkey/:step", express.json({ limit: "32kb" }), async (req, res) => {
    const { studio, actions, users } = await storage.ready();
    const expectedOrigin = origin ?? "http://" + req.get("host"),
      rpID = new URL(expectedOrigin).hostname;
    const enrollment = req.body?.enroll === true;
    const deletion = !enrollment && req.body?.purpose === "delete";
    const id = enrollment || deletion ? await owner(req) : undefined;
    if ((enrollment || deletion) && (!id || id !== req.get("X-Account")))
      return res.status(403).json({ error: "Sign in first." });
    const user = enrollment && id ? await users.findOne({ _id: new ObjectId(id) }) : null;
    if (enrollment && !user) return res.status(403).json({ error: "Account unavailable." });
    if (req.params.step === "options") {
      if (user && !(await confirmPassword(user, req.body.password)))
        return res.status(403).json({ error: "Check your current password." });
      const existing = user
        ? await studio
            .find({ owner: id, kind: "pass" }, { projection: { _id: 1 } })
            .limit(10)
            .toArray()
        : [];
      if (existing.length >= 10)
        return res.status(409).json({ error: "Remove a passkey before adding another." });
      const options = user
        ? await generateRegistrationOptions({
            rpID,
            excludeCredentials: existing.map((k) => ({ id: k._id.slice(5) })),
            rpName: "mantistype",
            userName: user.email,
            userDisplayName: user.displayName,
            userID: new TextEncoder().encode(id),
            authenticatorSelection: { residentKey: "required", userVerification: "required" },
          })
        : await generateAuthenticationOptions({ rpID, userVerification: "required" });
      const _id = randomUUID();
      await actions.insertOne({
        _id,
        kind: "passkey",
        enrollment,
        deletion,
        owner: id ?? null,
        challenge: options.challenge,
        expires: new Date(Date.now() + 180000),
      });
      return res.json({ id: _id, options });
    }
    const ticket = await actions.findOneAndDelete({
      _id: String(req.body?.id),
      kind: "passkey",
      enrollment,
      deletion,
      owner: id ?? null,
      expires: { $gt: new Date() },
    });
    const fail = () => res.status(400).json({ error: "Passkey prompt expired or could not be verified." });
    if (!ticket) return fail();
    const opts = {
      response: req.body?.response,
      expectedChallenge: String(ticket.challenge),
      expectedOrigin,
      expectedRPID: rpID,
      requireUserVerification: true,
    };
    try {
      if (user) {
        const result = await verifyRegistrationResponse(opts);
        if (!result.verified || !result.registrationInfo) return fail();
        const c = result.registrationInfo.credential;
        await studio.insertOne({
          _id: "pass:" + c.id,
          owner: id,
          kind: "pass",
          created: new Date(),
          publicKey: Buffer.from(c.publicKey).toString("base64"),
          counter: c.counter,
        });
        return res.json(true);
      }
      const credential = String(opts.response?.id),
        entry = await studio.findOne({ _id: "pass:" + credential, kind: "pass" });
      if (!entry || (deletion && entry.owner !== id)) return fail();
      const v = await verifyAuthenticationResponse({
        ...opts,
        credential: {
          id: credential,
          publicKey: new Uint8Array(Buffer.from(entry.publicKey, "base64")),
          counter: entry.counter,
        },
      });
      if (!v.verified) return fail();
      const saved = await studio.updateOne(
        { _id: entry._id, counter: entry.counter },
        { $set: { counter: v.authenticationInfo.newCounter } },
      );
      if (!saved.matchedCount) return fail();
      if (deletion) {
        const proof = code();
        await actions.insertOne({
          _id: digest(proof),
          kind: "confirm-delete",
          owner: id,
          expires: new Date(Date.now() + 60000),
        });
        return res.json({ proof });
      }
      await signIn(entry.owner, req, res);
    } catch {
      return fail();
    }
  });
  api.post("/mail", express.json({ limit: "2kb" }), async (req, res) => {
    if (!configured) return res.status(503).json({ error: "Email delivery is not configured." });
    const { users, actions } = await storage.ready();
    const id = await owner(req),
      verify = req.body?.verify === true;
    if (verify && (!id || req.get("X-Account") !== id))
      return res.status(403).json({ error: "Sign in first." });
    const user = await users.findOne(
      verify ? { _id: new ObjectId(id) } : { email: String(req.body?.email).toLowerCase().trim() },
    );
    if (user && !user.banned) {
      const token = code(),
        kind = verify ? "verify" : "reset";
      const _id = kind + ":" + user._id.toHexString();
      try {
        await actions.updateOne(
          { _id, expires: { $lte: new Date(Date.now() + 840000) } },
          {
            $set: {
              kind,
              owner: user._id.toHexString(),
              email: user.email,
              digest: digest(token),
              expires: new Date(Date.now() + 900000),
            },
          },
          { upsert: true },
        );
      } catch (e) {
        if ((e as { code?: number }).code === 11000) return res.json(true);
        throw e;
      }
      const { createTransport } = await import("nodemailer");
      const port = Number(process.env.SMTP_PORT ?? 465);
      const transport = createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: port === 465,
        requireTLS: true,
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
          : undefined,
      });
      try {
        await transport.sendMail({
          from: process.env.SMTP_FROM,
          to: user.email,
          subject: verify ? "Confirm your mantistype email" : "Reset your mantistype password",
          text:
            "Enter this one-time code on the mantistype account page within 15 minutes.\n\n" +
            token +
            "\n\nIf you did not request this, ignore this message.",
        });
      } catch {
        await actions.deleteOne({ _id, digest: digest(token) });
        if (verify) return res.status(503).json({ error: "Email unavailable." });
      } finally {
        transport.close();
      }
    }
    res.json(true);
  });
  api.post("/confirm", express.json({ limit: "2kb" }), async (req, res) => {
    const { actions, users } = await storage.ready();
    const id = await owner(req);
    const ticket =
      id &&
      id === req.get("X-Account") &&
      (await actions.findOneAndDelete({
        _id: "verify:" + id,
        owner: id,
        digest: digest(String(req.body?.code)),
        expires: { $gt: new Date() },
      }));
    if (!ticket) return res.status(400).json({ error: "Invalid or expired code." });
    await users.updateOne({ _id: new ObjectId(id), email: ticket.email }, { $set: { verified: true } });
    res.json(true);
  });
}
