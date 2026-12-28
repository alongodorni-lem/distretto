const LANGS = new Set(["it", "en", "fr", "de"]);
const FOREIGN = new Set(["en", "fr", "de"]);
const STATIC_PREFIXES = ["/sites/", "/themes/", "/modules/", "/core/", "/libraries/", "/misc/"];
const STATIC_EXT = /\.(?:css|js|mjs|map|png|jpe?g|gif|webp|svg|ico|pdf|zip|docx?|xlsx?|pptx?|mp4|webm|woff2?)$/i;
const PORTAL_ASSETS = new Set(["/portal.js", "/logo.svg", "/favicon.ico", "/robots.txt", "/sitemap.xml", "/hero-isole-di-luce.jpg"]);
const PROTECTED = [
  /^\/(?:it\/|en\/|fr\/|de\/)?admin(?:\/|$)/i,
  /^\/(?:it\/|en\/|fr\/|de\/)?user(?:\/|$)/i,
  /^\/(?:it\/|en\/|fr\/|de\/)?jsonapi(?:\/|$)/i,
  /^\/(?:it\/|en\/|fr\/|de\/)?oauth(?:\/|$)/i,
  /^\/node\/add(?:\/|$)/i,
  /^\/(?:it\/|en\/|fr\/|de\/)?api(?:\/|$)/i,
  /^\/(?:it\/|en\/|fr\/|de\/)?system(?:\/|$)/i,
];

export function defaultConfig(env = {}) {
  return {
    publicSiteUrl: trim(env.PUBLIC_SITE_URL || "https://www.lagomaggiore.it"),
    legacySiteUrl: trim(env.LEGACY_SITE_URL || "https://www.distrettolaghi.it"),
    drupalBaseUrl: trim(env.DRUPAL_BASE_URL || env.DRUPAL_ORIGIN || "https://www.distrettolaghi.it"),
    futureDrupalOrigin: trim(env.FUTURE_DRUPAL_ORIGIN || "https://cms.distrettolaghi.it"),
    stagingUrl: trim(env.STAGING_URL || env.RENDER_ORIGIN || "https://distretto.onrender.com"),
    renderOrigin: trim(env.RENDER_ORIGIN || env.STAGING_URL || "https://distretto.onrender.com"),
    cmsReady: String(env.CMS_READY || "") === "true",
    localHosts: new Set([
      "127.0.0.1",
      "localhost",
      "www.lagomaggiore.local",
      "lagomaggiore.local",
      ...(String(env.SIMULATION || "") === "true" ? ["www.lagomaggiore.it"] : []),
    ]),
  };
}

function trim(value) {
  return String(value || "").replace(/\/+$/, "");
}

function hostOf(url) {
  return url.hostname.replace(/\.$/, "").toLowerCase();
}

function apex(host) {
  return host.replace(/^www\./, "");
}

export function normalizePath(pathname) {
  if (!pathname) return "/";
  const clean = pathname.replace(/\/{2,}/g, "/");
  return clean.length > 1 ? clean.replace(/\/+$/, "") || "/" : "/";
}

export function languageOf(pathname) {
  const first = normalizePath(pathname).split("/").filter(Boolean)[0];
  return LANGS.has(first) ? first : "";
}

export function isProtected(pathname) {
  return PROTECTED.some((rule) => rule.test(pathname));
}

export function isStaticAsset(pathname) {
  return STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix)) || STATIC_EXT.test(pathname);
}

export function isPortalAsset(pathname) {
  return PORTAL_ASSETS.has(pathname) || pathname.startsWith("/_astro/") || pathname.startsWith("/ddl/") || pathname.startsWith("/neveitalia/") || pathname.startsWith("/arpa/");
}

export function isMigratedPath(pathname, migrated = new Set()) {
  const path = normalizePath(pathname);
  if (path === "/" || path === "/it" || path === "/en" || path === "/fr" || path === "/de") return true;
  if (isPortalAsset(path)) return true;
  return migrated.has(path);
}

function isLocalHost(host, config) {
  return config.localHosts.has(host) || host.endsWith(".local");
}

function publicHost(config) {
  return new URL(config.publicSiteUrl).hostname.toLowerCase();
}

