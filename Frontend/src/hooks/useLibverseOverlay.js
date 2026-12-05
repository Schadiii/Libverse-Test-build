import { useCallback, useEffect, useMemo, useState } from "react";

/**
 * One registry for every pop-up in Libverse.
 *
 * House rule: a panel, menu, sheet or modal is never rendered from its own
 * boolean. It registers here and asks `isOpen(id)`; opening anything closes
 * whatever was open. That is what stops the search panel and the floor menu
 * from ever stacking, and it keeps happening automatically for panels added
 * later — there is no second place to remember.
 *
 *   const overlay = useLibverseOverlay();
 *   overlay.toggle("directory");          // open, or close if already open
 *   overlay.open("destination", node);    // payload travels with the overlay
 *   overlay.isOpen("poi");                // render condition
 *   overlay.payload                       // data for the open overlay
 *
 * Escape closes the open overlay. Only one overlay exists at a time, so the
 * ids are plain strings and do not need a priority list.
 */
export function useLibverseOverlay() {
  const [active, setActive] = useState(null);

  const open = useCallback((id, payload = null) => {
    setActive({ id, payload });
  }, []);

  const toggle = useCallback((id, payload = null) => {
    setActive((current) => (current?.id === id ? null : { id, payload }));
  }, []);

  // No id (or the matching id) closes; a different id leaves the overlay alone.
  const close = useCallback((id) => {
    setActive((current) => {
      if (current === null) return null;
      if (id && current.id !== id) return current;
      return null;
    });
  }, []);

  const closeAll = useCallback(() => setActive(null), []);

  useEffect(() => {
    if (!active) return undefined;
    const handleKey = (event) => {
      if (event.key === "Escape") setActive(null);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [active]);

  const isOpen = useCallback((id) => active?.id === id, [active]);

  return useMemo(
    () => ({
      active,
      payload: active?.payload ?? null,
      open,
      toggle,
      close,
      closeAll,
      isOpen,
    }),
    [active, open, toggle, close, closeAll, isOpen]
  );
}

export default useLibverseOverlay;
