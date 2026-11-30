import {
  Catch,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  Injectable,
  Module,
  OnApplicationShutdown,
  OnModuleInit,
  Param,
  Post,
  Put,
  Req,
  Res,
  StreamableFile,
} from "@nestjs/common";
import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import type { Request, Response } from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import {
  postgresStore,
  runtimeDatabaseUrl,
  runtimePhotos,
} from "./store-postgres.mjs";
import { buildId } from "./build-id.mjs";
import { ItineraryLive } from "./itinerary-live.js";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createService } from "./service.mjs";
import { nearbyCourse, searchPlaces, searchRegions } from "./nearby.mjs";

function matchesSecret(actual: unknown, expected: string | undefined) {
  if (!expected || typeof actual !== "string") return false;
  return timingSafeEqual(
    createHash("sha256").update(actual).digest(),
    createHash("sha256").update(expected).digest(),
  );
}

async function sendPush(messages: object[]) {
  const access = process.env.EXPO_ACCESS_TOKEN;
  const res = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    headers: {
      "Content-Type": "application/json",
      ...(access && { Authorization: "Bearer " + access }),
    },
    body: JSON.stringify(messages),
  });
  if (!res.ok) throw Error("Expo push " + res.status);
  const { data } = await res.json();
  return data;
}

@Injectable()
export class CoupleStore implements OnApplicationShutdown, OnModuleInit {
  readonly live = new ItineraryLive();
  private service: ReturnType<typeof createService>;
  private timer?: NodeJS.Timeout;
  private checkCloud?: () => Promise<void>;
  readonly development =
    process.env.BEHAPPY_DEV === "1" && process.env.NODE_ENV !== "production";

  constructor() {
    const directory = resolve(
      process.env.TWOCUT_DATA_DIR ||
        fileURLToPath(new URL("../../.data/", import.meta.url)),
    );
    if (process.env.RENDER && !process.env.DATABASE_URL)
      throw Error("Render에는 영구 DB 연결이 필요해요.");
    let store: string | ReturnType<typeof postgresStore>;
    if (process.env.DATABASE_URL) {
      const files = runtimePhotos(
        process.env.SUPABASE_URL,
        process.env.SUPABASE_PUBLISHABLE_KEY,
        process.env.BEHAPPY_STORAGE_EMAIL,
        process.env.BEHAPPY_STORAGE_PASSWORD,
      );
      const db = postgresStore(
        runtimeDatabaseUrl(process.env.DATABASE_URL),
        files,
      );
      store = db;
      this.checkCloud = async () => {
        try {
          await db.transaction(
            ({ all }: { all: (sql: string) => Promise<unknown> }) =>
              all(
                "SELECT r.invite_expires,s.summary FROM rooms r LEFT JOIN cycle_summaries s ON s.room=r.id LIMIT 0",
              ),
          );
        } catch (error) {
          const code =
            error instanceof Error && "code" in error ? String(error.code) : "";
          throw Error(
            "BeHappy DB 연결 확인 실패 " +
              (/^[A-Z0-9_]{1,64}$/.test(code) ? code : ""),
          );
        }
        await files.checkAccess();
      };
    } else {
      mkdirSync(directory, { recursive: true, mode: 0o700 });
      store = resolve(directory, "twocut.sqlite");
    }
    this.service = createService(
      store,
      undefined,
      sendPush,
      this.development,
      true,
    );
  }

  async onModuleInit() {
    if (this.checkCloud) await this.checkCloud();
    const tick = () =>
      void this.tick().catch(() =>
        console.error("예약 알림 점검을 다시 시도해요."),
      );
    tick();
    this.timer = setInterval(tick, 10 * 60 * 1000);
  }

