/**
 * Integrazione PostgreSQL opzionale.
 * Si attiva solo se DATABASE_URL è impostata e il pacchetto `pg` è installato.
 * Non crea database e non attiva servizi Render.
 */

export function postgresConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

async function loadPg() {
  try {
    return await import("pg");
  } catch {
    return null;
  }
}

export async function withClient(fn) {
  if (!postgresConfigured()) return null;
  const pg = await loadPg();
  if (!pg) {
    console.warn("DATABASE_URL è impostata ma il pacchetto pg non è installato.");
    return null;
  }
  const client = new pg.default.Client({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSLMODE === "disable" ? false : { rejectUnauthorized: false },
  });
  await client.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS distretto_sync_state (
        id TEXT PRIMARY KEY,
        payload JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS distretto_archive (
        type TEXT NOT NULL,
        lang TEXT NOT NULL,
        payload JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (type, lang)
      );
    `);
    return await fn(client);
  } finally {
    await client.end();
  }
}

export async function loadRemoteState() {
  return withClient(async (client) => {
    const result = await client.query("SELECT payload FROM distretto_sync_state WHERE id = $1", ["default"]);
    return result.rows[0]?.payload || null;
  });
}

export async function saveRemoteState(state) {
  return withClient(async (client) => {
    await client.query(
      `INSERT INTO distretto_sync_state (id, payload, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
      ["default", JSON.stringify(state)],
    );
    return true;
  });
}

export async function saveRemoteArchive(type, lang, items) {
  return withClient(async (client) => {
    await client.query(
      `INSERT INTO distretto_archive (type, lang, payload, updated_at)
       VALUES ($1, $2, $3::jsonb, NOW())
       ON CONFLICT (type, lang) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
      [type, lang, JSON.stringify(items)],
    );
    return true;
  });
}

export async function loadRemoteArchive(type, lang = "it") {
  return withClient(async (client) => {
    const result = await client.query("SELECT payload FROM distretto_archive WHERE type = $1 AND lang = $2", [type, lang]);
    return result.rows[0]?.payload || null;
  });
}
