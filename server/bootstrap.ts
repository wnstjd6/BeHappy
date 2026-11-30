import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { Request, Response, NextFunction } from "express";
import { publicAccessBudget } from "./public-access.js";
import { AppModule, ApiErrors, CoupleStore } from "./app.module.js";

export async function createApi() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: false,
    bodyParser: false,
  });
  app.disable("x-powered-by");
  const retryAfter = publicAccessBudget();
  const publicPaths = new Set(["/rooms", "/join", "/recover"]);
  app.use((req: Request, response: Response, next: NextFunction) => {
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    const path = req.path.toLowerCase().replace(/\/+$/, "");
    if (req.method === "POST" && publicPaths.has(path)) {
      const seconds = retryAfter(path, req.socket.remoteAddress ?? "local");
      if (seconds) {
        response.setHeader("Retry-After", seconds);
        response.status(429).json({ error: "잠시 후 다시 시도해 주세요." });
        return;
      }
    }
    next();
  });
  // Only photo uploads and letter handwriting can legitimately need a large JSON body.
  const large = (req: Request) => {
    const path = req.path.toLowerCase().replace(/\/+$/, "");
    return (
      (req.method === "POST" && (path === "/photos" || path === "/letters")) ||
      (req.method === "PUT" && /^\/letters\/[^/]+$/.test(path))
    );
  };
  const store = app.get(CoupleStore);
  app.use(async (req: Request, res: Response, next: NextFunction) => {
    if (large(req)) {
      try {
        await store.handle(req, "/me", "GET");
      } catch (e) {
        const status =
          e instanceof Error && "status" in e && e.status === 401 ? 401 : 503;
        res
          .status(status)
          .json({
            error:
              status === 401
                ? "연결 정보를 다시 확인해 주세요."
                : "잠시 후 다시 시도해 주세요.",
          });
        return;
      }
    }
    next();
  });
  app.useBodyParser("json", {
    limit: "24kb",
    type: (request) => {
      const req = request as Request;
      return !large(req) && !!req.is("application/json");
    },
  });
  app.useBodyParser("json", { limit: "12mb" });
  app.useGlobalFilters(new ApiErrors());
  return app;
}
