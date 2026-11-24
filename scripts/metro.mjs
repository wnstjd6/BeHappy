import { spawn } from "node:child_process";
import { createConnection } from "node:net";
import { fileURLToPath } from "node:url";
import { realpathSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";

const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const port = 8431;
// Metro --localhost may bind only ::1, so let Node try both families.
const origin = `http://localhost:${port}`;

async function isBeHappy() {
  try {
    const response = await fetch(origin + "/status", {
      signal: AbortSignal.timeout(800),
    });
    const project = decodeURI(
      response.headers.get("x-react-native-project-root") || "",
    );
    return (
      project === root && (await response.text()) === "packager-status:running"
    );
  } catch {
    return false;
  }
}

function occupied() {
  return new Promise((resolve) => {
    const socket = createConnection(port, "localhost");
    socket.setTimeout(500);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
}

if (process.argv.includes("--check")) {
  process.exit((await isBeHappy()) ? 0 : 1);
}
if (
  process.argv.includes("--require-free") ||
  process.argv.includes("--allow-own")
) {
  if (!(await occupied())) process.exit(0);
  if (await isBeHappy()) {
    if (process.argv.includes("--allow-own")) process.exit(0);
    console.error(
      "BeHappy Metro가 이미 8431에서 실행 중입니다. F5로 기존 서버에 연결할 수 있습니다.",
    );
  } else {
    console.error("8431 포트를 다른 프로세스가 사용 중입니다.");
  }
  process.exit(1);
}
if (await isBeHappy()) {
  console.log(`BeHappy Metro가 이미 실행 중입니다. ${origin}`);
} else if (await occupied()) {
  console.error(`BeHappy 전용 포트 ${port}를 다른 프로세스가 사용 중입니다.`);
  process.exitCode = 1;
} else {
  const cli = fileURLToPath(
    new URL("../node_modules/expo/bin/cli", import.meta.url),
  );
  const child = spawn(
    process.execPath,
    [cli, "start", "--localhost", "--port", String(port)],
    {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
      // The simulator app dials 127.0.0.1, so make "localhost" bind IPv4 first.
      env: {
        ...process.env,
        EXPO_NO_TELEMETRY: "1",
        NODE_OPTIONS: [process.env.NODE_OPTIONS, "--dns-result-order=ipv4first"]
          .filter(Boolean)
          .join(" "),
      },
    },
  );
  child.stdout.pipe(process.stdout);
  child.stderr.pipe(process.stderr);
  process.on("SIGTERM", () => child.kill("SIGTERM"));
  process.on("SIGINT", () => child.kill("SIGINT"));
  const ended = new Promise((resolve) =>
    child.once("exit", (code) => resolve(code ?? 1)),
  );
  for (
    let i = 0;
    i < 120 && child.exitCode === null && child.signalCode === null;
    i++
  ) {
    if (await isBeHappy()) {
      console.log(`BeHappy Metro · ${origin}`);
      break;
    }
    await delay(500);
  }
  if (
    child.exitCode === null &&
    child.signalCode === null &&
    !(await isBeHappy())
  )
    child.kill("SIGTERM");
  process.exitCode = await ended;
}