function legacyApex(config) {
  return apex(new URL(config.legacySiteUrl).hostname.toLowerCase());
}

function canonicalLocation(path, search, config) {
  const normalized = normalizePath(path);
  return `${config.publicSiteUrl}${normalized === "/" ? "/" : normalized}${search || ""}`;
}

function needsCanonicalRedirect(url, config) {
  const host = hostOf(url);
  if (isLocalHost(host, config)) return false;
  const targetHost = publicHost(config);
  const legacy = legacyApex(config);
  const stagingHost = new URL(config.stagingUrl).hostname.toLowerCase();
  if (host === stagingHost) return false;
  const httpsRequired = url.protocol !== "https:";
  const hostIsLegacy = host === legacy || host === `www.${legacy}`;
  const hostIsApexPublic = host === apex(targetHost);
  const hostIsPublic = host === targetHost;
  if (hostIsLegacy || hostIsApexPublic) return true;
  if (hostIsPublic && httpsRequired) return true;
  return false;
}

export function classifyRequest(requestUrl, config, migrated = new Set()) {
  const url = new URL(requestUrl);
  const host = hostOf(url);
  const path = normalizePath(url.pathname);
  const search = url.search || "";
  const cmsOrigin = config.cmsReady ? config.futureDrupalOrigin : config.drupalBaseUrl;
  const stagingHost = new URL(config.stagingUrl).hostname.toLowerCase();

  if (needsCanonicalRedirect(url, config)) {
    return { action: "redirect", status: 301, location: canonicalLocation(path, search, config), reason: "canonical-host" };
  }

  if (host === stagingHost) {
    return { action: "origin", origin: config.renderOrigin, path, search, reason: "staging" };
  }

  if (isProtected(path)) {
    return { action: "block", status: 403, reason: "protected" };
  }

  if (isStaticAsset(path) && !isPortalAsset(path)) {
    return { action: "origin", origin: cmsOrigin, path, search, reason: "asset" };
  }

  const lang = languageOf(path);
  if (FOREIGN.has(lang) && path !== `/${lang}`) {
    return { action: "origin", origin: cmsOrigin, path, search, reason: "foreign-drupal" };
  }

  if (isMigratedPath(path, migrated)) {
    return { action: "origin", origin: config.renderOrigin, path, search, reason: "migrated" };
  }

  return { action: "origin", origin: cmsOrigin, path, search, reason: "unmigrated-drupal" };
}

export function preventLoop(decision, requestUrl, config) {
  if (decision.action !== "redirect") return decision;
  const from = new URL(requestUrl);
  const to = new URL(decision.location);
  if (from.href === to.href) {
    return {
      action: "origin",
      origin: config.renderOrigin,
      path: normalizePath(from.pathname),
      search: from.search,
      reason: "loop-prevented",
    };
  }
  const toHost = hostOf(to);
  const fromHost = hostOf(from);
  const legacy = legacyApex(config);
  if ((toHost === legacy || toHost === `www.${legacy}`) && (fromHost === publicHost(config) || fromHost === apex(publicHost(config)))) {
    return {
      action: "origin",
      origin: config.renderOrigin,
      path: normalizePath(from.pathname),
      search: from.search,
      reason: "loop-prevented",
    };
  }
  return decision;
}

export async function routeRequest(request, env = {}, migrated = new Set()) {
  const config = defaultConfig(env);
  const decision = preventLoop(classifyRequest(request.url, config, migrated), request.url, config);
  if (decision.action === "block") {
    return new Response("Forbidden", { status: 403, headers: { "cache-control": "no-store" } });
  }
  if (decision.action === "redirect") {
    return new Response(null, {
      status: 301,
      headers: {
        Location: decision.location,
        "Cache-Control": "public, max-age=3600",
        "X-Migration-Route": decision.reason,
      },
    });
  }
  const target = new URL(`${decision.path}${decision.search}`, `${decision.origin}/`);
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.set("x-forwarded-host", new URL(request.url).host);
  headers.set("x-migration-route", decision.reason);
  const upstream = await fetch(target, {
    method: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
    redirect: "manual",
  });
  const outHeaders = new Headers(upstream.headers);
  outHeaders.set("X-Migration-Route", decision.reason);
  outHeaders.set("X-Migration-Origin", decision.origin);
  return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
}
