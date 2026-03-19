"use strict";

const api = typeof browser !== "undefined" ? browser : chrome;
const storage = api.storage.local;

const ENTRIES_KEY = "envEntries";
const GLOBAL_KEY = "globalEnabled";

// Must stay in sync with popup.html value="" attributes
const DEFAULT_BG = "#d32f2f";
const DEFAULT_FG = "#ffffff";

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const DOMAIN_RE = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)*[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

function isValidHex(val) {
  return HEX_RE.test(val);
}

// ─── Storage helpers ───────────────────────────────
async function getEntries() {
  try {
    const result = await storage.get({ [ENTRIES_KEY]: [] });
    return result[ENTRIES_KEY];
  } catch (e) {
    console.error("Storage read failed:", e);
    return [];
  }
}

async function saveEntries(entries) {
  try {
    await storage.set({ [ENTRIES_KEY]: entries });
    return true;
  } catch (e) {
    console.error("Storage write failed:", e);
    return false;
  }
}

async function getGlobalEnabled() {
  try {
    const result = await storage.get({ [GLOBAL_KEY]: true });
    return result[GLOBAL_KEY];
  } catch (e) {
    return true;
  }
}

async function setGlobalEnabled(val) {
  try {
    await storage.set({ [GLOBAL_KEY]: val });
  } catch (e) {
    console.error("Storage write failed:", e);
  }
}

// ─── DOM refs ──────────────────────────────────────
const globalToggle = document.getElementById("globalToggle");
const addToggleBtn = document.getElementById("addToggleBtn");
const addForm = document.getElementById("addForm");
const domainInput = document.getElementById("domainInput");
const labelInput = document.getElementById("labelInput");
const bgSwatchesEl = document.getElementById("bgSwatches");
const fgSwatchesEl = document.getElementById("fgSwatches");
const bgHex = document.getElementById("bgHex");
const fgHex = document.getElementById("fgHex");
const bgPreview = document.getElementById("bgPreview");
const fgPreview = document.getElementById("fgPreview");
const previewBar = document.getElementById("previewBar");
const addBtn = document.getElementById("addBtn");
const list = document.getElementById("entryList");
const errorEl = document.getElementById("error");
const displayModeEl = document.getElementById("displayMode");

let selectedDisplayMode = "both";
let editingDomain = null; // null = adding, string = domain being edited

// ─── Helpers ───────────────────────────────────────
function setToggleBtnText(text) {
  addToggleBtn.textContent = "";
  const chevron = document.createElement("span");
  chevron.className = "chevron";
  chevron.textContent = "\u25B6";
  addToggleBtn.appendChild(chevron);
  addToggleBtn.appendChild(document.createTextNode(" " + text));
}

// ─── Display mode segmented control ────────────────
displayModeEl.addEventListener("click", (e) => {
  const btn = e.target.closest(".seg-btn");
  if (!btn) return;
  selectedDisplayMode = btn.dataset.value;
  displayModeEl.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
});

function setDisplayMode(mode) {
  selectedDisplayMode = mode;
  displayModeEl.querySelectorAll(".seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.value === mode);
  });
}

const BG_COLOURS = [
  "#d32f2f", "#e65100", "#f9a825", "#2e7d32",
  "#1565c0", "#6a1b9a", "#4e342e", "#37474f", "#1a1a1a",
];

const FG_COLOURS = [
  "#ffffff", "#f5f5f5", "#1a1a1a", "#000000",
  "#fff3e0", "#ffebee", "#e8f5e9", "#e3f2fd", "#f3e5f5",
];

// ─── Collapsible form ──────────────────────────────
function openForm() {
  addForm.classList.add("visible");
  addToggleBtn.classList.add("open");
  addToggleBtn.setAttribute("aria-expanded", "true");
}

function closeForm() {
  addForm.classList.remove("visible");
  addToggleBtn.classList.remove("open");
  addToggleBtn.setAttribute("aria-expanded", "false");
}

addToggleBtn.addEventListener("click", () => {
  if (addForm.classList.contains("visible")) {
    cancelEdit();
  } else {
    openForm();
    domainInput.focus();
  }
});

// ─── Global toggle ─────────────────────────────────
globalToggle.addEventListener("change", async () => {
  await setGlobalEnabled(globalToggle.checked);
  const entries = await getEntries();
  renderEntries(entries);
});

// ─── Swatches ──────────────────────────────────────
function buildSwatches(container, colours, hexInput, previewDot) {
  colours.forEach((c) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "swatch";
    el.dataset.colour = c;
    el.style.backgroundColor = c;
    if (c.toLowerCase() === hexInput.value.toLowerCase()) el.classList.add("selected");

    el.addEventListener("click", () => {
      hexInput.value = c;
      syncSwatch(container, c);
      previewDot.style.backgroundColor = c;
      refreshPreviewBar();
    });
    container.appendChild(el);
  });
  previewDot.style.backgroundColor = hexInput.value;
}

