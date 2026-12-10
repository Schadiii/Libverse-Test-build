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
// A remembered destination keeps its payload when any other overlay opens.
// Module scope, so the callbacks below need no extra dependency.
function remember(id, payload, previous) {
  return id === "destination" ? payload : previous;
}

export function useLibverseOverlay() {
  // `active` is the one visible overlay. `lastDestination` sits beside it
  // because a route outlives the sheet that named it: opening the map over the
  // destination sheet must keep the way there on screen. Only dismissing the
  // sheet itself (close, toggle, Escape, closeAll) forgets the destination.
  const [state, setState] = useState({ active: null, lastDestination: null });
  const active = state.active;

  const open = useCallback((id, payload = null) => {
    setState((current) => ({
      active: { id, payload },
      lastDestination: remember(id, payload, current.lastDestination),
    }));
  }, []);

  const toggle = useCallback((id, payload = null) => {
    setState((current) => {
      if (current.active?.id === id) {
        return {
          active: null,
          lastDestination: remember(id, null, current.lastDestination),
        };
      }
      return {
        active: { id, payload },
        lastDestination: remember(id, payload, current.lastDestination),
      };
    });
  }, []);

  // Dismissing the destination sheet forgets the destination even when the
  // sheet is only visible because nothing else is open - otherwise the route
  // would have no way to be turned off. Any other id closes normally, and a
  // different id leaves the visible overlay alone.
  const close = useCallback((id) => {
    setState((current) => {
      const { active: current_, lastDestination: remembered } = current;

      if (id === "destination") {
        return {
          active: current_?.id === "destination" ? null : current_,
          lastDestination: null,
        };
      }

      if (current_ === null) return current;
      if (id && current_.id !== id) return current;
      return {
        active: null,
        lastDestination: current_.id === "destination" ? null : remembered,
      };
    });
  }, []);

  // Closes the named overlay but KEEPS the remembered destination. That is the
  // preview card's Done: the sheet goes away, the route stays on the map.
  const dismiss = useCallback((id) => {
    setState((current) =>
      current.active?.id === id
        ? { active: null, lastDestination: current.lastDestination }
        : current
    );
  }, []);

  const closeAll = useCallback(
    () => setState({ active: null, lastDestination: null }),
    []
  );

  useEffect(() => {
    if (!active) return undefined;
    const handleKey = (event) => {
      if (event.key !== "Escape") return;
      setState((current) => ({
        active: null,
        lastDestination:
          current.active?.id === "destination" ? null : current.lastDestination,
      }));
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [active]);

  const isOpen = useCallback((id) => active?.id === id, [active]);

  return useMemo(
    () => ({
      active,
      payload: active?.payload ?? null,
      lastDestination: state.lastDestination,
      open,
      toggle,
      close,
      dismiss,
      closeAll,
      isOpen,
    }),
    [active, state.lastDestination, open, toggle, close, dismiss, closeAll, isOpen]
  );
}

export default useLibverseOverlay;
