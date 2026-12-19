import type { Connect, Plugin } from "vite";
import { unlockStatus } from "./checkPassword";

function readBody(req: Connect.IncomingMessage, limit = 2048): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("too-large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

/**
 * Checks the password against BASH_CREATOR_PASSWORD in the server process.
 * The value is not copied into the built JavaScript.
 */
export function passwordGatePlugin(): Plugin {
  const handle: Connect.NextHandleFunction = (req, res, next) => {
    const path = (req.url ?? "").split("?")[0];
    if (path !== "/api/unlock") {
      next();
      return;
    }
    if (req.method !== "POST") {
      res.statusCode = 404;
      res.end();
      return;
    }
    void readBody(req)
      .then((raw) => {
        let submitted = "";
        try {
          const body = JSON.parse(raw) as { password?: unknown };
          submitted = typeof body.password === "string" ? body.password : "";
        } catch {
          submitted = "";
        }
        const status = unlockStatus(submitted, process.env.BASH_CREATOR_PASSWORD);
        res.statusCode = status;
        res.setHeader("content-type", "application/json");
        res.setHeader("cache-control", "no-store");
        res.end(JSON.stringify({ ok: status === 200 }));
      })
      .catch(() => {
        if (res.writableEnded) return;
        res.statusCode = 400;
        res.setHeader("content-type", "application/json");
        res.setHeader("cache-control", "no-store");
        res.end(JSON.stringify({ ok: false }));
      });
  };

  return {
    name: "bash-creator-password",
    configureServer(server) {
      server.middlewares.use(handle);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handle);
    },
  };
}
