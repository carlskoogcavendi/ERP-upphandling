// Enkel inloggning med gemensamt teamlösenord (APP_PASSWORD). Sessionen är en signerad cookie.
import crypto from "node:crypto";
import type { Express, NextFunction, Request, Response } from "express";

const COOKIE = "cavendi_session";
const DAYS = 30;

const password = () => process.env.APP_PASSWORD ?? "";
const secret = () => process.env.SESSION_SECRET || crypto.createHash("sha256").update(`cavendi:${password()}`).digest("hex");
/** På Vercel krävs lösenord. Lokalt är det valfritt. */
const required = () => Boolean(password()) || Boolean(process.env.VERCEL);

function sign(value: string) {
  return crypto.createHmac("sha256", secret()).update(value).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function readCookie(req: Request) {
  const raw = req.headers.cookie ?? "";
  const m = raw.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  return m ? decodeURIComponent(m.slice(COOKIE.length + 1)) : "";
}

function validSession(req: Request) {
  const [exp, sig] = readCookie(req).split(".");
  if (!exp || !sig) return false;
  return Number(exp) > Date.now() && safeEqual(sig, sign(exp));
}

function setCookie(req: Request, res: Response, value: string, maxAge: number) {
  const secure = req.headers["x-forwarded-proto"] === "https" || req.secure;
  res.setHeader("Set-Cookie", `${COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`);
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!required()) return next();
  if (!password()) return res.status(503).json({ error: "Inloggning är inte konfigurerad. Sätt APP_PASSWORD i Vercel." });
  if (validSession(req)) return next();
  res.status(401).json({ error: "Logga in för att fortsätta." });
}

export function authRoutes(app: Express) {
  app.get("/api/session", (req, res) => {
    res.json({ required: required(), loggedIn: !required() || (Boolean(password()) && validSession(req)), configured: !required() || Boolean(password()) });
  });

  app.post("/api/login", async (req, res) => {
    const given = typeof req.body?.password === "string" ? req.body.password : "";
    if (!password()) return res.status(503).json({ error: "Inloggning är inte konfigurerad. Sätt APP_PASSWORD i Vercel." });
    if (!safeEqual(crypto.createHash("sha256").update(given).digest("hex"), crypto.createHash("sha256").update(password()).digest("hex"))) {
      await new Promise((r) => setTimeout(r, 800));
      return res.status(401).json({ error: "Fel lösenord." });
    }
    const exp = String(Date.now() + DAYS * 864e5);
    setCookie(req, res, `${exp}.${sign(exp)}`, DAYS * 86400);
    res.json({ ok: true });
  });

  app.post("/api/logout", (req, res) => {
    setCookie(req, res, "", 0);
    res.json({ ok: true });
  });
}
