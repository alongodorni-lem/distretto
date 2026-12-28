import { defineConfig } from "astro/config";

const ddlProxy = {
  "/ddl": {
    target: "https://www.distrettolaghi.it",
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/ddl/, ""),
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
