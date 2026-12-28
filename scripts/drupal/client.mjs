import { loadDomains } from "../lib/domains.mjs";

const ORIGIN = loadDomains().drupalBaseUrl;
const MAX_CONCURRENT = 2;

let active = 0;
const queue = [];

function schedule(task) {
  return new Promise((resolve, reject) => {
    queue.push({ task, resolve, reject });
    pump();
  });
}

function pump() {
  while (active < MAX_CONCURRENT && queue.length) {
    const job = queue.shift();
    active += 1;
    job
      .task()
      .then(job.resolve, job.reject)
      .finally(() => {
        active -= 1;
        pump();
      });
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function drupalOrigin() {
  return ORIGIN;
}

export async function drupalGet(pathOrUrl, { retries = 3 } = {}) {
  return schedule(async () => {
    const url = pathOrUrl.startsWith("http") ? new URL(pathOrUrl) : new URL(pathOrUrl, ORIGIN);
    if (url.origin !== new URL(ORIGIN).origin) {
      throw new Error(`Origine non consentita: ${url.origin}`);
    }
    let lastError;
    for (let attempt = 1; attempt <= retries; attempt += 1) {
      try {
        const response = await fetch(url, {
          headers: { Accept: "application/vnd.api+json" },
          signal: AbortSignal.timeout(25000),
          redirect: "error",
        });
        const text = await response.text();
        let json = null;
        try {
          json = JSON.parse(text);
        } catch {
          json = null;
        }
        if (!response.ok) {
          const detail = json?.errors?.[0]?.detail || text.slice(0, 180);
          const error = new Error(`HTTP ${response.status} ${detail}`);
          error.status = response.status;
          throw error;
        }
        await sleep(120);
        return json;
      } catch (error) {
        lastError = error;
        if (attempt < retries) await sleep(400 * attempt * attempt);
      }
    }
    throw lastError;
  });
}

export async function* paginate(firstPath) {
  let next = firstPath;
  while (next) {
    const payload = await drupalGet(next);
    yield payload;
    const href = payload?.links?.next?.href;
    if (!href) break;
    const nextUrl = new URL(href, ORIGIN);
    if (nextUrl.origin !== new URL(ORIGIN).origin) {
      throw new Error(`Paginazione fuori origine: ${nextUrl.origin}`);
    }
    next = nextUrl.pathname + nextUrl.search;
  }
}
