import { database } from "./db.ts";
import { server } from "./server.ts";
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile();
const args = process.argv;
if (process.env.MODE !== "demo" || process.env.NODE_ENV === "production")
  throw Error("Local demo only. Copy .env.example to .env");
const play = args.includes("--story");
const close = await database(play ? "story" : "demo", args.includes("--reset"));
if (play) {
  try {
    await (await import("./story.ts")).story();
  } catch (e) {
    await close();
    throw e;
  }
  console.log(
    "Temporary story · Day 7 · Sign in as omar · Changes disappear on exit",
  );
}
if (args.includes("--seed") || args.includes("--reset")) await close();
else {
  const app = server(process.env.SITE_URL, process.env.PUBLIC_INDEX === "true");
  if (args.includes("--dev")) {
    const vite = await import("vite");
    const dev = await vite.createServer({
      server: {
        fs: {
          deny: [
            "**/.data/**",
            "**/.env*",
            "**/.git/**",
            "**/attachments/**",
            "**/test-results/**",
          ],
        },
        port: 5173,
        host: "127.0.0.1",
        proxy: {
          "^/(api|app|report|check|how-it-works|assets|health|sitemap|robots|$)":
            "http://127.0.0.1:" + Number(process.env.PORT || 3000),
        },
      },
    });
    await dev.listen();
  }
  const listener = app.listen(
    Number(process.env.PORT || 3000),
    "127.0.0.1",
    () => console.log("Phir Se Karachi ready"),
  );
  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    await new Promise<void>((resolve) => listener.close(() => resolve()));
    await close();
    process.exit(0);
  };
  for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, shutdown);
}
