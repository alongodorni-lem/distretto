const TRIP_KEY = "ddl-trip";
const PREF_KEY = "ddl-prefs";
const SEASON_KEY = "ddl-season";

function romeToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function addDays(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function autoSeason(today = romeToday()) {
  const md = today.slice(5);
  return md >= "04-01" && md <= "09-30" ? "summer" : "winter";
}

function readTrip() {
  try { return JSON.parse(localStorage.getItem(TRIP_KEY) || "[]"); } catch { return []; }
}

function writeTrip(items) {
  localStorage.setItem(TRIP_KEY, JSON.stringify(items));
  document.querySelectorAll("[data-trip-count]").forEach((node) => { node.textContent = String(items.length); });
}

function applySeason(season, manual) {
  document.documentElement.dataset.season = season;
  document.querySelectorAll("[data-season-set]").forEach((button) => {
    button.setAttribute("aria-pressed", button.getAttribute("data-season-set") === season ? "true" : "false");
  });
  document.querySelectorAll("[data-season-panel]").forEach((panel) => {
    panel.hidden = panel.getAttribute("data-season-panel") !== season;
  });
  if (manual) localStorage.setItem(SEASON_KEY, season);
}

function initSeason() {
  const saved = localStorage.getItem(SEASON_KEY);
  applySeason(saved || autoSeason(), false);
  document.querySelectorAll("[data-season-set]").forEach((button) => {
    button.addEventListener("click", () => applySeason(button.getAttribute("data-season-set"), true));
  });
  document.querySelector("[data-season-auto]")?.addEventListener("click", () => {
    localStorage.removeItem(SEASON_KEY);
    applySeason(autoSeason(), false);
  });
}

function initHeader() {
  const header = document.querySelector(".site-header");
  const toggle = document.querySelector(".menu-toggle");
  const menu = document.querySelector("#menu");
  const sync = () => header?.classList.toggle("is-solid", window.scrollY > 24 || !document.querySelector(".hero"));
  sync();
  window.addEventListener("scroll", sync, { passive: true });
  toggle?.addEventListener("click", () => {
    const open = menu?.classList.toggle("open");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  });
}

function initHearts() {
  const trip = readTrip();
  writeTrip(trip);
  document.querySelectorAll("[data-heart]").forEach((button) => {
    const uuid = button.getAttribute("data-uuid");
    const saved = trip.some((item) => item.uuid === uuid);
    button.setAttribute("aria-pressed", saved ? "true" : "false");
    button.addEventListener("click", () => {
      const current = readTrip();
      const exists = current.some((item) => item.uuid === uuid);
      const next = exists ? current.filter((item) => item.uuid !== uuid) : [...current, {
        uuid,
        title: button.getAttribute("data-title"),
        path: button.getAttribute("data-path"),
        type: button.getAttribute("data-type"),
        image: button.getAttribute("data-image"),
      }];
      writeTrip(next);
      button.setAttribute("aria-pressed", exists ? "false" : "true");
    });
  });
}

function initTripPage() {
  const list = document.querySelector("[data-trip-list]");
  if (!list) return;
  const trip = readTrip();
  if (!trip.length) {
    list.innerHTML = "<p>Non hai ancora salvato nulla.</p>";
    return;
  }
  list.innerHTML = trip.map((item) => `<article class="content-card"><a class="content-card-link" href="${item.path}"><span class="content-card-body"><strong>${item.title}</strong><span>${item.type}</span></span></a></article>`).join("");
}

function eventVisible(card, filters) {
  const start = card.getAttribute("data-start");
  const end = card.getAttribute("data-end");
  const today = romeToday();
  if (!start || !end) return false;
  if (end < addDays(today, -30) && !filters.recent) return false;
  if (filters.territory && card.getAttribute("data-territory") !== filters.territory) return false;
  if (filters.q) {
    const text = card.textContent.toLowerCase();
    if (!text.includes(filters.q)) return false;
  }
  let from = filters.from;
  let to = filters.to;
  if (filters.when === "today") { from = today; to = today; }
  if (filters.when === "tomorrow") { from = addDays(today, 1); to = from; }
  if (filters.when === "7") { from = today; to = addDays(today, 7); }
  if (filters.when === "30") { from = today; to = addDays(today, 30); }
  if (filters.when === "weekend") {
    const day = new Date(`${today}T00:00:00Z`).getUTCDay();
    const saturday = day === 6 ? today : addDays(today, (6 - day + 7) % 7);
    from = day === 0 ? today : saturday;
    to = day === 0 ? today : addDays(saturday, 1);
  }
  if (from && end < from) return false;
  if (to && start > to) return false;
  return true;
}

function initEvents() {
  const form = document.querySelector("[data-event-filters]");
  const list = document.querySelector("[data-event-list]");
  if (!form || !list) return;
  const apply = () => {
    const data = new FormData(form);
    const filters = {
      when: data.get("when"),
      from: data.get("from"),
      to: data.get("to"),
      territory: data.get("territory"),
      q: String(data.get("q") || "").toLowerCase(),
    };
    let visible = 0;
    list.querySelectorAll("[data-card]").forEach((card) => {
      const show = eventVisible(card, filters);
      card.hidden = !show;
      if (show) visible += 1;
    });
    const count = document.querySelector("[data-event-count]");
    if (count) count.textContent = `${visible} eventi in programma`;
  };
  form.addEventListener("input", apply);
  apply();
}

function initChooser() {
  const form = document.querySelector("[data-chooser]");
  if (!form) return;
  const saved = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
  (saved.interests || []).forEach((value) => {
    const input = form.querySelector(`input[name=interest][value="${value}"]`);
    if (input) input.checked = true;
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const prefs = {
      interests: data.getAll("interest"),
      when: data.get("when") || "",
      where: data.get("where") || "",
      who: data.get("who") || "",
      from: data.get("from") || "",
      to: data.get("to") || "",
    };
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    location.href = "/it/esperienze";
  });
  form.querySelector("[data-clear-prefs]")?.addEventListener("click", () => localStorage.removeItem(PREF_KEY));
}

function initPreferences() {
  const list = document.querySelector("[data-prefer-list]");
  if (!list) return;
  const prefs = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
  const interests = prefs.interests || [];
  if (!interests.length && !prefs.where) return;
  let visible = 0;
  list.querySelectorAll("[data-card]").forEach((card) => {
    const cardInterests = (card.getAttribute("data-interests") || "").split(",");
    const territoryOk = !prefs.where || card.getAttribute("data-territory") === prefs.where;
    const interestOk = !interests.length || interests.some((interest) => cardInterests.includes(interest));
    const show = territoryOk && interestOk;
    card.hidden = !show;
    if (show) visible += 1;
  });
  const note = document.createElement("p");
  note.className = "wrap";
  note.textContent = `${visible} esperienze compatibili con le tue preferenze.`;
  list.before(note);
}

function initSearch() {
  const input = document.querySelector("[data-search-input]");
  const results = document.querySelector("[data-search-results]");
  const indexNode = document.querySelector("#search-index");
  if (!input || !results || !indexNode) return;
  const index = JSON.parse(indexNode.textContent || "[]");
  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    const hits = !q ? [] : index.filter((item) => `${item.title} ${item.summary} ${item.territory}`.toLowerCase().includes(q)).slice(0, 30);
    results.innerHTML = hits.map((item) => `<p><a href="${item.path}">${item.title}</a> <span>${item.type}</span></p>`).join("") || (q ? "<p>Nessun risultato.</p>" : "");
  });
}

initSeason();
initHeader();
initHearts();
initTripPage();
initEvents();
initChooser();
initPreferences();
initSearch();
