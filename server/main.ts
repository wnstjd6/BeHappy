import { existsSync } from "node:fs";
import { createApi } from "./bootstrap.js";

// Local secrets such as KAKAO_REST_KEY live in server/.env (git-ignored).
const env = new URL("../.env", import.meta.url);
if (existsSync(env)) process.loadEnvFile(env);

const app = await createApi();
app.enableShutdownHooks();
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 4318);
await app.listen(port, host);
console.log(`BeHappy NestJS API · http://${host}:${port}`);
