function trimUrl(value: string | undefined, fallback: string) {
  return String(value || fallback).replace(/\/+$/, "");
}

export const domains = {
  publicSiteUrl: trimUrl(import.meta.env.PUBLIC_SITE_URL, "https://www.lagomaggiore.it"),
  legacySiteUrl: trimUrl(import.meta.env.LEGACY_SITE_URL, "https://www.distrettolaghi.it"),
  drupalBaseUrl: trimUrl(import.meta.env.DRUPAL_BASE_URL || import.meta.env.DRUPAL_ORIGIN, "https://www.distrettolaghi.it"),
  futureDrupalOrigin: trimUrl(import.meta.env.FUTURE_DRUPAL_ORIGIN, "https://cms.distrettolaghi.it"),
  stagingUrl: trimUrl(import.meta.env.STAGING_URL, "https://distretto.onrender.com"),
  siteEnv: import.meta.env.PUBLIC_SITE_ENV || "staging",
};

export function allowIndex() {
  return domains.siteEnv === "production" && import.meta.env.PUBLIC_ALLOW_INDEX === "true";
}

export function canonicalOrigin() {
  return domains.siteEnv === "production" ? domains.publicSiteUrl : domains.stagingUrl;
}

export function absoluteUrl(path: string, origin = canonicalOrigin()) {
  return new URL(path || "/", origin).href;
}

export function languageFromPath(path: string) {
  const first = String(path || "/").split("/").filter(Boolean)[0];
  return first === "en" || first === "fr" || first === "de" || first === "it" ? first : "it";
}