  tick() {
    return this.service.tick();
  }
  async viewer(request: Request, course?: string) {
    const me = (await this.handle(
      request,
      course ? "/itineraries/" + course + "/viewer" : "/me",
      "GET",
    )) as { id: string; room: string; name: string };
    return {
      ...me,
      session: createHash("sha256")
        .update(request.headers.authorization ?? "")
        .digest("hex"),
    };
  }
  async handle(request: Request, path: string, method = request.method) {
    const viaCloudflare = request.headers["cf-ray"] !== undefined;
    if (
      process.env.DATABASE_URL &&
      path === "/rooms" &&
      !matchesSecret(request.body?.setupCode, process.env.BEHAPPY_SETUP_CODE)
    )
      throw new HttpException("공간 개설 코드를 확인해 주세요.", 403);
    if (!process.env.DATABASE_URL && viaCloudflare && path === "/rooms")
      throw new HttpException("같은 Wi-Fi에서 처음 공간을 만들어 주세요.", 403);
    // The local simulator can restart in development mode while a tunnel is running.
    if (path.startsWith("/dev/") && (!this.development || viaCloudflare))
      throw new HttpException("찾을 수 없는 요청이에요.", 404);
    const token = /^Bearer +([^\s]+)$/i.exec(
      request.headers.authorization ?? "",
    )?.[1];
    const body =
      path === "/letters/search"
        ? { query: request.query.q }
        : (request.body ?? {});
    if (typeof body !== "object" || Array.isArray(body))
      throw new HttpException("잘못된 입력이에요.", 400);
    const view = {
      legacyNotes: request.headers["x-behappy-notes"] !== "1",
      build: path === "/state/summary" ? buildId : undefined,
      ifNoneMatch: request.headers["if-none-match"],
    };
    const result = await this.service.handle(method, path, token, body, view);
    if (
      method !== "GET" &&
      (path.startsWith("/itineraries") || path === "/place-picks/course")
    ) {
      const id = result?.id || path.split("/")[2];
      if (id) this.live.changed((await this.viewer(request)).room, id);
    }
    return result;
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
    this.live.close();
    return this.service.close();
  }
}

@Catch()
export class ApiErrors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const status =
      error instanceof HttpException
        ? error.getStatus()
        : error instanceof Error &&
            "status" in error &&
            typeof error.status === "number"
          ? error.status
          : 500;
    const message =
      status >= 500
        ? "저장하지 못했어요. 잠시 후 다시 시도해 주세요."
        : status === 413
          ? "보내는 내용의 크기를 줄여 주세요."
          : status === 400 && error instanceof SyntaxError
            ? "요청 형식을 확인해 주세요."
            : error instanceof Error
              ? error.message
              : "잘못된 입력이에요.";
    response.status(status).json({ error: message });
  }
}

@Controller()
class CoupleController {
  constructor(private readonly store: CoupleStore) {}

  @Get("health")
  health(@Res({ passthrough: true }) res: Response) {
    res.setHeader("X-BeHappy-Build", buildId);
    res.setHeader(
      "X-BeHappy-Mode",
      this.store.development ? "development" : "public",
    );
    return "behappy-api";
  }

  @Get("regions")
  async regions(@Req() req: Request) {
    await this.store.viewer(req);
    return searchRegions(req.query.query, process.env.KAKAO_REST_KEY);
  }

  @Get("places")
  async places(@Req() req: Request) {
    await this.store.viewer(req);
    return searchPlaces(
      req.query.query,
      { lat: Number(req.query.lat), lng: Number(req.query.lng) },
      process.env.KAKAO_REST_KEY,
    );
  }

  @Get("nearby")
  async nearby(@Req() req: Request) {
    await this.store.viewer(req);
    return nearbyCourse(
      Number(req.query.lat),
      Number(req.query.lng),
      process.env.KAKAO_REST_KEY,
    );
  }

  @Post("rooms")
  @HttpCode(200)
  create(@Req() req: Request) {
    return this.store.handle(req, "/rooms");
  }

  @Post("join")
  @HttpCode(200)
  join(@Req() req: Request) {
    return this.store.handle(req, "/join");
  }

  @Post("recover")
  @HttpCode(200)
  recover(@Req() req: Request) {
    return this.store.handle(req, "/recover");
  }

  @Post("me/recovery")
  @HttpCode(200)
  recovery(@Req() req: Request) {
    return this.store.handle(req, "/me/recovery");
  }

  @Put("room/privacy")
  privacy(@Req() req: Request) {
    return this.store.handle(req, "/room/privacy");
  }

  @Put("comfort")
  comfort(@Req() req: Request) {
    return this.store.handle(req, "/comfort");
  }

  @Put("place-picks")
  picks(@Req() req: Request) {
    return this.store.handle(req, "/place-picks");
  }

