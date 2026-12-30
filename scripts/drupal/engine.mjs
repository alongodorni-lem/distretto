import path from "node:path";
import { eventStatus, romeToday } from "../lib/event-rules.mjs";
import {
  ARCHIVE_ROOT,
  LOG_ROOT,
  ensureDirs,
  loadTypeArchive,
  readJson,
  saveTypeArchive,
  writeJsonAtomic,
} from "../lib/archive-io.mjs";
import { drupalGet, drupalOrigin, paginate } from "./client.mjs";
import { CONTENT_TYPES, LIST_FIELDS, SYNC_LANGS, queryFor } from "./fields.mjs";
import { changedValue, indexIncluded, normalize } from "./normalize.mjs";
import { attachDrupalCategories } from "./categories.mjs";
import { acquireLock, releaseLock } from "./lock.mjs";
import {
  applyOverrides,
  assertProtectedUnchanged,
  loadOverrides,
  mergeDrupalItem,
  snapshotProtectedFiles,
} from "./preserve.mjs";
import { appendSyncLog, calendarChanged, loadState, saveState } from "./state.mjs";
import { loadRemoteState, postgresConfigured, saveRemoteArchive, saveRemoteState } from "./pg-store.mjs";
import { triggerDeployHook } from "./deploy-hook.mjs";

const OVERLAP_MS = 2 * 60 * 1000;
const PAGE_LIMIT = 50;

function isoMinus(iso, ms) {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  return new Date(time - ms).toISOString();
}

function drupalTimestamp(iso) {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  return String(Math.floor(time / 1000));
}

function fingerprint(item) {
  return JSON.stringify({
    title: item.title,
    alias: item.alias,
    path: item.path,
    changed: item.changed,
    status: item.status,
    image: item.image,
    start: item.start,
    end: item.end,
    lang: item.lang,
    bodyHtml: item.bodyHtml,
  });
}

async function drupalReachable() {
  const payload = await drupalGet("/it/jsonapi", { retries: 2 });
  return Boolean(payload?.links || payload?.jsonapi);
}

function typeParams(type, lang, extra = {}) {
  const query = queryFor(type);
  const params = new URLSearchParams();
  params.set("page[limit]", String(PAGE_LIMIT));
  params.set(`fields[node--${type}]`, extra.fields || query.fields);
  if (!extra.fields && query.include) params.set("include", query.include);
  params.set("filter[langcode]", lang);
  if (extra.since) {
    const stamp = drupalTimestamp(extra.since);
    if (!stamp) throw new Error(`Timestamp di sincronizzazione non valido: ${extra.since}`);
    params.set("filter[recent][condition][path]", "changed.value");
    params.set("filter[recent][condition][operator]", ">=");
    params.set("filter[recent][condition][value]", stamp);
    params.set("sort", "changed.value");
  }
  return params;
}

async function collectNodes(type, lang, extra = {}) {
  const prefix = lang === "it" ? "/it" : `/${lang}`;
  const collected = [];
  for await (const payload of paginate(`${prefix}/jsonapi/node/${type}?${typeParams(type, lang, extra)}`)) {
    const included = indexIncluded(payload.included);
    for (const node of payload.data || []) collected.push({ node, included });
  }
  return collected;
}

async function fetchNode(type, uuid, lang) {
  const query = queryFor(type);
  const params = new URLSearchParams();
  params.set(`fields[node--${type}]`, query.fields);
  if (query.include) params.set("include", query.include);
  const prefix = lang === "it" ? "/it" : `/${lang}`;
  try {
    const payload = await drupalGet(`${prefix}/jsonapi/node/${type}/${uuid}?${params}`);
    return { node: payload.data, included: indexIncluded(payload.included) };
  } catch (error) {
    if (error.status === 404) return { missing: true };
    throw error;
  }
}

async function listPublished(type, lang) {
  const rows = [];
  const prefix = lang === "it" ? "/it" : `/${lang}`;
  const params = typeParams(type, lang, { fields: LIST_FIELDS });
  for await (const payload of paginate(`${prefix}/jsonapi/node/${type}?${params}`)) {
    for (const node of payload.data || []) {
      rows.push({
        uuid: node.id,
        status: node.attributes?.status !== false,
        changed: changedValue(node.attributes),
        created: node.attributes?.created || "",
        alias: node.attributes?.path?.alias || "",
        lang: node.attributes?.langcode || lang,
        title: node.attributes?.title || "",
      });
    }
  }
  return rows;
}

