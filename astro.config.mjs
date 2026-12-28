import { defineConfig } from "astro/config";

const ddlProxy = {
  "/ddl": {
    target: "https://www.distrettolaghi.it",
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
  site: "https://distretto.onrender.com",
  output: "static",
  vite: {
    server: { proxy: ddlProxy },
    preview: { proxy: ddlProxy },
  },
});