  @Post("place-picks/course")
  @HttpCode(200)
  pickCourse(@Req() req: Request) {
    return this.store.handle(req, "/place-picks/course");
  }

  @Get("letters/search")
  searchLetters(@Req() req: Request) {
    return this.store.handle(req, "/letters/search");
  }

  @Get("letters/:id/content")
  content(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/letters/" + id + "/content");
  }

  @Put("letters/:id/bookmark")
  bookmark(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/letters/" + id + "/bookmark");
  }

  @Delete("letters/:id/bookmark")
  unbookmark(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/letters/" + id + "/bookmark");
  }

  @Get("state/summary")
  async summary(@Req() req: Request, @Res() response: Response) {
    const { tag, state } = await this.store.handle(req, "/state/summary");
    response.setHeader("ETag", tag);
    if (!state) return response.status(304).end();
    return response.json(state);
  }
  @Get("itineraries/draft")
  draft(@Req() req: Request) {
    return this.store.handle(req, "/itineraries/draft");
  }

  @Get("itineraries/:id")
  async getCourse(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/itineraries/" + id);
  }

  @Get("itineraries/:id/events")
  async stream(
    @Req() req: Request,
    @Param("id") id: string,
    @Res() res: Response,
  ) {
    this.store.live.open(await this.store.viewer(req, id), id, res);
  }
  @Post("itineraries/:id/presence")
  @HttpCode(200)
  async heartbeat(@Req() req: Request, @Param("id") id: string) {
    this.store.live.touch(await this.store.viewer(req, id), id);
    return { ok: true };
  }

  @Post("internal/reminders")
  @HttpCode(200)
  async reminders(@Req() req: Request) {
    const key = process.env.BEHAPPY_CRON_SECRET;
    if (!key || !matchesSecret(req.headers.authorization, "Bearer " + key))
      throw new HttpException("연결 정보를 확인해 주세요.", 401);
    await this.store.tick();
    return { ok: true };
  }

  @Get("state")
  state(@Req() req: Request) {
    return this.store.handle(req, "/state");
  }

  @Put("push-token")
  pushToken(@Req() req: Request) {
    return this.store.handle(req, "/push-token");
  }

  @Put("meet")
  meet(@Req() req: Request) {
    return this.store.handle(req, "/meet");
  }

  @Put("me/name")
  renameMe(@Req() req: Request) {
    return this.store.handle(req, "/me/name");
  }

  @Put("me/profile")
  editProfile(@Req() req: Request) {
    return this.store.handle(req, "/me/profile");
  }

  @Put("room/since")
  since(@Req() req: Request) {
    return this.store.handle(req, "/room/since");
  }

  @Put("room/title")
  rename(@Req() req: Request) {
    return this.store.handle(req, "/room/title");
  }

  @Put("room/home")
  home(@Req() req: Request) {
    return this.store.handle(req, "/room/home");
  }

  @Put("quiz")
  quiz(@Req() req: Request) {
    return this.store.handle(req, "/quiz");
  }

  @Post("plans")
  @HttpCode(200)
  plan(@Req() req: Request) {
    return this.store.handle(req, "/plans");
  }

  @Put("plans/:id/done")
  finishPlan(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/plans/" + id + "/done");
  }

  @Put("plans/:id")
  answerPlan(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/plans/" + id);
  }

  @Post("itineraries")
  @HttpCode(200)
  addItinerary(@Req() req: Request) {
    return this.store.handle(req, "/itineraries");
  }

  @Put("itineraries/:id")
  editItinerary(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/itineraries/" + id);
  }

  @Delete("itineraries/:id")
  removeItinerary(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/itineraries/" + id);
  }

  @Post("dev/partner-token")
  @HttpCode(200)
  devPartner(@Req() req: Request) {
    return this.store.handle(req, "/dev/partner-token");
  }

  @Post("nudge")
  @HttpCode(200)
  nudge(@Req() req: Request) {
    return this.store.handle(req, "/nudge");
  }

  @Post("marks")
  @HttpCode(200)
  addMark(@Req() req: Request) {
    return this.store.handle(req, "/marks");
  }

  @Put("marks/:id")
  editMark(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/marks/" + id);
  }

