export function deployHookConfigured() {
  return Boolean(process.env.RENDER_DEPLOY_HOOK_URL);
}

export async function triggerDeployHook({ reason = "drupal-sync" } = {}) {
  const url = process.env.RENDER_DEPLOY_HOOK_URL;
  if (!url) return { skipped: true, reason: "RENDER_DEPLOY_HOOK_URL assente" };
  if (process.env.RENDER_DEPLOY_HOOK_DISABLE === "true") {
    return { skipped: true, reason: "deploy hook disabilitato" };
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("RENDER_DEPLOY_HOOK_URL non è un URL valido");
  }
  if (parsed.protocol !== "https:") throw new Error("Il Deploy Hook deve usare HTTPS");
  const response = await fetch(parsed, {
    method: "POST",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    throw new Error(`Deploy Hook HTTP ${response.status}`);
  }
  return { skipped: false, status: response.status, reason };
}
