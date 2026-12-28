function trimUrl(value, fallback) {
  return String(value || fallback).replace(/\/+$/, "");
}

export function loadDomains(env = process.env) {
  const drupalBase = trimUrl(env.DRUPAL_BASE_URL || env.DRUPAL_ORIGIN, "https://www.distrettolaghi.it");
  return {
    publicSiteUrl: trimUrl(env.PUBLIC_SITE_URL, "https://www.lagomaggiore.it"),
    legacySiteUrl: trimUrl(env.LEGACY_SITE_URL, "https://www.distrettolaghi.it"),
    drupalBaseUrl: drupalBase,
    futureDrupalOrigin: trimUrl(env.FUTURE_DRUPAL_ORIGIN, "https://cms.distrettolaghi.it"),
    stagingUrl: trimUrl(env.STAGING_URL, "https://distretto.onrender.com"),
    siteEnv: env.PUBLIC_SITE_ENV || "staging",
    allowIndex: env.PUBLIC_SITE_ENV === "production" && env.PUBLIC_ALLOW_INDEX === "true",
  };
}

export function canonicalOrigin(domains = loadDomains()) {
  return domains.siteEnv === "production" ? domains.publicSiteUrl : domains.stagingUrl;
}

export function drupalOrigin(domains = loadDomains()) {
  return domains.drupalBaseUrl;
}
