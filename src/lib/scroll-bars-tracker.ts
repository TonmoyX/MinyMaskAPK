/**
 * Tells a real upward scroll from the page moving by itself. While going down, photos and videos get their size, new
 * posts arrive and old rows are let go — each can pull the position back a little without the finger going up, which
 * used to bring the bars back for a moment. So the bars only return after a steady upward scroll: a few steps in a
 * row, far enough, not counting steps where the page's own height changed (or a bounce past the end).
 * Returns true = hide, false = show, null = leave them as they are. (Same rules on the web and in the app.)
 */
export function scrollBarsTracker() {
  const TOP = 64, HIDE_AFTER = 8, SHOW_AFTER = 24, SHOW_STEPS = 3, MIN_EXTRA = 320;
  let last: number | null = null; // null until the first position: that one is only the starting point
  let lastH = 0, down = 0, up = 0, steps = 0;
  return (rawY: number, contentH: number, viewH: number): boolean | null => {
    const room = contentH - viewH;
    const y = Math.min(Math.max(rawY, 0), Math.max(room, 0));
    const delta = last === null ? 0 : y - last;
    const resized = contentH !== lastH;
    last = y;
    lastH = contentH;
    if (y <= TOP || room <= TOP) { down = up = steps = 0; return false; } // at the top, or nothing to scroll
    if (delta > 0) {
      up = steps = 0;
      down += delta;
      return down > HIDE_AFTER && room >= MIN_EXTRA ? true : null; // on short pages hiding isn't worth it
    }
    if (delta < 0 && !resized) {
      down = 0;
      up -= delta;
      steps++;
      if (steps >= SHOW_STEPS && up >= SHOW_AFTER) return false;
    }
    return null;
  };
}
