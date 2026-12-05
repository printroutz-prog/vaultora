"use strict";
const api = window.vaultora;
const root = document.querySelector("#root");
const modal = document.querySelector("#modal");
const toast = document.querySelector("#toast");
const $ = (q, p = document) => p.querySelector(q);
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const paths = {
  pause: "M8 5v14 M16 5v14",
  play: "M7 4l12 8-12 8z",
  note: "M5 3h10l4 4v14H5z M14 3v5h5 M8 12h8 M8 16h8",
  lock: "M6 10h12v10H6z M9 10V7a3 3 0 0 1 6 0v3 M12 14v3",
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  vault: "M3 7h6l2-3h5l2 3h3v13H3z M9 13h6",
  star: "m12 3 2.7 5.7 6.3.9-4.5 4.5 1 6.3-5.5-3-5.5 3 1-6.3L3 9.6l6.3-.9z",
  plus: "M12 5v14 M5 12h14",
  search: "M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
  key: "M14 4a5 5 0 1 1-2 9l-7 7H2v-4l8-7a5 5 0 0 1 4-5z M16 7h.1",
  game: "M7 8h10c2 0 3 1 4 4l1 5c0 3-2 4-4 2l-3-3H9l-3 3c-2 2-4 1-4-2l1-5c1-3 2-4 4-4z M6 12h4 M8 10v4 M16 12h.1 M19 14h.1",
  copy: "M8 8h12v13H8z M5 16H3V3h12v2",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  hidden: "m3 3 18 18 M10 5c6-1 10 6 12 7l-3 4 M15 18C8 22 4 16 2 12l3-4",
  edit: "m4 16 12-12 4 4L8 20H4z M13 7l4 4",
  down: "m7 10 5 5 5-5",
  arrow: "M4 12h15 M14 7l5 5-5 5",
  check: "m4 12 5 5 11-11",
  shield: "m12 2 8 3v7c0 4-4 8-8 10-4-2-8-6-8-10V5z M8 12l3 3 5-6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2",
  backup: "M12 3v12 M8 11l4 4 4-4 M4 15v5h16v-5",
  close: "m6 6 12 12 M18 6 6 18",
  trash: "M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7",
  shuffle:
    "M3 6h3c5 0 7 12 12 12h3 M18 15l3 3-3 3 M3 18h3c2 0 4-3 5-5 M14 8c2-2 3-2 7-2 M18 3l3 3-3 3",
  monitor: "M3 4h18v13H3z M8 21h8 M12 17v4",
  layers: "m12 3 10 5-10 5L2 8z M2 12l10 5 10-5 M2 16l10 5 10-5",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 8 0 0 1 16 0",
  sliders: "M3 6h8 M15 6h6 M3 16h3 M10 16h11 M11 3v6 M7 13v6",
};
const icon = (n) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" class="icon"><path d="' +
  paths[n] +
  '"/></svg>';
const ib = (a, n, label) =>
  '<button type="button" class="iconbtn" data-act="' +
  a +
  '" title="' +
  esc(label) +
  '" aria-label="' +
  esc(label) +
  '">' +
  icon(n) +
  "</button>";
const btn = (a, label, n, cls = "btn") =>
  '<button type="button" class="' +
  cls +
  '" data-act="' +
  a +
  '">' +
  (n ? icon(n) : "") +
  esc(label) +
  "</button>";
const colors = ["mint", "blue", "lilac", "amber", "rose", "aqua"];
const date = (n) =>
  new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(n);
const opts = (list, value) =>
  list
    .map(
      (x) =>
        "<option " +
        (value === x ? "selected" : "") +
        ">" +
        esc(x) +
        "</option>",
    )
    .join("");
const entryKinds = ["Login", "Gaming account", "Secure note", "Recovery codes"];
const gameOptions = {
  platform: ["PC", "PlayStation", "Xbox", "Switch", "Mobile", "Other"],
  status: ["Available", "Claimed", "Archived"],
  health: ["Needs review", "Healthy", "Attention needed"],
  pwStatus: ["Unchecked", "Valid", "Needs update"],
};
const betaBadge = '<span class="app-beta">Beta pre-release</span>';
const loginKind = (kind) => entryKinds.indexOf(kind) < 2;
const entryIcon = (kind) =>
  kind === "Gaming account" ? "game" : kind === "Secure note" ? "note" : "key";
let filters = {};
let importDraft;
let data,
  scope = "all",
  query = "",
  sort = "recent",
  selected = null,
  detail = null,
  epoch = 0,
  authMode,
  pinAvailable = false,
  pinEnabled = false,
  exists = false,
  toastTimer,
  revealTimer,
  detailVersion = 0,
  lastActivity = 0,
  enterDashboard = false;
function notice(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => (toast.hidden = true), 3200);
}
function closeModal(preserveImport = false) {
  if (importDraft && !preserveImport) {
    api.importCancel(importDraft.token).catch(() => {});
    importDraft = null;
  }
  if (modal.open) modal.close();
  modal.replaceChildren();
}
let revealSequence = 0;
const detailField = (button) =>
  /^\d+$/.test(button.dataset.field)
    ? Number(button.dataset.field)
    : button.dataset.field;
