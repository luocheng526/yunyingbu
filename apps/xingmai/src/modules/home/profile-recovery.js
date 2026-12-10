import fs from "node:fs";
import path from "node:path";

// Swap only an owned, closed candidate whose live JD identity was verified.
// Keep one rollback copy. Never merge the old browser's storage into the new one.
export function commitVerifiedProfile({ candidate, target, verified, stopped, available }, io = fs) {
  if (!verified || !stopped || !candidate || !target || !available?.()) return false;
  const dest = path.resolve(target), source = path.resolve(candidate);
  const parent = path.dirname(dest), name = path.basename(dest);
  if (!/^p_[a-f0-9]{40}$/.test(name) || path.dirname(source) !== parent ||
      !path.basename(source).startsWith(name + ".repair-")) return false;
  const backup = dest + ".identity-backup";
  // All recursive operations stay inside this exact profile parent; symlinks
  // are refused, including a pre-existing backup placed outside our control.
  const safeDir = dir => {
    try {
      if (!io.existsSync(dir)) return true;
      const st = io.lstatSync(dir);
      return st.isDirectory() && !st.isSymbolicLink() && path.dirname(io.realpathSync(dir)) === io.realpathSync(parent);
    } catch { return false; }
  };
  if (![source, dest, backup].every(safeDir) || !io.existsSync(source)) return false;
  if ([source, dest].some(dir => io.existsSync(path.join(dir, "SingletonLock")))) return false;
  let moved = false;
  try {
    if (io.existsSync(backup)) io.rmSync(backup, { recursive: true, force: true });
    if (io.existsSync(dest)) { io.renameSync(dest, backup); moved = true; }
    try { io.renameSync(source, dest); }
    catch (error) {
      if (moved && !io.existsSync(dest)) io.renameSync(backup, dest);
      throw error;
    }
    return true;
  } catch { return false; }
}
