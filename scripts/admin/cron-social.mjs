import { readFile } from "node:fs/promises";
import path from "node:path";
import { refreshSocialContents } from "./refresh-social.mjs";

const STATE = path.join(path.resolve("."), "data/admin/social-state.json");
const DAYS = 30;

function minutesSince(iso) {
  const time = Date.parse(iso || "");
  if (Number.isNaN(time)) return Infinity;
  return (Date.now() - time) / 60000;
}

let state = {};
try {
  state = JSON.parse(await readFile(STATE, "utf8"));
} catch {
  state = {};
}

if (minutesSince(state.lastSuccessAt) < DAYS * 24 * 60 && !process.argv.includes("--force")) {
  console.log(JSON.stringify({
    ok: true,
    skipped: true,
    reason: `ultimo controllo social eseguito da meno di ${DAYS} giorni`,
    lastSuccessAt: state.lastSuccessAt,
  }, null, 2));
  process.exit(0);
}

const result = await refreshSocialContents({ days: DAYS });
console.log(JSON.stringify({
  ok: result.ok,
  skipped: false,
  facebook: result.facebook,
  instagram: result.instagram,
  posts: result.posts,
  errors: result.errors,
}, null, 2));
if (!result.ok) process.exit(1);