async function changedFiles(since) {
  if (!since) return [];
  const files = [];
  const params = new URLSearchParams();
  params.set("page[limit]", String(PAGE_LIMIT));
  params.set("fields[file--file]", "filename,uri,changed,created");
  const stamp = drupalTimestamp(since);
  if (!stamp) throw new Error(`Timestamp media non valido: ${since}`);
  params.set("filter[recent][condition][path]", "changed.value");
  params.set("filter[recent][condition][operator]", ">=");
  params.set("filter[recent][condition][value]", stamp);
  try {
    for await (const payload of paginate(`/it/jsonapi/file/file?${params}`)) {
      for (const file of payload.data || []) {
        files.push({
          uuid: file.id,
          filename: file.attributes?.filename || "",
          url: file.attributes?.uri?.url || "",
          changed: changedValue(file.attributes),
        });
      }
    }
  } catch (error) {
    const wrapped = new Error(`Elenco media non riuscito: ${error.message}`);
    wrapped.cause = error;
    throw wrapped;
  }
  return files;
}

function itemUsesFile(item, file) {
  const hay = [item.image, ...(item.gallery || []).map((entry) => (typeof entry === "string" ? entry : entry.url || entry.filename || ""))]
    .join(" ")
    .toLowerCase();
  if (file.filename && hay.includes(String(file.filename).toLowerCase())) return true;
  if (file.url && hay.includes(String(file.url).toLowerCase())) return true;
  if (file.uuid && hay.includes(file.uuid)) return true;
  return (item.gallery || []).some((entry) => entry && typeof entry === "object" && entry.uuid === file.uuid);
}

async function rebuildUrls() {
  const all = [];
  for (const type of CONTENT_TYPES) {
    all.push(...(await loadTypeArchive(type, "it")));
    for (const lang of SYNC_LANGS.filter((code) => code !== "it")) {
      all.push(...(await loadTypeArchive(type, lang)));
    }
  }
  const urls = all
    .filter((item) => item.path)
    .map((item) => ({ path: item.path, uuid: item.uuid, type: item.type, lang: item.lang, title: item.title }));
  await writeJsonAtomic(path.join(ARCHIVE_ROOT, "urls.json"), urls);
  return urls.length;
}

function refreshEventStatuses(items) {
  const today = romeToday();
  let changed = 0;
  for (const item of items) {
    if (item.type !== "evento") continue;
    const next = eventStatus(item.start && item.end ? { start: item.start, end: item.end } : null, today);
    if (item.eventStatus !== next) {
      item.eventStatus = next;
      changed += 1;
    }
  }
  return changed;
}

async function persistType(type, lang, items) {
  await saveTypeArchive(type, items, lang);
  if (postgresConfigured()) await saveRemoteArchive(type, lang, items);
}

function summarizeEvents(items) {
  const buckets = { ongoing: 0, future: 0, recent: 0, expired: 0, undated: 0 };
  for (const item of items) {
    const status = item.eventStatus || eventStatus(item.start && item.end ? { start: item.start, end: item.end } : null);
    if (buckets[status] !== undefined) buckets[status] += 1;
  }
  return buckets;
}

export async function checkDrupal(options = {}) {
  const started = Date.now();
  const langs = options.langs || ["it"];
  const types = options.types || CONTENT_TYPES;
  const state = { ...(await loadState()), ...((await loadRemoteState()) || {}) };
  const manifest = await readJson(path.join(ARCHIVE_ROOT, "manifest.json"), {});
  const since = options.since || isoMinus(state.groups?.[options.group]?.lastSuccessAt || state.lastSuccessAt || manifest.importedAt || "", OVERLAP_MS);
  const report = {
    ok: false,
    origin: drupalOrigin(),
    since,
    checkedAt: new Date().toISOString(),
    types: {},
    added: [],
    updated: [],
    missingFromArchive: [],
    errors: [],
  };
  try {
    report.drupalOk = await drupalReachable();
  } catch (error) {
    report.errors.push({ message: error.message });
    report.durationMs = Date.now() - started;
    return report;
  }

  for (const lang of langs) {
    for (const type of types) {
      try {
        const previous = await loadTypeArchive(type, lang);
        const byId = new Map(previous.map((item) => [item.uuid, item]));
        const remote = since
          ? (await collectNodes(type, lang, { since, fields: LIST_FIELDS })).map(({ node }) => ({
              uuid: node.id,
              changed: changedValue(node.attributes),
              status: node.attributes?.status !== false,
              alias: node.attributes?.path?.alias || "",
              title: node.attributes?.title || "",
            }))
          : await listPublished(type, lang);
        if (since && previous.length >= 20 && remote.length > previous.length * 0.8) {
          report.errors.push({ type, lang, message: "Il filtro changed ha restituito troppi nodi: filtro non applicato" });
          continue;
        }
        const added = [];
        const updated = [];
        for (const row of remote) {
          const current = byId.get(row.uuid);
          if (!current) added.push(row);
          else if (current.changed !== row.changed || current.alias !== row.alias || current.title !== row.title) updated.push(row);
        }
        report.types[`${lang}:${type}`] = {
          archive: previous.length,
          remoteChanged: remote.length,
          added: added.length,
          updated: updated.length,
        };
        report.added.push(...added.map((row) => ({ ...row, type, lang })));
        report.updated.push(...updated.map((row) => ({ ...row, type, lang })));
      } catch (error) {
        report.errors.push({ type, lang, message: error.message });
      }
    }
  }
  report.ok = report.errors.length === 0;
  report.durationMs = Date.now() - started;
  report.hasChanges = report.added.length + report.updated.length > 0;
  await writeJsonAtomic(path.join(LOG_ROOT, "last-check.json"), report, true);
  return report;
}

