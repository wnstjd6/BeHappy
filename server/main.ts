import { createApi } from "./bootstrap.js";

const app = await createApi();
app.enableShutdownHooks();
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 4318);
await app.listen(port, host);
console.log(`BeHappy NestJS API · http://${host}:${port}`);
