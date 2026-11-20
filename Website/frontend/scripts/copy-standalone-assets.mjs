// Copies the static assets that `output: "standalone"` leaves out, so `npm start`
// (node .next/standalone/server.js) serves CSS, JS chunks and /public files.
import { cpSync, existsSync } from "node:fs";

if (existsSync(".next/standalone")) {
  cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
  if (existsSync("public")) cpSync("public", ".next/standalone/public", { recursive: true });
}