export async function runSync(options = {}) {
  const started = Date.now();
  const mode = options.mode || "incremental";
  const dryRun = Boolean(options.dryRun);
  const triggerDeploy = Boolean(options.deploy);
  const types = options.types || CONTENT_TYPES;
  const langs = options.langs || SYNC_LANGS;
  const group = options.group || "all";
  const reconcile = mode === "reconcile" || mode === "full";
  const result = {
    ok: false,
    mode,
    group,
    dryRun,
    startedAt: new Date(started).toISOString(),
    added: 0,
    updated: 0,
    removed: 0,
    unchanged: 0,
    mediaRefreshed: 0,
    translations: 0,
    relatedUpdated: 0,
    byType: {},
    errors: [],
    keptPrevious: false,
    deploy: null,
  };

  const bump = (type, lang, field) => {
    if (lang !== "it") return;
    result.byType[type] ||= { added: 0, updated: 0, removed: 0, seen: 0 };
    result.byType[type][field] += 1;
  };

  await ensureDirs();
  const protectedBefore = await snapshotProtectedFiles();
  let locked = false;
  try {
    if (!dryRun) {
      await acquireLock(mode);
      locked = true;
    }

    const state = { ...(await loadState()), ...((await loadRemoteState()) || {}) };
    state.lastAttemptAt = new Date().toISOString();
    if (!dryRun) await saveState(state);

    try {
      result.drupalOk = await drupalReachable();
    } catch (error) {
      result.errors.push({ message: `Drupal non raggiungibile: ${error.message}` });
      result.keptPrevious = true;
      throw error;
    }

    const overrides = await loadOverrides();
    const sinceBase = state.groups?.[group]?.lastSuccessAt || state.lastSuccessAt || (await readJson(path.join(ARCHIVE_ROOT, "manifest.json"), {})).importedAt || "";
    const since = reconcile ? "" : (options.since || isoMinus(sinceBase, OVERLAP_MS));
    result.since = since;

    const mediaFiles = reconcile || !since ? [] : await changedFiles(since).catch((error) => {
      result.errors.push({ type: "file", message: error.message });
      return [];
    });

    for (const lang of langs) {
      for (const type of types) {
        const previous = await loadTypeArchive(type, lang);
        if (!previous.length && lang !== "it" && !reconcile && mode !== "full") {
          // Le traduzioni partono vuote: in incrementale si importano solo i nodi cambiati.
        }
        const byId = new Map(previous.map((item) => [item.uuid, item]));
        let remoteChanged;
        try {
          remoteChanged = since
            ? await collectNodes(type, lang, { since })
            : await collectNodes(type, lang);
        } catch (error) {
          result.errors.push({ type, lang, message: error.message });
          result.keptPrevious = true;
          continue;
        }
        if (since && previous.length >= 20 && remoteChanged.length > previous.length * 0.8) {
          result.errors.push({ type, lang, message: "Il filtro changed ha restituito troppi nodi: archivio precedente conservato" });
          result.keptPrevious = true;
          continue;
        }

        const seen = new Set();
        for (const { node, included } of remoteChanged) {
          seen.add(node.id);
          if (node.attributes?.status === false) {
            if (byId.has(node.id) && !dryRun) {
              byId.delete(node.id);
              result.removed += 1;
              bump(type, lang, "removed");
            }
            continue;
          }
          const incoming = applyOverrides(normalize(type, node, included, lang), overrides);
          if (lang === "it") {
            result.byType[type] ||= { added: 0, updated: 0, removed: 0, seen: 0 };
            result.byType[type].seen += 1;
          }
          const current = byId.get(node.id);
          if (!current) {
            byId.set(node.id, incoming);
            result.added += 1;
            bump(type, lang, "added");
            if (lang !== "it") result.translations += 1;
          } else if (fingerprint(current) !== fingerprint(incoming) || current.changed !== incoming.changed) {
            byId.set(node.id, mergeDrupalItem(current, incoming));
            result.updated += 1;
            bump(type, lang, "updated");
            if (lang !== "it") result.translations += 1;
          } else {
            result.unchanged += 1;
          }
        }

        if (mediaFiles.length) {
          for (const item of [...byId.values()]) {
            if (!mediaFiles.some((file) => itemUsesFile(item, file))) continue;
            try {
              const fetched = await fetchNode(type, item.uuid, lang);
              if (fetched.missing) continue;
              if (fetched.node?.attributes?.status === false) {
                byId.delete(item.uuid);
                result.removed += 1;
                bump(type, lang, "removed");
                continue;
              }
              const incoming = applyOverrides(normalize(type, fetched.node, fetched.included, lang), overrides);
              byId.set(item.uuid, mergeDrupalItem(item, incoming));
              result.mediaRefreshed += 1;
              result.updated += 1;
              bump(type, lang, "updated");
            } catch (error) {
              result.errors.push({ type, lang, uuid: item.uuid, message: error.message });
            }
          }
        }

        if (reconcile) {
          let published;
          try {
            published = await listPublished(type, lang);
          } catch (error) {
            result.errors.push({ type, lang, message: `Riconciliazione elenco fallita: ${error.message}` });
            result.keptPrevious = true;
            continue;
          }
          if (!published.length && previous.length) {
            result.errors.push({ type, lang, message: "Elenco Drupal vuoto: archivio precedente conservato" });
            result.keptPrevious = true;
            continue;
          }
          if (previous.length >= 20 && published.length < previous.length * 0.5) {
            result.errors.push({
              type,
              lang,
              message: `Calo anomalo (${published.length}/${previous.length}): nessuna cancellazione applicata`,
            });
            result.keptPrevious = true;
          } else {
            const publishedIds = new Set(published.filter((row) => row.status).map((row) => row.uuid));
            for (const uuid of [...byId.keys()]) {
              if (!publishedIds.has(uuid)) {
                byId.delete(uuid);
                result.removed += 1;
                bump(type, lang, "removed");
              }
            }
            for (const row of published) {
              const current = byId.get(row.uuid);
              if (current && (current.changed !== row.changed || current.alias !== row.alias)) {
                try {
                  const fetched = await fetchNode(type, row.uuid, lang);
                  if (fetched.missing || fetched.node?.attributes?.status === false) continue;
                  const incoming = applyOverrides(normalize(type, fetched.node, fetched.included, lang), overrides);
                  byId.set(row.uuid, mergeDrupalItem(current, incoming));
                  result.updated += 1;
                  bump(type, lang, "updated");
                  result.relatedUpdated += 1;
                } catch (error) {
                  result.errors.push({ type, lang, uuid: row.uuid, message: error.message });
                }
              } else if (!current && row.status) {
                try {
                  const fetched = await fetchNode(type, row.uuid, lang);
                  if (fetched.missing || !fetched.node || fetched.node.attributes?.status === false) continue;
                  byId.set(row.uuid, applyOverrides(normalize(type, fetched.node, fetched.included, lang), overrides));
                  result.added += 1;
                  bump(type, lang, "added");
                } catch (error) {
                  result.errors.push({ type, lang, uuid: row.uuid, message: error.message });
                }
              }
            }
          }
        }

        const nextItems = [...byId.values()];
        if (type === "evento") refreshEventStatuses(nextItems);
        if (!dryRun && !result.errors.some((entry) => entry.type === type && entry.lang === lang && /fallita|vuoto|Calo anomalo/.test(entry.message || ""))) {
          if (nextItems.length || !previous.length) await persistType(type, lang, nextItems);
          else {
            result.keptPrevious = true;
            result.errors.push({ type, lang, message: "Risultato vuoto: archivio precedente conservato" });
          }
        }
      }
    }

    if (!dryRun) {
      if (types.some((type) => ["categoria", "sottocategoria", "luogo", "percorso_outdoor", "ricetta", "prodotto_enogastronomico", "ispirazione"].includes(type))) {
        await attachDrupalCategories();
      }
      await rebuildUrls();
      if (types.includes("evento") || group === "events" || group === "homepage") {
        const events = await loadTypeArchive("evento", "it");
        refreshEventStatuses(events);
        await persistType("evento", "it", events);
        const summary = summarizeEvents(events);
        await writeJsonAtomic(path.join(LOG_ROOT, "events.json"), { today: romeToday(), summary }, true);
        result.events = summary;
      }
      if (types.includes("amministrazione_trasparente")) {
        const { spawnSync } = await import("node:child_process");
        const menuImport = spawnSync(process.execPath, ["scripts/drupal/import-at-menu.mjs"], { stdio: "inherit" });
        if (menuImport.status) result.errors.push({ type: "amministrazione_trasparente_menu", message: "Import menu non riuscito" });
      }
    }

    const fatal = result.errors.length > 0 && result.added + result.updated + result.removed === 0 && result.keptPrevious;
    result.ok = result.errors.length === 0;
    result.durationMs = Date.now() - started;
    result.hasChanges = result.added + result.updated + result.removed + result.mediaRefreshed > 0 || calendarChanged(state);

    if (!dryRun && result.ok) {
      const finished = new Date().toISOString();
      state.lastSuccessAt = finished;
      state.lastDurationMs = result.durationMs;
      state.lastMode = mode;
      state.lastResult = "ok";
      state.lastError = "";
      state.lastCalendarDate = romeToday();
      state.drupalOk = true;
      state.counts = { added: result.added, updated: result.updated, removed: result.removed };
      state.groups = state.groups || {};
      state.groups[group] = { lastSuccessAt: finished, durationMs: result.durationMs };
      if (triggerDeploy && result.hasChanges) {
        try {
          result.deploy = await triggerDeployHook({ reason: `${mode}:${group}` });
          if (!result.deploy.skipped) state.lastDeployAt = finished;
        } catch (error) {
          result.errors.push({ message: error.message });
          result.ok = false;
        }
      } else if (triggerDeploy) {
        result.deploy = { skipped: true, reason: "nessuna modifica effettiva" };
      }
      await saveState(state);
      if (postgresConfigured()) await saveRemoteState(state);
      const manifest = await readJson(path.join(ARCHIVE_ROOT, "manifest.json"), { types: {} });
      manifest.importedAt = finished;
      manifest.sync = { mode, group, counts: state.counts };
      for (const type of CONTENT_TYPES) {
        manifest.types[type] = { count: (await loadTypeArchive(type, "it")).length, keptPrevious: false };
      }
      await writeJsonAtomic(path.join(ARCHIVE_ROOT, "manifest.json"), manifest, true);
    } else if (!dryRun) {
      state.lastResult = "error";
      state.lastError = result.errors.map((entry) => entry.message).join("; ");
      state.lastDurationMs = result.durationMs;
      state.drupalOk = Boolean(result.drupalOk);
      await saveState(state);
    }

    await appendSyncLog({
      mode,
      group,
      ok: result.ok,
      added: result.added,
      updated: result.updated,
      removed: result.removed,
      durationMs: result.durationMs,
      errors: result.errors,
      dryRun,
    });
    await writeJsonAtomic(path.join(LOG_ROOT, "last-sync.json"), result, true);
    await assertProtectedUnchanged(protectedBefore);
    if (fatal) result.ok = false;
    return result;
  } catch (error) {
    if (error.code === "SYNC_LOCKED") throw error;
    result.ok = false;
    result.keptPrevious = true;
    result.errors.push({ message: error.message });
    result.durationMs = Date.now() - started;
    await appendSyncLog({ mode, group, ok: false, errors: result.errors, durationMs: result.durationMs });
    await writeJsonAtomic(path.join(LOG_ROOT, "last-sync.json"), result, true);
    return result;
  } finally {
    if (locked) await releaseLock();
  }
}

export async function archiveStatus() {
  const state = { ...(await loadState()), ...((await loadRemoteState()) || {}) };
  const manifest = await readJson(path.join(ARCHIVE_ROOT, "manifest.json"), {});
  const counts = {};
  for (const type of CONTENT_TYPES) counts[type] = (await loadTypeArchive(type, "it")).length;
  const events = await loadTypeArchive("evento", "it");
  const eventSummary = summarizeEvents(events.map((item) => ({ ...item, eventStatus: eventStatus(item.start && item.end ? { start: item.start, end: item.end } : null) })));
  let drupalOk = false;
  let drupalError = "";
  try {
    drupalOk = await drupalReachable();
  } catch (error) {
    drupalError = error.message;
  }
  return {
    drupalOk,
    drupalError,
    origin: drupalOrigin(),
    state,
    manifest,
    counts,
    events: eventSummary,
    postgres: postgresConfigured(),
    deployHook: Boolean(process.env.RENDER_DEPLOY_HOOK_URL),
  };
}