function clearSecret() {
  revealSequence++;
  clearTimeout(revealTimer);
  document.querySelectorAll(".secret-value").forEach((field) => {
    field.textContent = "••••••••••••";
    field.dataset.visible = "";
  });
  document.querySelectorAll('[data-act="reveal"]').forEach((button) => {
    button.innerHTML = icon("eye");
    button.title = button.ariaLabel = "Show " + button.dataset.label;
  });
}
let snowPaused = false;
function pinField(id, label, required = true) {
  return `<div class="access-field"><label for="${id}">${label}</label>
    <input id="${id}" type="password" inputmode="numeric" pattern="[0-9]{6,12}" minlength="6" maxlength="12"
      autocomplete="off" ${required ? "required" : ""} placeholder="6–12 digits"></div>`;
}
function managePin(remove = false) {
  const heading = remove
    ? "Remove PIN unlock?"
    : pinEnabled
      ? "Change PIN"
      : "Set up a PIN";
  const text = remove
    ? "Confirm your master passphrase to remove PIN unlock from this PC."
    : "Use a 6–12 digit PIN on this PC. Your master passphrase still opens your vault and backups.";
  const pass =
    '<label>Master passphrase<input name="master" type="password" required maxlength="1024" autocomplete="off"></label>';
  const fields = remove
    ? ""
    : pinField("newPin", "New PIN") + pinField("repeatPin", "Confirm PIN");
  show(
    heading,
    '<p class="sub">' + text + "</p>" + pass + fields,
    remove ? "Remove PIN" : "Save PIN",
    remove ? "removePin" : "savePin",
    pinEnabled && !remove
      ? btn("removePin", "Remove PIN", "trash", "link destructive")
      : "",
  );
}
function auth(mode) {
  authMode = mode;
  const usingPin = mode === "pin";
  const create = mode === "create";
  const restore = mode === "restore";
  const title = create
    ? "Create your vault"
    : restore
      ? "Restore your backup"
      : "Welcome back";
  const description = create
    ? "Choose one master passphrase for your collection."
    : restore
      ? "Enter your backup’s master passphrase, then choose the encrypted file."
      : usingPin
        ? "Enter your Vaultora PIN for this Windows account."
        : "Enter your master passphrase to unlock your vault.";
  const submitLabel = create
    ? "Create my vault"
    : restore
      ? "Choose backup file"
      : usingPin
        ? "Unlock with PIN"
        : "Unlock collection";
  const secondary = exists
    ? usingPin
      ? btn("passMode", "Use master passphrase", "key", "auth-secondary")
      : pinAvailable
        ? btn(
            pinEnabled ? "pinMode" : "pinSetup",
            pinEnabled ? "Unlock with PIN" : "Set up a PIN",
            "lock",
            "auth-secondary",
          )
        : ""
    : btn(
        restore ? "createMode" : "restoreMode",
        restore ? "Back to setup" : "Restore an encrypted backup",
        restore ? "arrow" : "backup",
        "auth-secondary",
      );
  root.innerHTML = `
    <section class="winter-entry" aria-label="Vaultora access">
      <div class="snowfall" aria-hidden="true"><i></i><i></i></div>
      <div class="winter-hero"><h1>Your digital life.<br><em>Secured.</em></h1></div>
      <div class="access-card">
        ${betaBadge}<div class="access-symbol" aria-hidden="true">${icon(restore ? "backup" : "lock")}</div>
        <h2>${title}</h2><p class="sub">${description}</p>
        <form id="authform">
          ${
            usingPin
              ? pinField("unlockPin", "Vaultora PIN")
              : `<div class="access-field"><label for="pass">Master passphrase</label>
            <div class="field-action"><input id="pass" type="password" maxlength="1024" required autocomplete="off" ${create ? 'minlength="14"' : ""} placeholder="${create ? "At least 14 characters" : "Enter your passphrase"}">
            ${ib("togglePass", "eye", "Show passphrase")}</div></div>`
          }
          ${create ? '<div class="access-field"><label for="confirmPass">Confirm passphrase</label><div class="field-action"><input id="confirmPass" type="password" maxlength="1024" required autocomplete="off" placeholder="Repeat your passphrase">' + ib("toggleConfirm", "eye", "Show confirmation") + "</div></div>" : ""}
          <div class="caps" role="status" hidden>Caps Lock is on</div>
          ${create && pinAvailable ? '<label class="pin-choice"><input id="withPin" type="checkbox"> Add a quick-unlock PIN on this PC</label><div id="createPinFields" hidden>' + pinField("newPin", "New PIN", false) + pinField("repeatPin", "Confirm PIN", false) + "</div>" : ""}
          ${create ? '<p class="access-hint">' + icon("shield") + "<span>Keep this passphrase safe. You’ll need it to open your vault and backups.</span></p>" : ""}
          <div class="error" role="alert"></div>
          <button class="primary access-submit" type="submit"><span>${submitLabel}</span>${icon("arrow")}</button>
        </form>
        ${secondary}
      </div>
      <div class="winter-foot"><div class="device">${icon("shield")}<span>Encrypted on this device</span></div>
        <button type="button" class="snow-control" data-act="snow"></button>
      </div>
    </section>`;
  refreshSnow();
  $(usingPin ? "#unlockPin" : "#pass").focus({ preventScroll: true });
}
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
function refreshSnow() {
  const entry = $(".winter-entry");
  if (!entry) return;
  const paused = reducedMotion.matches || snowPaused;
  entry.classList.toggle("snow-paused", paused);
  const control = $(".snow-control", entry);
  control.hidden = reducedMotion.matches;
  control.innerHTML =
    icon(paused ? "play" : "pause") +
    (paused ? "Resume snowfall" : "Pause snowfall");
}
reducedMotion.addEventListener("change", refreshSnow);
function showCaps(event) {
  const hint = $(".caps");
  if (hint && ["pass", "confirmPass"].includes(event.target.id))
    hint.hidden = !event.getModifierState("CapsLock");
}
document.addEventListener("keydown", showCaps);
document.addEventListener("keyup", showCaps);
async function boot() {
  const s = await api.status();
  exists = s.exists;
  pinAvailable = s.pinAvailable;
  pinEnabled = s.pinEnabled;
  if (s.open) {
    data = await api.list();
    home();
  } else auth(exists ? "unlock" : "create");
}
api.onLock((state) => {
  exists = state.exists;
  pinEnabled = state.pinEnabled;
  epoch++;
  detailVersion++;
  clearSecret();
  closeModal();
  data = detail = selected = null;
  scope = "all";
  query = "";
  filters = {};
  toast.hidden = true;
  auth(exists ? "unlock" : "create");
});
const vaultBy = (id) => data.vaults.find((x) => x.id === id);
function filtered() {
  const q = query.trim().toLowerCase();
  return data.items
    .filter(
      (i) =>
        (scope === "all" ||
          scope === "accounts" ||
          (scope === "favorites"
            ? i.favorite
            : scope === "short"
              ? i.short
              : scope === "reused"
                ? i.reused
                : i.vaultId === scope)) &&
        matchesFilters(i) &&
        [
          i.title,
          i.username,
          i.website,
          vaultBy(i.vaultId)?.name,
          ...i.tags,
        ].some((v) => v?.toLowerCase().includes(q)),
    )
    .sort((a, b) =>
      sort === "az"
        ? a.title.localeCompare(b.title)
        : sort === "za"
          ? b.title.localeCompare(a.title)
          : sort === "old"
            ? a.updated - b.updated
            : b.updated - a.updated,
    );
}
const filterLabels = {
  vaultId: "Vault",
  kind: "Entry type",
  tag: "Tag",
  favorite: "Favorites",
  risk: "Password check",
  period: "Last updated",
  platform: "Platform",
  status: "Claim status",
  health: "Account health",
  pwStatus: "Password status",
};
const filterOptions = {
  ...gameOptions,
  kind: entryKinds,
  favorite: ["Favorites only", "Unstarred only"],
  risk: ["Short password", "Reused password"],
  period: ["Past 7 days", "Past 30 days", "Older than 30 days"],
};
function matchesFilters(item) {
  const age = Date.now() - item.updated;
  const day = 86400000;
  return Object.entries(filters).every(([key, value]) => {
    if (key === "tag")
      return item.tags.some((tag) => tag.toLowerCase() === value);
    if (key === "favorite")
      return item.favorite === (value === "Favorites only");
    if (key === "risk")
      return value === "Short password" ? item.short : item.reused;
    if (key === "period")
      return value === "Past 7 days"
        ? age <= 7 * day
        : value === "Past 30 days"
          ? age <= 30 * day
          : age > 30 * day;
    return item[key] === value;
  });
}
function filterForm() {
  const groups = {
    ...filterOptions,
    vaultId: data.vaults.map((v) => [v.id, v.name]),
  };
  const tags = new Map(
    data.items
      .flatMap((item) => item.tags)
      .map((tag) => [tag.toLowerCase(), tag]),
  );
  groups.tag = [...tags].sort((a, b) => a[1].localeCompare(b[1]));
  const fields = Object.entries(filterLabels).map(([key, label]) => {
    const options = groups[key].map((value) =>
      Array.isArray(value) ? value : [value, value],
    );
    return (
      "<label>" +
      label +
      '<select name="' +
      key +
      '"><option value="">Any</option>' +
      options
        .map(
          ([value, text]) =>
            '<option value="' +
            esc(value) +
            '" ' +
            (filters[key] === value ? "selected" : "") +
            ">" +
            esc(text) +
            "</option>",
        )
        .join("") +
      "</select></label>"
    );
  });
  show(
    "Filter entries",
    '<div class="twocol">' + fields.join("") + "</div>",
    "Apply filters",
    "filter",
  );
}
function filterChips() {
  const applied = Object.entries(filters);
  if (!applied.length) return "";
  return (
    '<div class="filter-chips" aria-label="Active filters">' +
    applied
      .map(
        ([key, value]) =>
          '<button class="filter-chip" type="button" data-remove-filter="' +
          key +
          '">' +
          esc(
            filterLabels[key] +
              ": " +
              (key === "vaultId" ? vaultBy(value)?.name || value : value),
          ) +
          icon("close") +
          "</button>",
      )
      .join("") +
    btn("clearFilters", "Clear all", null, "link") +
    "</div>"
  );
}
function home() {
  if (!data) return;
  clearSecret();
  const nav = (id, n, name, count) =>
    '<button class="nav ' +
    (scope === id ? "active" : "") +
    '" data-scope="' +
    id +
    '">' +
    icon(n) +
    "<span>" +
    esc(name) +
    "</span><small>" +
    count +
    "</small></button>";
  const current = vaultBy(scope);
  const sectionNames = {
    all: "Vault dashboard",
    accounts: "All accounts",
    favorites: "Favorites",
    short: "Short passwords",
    reused: "Reused passwords",
  };
  const title = current?.name || sectionNames[scope];
  const metric = (name, n, value, filter, color, tip) =>
    '<button class="metric" data-scope="' +
    filter +
    '" title="' +
    esc(tip) +
    '"><span class="metric-icon ' +
    color +
    '">' +
    icon(n) +
    "</span><span><strong>" +
    value +
    "</strong><small>" +
    name +
    "</small></span></button>";
  const metrics =
    '<div class="metrics">' +
    metric(
      "Total accounts",
      "key",
      data.items.length,
      "accounts",
      "lilac",
      "Show all accounts",
    ) +
    metric(
      "Favorites",
      "star",
      data.items.filter((i) => i.favorite).length,
      "favorites",
      "blue",
      "Show starred accounts",
    ) +
    metric(
      "Short passwords",
      "shield",
      data.items.filter((i) => i.short).length,
      "short",
      "rose",
      "Accounts using fewer than 12 characters",
    ) +
    metric(
      "Reused passwords",
      "layers",
      data.items.filter((i) => i.reused).length,
      "reused",
      "aqua",
      "Accounts sharing a password in this collection",
    ) +
    "</div>";
  root.innerHTML =
    '<div class="shell ' +
    (enterDashboard ? "arriving" : "") +
    '"><aside>' +
    '<div class="sidenav"><div class="side-label">LIBRARY</div>' +
    nav("all", "grid", "Dashboard", "") +
    nav("accounts", "key", "All accounts", data.items.length) +
    nav(
      "favorites",
      "star",
      "Favorites",
      data.items.filter((i) => i.favorite).length,
    ) +
    '<div class="side-label spaced">MY VAULTS ' +
    ib("newVault", "plus", "Create vault") +
    "</div>" +
    data.vaults
      .map(
        (v) =>
          '<button class="nav ' +
          (scope === v.id ? "active" : "") +
          '" data-scope="' +
          v.id +
          '"><i class="dot ' +
          v.color +
          '"></i><span>' +
          esc(v.name) +
          "</span><small>" +
          data.items.filter((i) => i.vaultId === v.id).length +
          "</small></button>",
      )
      .join("") +
    '</div><div class="sidebar-foot">' +
    (pinAvailable
      ? btn("pinSetup", "PIN settings", "lock", "side-action")
      : "") +
    btn("backup", "Encrypted backup", "backup", "side-action") +
    btn("lock", "Lock collection", "lock", "side-action") +
    '<div class="local"><b></b> Local vault</div></div></aside><section class="workspace"><header><span>' +
    icon("layers") +
    " My collection <i>/</i> <strong>" +
    esc(title) +
    "</strong>" +
    betaBadge +
    "</span>" +
    btn("lock", "Lock", "lock", "smallbtn") +
    '</header><div class="workspace-body"><div class="titleline"><div><h1>' +
    esc(title) +
    '</h1></div><div class="actions">' +
    (current ? ib("editVault", "sliders", "Vault settings") : "") +
    btn("importCSV", "Import CSV", "backup", "smallbtn") +
    btn("newItem", "Add entry", "plus", "primary") +
    "</div></div>" +
    (scope === "all" ? metrics : "") +
    '<section class="vault-strip" ' +
    (scope === "all" ? "" : "hidden") +
    ">" +
    data.vaults
      .map(
        (v) =>
          '<button class="vault-chip ' +
          (scope === v.id ? "chosen" : "") +
          '" data-scope="' +
          v.id +
          '"><span class="tile ' +
          v.color +
          '">' +
          icon("vault") +
          "</span><span><strong>" +
          esc(v.name) +
          "</strong><small>" +
          data.items.filter((i) => i.vaultId === v.id).length +
          (data.items.filter((i) => i.vaultId === v.id).length === 1
            ? " account"
            : " accounts") +
          "</small></span></button>",
      )
      .join("") +
    btn("newVault", "New vault", "plus", "new-vault") +
    '</section><div class="tools"><div class="search">' +
    icon("search") +
    '<input id="search" aria-label="Search accounts" placeholder="Search accounts…" value="' +
    esc(query) +
    '" type="search">' +
    ib("clearSearch", "close", "Clear search") +
    "<kbd>Ctrl K</kbd></div>" +
    btn(
      "filters",
      "Filters" +
        (Object.keys(filters).length
          ? " (" + Object.keys(filters).length + ")"
          : ""),
      "sliders",
      "smallbtn",
    ) +
    '<select id="sort" aria-label="Sort accounts">' +
    [
      ["recent", "Recently updated"],
      ["old", "Oldest updated"],
      ["az", "Name (A–Z)"],
      ["za", "Name (Z–A)"],
    ]
      .map(
        ([value, label]) =>
          '<option value="' +
          value +
          '" ' +
          (sort === value ? "selected" : "") +
          ">" +
          label +
          "</option>",
      )
      .join("") +
    "</select></div>" +
    filterChips() +
    '<div id="results"></div></div></section></div>';
  enterDashboard = false;
  results();
}
function results() {
  clearSecret();
  detail = null;
  const listOffset = $(".account-list")?.scrollTop || 0;
  const version = ++detailVersion;
  const rows = filtered(),
    area = $("#results");
  if (!rows.some((i) => i.id === selected)) selected = rows[0]?.id || null;
  if (!rows.length) {
    const review = ["short", "reused"].includes(scope);
    const restricted = Boolean(query) || Object.keys(filters).length > 0;
    const empty = !review && scope !== "favorites" && !restricted;
    area.innerHTML =
      '<div class="empty"><div class="empty-mark">' +
      icon(empty ? "key" : query ? "search" : "star") +
      "</div><h2>" +
      (restricted
        ? "No matches"
        : review
          ? "No " + (scope === "short" ? "short" : "reused") + " passwords"
          : scope === "favorites"
            ? "No favorites yet"
            : "Your first account belongs here") +
      "</h2><p>" +
      (restricted
        ? "Try another search or remove a filter."
        : review
          ? "Your saved accounts pass this check."
          : scope === "favorites"
            ? "Star an account to find it here."
            : "Save a login or create a gaming account card.") +
      "</p>" +
      (!query && empty
        ? btn("newItem", "Add an account", "plus", "primary")
        : "") +
      "</div>";
    return;
  }
  area.innerHTML =
    '<div class="split"><div class="account-list"><div class="list-head">ACCOUNTS <span>' +
    rows.length +
    "</span></div>" +
    rows
      .map(
        (i) =>
          '<button class="row ' +
          (selected === i.id ? "selected" : "") +
          '" data-item="' +
          i.id +
          '"><span class="tile ' +
          vaultBy(i.vaultId).color +
          '">' +
          icon(entryIcon(i.kind)) +
          '</span><span class="row-text"><strong>' +
          esc(i.title) +
          "</strong><small>" +
          esc(i.username || i.kind) +
          "</small></span>" +
          (i.favorite ? icon("star") : "") +
          "</button>",
      )
      .join("") +
    '</div><article id="detail"></article></div>';
  $(".account-list").scrollTop = listOffset;
  api
    .detail(selected)
    .then((item) => {
      if (version === detailVersion && data) {
        detail = item;
        detailPanel();
      }
    })
    .catch((e) => {
      if (data) notice(e.message);
    });
}
function detailPanel() {
  const i = detail,
    v = vaultBy(i.vaultId),
    g = i.game;
  const stat = (label, value) =>
    "<div><small>" +
    label +
    "</small><strong>" +
    esc(value) +
    "</strong></div>";
  const cred = (label, value, actions) =>
    '<div class="cred"><div><small>' +
    label +
    "</small>" +
    value +
    '</div><div class="actions">' +
    actions +
    "</div></div>";
  const masked = (label, field, id = "") =>
    cred(
      esc(label),
      '<strong class="secret secret-value" id="' +
        id +
        '" data-value="' +
        field +
        '">••••••••••••</strong>',
      fieldButton("reveal", "eye", "Show ", label, field) +
        fieldButton(
          field === "password" ? "copyPassword" : "copyField",
          "copy",
          "Copy ",
          label,
          field,
        ),
    );
  $("#detail").innerHTML =
    '<div class="detail-heading"><span class="tile large ' +
    v.color +
    '">' +
    icon(entryIcon(i.kind)) +
    '</span><div class="detail-name"><div class="item-kind">' +
    esc(v.name) +
    " <span>/</span> " +
    esc(i.kind) +
    "</div><h2>" +
    esc(i.title) +
    '</h2></div><div class="actions">' +
    ib(
      "favorite",
      "star",
      i.favorite ? "Remove favorite" : "Add to favorites",
    ) +
    ib("editItem", "edit", "Edit account") +
    ib("duplicate", "copy", "Duplicate entry") +
    "</div></div>" +
    (g
      ? '<div class="game-badge">' +
        icon("game") +
        esc(g.status) +
        '</div><div class="stats">' +
        stat("Platform", g.platform) +
        stat("Skins", g.skins.toLocaleString()) +
        stat("V-Bucks", g.vbucks.toLocaleString()) +
        stat("Account health", g.health) +
        stat("Password status", g.pwStatus) +
        stat("Rare skins", g.rare || "None listed") +
        "</div>"
      : "") +
    (loginKind(i.kind)
      ? '<div class="section-cap">CREDENTIALS</div>' +
        cred(
          "Username or email",
          "<strong>" + esc(i.username || "—") + "</strong>",
          i.username ? ib("copyUsername", "copy", "Copy username") : "",
        ) +
        masked("password", "password", "revealed") +
        (i.website
          ? cred("Website", "<strong>" + esc(i.website) + "</strong>", "")
          : "") +
        (i.notes
          ? '<div class="notes"><small>Notes</small><p>' +
            esc(i.notes) +
            "</p></div>"
          : "") +
        ""
      : masked(
          i.kind === "Secure note" ? "secure note" : "recovery codes",
          "secret",
        )) +
    ((i.tags || []).length
      ? '<div class="entry-tags">' +
        i.tags
          .map(
            (tag) =>
              '<button type="button" class="filter-chip" data-tag="' +
              esc(tag.toLowerCase()) +
              '">' +
              esc(tag) +
              "</button>",
          )
          .join("") +
        "</div>"
      : "") +
    (i.custom || [])
      .map((field, index) =>
        field.hidden
          ? masked(field.name, index)
          : cred(
              esc(field.name),
              "<strong>" + esc(field.value) + "</strong>",
              fieldButton("copyField", "copy", "Copy ", field.name, index),
            ),
      )
      .join("") +
    '<div class="detail-tools">' +
    (g && g.status !== "Archived"
      ? btn(
          "claim",
          g.status === "Claimed" ? "Release account" : "Claim account",
          "check",
          "smallbtn",
        )
      : "") +
    (loginKind(i.kind)
      ? btn("changePass", "Update password", "key", "smallbtn")
      : "") +
    btn("history", "History", "clock", "smallbtn") +
    ib("deleteItem", "trash", "Delete account") +
    '</div><div class="updated">' +
    icon("clock") +
    " Updated " +
    esc(date(i.updated)) +
    "</div>";
  $('[data-act="favorite"]').classList.toggle("favorited", i.favorite);
}
function fieldButton(action, symbol, verb, label, field) {
  return ib(action, symbol, verb + label).replace(
    "<button ",
    '<button data-field="' + field + '" data-label="' + esc(label) + '" ',
  );
}
function show(title, body, submit, action, extra = "") {
  closeModal(action === "previewCSV" || action === "confirmCSV");
  modal.innerHTML =
    '<div class="dialog-head"><h2>' +
    esc(title) +
    "</h2>" +
    ib("close", "close", "Close dialog") +
    '</div><form id="modalForm" data-form="' +
    action +
    '"><div class="form-body">' +
    body +
    '<div class="error" role="alert"></div></div><div class="dialog-foot">' +
    extra +
    btn("close", "Cancel", null, "btn") +
    '<button class="' +
    (action.startsWith("delete") ? "danger" : "primary") +
    '">' +
    esc(submit) +
    "</button></div></form>";
  modal.showModal();
}
const input = (
  name,
  label,
  value = "",
  max = 160,
  required = false,
  placeholder = "",
) =>
  "<label>" +
  esc(label) +
  '<input name="' +
  name +
  '" value="' +
  esc(value) +
  '" maxlength="' +
  max +
  '" placeholder="' +
  esc(placeholder) +
  '" ' +
  (required ? "required" : "") +
  ' autocomplete="off"></label>';
