// Express-app som används både lokalt (server/index.ts) och på Vercel (server/vercel.ts).
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import { HttpError, type ApiResult } from "../shared/api/handler.ts";
import { authRoutes, requireAuth } from "./auth.ts";

export type Exec = (method: string, url: string, body: unknown, user: string) => Promise<ApiResult>;

export function createApp(exec: Exec, opts: { distDir?: string } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "4mb" }));
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 4 * 1024 * 1024 } });

  authRoutes(app);

  app.all(/^\/api\/.*/, requireAuth, upload.any(), async (req: Request, res: Response, next: NextFunction) => {
    try {
      let body: unknown = req.body;
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      if (req.is("multipart/form-data")) {
        const fd = new FormData();
        for (const [k, v] of Object.entries(req.body ?? {})) fd.append(k, String(v));
        for (const f of files) fd.append(f.fieldname, new File([new Uint8Array(f.buffer)], Buffer.from(f.originalname, "latin1").toString("utf8")));
        body = fd;
      }
      const user = req.header("x-user") ? decodeURIComponent(req.header("x-user")!).slice(0, 80) : "";
      const result = await exec(req.method, req.originalUrl, body, user);
      if ("file" in result) {
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition", `attachment; filename="fil.xlsx"; filename*=UTF-8''${encodeURIComponent(result.file.filename)}`);
        res.send(Buffer.from(result.file.data));
      } else if (result.json === undefined) res.status(204).end();
      else res.json(result.json);
    } catch (e) {
      next(e);
    }
  });

  if (opts.distDir && fs.existsSync(opts.distDir)) {
    app.use(express.static(opts.distDir));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(opts.distDir!, "index.html")));
  }

  app.use((err: Error & { code?: string }, _req: Request, res: Response, _next: NextFunction) => {
    const status = err instanceof HttpError ? err.status : err.code === "LIMIT_FILE_SIZE" ? 413 : 500;
    if (status === 500) console.error(err);
    const msg = status === 413 ? "Filen är för stor (max 4 MB)." : status === 500 ? `Serverfel: ${err.message}` : err.message;
    res.status(status).json({ error: msg });
  });
  return app;
}
