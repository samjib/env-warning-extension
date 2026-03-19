"use strict";

// Use `browser` (Firefox) if available, otherwise fall back to `chrome` (Chrome/Edge).
const api = typeof browser !== "undefined" ? browser : chrome;

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const DEFAULT_BG = "#d32f2f";
const DEFAULT_FG = "#ffffff";

const BANNER_HEIGHT_LABEL = 32;
const BANNER_HEIGHT_THIN = 6;
const FAVICON_SIZE = 64;
const BADGE_RADIUS = 14;
const BADGE_BORDER = 2;
const MAX_Z_INDEX = "2147483647";

function isValidHex(val) {
  return typeof val === "string" && HEX_RE.test(val);
}

api.storage.local.get({ envEntries: [], globalEnabled: true }, (result) => {
  if (api.runtime.lastError) {
    console.error("Env Warning: storage read failed", api.runtime.lastError.message);
    return;
  }

  if (!result.globalEnabled) return;

  const hostname = location.hostname.toLowerCase();
  const entry = result.envEntries.find(
    (e) => e.domain === hostname && e.enabled !== false
  );
  if (!entry) return;

  entry.bg = isValidHex(entry.bg) ? entry.bg : DEFAULT_BG;
  entry.fg = isValidHex(entry.fg) ? entry.fg : DEFAULT_FG;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => init(entry));
  } else {
    init(entry);
  }
});

function init(entry) {
  if (document.getElementById("env-warning-banner")) return;

  const mode = entry.mode || "both";
  if (mode === "both" || mode === "banner") injectBanner(entry);
  if (mode === "both" || mode === "favicon") badgeFavicon(entry);
}

// ─── BANNER ─────────────────────────────────────────────────────
function injectBanner(entry) {
  const hasLabel = entry.label && entry.label.trim().length > 0;
  const heightPx = hasLabel ? BANNER_HEIGHT_LABEL : BANNER_HEIGHT_THIN;
  const height = heightPx + "px";

  const banner = document.createElement("div");
  banner.id = "env-warning-banner";
  if (hasLabel) banner.textContent = entry.label;
  Object.assign(banner.style, {
    position: "fixed",
    top: "0",
    left: "0",
    width: "100%",
    height: height,
    lineHeight: height,
    backgroundColor: entry.bg,
    color: entry.fg,
    textAlign: "center",
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
    fontSize: "13px",
    fontWeight: "700",
    letterSpacing: "0.08em",
    zIndex: MAX_Z_INDEX,
    boxShadow: hasLabel ? "0 2px 6px rgba(0,0,0,0.3)" : "none",
    userSelect: "none",
    pointerEvents: "none",
  });

  document.documentElement.appendChild(banner);

  const existing =
    parseFloat(getComputedStyle(document.documentElement).paddingTop) || 0;
  document.documentElement.style.setProperty(
    "padding-top",
    existing + heightPx + "px",
    "important"
  );
}

// ─── FAVICON BADGE ──────────────────────────────────────────────
function badgeFavicon(entry) {
  const canvas = document.createElement("canvas");
  canvas.width = FAVICON_SIZE;
  canvas.height = FAVICON_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const badgeLetter = entry.label
    ? entry.label.charAt(0).toUpperCase()
    : "";

  const existingIcon =
    document.querySelector('link[rel="icon"]') ||
    document.querySelector('link[rel="shortcut icon"]');

  function drawBadge() {
    const cx = FAVICON_SIZE - BADGE_RADIUS - BADGE_BORDER;
    const cy = BADGE_RADIUS + BADGE_BORDER;

    ctx.beginPath();
    ctx.arc(cx, cy, BADGE_RADIUS, 0, 2 * Math.PI);
    ctx.fillStyle = entry.bg;
    ctx.fill();
    ctx.lineWidth = BADGE_BORDER;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    if (badgeLetter) {
      ctx.fillStyle = entry.fg;
      ctx.font = "bold 16px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(badgeLetter, cx, cy + 1);
    }

    applyFavicon(canvas.toDataURL("image/png"));
  }

  if (existingIcon && existingIcon.href) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      ctx.drawImage(img, 0, 0, FAVICON_SIZE, FAVICON_SIZE);
      drawBadge();
    };
    img.onerror = () => {
      ctx.fillStyle = "#cccccc";
      ctx.fillRect(0, 0, FAVICON_SIZE, FAVICON_SIZE);
      drawBadge();
    };
    img.src = existingIcon.href;
  } else {
    ctx.fillStyle = "#cccccc";
    ctx.fillRect(0, 0, FAVICON_SIZE, FAVICON_SIZE);
    drawBadge();
  }
}

function applyFavicon(dataUrl) {
  const head = document.head;
  if (!head) return;

  document
    .querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]')
    .forEach((el) => el.remove());

  const link = document.createElement("link");
  link.rel = "icon";
  link.type = "image/png";
  link.href = dataUrl;
  head.appendChild(link);
}