const select = (name, label, values, value) =>
  "<label>" +
  label +
  '<select name="' +
  name +
  '">' +
  opts(values, value) +
  "</select></label>";
const secretField =
  '<label>Password<div class="field-action"><input name="password" type="password" maxlength="4096" required autocomplete="off">' +
  ib("toggleSecret", "eye", "Show password") +
  '</div></label><div class="generator">' +
  btn("generate", "Generate", "shuffle", "smallbtn") +
  '<label>Length <input name="length" aria-label="Generated password length" type="number" min="12" max="96" value="24"></label><label><input name="symbols" type="checkbox" checked> Symbols</label></div><small id="generatorStatus" role="status" hidden></small>';
const vaultOptions = (current) =>
  data.vaults
    .map(
      (v) =>
        '<option value="' +
        v.id +
        '" ' +
        (v.id === current ? "selected" : "") +
        ">" +
        esc(v.name) +
        "</option>",
    )
    .join("");
function addCustomField(field = { name: "", value: "", hidden: false }) {
  const list = $("#customFields");
  if (list.children.length >= 12)
    throw new Error("Use up to 12 custom fields.");
  const row = document.createElement("div");
  row.className = "custom-field";
  row.innerHTML =
    '<div class="twocol"><label>Name<input name="fieldName" required maxlength="64" autocomplete="off"></label>' +
    '<label>Field type<select name="fieldType"><option>Text</option><option>Hidden</option></select></label></div>' +
    '<label>Value<input name="fieldValue" maxlength="2048" autocomplete="off"></label>' +
    btn("removeField", "Remove field", "trash", "link destructive");
  $('[name="fieldName"]', row).value = field.name;
  $('[name="fieldType"]', row).value = field.hidden ? "Hidden" : "Text";
  const value = $('[name="fieldValue"]', row);
  value.type = field.hidden ? "password" : "text";
  value.value = field.value;
  list.append(row);
  return row;
}
function entryFormType() {
  const kind = $('[name="kind"]').value;
  for (const [id, enabled] of [
    ["#loginFields", loginKind(kind)],
    ["#gameFields", kind === "Gaming account"],
    ["#otherFields", !loginKind(kind)],
  ]) {
    const section = $(id);
    section.hidden = !enabled;
    section.disabled = !enabled;
  }
  $("#protectedLabel").textContent =
    kind === "Recovery codes" ? "Recovery codes (one per line)" : "Secure note";
}
async function itemForm(edit, duplicate = false) {
  const source = edit || duplicate ? detail : null;
  const generation = epoch;
  const i = source ? await api.draft(source.id) : null;
  if (!data || generation !== epoch || (source && detail !== source)) return;
  const id = edit ? i.id : "";
  const g = i?.game;
  const vaultOpts = vaultOptions(i?.vaultId || scope);
  const num = (name, label, val) =>
    "<label>" +
    label +
    '<input name="' +
    name +
    '" type="number" min="0" max="999999999" step="1" value="' +
    (val || 0) +
    '" required></label>';
  show(
    edit ? "Edit account" : duplicate ? "Duplicate entry" : "Add entry",
    '<div class="twocol">' +
      select("kind", "Account type", entryKinds, source?.kind || "Login") +
      '<label>Vault<select name="vaultId">' +
      vaultOpts +
      "</select></label></div>" +
      input(
        "title",
        "Entry title",
        duplicate ? i.title.slice(0, 153) + " (copy)" : i?.title,
        160,
        true,
        "e.g. Google or Fortnite",
      ) +
      '<fieldset class="entry-fields" id="loginFields">' +
      input("username", "Username or email", i?.username, 1024) +
      secretField +
      input(
        "website",
        "Website (optional)",
        i?.website,
        2048,
        false,
        "example.com",
      ) +
      '<label>Notes (optional)<textarea name="notes" maxlength="8192" rows="2">' +
      esc(i?.notes) +
      "</textarea></label></fieldset>" +
      '<fieldset class="entry-fields" id="gameFields"><legend>Game details</legend><div class="twocol">' +
      select(
        "platform",
        "Platform",
        ["PC", "PlayStation", "Xbox", "Switch", "Mobile", "Other"],
        g?.platform,
      ) +
      select(
        "status",
        "Account status",
        ["Available", "Claimed", "Archived"],
        g?.status,
      ) +
      num("skins", "Skins", g?.skins) +
      num("vbucks", "V-Bucks", g?.vbucks) +
      select(
        "health",
        "Account health",
        ["Needs review", "Healthy", "Attention needed"],
        g?.health,
      ) +
      select(
        "pwStatus",
        "Password status",
        ["Unchecked", "Valid", "Needs update"],
        g?.pwStatus,
      ) +
      "</div>" +
      input("rare", "Rare skins", g?.rare, 2048, false, "List any rare skins") +
      '</fieldset><fieldset class="entry-fields" id="otherFields"><label><span id="protectedLabel"></span><textarea name="secret" maxlength="8192" rows="5" required></textarea></label></fieldset>' +
      input(
        "tags",
        "Tags (comma-separated)",
        (i?.tags || []).join(", "),
        420,
        false,
        "e.g. work, shared",
      ) +
      '<fieldset class="entry-fields"><legend>Custom fields</legend><div id="customFields"></div>' +
      btn("addField", "Add custom field", "plus", "smallbtn") +
      "</fieldset>",
    edit ? "Save changes" : "Save account",
    "saveItem",
  );
  $("#modalForm").dataset.id = id || "";
  $("[name=password]").value = i?.password || "";
  $("[name=secret]").value = i?.secret || "";
  for (const field of i?.custom || []) addCustomField(field);
  entryFormType();
  $("[name=title]").focus();
}
const csvFields = {
  title: "Title",
  username: "Username or email",
  password: "Password",
  website: "Website",
  notes: "Notes",
};
function importMappingForm() {
  const { labels, mapping, vaultId, count } = importDraft;
  const fields = Object.entries(csvFields)
    .map(
      ([key, label]) =>
        "<label>" +
        label +
        '<select name="' +
        key +
        '"><option value="-1">Skip</option>' +
        labels
          .map(
            (column, index) =>
              '<option value="' +
              index +
              '" ' +
              (mapping[key] === index ? "selected" : "") +
              ">" +
              esc(column) +
              "</option>",
          )
          .join("") +
        "</select></label>",
    )
    .join("");
  show(
    "Map CSV columns",
    '<p class="sub">' +
      count +
      " rows found. Match the columns to Vaultora’s login fields. A password and either a title or website are required.</p>" +
      '<label>Destination vault<select name="vaultId">' +
      vaultOptions(vaultId) +
      '</select></label><div class="twocol">' +
      fields +
      "</div>",
    "Preview import",
    "previewCSV",
  );
}
async function pickImport() {
  const generation = epoch;
  const picked = await api.importPick();
  if (!picked || generation !== epoch || !data) return;
  importDraft = { ...picked, vaultId: vaultBy(scope)?.id || data.vaults[0].id };
  importMappingForm();
}
function importReview(summary) {
  const rows = summary.preview
    .map(
      ({ row, status }) =>
        "<li><span>CSV row " + row + "</span><b>" + status + "</b></li>",
    )
    .join("");
  show(
    "Review import",
    '<p class="sub">' +
      summary.valid +
      " ready · " +
      summary.duplicates +
      (summary.duplicates === 1 ? " duplicate" : " duplicates") +
      " · " +
      summary.invalid +
      " invalid</p>" +
      '<ul class="import-rows" aria-label="Row preview">' +
      rows +
      "</ul>" +
      (importDraft.count > summary.preview.length
        ? '<p class="sub">Showing the first ' +
          summary.preview.length +
          " rows. Totals include the entire file.</p>"
        : "") +
      (summary.duplicates
        ? '<label class="pin-choice"><input type="checkbox" name="includeDuplicates"> Include duplicates as separate entries</label>'
        : ""),
    "Import selected logins",
    "confirmCSV",
    btn("importBack", "Back", null, "link destructive"),
  );
  $("#modalForm .primary").disabled = summary.valid === 0;
  const allow = $('[name="includeDuplicates"]');
  allow?.addEventListener(
    "change",
    () =>
      ($("#modalForm .primary").disabled =
        summary.valid === 0 && !allow.checked),
  );
}
function vaultForm(edit) {
  const v = edit ? vaultBy(scope) : null;
  show(
    edit ? "Vault settings" : "Create a vault",
    input(
      "name",
      "Vault name",
      v?.name,
      48,
      true,
      "e.g. Google, Fortnite, or Work",
    ) +
      '<fieldset><legend>Vault color</legend><div class="swatches">' +
      colors
        .map(
          (c) =>
            '<label title="' +
            c +
            '"><input type="radio" name="color" value="' +
            c +
            '" ' +
            (c === (v?.color || colors[data.vaults.length % colors.length])
              ? "checked"
              : "") +
            '><span class="swatch ' +
            c +
            '">' +
            icon("check") +
            '</span><span class="sr">' +
            c +
            "</span></label>",
        )
        .join("") +
      "</div></fieldset>",
    edit ? "Save changes" : "Create vault",
    "saveVault",
    v && data.vaults.length > 1 && !data.items.some((i) => i.vaultId === v.id)
      ? btn("removeVault", "Delete vault", "trash", "link destructive")
      : "",
  );
  $("#modalForm").dataset.id = v?.id || "";
}
async function change(action, input, after) {
  const generation = epoch,
    next = await api.change(action, input);
  if (!data || generation !== epoch) return;
  data = next;
  after?.();
  closeModal();
  home();
}
function toggleInput(field, b) {
  field.type = field.type === "password" ? "text" : "password";
  const visible = field.type === "text";
  b.innerHTML = icon(visible ? "hidden" : "eye");
  b.title = b.ariaLabel =
    (visible ? "Hide " : "Show ") +
    (field.id === "pass"
      ? "passphrase"
      : field.id === "confirmPass"
        ? "confirmation"
        : "password");
}
function err(e) {
  const target = modal.open ? $(".error", modal) : $("#authform .error");
  if (target) target.textContent = e.message;
  else notice(e.message);
}
async function action(a, b) {
  if (a === "pinMode" || a === "passMode")
    return auth(a === "pinMode" ? "pin" : "unlock");
  if (a === "pinSetup" || a === "removePin")
    return managePin(a === "removePin");
  if (a === "snow") {
    snowPaused = !snowPaused;
    refreshSnow();
    return;
  }
  if (a === "toggleConfirm") return toggleInput($("#confirmPass"), b);
  if (a === "clearSearch") {
    $("#search").value = query = "";
    results();
    $("#search").focus();
    return;
  }
  if (a === "togglePass") return toggleInput($("#pass"), b);
  if (a === "restoreMode" || a === "createMode")
    return auth(a === "restoreMode" ? "restore" : "create");
  if (a === "close") return closeModal();
  if (!data) return;
  if (a === "lock") return api.lock();
  if (a === "filters") return filterForm();
  if (a === "clearFilters") {
    filters = {};
    return home();
  }
  if (a === "importCSV") {
    b.disabled = true;
    try {
      await pickImport();
    } finally {
      b.disabled = false;
    }
    return;
  }
  if (a === "importBack") return importMappingForm();
  if (a === "addField")
    return $('[name="fieldName"]', addCustomField()).focus();
  if (a === "removeField") return b.closest(".custom-field").remove();
  if (a === "duplicate") return itemForm(false, true);
  if (a === "newVault" || a === "editVault")
    return vaultForm(a === "editVault");
  if (a === "newItem" || a === "editItem") return itemForm(a === "editItem");
  if (a === "backup") {
    if (await api.backup()) notice("Encrypted backup saved");
    return;
  }
  if (a === "toggleSecret") return toggleInput($("[name=password]"), b);
  if (a === "generate") {
    const field = $("[name=password]"),
      value = await api.generate({
        length: Number($("[name=length]").value),
        symbols: $("[name=symbols]").checked,
      });
    if (field.isConnected) {
      field.value = value;
      const status = $("#generatorStatus");
      status.hidden = false;
      status.textContent =
        "Generated a " + value.length + "-character password.";
    }
    return;
  }
  if (a === "removeVault")
    return show(
      "Delete this vault?",
      "<p>The empty vault <strong>" +
        esc(vaultBy(scope).name) +
        "</strong> will be removed.</p>",
      "Delete vault",
      "deleteVault",
    );
  if (!detail) return;
  const id = detail.id;
  if (["copyField", "copyUsername", "copyPassword"].includes(a)) {
    await api.copy(id, a === "copyUsername" ? "username" : detailField(b));
    if (data && b.isConnected) {
      b.innerHTML = icon("check");
      b.classList.add("copied");
      setTimeout(() => {
        if (b.isConnected) {
          b.innerHTML = icon("copy");
          b.classList.remove("copied");
        }
      }, 1500);
      notice("Copied · clipboard clears in 30 seconds");
    }
    return;
  }
  if (a === "reveal") {
    const field = $('[data-value="' + b.dataset.field + '"]');
    const conceal = field.dataset.visible;
    clearSecret();
    if (conceal) return;
    const generation = epoch,
      version = detailVersion,
      sequence = ++revealSequence;
    const value = await api.reveal(id, detailField(b));
    if (
      generation === epoch &&
      version === detailVersion &&
      sequence === revealSequence &&
      b.isConnected
    ) {
      field.textContent = value;
      field.dataset.visible = "yes";
      b.innerHTML = icon("hidden");
      b.title = b.ariaLabel = "Hide " + b.dataset.label;
      revealTimer = setTimeout(clearSecret, 15000);
    }
    return;
  }
  if (a === "favorite" || a === "claim") return change(a, { id });
  if (a === "changePass")
    return show(
      "Update password",
      '<p class="sub">Save a new password for ' +
        esc(detail.title) +
        " in this vault. Change it on the service separately.</p>" +
        secretField,
      "Save password",
      "password",
    );
  if (a === "deleteItem")
    return show(
      "Delete account?",
      "<p><strong>" +
        esc(detail.title) +
        "</strong> and its saved credentials will be permanently removed from this collection.</p>",
      "Delete account",
      "deleteItem",
    );
  if (a === "history") {
    closeModal();
    modal.innerHTML =
      '<div class="dialog-head"><h2>Account history</h2>' +
      ib("close", "close", "Close history") +
      '</div><div class="form-body"><p class="sub">' +
      esc(detail.title) +
      '</p><div class="timeline">' +
      (detail.history || [])
        .map(
          (h) =>
            "<div>" +
            icon("clock") +
            "<span><strong>" +
            esc(h.message) +
            "</strong><small>" +
            esc(date(h.time)) +
            "</small></span></div>",
        )
        .join("") +
      '</div><div class="account-id">Account ID <span>' +
      esc(id) +
      "</span></div></div>";
    modal.showModal();
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.tag) {
    filters.tag = b.dataset.tag;
    home();
    return;
  }
  if (b.dataset.removeFilter) {
    delete filters[b.dataset.removeFilter];
    home();
    return;
  }
  if (b.dataset.scope) {
    scope = b.dataset.scope;
    query = "";
    selected = null;
    home();
    return;
  }
  if (b.dataset.item) {
    if (selected === b.dataset.item) return;
    selected = b.dataset.item;
    results();
    $(".row.selected")?.focus({ preventScroll: true });
    return;
  }
  if (b.dataset.act) action(b.dataset.act, b).catch(err);
});
document.addEventListener("input", (e) => {
  if (e.target.id === "search") {
    query = e.target.value;
    results();
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "withPin") {
    $("#createPinFields").hidden = !e.target.checked;
    for (const field of $("#createPinFields").querySelectorAll("input")) {
      field.required = e.target.checked;
      field.disabled = !e.target.checked;
      if (!e.target.checked) field.value = "";
    }
  }
  if (e.target.id === "sort") {
    sort = e.target.value;
    results();
  }
  if (e.target.name === "kind") entryFormType();
  if (e.target.name === "fieldType")
    $('[name="fieldValue"]', e.target.closest(".custom-field")).type =
      e.target.value === "Hidden" ? "password" : "text";
});
async function submit(form) {
  if (form.id === "authform") {
    const pass = $("#pass")?.value,
      generation = epoch;
    if (authMode === "create" && pass !== $("#confirmPass").value)
      throw new Error("Your passphrases do not match.");
    const newPin = $("#withPin")?.checked ? $("#newPin").value : null;
    if (newPin !== null && newPin !== $("#repeatPin").value)
      throw new Error("Your PINs do not match.");
    const submitButton = $(".access-submit", form);
    const secondary = $(".auth-secondary");
    const label = $("span", submitButton);
    const previousLabel = label.textContent;
    const busyLabels = {
      create: "Creating vault…",
      unlock: "Unlocking…",
      restore: "Opening backup…",
      pin: "Unlocking…",
    };
    label.textContent = busyLabels[authMode];
    form.setAttribute("aria-busy", "true");
    if (secondary) secondary.disabled = true;
    let next;
    try {
      next =
        authMode === "pin"
          ? await api.openPin($("#unlockPin").value)
          : await api.open(authMode, pass);
      if (newPin !== null && next && generation === epoch) {
        try {
          pinEnabled = await api.configurePin(pass, newPin);
        } catch (error) {
          if (generation === epoch)
            notice("Vault created. PIN setup failed: " + error.message);
        }
      }
    } catch (error) {
      if (authMode === "pin" && generation === epoch) {
        const status = await api.status();
        if (generation !== epoch) return;
        pinEnabled = status.pinEnabled;
        if (!pinEnabled) {
          auth("unlock");
          err(error);
          return;
        }
        $("#unlockPin").select();
      }
      throw error;
    } finally {
      form.removeAttribute("aria-busy");
      label.textContent = previousLabel;
      if (secondary) secondary.disabled = false;
    }
    if (next && generation === epoch) {
      exists = true;
      data = next;
      enterDashboard = true;
      home();
    }
    return;
  }
  const f = new FormData(form),
    kind = form.dataset.form;
  if (kind === "savePin" || kind === "removePin") {
    const pin = kind === "savePin" ? $("#newPin", form).value : null;
    if (pin !== null && pin !== $("#repeatPin", form).value)
      throw new Error("Your PINs do not match.");
    const generation = epoch;
    for (const control of form
      .closest("dialog")
      .querySelectorAll('button[type="button"]'))
      control.disabled = true;
    form.setAttribute("aria-busy", "true");
    try {
      const enabled = await api.configurePin(f.get("master"), pin);
      if (generation !== epoch) return;
      pinEnabled = enabled;
      closeModal();
      if (!data) auth(enabled ? "pin" : "unlock");
      notice(enabled ? "PIN ready on this PC" : "PIN unlock removed");
    } finally {
      form.removeAttribute("aria-busy");
      for (const control of modal.querySelectorAll('button[type="button"]'))
        control.disabled = false;
    }
    return;
  }
  if (kind === "filter") {
    filters = Object.fromEntries([...f].filter(([, value]) => value));
    closeModal();
    home();
    $('[data-act="filters"]').focus();
    return;
  }
  if (kind === "previewCSV") {
    const generation = epoch;
    const draft = importDraft;
    draft.mapping = Object.fromEntries(
      Object.keys(csvFields).map((key) => [key, Number(f.get(key))]),
    );
    draft.vaultId = f.get("vaultId");
    const summary = await api.importPreview(
      draft.token,
      draft.mapping,
      draft.vaultId,
    );
    if (generation === epoch && form.isConnected) importReview(summary);
    return;
  }
  if (kind === "confirmCSV") {
    const generation = epoch,
      draft = importDraft;
    const outcome = await api.importConfirm(
      draft.token,
      f.has("includeDuplicates"),
    );
    if (generation === epoch && data) {
      data = outcome.data;
      scope = outcome.vaultId;
      query = "";
      filters = {};
      selected = null;
      closeModal();
      home();
      notice(
        outcome.count +
          (outcome.count === 1 ? " login imported" : " logins imported"),
      );
    }
    return;
  }
  if (kind === "saveVault") {
    const id = form.dataset.id,
      previous = new Set(data.vaults.map((v) => v.id));
    await change(
      kind,
      { id, name: f.get("name"), color: f.get("color") },
      () => {
        scope = id || data.vaults.find((v) => !previous.has(v.id)).id;
        query = "";
        selected = null;
      },
    );
    notice("Vault saved");
  } else if (kind === "saveItem") {
    const val = Object.fromEntries(f),
      previous = new Set(data.items.map((i) => i.id));
    const game =
      val.kind === "Gaming account"
        ? {
            platform: val.platform,
            status: val.status,
            health: val.health,
            pwStatus: val.pwStatus,
            skins: Number(val.skins),
            vbucks: Number(val.vbucks),
            rare: val.rare,
          }
        : null;
    const custom = [...form.querySelectorAll(".custom-field")].map((row) => ({
      name: $('[name="fieldName"]', row).value,
      value: $('[name="fieldValue"]', row).value,
      hidden: $('[name="fieldType"]', row).value === "Hidden",
    }));
    const tags = val.tags
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);
    await change(
      kind,
      { ...val, id: form.dataset.id, game, custom, tags },
      () => {
        selected =
          form.dataset.id || data.items.find((i) => !previous.has(i.id)).id;
        scope = scope === "all" ? "all" : val.vaultId;
        query = "";
      },
    );
    notice("Account saved");
  } else if (kind === "deleteVault") {
    await change(kind, { id: scope }, () => (scope = "all"));
    notice("Vault removed");
  } else if (kind === "deleteItem" || kind === "password") {
    await change(kind, { id: detail.id, password: f.get("password") });
    notice(kind === "password" ? "Password updated" : "Account deleted");
  }
}
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target,
    button = form.querySelector("button:not([type=button])");
  if (button.disabled) return;
  button.disabled = true;
  const box = $(".error", form);
  if (box) box.textContent = "";
  try {
    await submit(form);
  } catch (error) {
    if (form.isConnected) err(error);
  } finally {
    button.disabled = false;
  }
});
modal.addEventListener("cancel", (e) => {
  e.preventDefault();
  if (modal.querySelector('[aria-busy="true"]')) return;
  closeModal();
});
for (const event of ["pointerdown", "keydown", "wheel", "pointermove"])
  document.addEventListener(
    event,
    (e) => {
      if (data && e.isTrusted && Date.now() - lastActivity > 2000) {
        lastActivity = Date.now();
        api.activity();
      }
    },
    { passive: true },
  );
document.addEventListener("keydown", (e) => {
  if (!data) return;
  if (
    !modal.open &&
    e.target.matches(".row") &&
    ["ArrowUp", "ArrowDown"].includes(e.key)
  ) {
    const rows = [...document.querySelectorAll(".row")];
    const offset = e.key === "ArrowUp" ? -1 : 1;
    const target = rows[rows.indexOf(e.target) + offset];
    e.preventDefault();
    if (target) {
      target.click();
      $(".row.selected")?.scrollIntoView({ block: "nearest" });
    }
    return;
  }
  if (!e.ctrlKey) return;
  const key = e.key.toLowerCase();
  if (key === "l") {
    e.preventDefault();
    api.lock().catch(err);
  } else if (!modal.open && key === "k") {
    e.preventDefault();
    $("#search")?.focus();
  } else if (!modal.open && key === "n") {
    e.preventDefault();
    itemForm(false).catch(err);
  }
});
window.addEventListener("blur", () => {
  clearSecret();
  for (const field of document.querySelectorAll(
    '#pass, #confirmPass, [name="password"]',
  )) {
    if (field.type === "text") {
      const toggle = field.parentElement.querySelector("button");
      if (toggle) toggleInput(field, toggle);
    }
  }
});
boot().catch(err);
