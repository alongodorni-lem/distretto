import { defineConfig } from "astro/config";

const drupalBase = (process.env.DRUPAL_BASE_URL || process.env.DRUPAL_ORIGIN || "https://www.distrettolaghi.it").replace(/\/+$/, "");
const site = process.env.PUBLIC_SITE_ENV === "production"
  ? (process.env.PUBLIC_SITE_URL || "https://www.lagomaggiore.it")
  : (process.env.STAGING_URL || "https://distretto.onrender.com");

const ddlProxy = {
  "/ddl": {
    target: drupalBase,
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/ddl/, ""),
  },
  "/neveitalia": {
    target: "https://www.neveitalia.it",
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/neveitalia/, ""),
  },
  "/arpa": {
    target: "https://www.arpa.piemonte.it",
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/arpa/, ""),
  },
};

export default defineConfig({
  site,
  output: "static",
  vite: {
    server: { proxy: ddlProxy },
    preview: { proxy: ddlProxy },
  },
});
