import { routeRequest } from "./router.mjs";
import migratedPaths from "./migrated-paths.json" with { type: "json" };

const migrated = new Set(migratedPaths);

export default {
  fetch(request, env) {
    return routeRequest(request, env, migrated);
  },
};