function syncSwatch(container, active) {
  const a = active.toLowerCase();
  container.querySelectorAll(".swatch").forEach((s) => {
    s.classList.toggle("selected", s.dataset.colour.toLowerCase() === a);
  });
}

function onHexInput(hexInput, container, previewDot) {
  const val = hexInput.value.trim();
  if (isValidHex(val)) {
    previewDot.style.backgroundColor = val;
    syncSwatch(container, val);
    refreshPreviewBar();
  }
}

bgHex.addEventListener("input", () => onHexInput(bgHex, bgSwatchesEl, bgPreview));
fgHex.addEventListener("input", () => onHexInput(fgHex, fgSwatchesEl, fgPreview));

buildSwatches(bgSwatchesEl, BG_COLOURS, bgHex, bgPreview);
buildSwatches(fgSwatchesEl, FG_COLOURS, fgHex, fgPreview);

// ─── Live preview bar ──────────────────────────────
function refreshPreviewBar() {
  const label = labelInput.value.trim();
  const bg = bgHex.value.trim();
  const fg = fgHex.value.trim();

  previewBar.textContent = label || "";
  previewBar.classList.toggle("thin", !label);
  if (isValidHex(bg)) previewBar.style.backgroundColor = bg;
  if (isValidHex(fg)) previewBar.style.color = fg;
}

labelInput.addEventListener("input", refreshPreviewBar);
refreshPreviewBar();

// ─── Error ─────────────────────────────────────────
function showError(msg) {
  errorEl.textContent = msg;
  errorEl.style.display = msg ? "block" : "none";
}

// ─── Entry description helper ──────────────────────
function describeEntry(entry) {
  const mode = entry.mode || "both";
  const hasLabel = entry.label && entry.label.trim().length > 0;

  if (mode === "favicon") return "favicon only";
  if (mode === "banner") return hasLabel ? "banner only" : "thin bar only";
  return hasLabel ? "banner + favicon" : "thin bar + favicon";
}

// ─── Entry list ────────────────────────────────────
function renderEntries(entries) {
  list.innerHTML = "";
  const globalOn = globalToggle.checked;

  if (entries.length === 0) {
    const li = document.createElement("li");
    li.className = "empty-state";
    const icon = document.createElement("div");
    icon.className = "empty-state-icon";
    icon.textContent = "--";
    li.appendChild(icon);
    li.appendChild(document.createTextNode("No environments configured yet."));
    li.appendChild(document.createElement("br"));
    li.appendChild(document.createTextNode("Add one above to get started."));
    list.appendChild(li);
    return;
  }

  entries.forEach((entry, i) => {
    const li = document.createElement("li");
    li.className = "entry";
    if (!globalOn || entry.enabled === false) li.classList.add("disabled");
    if (editingDomain === entry.domain) li.classList.add("editing");

    const colour = document.createElement("div");
    colour.className = "entry-colour";
    colour.style.backgroundColor = entry.bg;

    const info = document.createElement("div");
    info.className = "entry-info";

    const domain = document.createElement("div");
    domain.className = "entry-domain";
    domain.textContent = entry.domain;

    const label = document.createElement("div");
    const hasLabel = entry.label && entry.label.trim().length > 0;
    label.className = "entry-label" + (hasLabel ? "" : " muted");

    const desc = describeEntry(entry);
    label.textContent = hasLabel ? entry.label + " \u2014 " + desc : desc;

    info.appendChild(domain);
    info.appendChild(label);

    const actions = document.createElement("div");
    actions.className = "entry-actions";

    // Edit button
    const edit = document.createElement("button");
    edit.className = "btn-edit";
    edit.textContent = "Edit";
    edit.title = "Edit this environment";
    edit.addEventListener("click", () => startEdit(i));

    // Per-entry toggle
    const toggle = document.createElement("label");
    toggle.className = "toggle toggle-sm";
    toggle.title = "Enable/disable this environment";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = entry.enabled !== false;
    checkbox.setAttribute("role", "switch");
    checkbox.setAttribute("aria-label", "Enable or disable " + entry.domain);
    checkbox.addEventListener("change", () => toggleEntry(i, checkbox.checked));
    const track = document.createElement("div");
    track.className = "toggle-track";
    const knob = document.createElement("div");
    knob.className = "toggle-knob";
    toggle.appendChild(checkbox);
    toggle.appendChild(track);
    toggle.appendChild(knob);

    const remove = document.createElement("button");
    remove.className = "btn-remove";
    remove.textContent = "\u00D7";
    remove.title = "Remove";
    remove.setAttribute("aria-label", "Remove " + entry.domain);
    remove.addEventListener("click", () => removeEntry(i));

    actions.appendChild(edit);
    actions.appendChild(toggle);
    actions.appendChild(remove);

    li.appendChild(colour);
    li.appendChild(info);
    li.appendChild(actions);
    list.appendChild(li);
  });
}

