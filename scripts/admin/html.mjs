export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

export function euro(value) {
  if (value == null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(value);
}

export function num(value, digits = 2) {
  if (value == null || Number.isNaN(value)) return "n.d.";
  return new Intl.NumberFormat("it-IT", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

function confrontoClass(label) {
  if (label === "riceve di più") return "piu";
  if (label === "riceve di meno") return "meno";
  return "";
}

function capitaleCell(row) {
  const increment = row.incrementoCapitaleArrotondato;
  const extra = increment > 0 ? `<span class="inc">+${euro(increment)}</span>` : "";
  return `<td class="num">${euro(row.capitale)}${extra}</td>`;
}

function sommaIncrementi(rows) {
  return rows.reduce((sum, row) => sum + (row.incrementoCapitaleArrotondato || 0), 0);
}

function extraNote(row) {
  const quota = row.incrementoCapitaleArrotondato > 0 ? row.incrementoCapitaleArrotondato : 0;
  const extra = row.extraRicevutoEuro > 0 ? row.extraRicevutoEuro : 0;
  return `; quota capitale aggiuntiva ${euro(quota)}; in più ${euro(extra)}`;
}

function vsCapitaleCell(row) {
  if (row.etichetteMiste && row.confronto === "riceve di più") {
    return `<td class="num">—</td>`;
  }
  if (row.etichetteMiste && row.confronto === "riceve di meno") {
    return `<td class="num meno">riceve di meno (${num(row.scarto)})${extraNote(row)}</td>`;
  }
  return `<td class="num ${confrontoClass(row.confronto)}">${escapeHtml(row.confronto)} (${num(row.scarto)})</td>`;
}

function vsGlobaleCell(row) {
  if (!(row.iatQuota2026 > 0)) {
    return `<td class="num">—</td>`;
  }
  const details = `${euro(row.scartoGlobale)}; benefici ${euro(row.beneficiRicevuti)}; attesi ${euro(row.beneficiAttesi)}`;
  if (row.etichetteMiste && row.confrontoGlobale === "riceve di più") {
    return `<td class="num">—</td>`;
  }
  if (row.etichetteMiste && row.confrontoGlobale === "riceve di meno") {
    return `<td class="num meno">riceve di meno (${details})${extraNote(row)}</td>`;
  }
  return `<td class="num ${confrontoClass(row.confrontoGlobale)}">${escapeHtml(row.confrontoGlobale)} (${details})</td>`;
}

export function page(title, body) {
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
  <style>
    body{font-family:Segoe UI,sans-serif;margin:1rem;color:#111e29;max-width:none}
    table{border-collapse:collapse;width:100%;margin:1rem 0;font-size:12px;table-layout:fixed}
    td,th{border-bottom:1px solid #ddd;padding:.22rem .18rem;text-align:left;vertical-align:top;overflow-wrap:anywhere;word-break:break-word}
    th{position:sticky;top:0;background:#fff;font-size:11px;line-height:1.2;font-weight:600}
    tfoot td{font-weight:600;background:#f6f7f8}
    .note{color:#5c6b76} .ok{color:#0b6b3a} .err{color:#9b1c1c} .piu{color:#0b6b3a;font-weight:600} .meno{color:#9b1c1c;font-weight:600}
    form{display:inline} button{margin:.25rem .4rem .25rem 0;padding:.45rem .7rem;cursor:pointer}
    pre{background:#f6f7f8;padding:1rem;overflow:auto} .wrap{overflow:visible;max-width:100%}
    .login{max-width:28rem} input[type=password]{padding:.45rem;width:100%;margin:.4rem 0 0.8rem}
    .sync-status{margin:.7rem 0 .3rem;font-weight:600}
    .sync-report{margin:.2rem 0 1rem}
    .sync-report li{margin:.15rem 0}
    .num{text-align:right;white-space:normal}
    .inc{display:block;margin-top:.15rem;color:#0b6b3a;font-weight:600;font-size:11px;white-space:normal}
    table.soci col.nome{width:11%} table.soci col.cap{width:8.5%} table.soci col.pct{width:4%}
    table.soci col.n{width:4.4%} table.soci col.iat{width:8%} table.soci col.score{width:6%}
    table.soci col.vs{width:11%}
    table.altri col.id{width:3.5%} table.altri col.nome{width:15%} table.altri col.tipo{width:8%}
    table.altri col.cap{width:8.5%} table.altri col.pct{width:4.5%} table.altri col.n{width:5.5%}
    table.altri col.score{width:8%} table.altri col.vs{width:9%} table.altri col.promo{width:10%}
    button[disabled]{opacity:.55;cursor:not-allowed}
  </style>
  </head><body>${body}</body></html>`;
}

export function loginPage({ error = "", action = "/riservato", note = "Pagina locale protetta. Non è pubblicata sul sito statico." } = {}) {
  return page("Accesso riservato", `
    <div class="login">
      <h1>Area riservata</h1>
      <p class="note">${escapeHtml(note)}</p>
      ${error ? `<p class="err">${escapeHtml(error)}</p>` : ""}
      <form method="post" action="${escapeHtml(action)}" style="display:block">
        <label>Password<br><input type="password" name="password" required></label>
        <button type="submit">Entra</button>
      </form>
    </div>`);
}

export const TYPE_LABELS = {
  evento: "eventi",
  luogo: "luoghi",
  percorso_outdoor: "percorsi outdoor",
  struttura: "strutture ricettive",
  ispirazione: "ispirazioni",
  prodotto_enogastronomico: "prodotti enogastronomici",
  ricetta: "ricette",
  webcam: "webcam",
  ebook: "e-book",
  article: "articoli",
  page: "pagine",
  categoria: "categorie",
  sottocategoria: "sottocategorie",
  news_media_room: "news",
  foto_mediaroom: "foto media room",
  video_mediaroom: "video media room",
  press_media_room: "comunicati stampa",
  monti_e_laghi_today: "articoli Laghi e Monti Today",
  amministrazione_trasparente: "voci di amministrazione trasparente",
};

export function formatRome(iso) {
  const time = Date.parse(iso || "");
  if (Number.isNaN(time)) return "";
  return new Date(time).toLocaleString("it-IT", {
    timeZone: "Europe/Rome",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function syncReportHtml(report = {}) {
  const byType = report.byType || {};
  const rows = Object.keys(TYPE_LABELS).map((type) => {
    const counts = byType[type] || { added: 0, updated: 0, removed: 0, seen: 0 };
    const label = TYPE_LABELS[type];
    const removed = counts.removed ? ` · rimossi: ${counts.removed}` : "";
    const seen = counts.seen ? ` · trovati dall'ultimo aggiornamento: ${counts.seen}` : "";
    return `<li>Nuovi ${escapeHtml(label)} importati: ${counts.added || 0} · aggiornati: ${counts.updated || 0}${removed}${seen}</li>`;
  }).join("");
  const deployNote = report.deploy?.skipped
    ? `Pubblicazione non avviata: ${report.deploy.reason || "deploy non disponibile"}.`
    : "La pubblicazione del sito è partita: al termine della build il portale mostrerà i contenuti aggiornati.";
  const eventi = byType.evento || { added: 0, updated: 0, removed: 0, seen: 0 };
  const from = formatRome(report.since);
  const last = formatRome(report.lastSuccessAt);
  const windowNote = from ? `<p>Contenuti creati o modificati dal ${escapeHtml(from)}.</p>` : "";
  const lastNote = last ? `<p>Ultimo aggiornamento: ${escapeHtml(last)}. Il prossimo Aggiorna partirà da questo momento.</p>` : "";
  return `<div class="sync-report">${windowNote}<p><strong>Eventi dall'ultimo aggiornamento: ${eventi.seen || 0}</strong> · nuovi eventi importati: ${eventi.added || 0} · eventi aggiornati: ${eventi.updated || 0}</p><ul>${rows}</ul>${lastNote}<p>${deployNote}</p></div>`;
}

export function actionForms({ local = true, live = false, lastUpdateAt = "" } = {}) {
  if (live) {
    const lastLabel = formatRome(lastUpdateAt);
    const note = lastLabel
      ? `Ultimo aggiornamento: ${lastLabel}. Aggiorna adesso importa i contenuti Drupal creati o modificati da quel momento e pubblica il sito. L'import parte solo quando premi il pulsante.`
      : "Ultimo aggiornamento non ancora registrato. Aggiorna adesso importa i contenuti Drupal e pubblica il sito. L'import parte solo quando premi il pulsante.";
    return `
    <p class="note" id="sync-since-note">${escapeHtml(note)}</p>
    <form id="sync-form" method="post" action="/admin/azione"><input type="hidden" name="azione" value="sync"><button id="sync-button">Aggiorna adesso</button></form>
    <p id="sync-status" class="sync-status" hidden></p>
    <div id="sync-report"></div>
    <script>
    (() => {
      const form = document.getElementById("sync-form");
      const button = document.getElementById("sync-button");
      const status = document.getElementById("sync-status");
      const report = document.getElementById("sync-report");
      if (!form || !button || !status || !report) return;
      let timer = 0;
      const show = (text, kind) => {
        status.hidden = false;
        status.className = "sync-status " + (kind || "");
        status.textContent = text;
      };
      const renderDone = (payload) => {
        button.disabled = false;
        if (payload.status === "error") {
          show(payload.message || "Importazione non riuscita.", "err");
          report.innerHTML = "";
          return;
        }
        show("Importazione completata.", "ok");
        report.innerHTML = payload.html || "";
        const note = document.getElementById("sync-since-note");
        if (note && payload.lastUpdateLabel) {
          note.textContent = "Ultimo aggiornamento: " + payload.lastUpdateLabel + ". Aggiorna adesso importa i contenuti Drupal creati o modificati da quel momento e pubblica il sito. L'import parte solo quando premi il pulsante.";
        }
      };
      const poll = async () => {
        const response = await fetch("/admin/stato", { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) throw new Error("Stato aggiornamento non disponibile.");
        const payload = await response.json();
        if (payload.kind && payload.kind !== "sync") return;
        if (payload.status === "running") {
          show("Importazione in corso, attendere...", "");
          timer = window.setTimeout(() => { poll().catch(fail); }, 2000);
          return;
        }
        if (payload.status === "done" || payload.status === "error") renderDone(payload);
      };
      const fail = (error) => {
        button.disabled = false;
        show(error.message || "Importazione non riuscita.", "err");
      };
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        button.disabled = true;
        report.innerHTML = "";
        show("Importazione in corso, attendere...", "");
        try {
          const response = await fetch("/admin/azione", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
            body: "azione=sync",
          });
          const payload = await response.json();
          if (!response.ok && payload.status !== "running") throw new Error(payload.message || "Importazione non riuscita.");
          await poll();
        } catch (error) {
          fail(error);
        }
      });
      fetch("/admin/stato", { credentials: "same-origin", cache: "no-store" })
        .then((response) => response.ok ? response.json() : null)
        .then((payload) => {
          if (!payload || (payload.kind && payload.kind !== "sync")) return;
          if (payload.status === "running") {
            button.disabled = true;
            show("Importazione in corso, attendere...", "");
            poll().catch(fail);
          } else if (payload.status === "done" || payload.status === "error") {
            renderDone(payload);
          }
        })
        .catch(() => {});
    })();
    </script>`;
  }
  if (!local) {
    return `
    <p class="note">Le azioni di aggiornamento restano solo sulla dashboard locale protetta. Questa copia online è uno snapshot in sola lettura e non avvia importazioni né deploy.</p>
    <p>
      <button type="button" disabled>Aggiorna adesso</button>
      <button type="button" disabled>Aggiorna solamente eventi</button>
      <button type="button" disabled>Aggiorna ospitalità</button>
      <button type="button" disabled>Verifica differenze con Drupal</button>
      <button type="button" disabled>Sincronizzazione completa</button>
    </p>`;
  }
  return `
    <form method="post" action="/riservato/azione"><input type="hidden" name="azione" value="sync"><button>Aggiorna adesso</button></form>
    <form method="post" action="/riservato/azione"><input type="hidden" name="azione" value="events"><button>Aggiorna solamente eventi</button></form>
    <form method="post" action="/riservato/azione"><input type="hidden" name="azione" value="hospitality"><button>Aggiorna ospitalità</button></form>
    <form method="post" action="/riservato/azione"><input type="hidden" name="azione" value="check"><button>Verifica differenze con Drupal</button></form>
    <form method="post" action="/riservato/azione"><input type="hidden" name="azione" value="reconcile"><button>Sincronizzazione completa</button></form>
    <p><a href="/riservato/log">Visualizza log</a></p>`;
}

export function socialRefreshForms({ local = true, live = false, social = {} } = {}) {
  const rilevato = social.rilevatoIl || "non ancora eseguita";
  const note = `Ultimo controllo social: ${rilevato}. Il pulsante legge Facebook e Instagram degli ultimi 30 giorni, aggiorna la colonna Contenuti social e ricalcola la presenza. Lo stesso controllo parte in automatico ogni 30 giorni.`;
  if (!local && !live) {
    return `
    <p class="note">${escapeHtml(note)}</p>
    <p><button type="button" disabled>AGGIORNA CONTENUTI SOCIAL</button></p>`;
  }
  if (live) {
    return `
    <p class="note" id="social-note">${escapeHtml(note)}</p>
    <form id="social-form" method="post" action="/admin/azione"><input type="hidden" name="azione" value="social"><button id="social-button">AGGIORNA CONTENUTI SOCIAL</button></form>
    <p id="social-status" class="sync-status" hidden></p>
    <script>
    (() => {
      const form = document.getElementById("social-form");
      const button = document.getElementById("social-button");
      const status = document.getElementById("social-status");
      if (!form || !button || !status) return;
      let timer = 0;
      const show = (text, kind) => {
        status.hidden = false;
        status.className = "sync-status " + (kind || "");
        status.textContent = text;
      };
      const renderDone = (payload) => {
        button.disabled = false;
        if (payload.status === "error") {
          show(payload.message || "Aggiornamento social non riuscito.", "err");
          return;
        }
        show(payload.message || "Contenuti social aggiornati.", "ok");
        window.setTimeout(() => location.reload(), 800);
      };
      const poll = async () => {
        const response = await fetch("/admin/stato", { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) throw new Error("Stato aggiornamento social non disponibile.");
        const payload = await response.json();
        if (payload.kind && payload.kind !== "social") return;
        if (payload.status === "running") {
          show("Controllo dei contenuti social in corso, attendere...", "");
          timer = window.setTimeout(() => { poll().catch(fail); }, 2000);
          return;
        }
        if (payload.status === "done" || payload.status === "error") renderDone(payload);
      };
      const fail = (error) => {
        button.disabled = false;
        show(error.message || "Aggiornamento social non riuscito.", "err");
      };
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        button.disabled = true;
        show("Controllo dei contenuti social in corso, attendere...", "");
        try {
          const response = await fetch("/admin/azione", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
            body: "azione=social",
          });
          const payload = await response.json();
          if (!response.ok && payload.status !== "running") throw new Error(payload.message || "Aggiornamento social non riuscito.");
          await poll();
        } catch (error) {
          fail(error);
        }
      });
      fetch("/admin/stato", { credentials: "same-origin", cache: "no-store" })
        .then((response) => response.ok ? response.json() : null)
        .then((payload) => {
          if (!payload || payload.kind !== "social") return;
          if (payload.status === "running") {
            button.disabled = true;
            show("Controllo dei contenuti social in corso, attendere...", "");
            poll().catch(fail);
          }
        })
        .catch(() => {});
    })();
    </script>`;
  }
  return `
    <p class="note">${escapeHtml(note)}</p>
    <form method="post" action="/riservato/azione"><input type="hidden" name="azione" value="social"><button>AGGIORNA CONTENUTI SOCIAL</button></form>`;
}

export function comuneTable(rows) {
  const body = rows.map((row) => `<tr>
    <td>${escapeHtml(row.nome)}</td>
    ${capitaleCell(row)}
    <td class="num">${num(row.percentuale)}%</td>
    <td class="num">${row.counts.attrattori}</td>
    <td class="num">${row.counts.eventiOnline}</td>
    <td class="num">${row.counts.eventiPassati}</td>
    <td class="num">${row.counts.strutture}</td>
    <td class="num">${row.counts.sociali || 0}</td>
    <td class="num">${row.presenza}</td>
    <td class="num">${euro(row.iatQuota2026)}${row.iatNote ? `<div class="note">${escapeHtml(row.iatNote)}</div>` : ""}</td>
    <td class="num">${num(row.punteggio)}</td>
    <td class="num">${num(row.atteso)}</td>
    ${vsCapitaleCell(row)}
    <td class="num">${num(row.punteggioGlobale)}</td>
    ${vsGlobaleCell(row)}
  </tr>`).join("");
  const totaleCapitale = rows.reduce((sum, row) => sum + row.capitale, 0);
  const totaleIncremento = sommaIncrementi(rows);
  return `<div class="wrap"><table class="soci">
    <colgroup>
      <col class="nome"><col class="cap"><col class="pct">
      <col class="n"><col class="n"><col class="n"><col class="n"><col class="n"><col class="n">
      <col class="iat"><col class="score"><col class="score"><col class="vs">
      <col class="score"><col class="vs">
    </colgroup>
    <thead><tr>
      <th>Comune socio</th><th>Capitale</th><th>%</th>
      <th>Attrattori</th><th>Eventi online</th><th>Eventi passati</th><th>Strutture</th><th>Contenuti social</th><th>Presenza</th>
      <th>IAT 2026 ricevuto</th><th>Punteggio capitale/presenza</th><th>Presenza attesa da capitale</th><th>Vs quota capitale</th>
      <th>Punteggio globale</th><th>Vs globale portale+IAT</th>
    </tr></thead>
    <tbody>${body}</tbody>
    <tfoot><tr>
      <td>Totale</td>
      <td class="num">${euro(totaleCapitale)}<span class="inc">+${euro(totaleIncremento)} da aggiungere</span></td>
      <td colspan="13"></td>
    </tr></tfoot>
  </table></div>`;
}

export function altriTable(rows) {
  const body = rows.map((row) => `<tr>
    <td>${row.id}</td>
    <td>${escapeHtml(row.nome)}</td>
    <td>${escapeHtml(row.tipo)}</td>
    ${capitaleCell(row)}
    <td class="num">${num(row.percentuale)}%</td>
    <td class="num">${row.unmatched ? "non abbinato" : row.counts.attrattori}</td>
    <td class="num">${row.unmatched ? "non abbinato" : row.counts.eventiOnline}</td>
    <td class="num">${row.unmatched ? "non abbinato" : row.counts.eventiPassati}</td>
    <td class="num">${row.unmatched ? "non abbinato" : row.counts.strutture}</td>
    <td class="num">${row.unmatched ? "non abbinato" : (row.counts.sociali || 0)}</td>
    <td class="num">${row.unmatched ? "n.d." : row.presenza}</td>
    <td class="num">${row.unmatched ? "n.d." : num(row.punteggio)}</td>
    <td class="${confrontoClass(row.confronto)}">${escapeHtml(row.confronto)}</td>
    <td class="note">${row.promozioni.length ? escapeHtml(row.promozioni.join(", ")) : "Spazio riservato: promozioni da segnalare"}</td>
  </tr>`).join("");
  const totaleCapitale = rows.reduce((sum, row) => sum + row.capitale, 0);
  const totaleIncremento = sommaIncrementi(rows);
  return `<div class="wrap"><table class="altri">
    <colgroup>
      <col class="id"><col class="nome"><col class="tipo"><col class="cap"><col class="pct">
      <col class="n"><col class="n"><col class="n"><col class="n"><col class="n"><col class="n">
      <col class="score"><col class="vs"><col class="promo">
    </colgroup>
    <thead><tr>
      <th>ID</th><th>Socio</th><th>Tipo</th><th>Capitale</th><th>%</th>
      <th>Attrattori</th><th>Eventi online</th><th>Eventi passati</th><th>Strutture</th><th>Contenuti social</th><th>Presenza</th>
      <th>Punteggio capitale/presenza</th><th>Vs quota capitale</th><th>Promozioni</th>
    </tr></thead>
    <tbody>${body}</tbody>
    <tfoot><tr>
      <td></td><td>Totale</td><td></td>
      <td class="num">${euro(totaleCapitale)}<span class="inc">+${euro(totaleIncremento)} da aggiungere</span></td>
      <td colspan="10"></td>
    </tr></tfoot>
  </table></div>`;
}

export function dashboardBody({
  report,
  status = null,
  next = null,
  lastSync = {},
  lastCheck = {},
  log = { entries: [] },
  local = true,
  live = false,
  generatedAt = "",
  lastUpdateAt = "",
} = {}) {
  const rows = Object.entries(status?.counts || {}).map(([type, count]) => `<tr><td>${escapeHtml(type)}</td><td>${count}</td></tr>`).join("");
  const errors = [...(lastSync.errors || []), ...(status?.state?.lastError ? [{ message: status.state.lastError }] : [])];
  const intro = live
    ? "Dashboard live. Aggiorna adesso importa da Drupal i contenuti creati o modificati dall'ultimo aggiornamento e pubblica il sito. Regione Piemonte è esclusa dai conteggi e dalle medie. Provincia di Novara e Provincia del VCO non sono abbinate ai contenuti del portale."
    : local
    ? "Dashboard locale. Non è indicizzabile e non avvia deploy pubblici. Regione Piemonte è esclusa dai conteggi e dalle medie. Provincia di Novara e Provincia del VCO non sono abbinate ai contenuti del portale."
    : `Snapshot riservato pubblicato sul sito statico${generatedAt ? ` il ${escapeHtml(generatedAt)}` : ""}. Non è indicizzabile. Le azioni di aggiornamento restano solo in locale. Regione Piemonte è esclusa dai conteggi e dalle medie. Provincia di Novara e Provincia del VCO non sono abbinate ai contenuti del portale.`;
  const drupalBlock = local && status
    ? `<h2>Stato collegamento Drupal</h2>
    <p class="${status.drupalOk ? "ok" : "err"}">${status.drupalOk ? "Raggiungibile" : `Non raggiungibile: ${escapeHtml(status.drupalError || "")}`}</p>
    <p>Origine: ${escapeHtml(status.origin)}</p>
    <h2>Sincronizzazione Drupal → Render</h2>
    <p>Ultima riuscita: ${escapeHtml(status.state.lastSuccessAt || status.manifest.importedAt || "non eseguita")}</p>
    <p>Ultimo tentativo: ${escapeHtml(status.state.lastAttemptAt || "-")}</p>
    <p>Durata ultima sincronizzazione: ${status.state.lastDurationMs || lastSync.durationMs || 0} ms</p>
    <p>Prossime esecuzioni previste: eventi ${escapeHtml(next?.events || "-")} · news ${escapeHtml(next?.news || "-")} · contenuti ${escapeHtml(next?.content || "-")} · riconciliazione ${escapeHtml(next?.reconcile || "-")}</p>
    <p>Nuovi: ${status.state.counts?.added ?? lastSync.added ?? 0} · Aggiornati: ${status.state.counts?.updated ?? lastSync.updated ?? 0} · Rimossi: ${status.state.counts?.removed ?? lastSync.removed ?? 0}</p>`
    : `<h2>Stato collegamento Drupal</h2>
    <p class="note">Lo stato live di Drupal e i log di sincronizzazione restano sulla dashboard locale. Questa pagina mostra lo snapshot dei soci e dei contenuti pubblicati al momento della generazione.</p>`;
  const archiveTable = local && rows
    ? `<table><thead><tr><th>Tipo archivio</th><th>Contenuti</th></tr></thead><tbody>${rows}</tbody></table>`
    : "";
  const eventsBlock = local && status?.events
    ? `<h2>Eventi</h2>
    <p>Attivi (in corso + futuri): ${(status.events.ongoing || 0) + (status.events.future || 0)} · Scaduti oltre 30 giorni: ${status.events.expired || 0} · Appena conclusi: ${status.events.recent || 0}</p>`
    : "";
  const logsBlock = local
    ? `<h2>Registro errori</h2>
    <pre>${escapeHtml(JSON.stringify(errors.length ? errors : (log.entries || []).filter((entry) => !entry.ok).slice(0, 10), null, 2))}</pre>
    <h2>Ultimo controllo differenze</h2>
    <pre>${escapeHtml(JSON.stringify({ hasChanges: lastCheck.hasChanges, added: lastCheck.added?.length, updated: lastCheck.updated?.length, errors: lastCheck.errors }, null, 2))}</pre>
    <p><form method="post" action="/riservato/esci"><button>Esci</button></form></p>`
    : live
    ? `<p><form method="post" action="/admin/esci"><button>Esci</button></form></p>`
    : `<p><button type="button" id="admin-logout">Esci</button></p>`;

  return `
    <h1>Area riservata</h1>
    <p class="note">${intro}</p>
    ${drupalBlock}
    <h2>Azioni</h2>
    ${actionForms({ local, live, lastUpdateAt })}
    <h2>Contenuti pubblicati sul portale</h2>
    <p>Attrattori (luoghi): ${report.publishedTotals.attrattori} · Eventi online: ${report.publishedTotals.eventiOnline} · Eventi passati: ${report.publishedTotals.eventiPassati} · Strutture ricettive: ${report.publishedTotals.strutture} · Eventi senza data: ${report.publishedTotals.eventiSenzaData}</p>
    <p>Contenuti social letti: ${report.social?.posts || 0} · peso ${report.social?.peso ?? 1} · Facebook ${escapeHtml(report.social?.fonti?.facebook || "")} · Instagram ${escapeHtml(report.social?.fonti?.instagram || "")}</p>
    ${archiveTable}
    ${eventsBlock}
    <h2>Come si calcolano i punteggi</h2>
    <ul>
      <li>Presenza portale = attrattori + eventi online + eventi passati + strutture ricettive.</li>
      <li>Contenuti social = numero di post Facebook e Instagram del Distretto che citano il socio. Non si riportano i singoli link. Peso di un contenuto social = ${report.social?.peso ?? 1}. Presenza = presenza portale + contenuti social × peso.</li>
      <li>Rilevazione social del ${escapeHtml(report.social?.rilevatoIl || "")}: ${report.social?.facebook || 0} post Facebook e ${report.social?.instagram || 0} post Instagram. ${escapeHtml(report.social?.copertura?.nota || "")}</li>
      <li>Il capitale sociale è ciò che il socio possiede e ha messo. La quota IAT 2026 è un beneficio ricevuto dal Comune per la gestione degli uffici IAT: non si somma al capitale e non è un investimento del Comune.</li>
      <li>Punteggio di ottimizzazione = capitale sociale posseduto / presenza portale. Un valore alto indica poca presenza rispetto al capitale.</li>
      <li>Vs quota capitale: presenza attesa = (capitale del socio / capitale del gruppo) × presenza totale del gruppo. Questa colonna confronta solo la presenza sul portale con la quota di capitale. "Riceve di più" significa più contenuti di quanti ne spetterebbero dal solo capitale. Il numero tra parentesi è presenza − presenza attesa.</li>
      <li>Per chi riceve di più rispetto al solo capitale, l'incremento di capitale è (presenza del socio / presenza del gruppo) × capitale del gruppo − capitale attuale, arrotondato ai 100 euro. In fondo alla colonna Capitale è indicata la somma da aggiungere per riequilibrare. L'incremento resta legato alla sola presenza sul portale, non all'IAT.</li>
      <li>Per i Comuni il gruppo è l'insieme dei Comuni soci. Per gli altri soci il gruppo è l'insieme dei soci non comunali abbinati in modo affidabile.</li>
      <li>Vs globale portale+IAT, ultima colonna dei Comuni, si usa solo per i Comuni sede di ufficio IAT, cioè quelli con quota IAT 2026 ricevuta maggiore di zero. Per gli altri Comuni la colonna mostra un trattino e non indica se ricevono di più o di meno. Il confronto con la sola quota di capitale resta visibile per tutti i Comuni. Per i Comuni sede IAT, l'ultima colonna confronta i benefici complessivi ricevuti con il capitale posseduto. Per sommare presenza e IAT, la presenza si converte in euro: valore portale = presenza × (capitale totale dei Comuni / presenza totale dei Comuni). Benefici ricevuti = valore portale + IAT 2026 ricevuto. Benefici attesi = (capitale del Comune / capitale totale dei Comuni) × (capitale totale dei Comuni + IAT totale ricevuto dai Comuni). "Riceve di più" significa benefici ricevuti superiori a quelli attesi dal capitale. Lo scarto è in euro.</li>
      <li>Se un Comune sede IAT risulta insieme "riceve di più" e "riceve di meno" nelle due colonne di confronto, resta visibile solo "riceve di meno". Accanto compaiono la quota aggiuntiva di capitale sociale richiesta per normalizzare e l'importo in euro di quanto in più si riceve. La quota aggiuntiva è capitale sociale, non una quota IAT.</li>
      <li>Punteggio globale dei Comuni = benefici ricevuti / capitale posseduto. Un valore alto indica più benefici complessivi per euro di capitale. La quota IAT 2026 è il Totale 2025 del foglio iat 2025.xlsx. Per l'ufficio condiviso Cannobio/Oggebbio/Trarego la quota è mostrata sui tre Comuni e conteggiata una sola volta nei benefici globali, sul Comune di Cannobio.</li>
      <li>Regione Piemonte è esclusa. Provincia di Novara e Provincia del VCO non sono abbinate. I soci privati senza organizzatore esatto, titolo esatto, sito verificato o segnalazione confermata restano non abbinati.</li>
      <li>Kaleon Spa è abbinata a Isola Bella, Isola Madre, Parco Pallavicino, Castello Visconteo di Vogogna e Castelli di Cannero. Entrano anche gli eventi e i progetti che citano Kaleon o Terre Borromeo, e i contenuti collegati ai siti terreborromeo.it, isoleborromee.it e castellodivogogna.it.</li>
      <li>Domobianca Srl è abbinata ad Alpe Lusentino e a San Domenico. Entrano i contenuti collegati a domobianca365.it e san-domenico.com, e quelli il cui titolo, percorso o organizzatore cita Domobianca, Lusentino o San Domenico.</li>
    </ul>
    <h2>Fonti verificate</h2>
    <p>Capitale sociale: PDF soci 2026, totale ${euro(report.fonti.totaleCapitalePdf)}, di cui Regione Piemonte ${euro(report.fonti.capitaleRegioneEsclusa)} esclusa. Capitale considerato: ${euro(report.fonti.totaleCapitaleEsclusaRegione)}.</p>
    <p>IAT: foglio 2025, Totale 2025 complessivo ${euro(report.fonti.totaleIat2025)} usato come quota 2026 ricevuta dai Comuni, non come capitale versato.</p>
    <p>Medie Comuni: capitale ${euro(report.averages.comuneCapitale)}, presenza ${num(report.averages.comunePresenza, 0)}, IAT ricevuto ${euro(report.averages.comuneIat)}, benefici totali ${euro(report.averages.comuneBenefici)}. Valore di un contenuto sul portale: ${euro(report.averages.valoreUnitarioPresenza)}.</p>
    <h2>Soci</h2>
    ${socialRefreshForms({ local, live, social: report.social || {} })}
    <h2>Comuni soci</h2>
    ${comuneTable(report.comuni)}
    <h2>Soci privati e altri enti</h2>
    <p class="note">Le promozioni di attività particolari non sono compilate: lo spazio resta vuoto in attesa delle segnalazioni. Nessuna promozione è stata inventata.</p>
    ${altriTable(report.altri)}
    <h2>Soci non abbinati</h2>
    <p>Comuni: ${report.unmatchedComuni.length ? escapeHtml(report.unmatchedComuni.join(", ")) : "nessuno"}.</p>
    <p>Altri soci non abbinati in modo affidabile: ${report.unmatchedAltri.length}.</p>
    <pre>${escapeHtml(report.unmatchedAltri.join("\n") || "nessuno")}</pre>
    ${logsBlock}
  `;
}

export function dashboardPage(options) {
  return page("Area riservata Distretto", dashboardBody(options));
}
