import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { Request, Response, NextFunction } from "express";
import { AppModule, ApiErrors } from "./app.module.js";

export async function createApi() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: false,
  });
  app.disable("x-powered-by");
  app.use((_: Request, response: Response, next: NextFunction) => {
    response.setHeader("Cache-Control", "private, no-store");
    next();
  });
  app.useBodyParser("json", { limit: "12mb" });
  app.useGlobalFilters(new ApiErrors());
  return app;
}