// ─── Edit mode ─────────────────────────────────────
async function startEdit(index) {
  const entries = await getEntries();
  const entry = entries[index];
  if (!entry) return;

  editingDomain = entry.domain;

  // Populate form
  domainInput.value = entry.domain;
  labelInput.value = entry.label || "";
  bgHex.value = entry.bg || DEFAULT_BG;
  fgHex.value = entry.fg || DEFAULT_FG;
  bgPreview.style.backgroundColor = bgHex.value;
  fgPreview.style.backgroundColor = fgHex.value;
  syncSwatch(bgSwatchesEl, bgHex.value);
  syncSwatch(fgSwatchesEl, fgHex.value);
  setDisplayMode(entry.mode || "both");
  refreshPreviewBar();

  // Switch button to save mode
  addBtn.textContent = "Save changes";
  addBtn.classList.add("editing");
  setToggleBtnText("Editing: " + entry.domain);
  openForm();
  domainInput.focus();

  renderEntries(entries);
}

function cancelEdit() {
  editingDomain = null;
  resetForm();
  closeForm();
  setToggleBtnText("Add environment");
  getEntries().then(renderEntries).catch((err) => console.error("Failed to load entries:", err));
}

function resetForm() {
  domainInput.value = "";
  labelInput.value = "";
  bgHex.value = DEFAULT_BG;
  fgHex.value = DEFAULT_FG;
  bgPreview.style.backgroundColor = DEFAULT_BG;
  fgPreview.style.backgroundColor = DEFAULT_FG;
  syncSwatch(bgSwatchesEl, DEFAULT_BG);
  syncSwatch(fgSwatchesEl, DEFAULT_FG);
  setDisplayMode("both");
  refreshPreviewBar();
  addBtn.textContent = "Add environment";
  addBtn.classList.remove("editing");
  setToggleBtnText("Add environment");
  showError("");
}

async function toggleEntry(index, enabled) {
  const entries = await getEntries();
  if (entries[index]) {
    entries[index].enabled = enabled;
    await saveEntries(entries);
    renderEntries(entries);
  }
}

async function removeEntry(index) {
  const entries = await getEntries();
  entries.splice(index, 1);
  await saveEntries(entries);

  // If we were editing an entry, cancel edit
  if (editingDomain !== null) {
    editingDomain = null;
    resetForm();
    closeForm();
  }

  renderEntries(entries);
}

// ─── Add / save entry ──────────────────────────────
async function submitEntry() {
  const domain = domainInput.value.trim().toLowerCase();
  const label = labelInput.value.trim();
  const bg = bgHex.value.trim();
  const fg = fgHex.value.trim();

  if (!domain) {
    showError("Domain is required.");
    domainInput.focus();
    return;
  }

  if (!DOMAIN_RE.test(domain)) {
    showError("Invalid domain format (e.g. app.example.com).");
    domainInput.focus();
    return;
  }

  if (!isValidHex(bg) || !isValidHex(fg)) {
    showError("Colours must be valid hex (e.g. #d32f2f).");
    return;
  }

  const entries = await getEntries();

  if (editingDomain !== null) {
    // ── Save edit ──
    const editIndex = entries.findIndex((e) => e.domain === editingDomain);
    if (editIndex === -1) {
      showError("Entry no longer exists. It may have been removed.");
      cancelEdit();
      return;
    }

    // Check for duplicate domain (but allow keeping the same domain)
    const duplicate = entries.some(
      (e, i) => e.domain === domain && i !== editIndex
    );
    if (duplicate) {
      showError("Another entry already uses that domain.");
      return;
    }

    const existing = entries[editIndex];
    entries[editIndex] = {
      domain,
      label,
      bg,
      fg,
      enabled: existing.enabled,
      mode: selectedDisplayMode,
    };
    entries.sort((a, b) => a.domain.localeCompare(b.domain));

    const ok = await saveEntries(entries);
    if (!ok) {
      showError("Failed to save. Check extension permissions.");
      return;
    }

    editingDomain = null;
    resetForm();
    closeForm();
    renderEntries(entries);
  } else {
    // ── Add new ──
    if (entries.some((e) => e.domain === domain)) {
      showError("That domain is already configured.");
      return;
    }

    entries.push({ domain, label, bg, fg, enabled: true, mode: selectedDisplayMode });
    entries.sort((a, b) => a.domain.localeCompare(b.domain));

    const ok = await saveEntries(entries);
    if (!ok) {
      showError("Failed to save. Check extension permissions.");
      return;
    }

    showError("");
    resetForm();
    domainInput.focus();
    renderEntries(entries);
  }
}

addBtn.addEventListener("click", submitEntry);
domainInput.addEventListener("keydown", (e) => { if (e.key === "Enter") submitEntry(); });
labelInput.addEventListener("keydown", (e) => { if (e.key === "Enter") submitEntry(); });

// ─── Init ──────────────────────────────────────────
(async () => {
  const [entries, globalOn] = await Promise.all([getEntries(), getGlobalEnabled()]);
  globalToggle.checked = globalOn;
  renderEntries(entries);
})();
