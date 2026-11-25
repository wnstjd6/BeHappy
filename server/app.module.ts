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
  Param,
  Post,
  Put,
  Req,
  Res,
  StreamableFile,
} from "@nestjs/common";
import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import type { Request, Response } from "express";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createService } from "./service.mjs";
import { nearbyCourse, searchPlaces, searchRegions } from "./nearby.mjs";

// shortcut: ignores Expo push receipts, so dead tokens stay until the app re-registers.
async function sendPush(messages: object[]) {
  try {
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(messages),
    });
    if (!res.ok) console.error("Expo push", res.status, await res.text());
  } catch (error) {
    console.error("Expo push", error);
  }
}

@Injectable()
export class CoupleStore implements OnApplicationShutdown {
  private service: ReturnType<typeof createService>;
  private timer: NodeJS.Timeout;

  constructor() {
    const directory = resolve(
      process.env.TWOCUT_DATA_DIR ||
        fileURLToPath(new URL("../../.data/", import.meta.url)),
    );
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    this.service = createService(
      resolve(directory, "twocut.sqlite"),
      undefined,
      (messages) => void sendPush(messages),
      process.env.BEHAPPY_DEV === "1",
    );
    this.service.tick();
    this.timer = setInterval(() => this.service.tick(), 10 * 60 * 1000);
  }

  handle(request: Request, path: string) {
    const token = request.headers.authorization?.replace(/^Bearer /, "");
    const body = request.body ?? {};
    if (typeof body !== "object" || Array.isArray(body))
      throw new HttpException("잘못된 입력이에요.", 400);
    return this.service.handle(request.method, path, token, body);
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
    this.service.close();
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
          ? "8MB 이하의 사진을 선택해 주세요."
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
  health() {
    return "behappy-api";
  }

  @Get("regions")
  regions(@Req() req: Request) {
    this.store.handle(req, "/me");
    return searchRegions(req.query.query, process.env.KAKAO_REST_KEY);
  }

  @Get("places")
  places(@Req() req: Request) {
    this.store.handle(req, "/me");
    return searchPlaces(
      req.query.query,
      { lat: Number(req.query.lat), lng: Number(req.query.lng) },
      process.env.KAKAO_REST_KEY,
    );
  }

  @Get("nearby")
  nearby(@Req() req: Request) {
    this.store.handle(req, "/me");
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
  photo(
    @Req() req: Request,
    @Param("id") id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const photo = this.store.handle(req, "/photos/" + id);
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
