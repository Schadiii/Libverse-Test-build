import { useEffect, useMemo, useState } from "react";

/**
 * Loads the clickable-object list once and narrows it to the current node.
 * A missing endpoint or an empty file is not an error - the tour just has
 * nothing to interact with.
 */
export function useLibverseInteractables(
  apiBaseUrl = "http://localhost:8000",
  nodeId = null
) {
  const [items, setItems] = useState([]);

  useEffect(() => {
    let mounted = true;

    fetch(`${apiBaseUrl}/api/interactables`)
      .then((response) => (response.ok ? response.json() : { items: [] }))
      .then((data) => {
        if (!mounted) return;
        setItems(Array.isArray(data?.items) ? data.items : []);
      })
      .catch(() => {
        if (mounted) setItems([]);
      });

    return () => {
      mounted = false;
    };
  }, [apiBaseUrl]);

  const interactables = useMemo(() => {
    if (!nodeId) return [];
    return items.filter(
      (item) =>
        item &&
        Array.isArray(item.nodeIds) &&
        item.nodeIds.includes(nodeId) &&
        Number.isFinite(Number(item.yaw)) &&
        Number.isFinite(Number(item.pitch))
    );
  }, [items, nodeId]);

  return { interactables };
}