  @Delete("cycle/summary")
  stopCycleSharing(@Req() req: Request) {
    return this.store.handle(req, "/cycle/summary");
  }

  @Put("cycle/summary")
  refreshCycle(@Req() req: Request) {
    return this.store.handle(req, "/cycle/summary");
  }

  @Put("cycle")
  saveCycle(@Req() req: Request) {
    return this.store.handle(req, "/cycle");
  }

  @Put("me/note-key")
  noteKey(@Req() req: Request) {
    return this.store.handle(req, "/me/note-key");
  }

  @Put("likes/:id/seal")
  sealLike(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/likes/" + id + "/seal");
  }

  @Put("letters/:id/sticker")
  sticker(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/letters/" + id + "/sticker");
  }

  @Post("likes")
  @HttpCode(200)
  addLike(@Req() req: Request) {
    return this.store.handle(req, "/likes");
  }

  @Put("likes/:id")
  editLike(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/likes/" + id);
  }

  @Delete("likes/:id")
  removeLike(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/likes/" + id);
  }

  @Delete("marks/:id")
  removeMark(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/marks/" + id);
  }

  @Post("foods")
  @HttpCode(200)
  addFood(@Req() req: Request) {
    return this.store.handle(req, "/foods");
  }

  @Delete("foods/:id")
  removeFood(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/foods/" + id);
  }

  @Post("wishes")
  @HttpCode(200)
  addWish(@Req() req: Request) {
    return this.store.handle(req, "/wishes");
  }

  @Post("expressions")
  @HttpCode(200)
  addExpression(@Req() req: Request) {
    return this.store.handle(req, "/expressions");
  }

  @Put("expressions/:id")
  editExpression(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/expressions/" + id);
  }

  @Delete("expressions/:id")
  deleteExpression(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/expressions/" + id);
  }

  @Put("wishes/:id")
  markWish(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/wishes/" + id);
  }

  @Put("answers")
  answer(@Req() req: Request) {
    return this.store.handle(req, "/answers");
  }

  @Put("meal-preference")
  mealPreference(@Req() req: Request) {
    return this.store.handle(req, "/meal-preference");
  }

  @Post("photos")
  @HttpCode(200)
  upload(@Req() req: Request) {
    return this.store.handle(req, "/photos");
  }

  @Get("photos/:id")
  async photo(
    @Req() req: Request,
    @Param("id") id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const photo = await this.store.handle(
      req,
      "/photos/" + id + (req.query.size === "small" ? "/thumbnail" : ""),
    );
    if (!("bytes" in photo) || !photo.bytes)
      throw new HttpException("사진을 찾을 수 없어요.", 404);
    res.type(photo.mime);
    return new StreamableFile(Buffer.from(photo.bytes));
  }

  @Put("photos/:id/saved")
  savePlace(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/photos/" + id + "/saved");
  }

  @Post("letters")
  @HttpCode(200)
  letter(@Req() req: Request) {
    return this.store.handle(req, "/letters");
  }

  @Get("letters/:id/strokes")
  strokes(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, `/letters/${id}/strokes`);
  }

  // open (a condition letter) or read (mark it read); the service checks which.
  @Post("letters/:id/:action")
  @HttpCode(200)
  letterAction(
    @Req() req: Request,
    @Param("id") id: string,
    @Param("action") action: string,
  ) {
    return this.store.handle(req, `/letters/${id}/${action}`);
  }

  @Put("posts/:id")
  editPost(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/posts/" + id);
  }

  @Delete("posts/:id")
  removePost(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/posts/" + id);
  }

  @Put("letters/:id")
  editLetter(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/letters/" + id);
  }

  @Delete("letters/:id")
  removeLetter(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/letters/" + id);
  }

  @Post("dates")
  @HttpCode(200)
  date(@Req() req: Request) {
    return this.store.handle(req, "/dates");
  }

  @Put("dates/:id")
  editDate(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/dates/" + id);
  }

  @Delete("dates/:id")
  removeDate(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/dates/" + id);
  }

  @Put("dates/:id/review")
  review(@Req() req: Request, @Param("id") id: string) {
    return this.store.handle(req, "/dates/" + id + "/review");
  }
}

@Module({ controllers: [CoupleController], providers: [CoupleStore] })
export class AppModule {}
