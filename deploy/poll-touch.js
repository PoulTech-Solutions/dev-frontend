/**
 * Windows bind mounts do not deliver inotify events into the container.
 * Stat the source tree and touch a file when its mtime changes so Metro's
 * watcher sees the save. Records the new mtime so it does not loop.
 */
const fs = require("fs");
const path = require("path");

const root = "/app";
const skip = new Set(["node_modules", ".git", ".expo", "dist", "android", "ios", "web-build"]);
const exts = new Set([".ts", ".tsx", ".js", ".jsx", ".css", ".json"]);
const seen = new Map();

function walk(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
      continue;
    }
    if (!exts.has(path.extname(entry.name))) continue;
    let st;
    try {
      st = fs.statSync(full);
    } catch {
      continue;
    }
    const prev = seen.get(full);
    if (prev == null) {
      seen.set(full, st.mtimeMs);
      continue;
    }
    if (Math.abs(st.mtimeMs - prev) < 1500) {
      seen.set(full, st.mtimeMs);
      continue;
    }
    const now = new Date();
    try {
      fs.utimesSync(full, now, now);
      seen.set(full, fs.statSync(full).mtimeMs);
    } catch {
      seen.set(full, st.mtimeMs);
    }
  }
}

console.log("poll-touch watching /app");
setInterval(() => walk(root), 2000);
