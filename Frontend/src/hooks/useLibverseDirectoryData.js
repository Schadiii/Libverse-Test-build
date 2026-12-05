import { useEffect, useMemo, useState } from "react";
import { getConnectedNodes } from "../utils/LibverseHotspotCalculator.js";
import {
  categoryLabelFor,
  humanNodeName,
  zoneLabelFor,
} from "../utils/LibverseNodeLabels.js";

// Provisional cost of one floor change, in the same units as node x/y (metres).
// Matches the RT-1 definition in the roadmap; replace when real weights exist.
const FLOOR_CHANGE_METERS = 20;

function normalizeNode(node) {
  const displayName = humanNodeName(node);
  const categoryLabel = categoryLabelFor(node);
  const zoneLabel = zoneLabelFor(node.zone);

  return {
    ...node,
    displayName,
    categoryLabel,
    zoneLabel,
    searchText: [
      displayName,
      node.id,
      node.title,
      node.zone,
      zoneLabel,
      node.type,
      node.category,
      categoryLabel,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase(),
  };
}

function getTargets(node) {
  if (!node) return [];

  if (Array.isArray(node.targetNodes)) {
    return node.targetNodes
      .map((target) => {
        if (typeof target === "string") {
          return { id: target, floor: node.floor };
        }
        return {
          id: target?.targetNodeId,
          floor: target?.targetFloor || node.floor,
        };
      })
      .filter((target) => target.id);
  }

  if (node.targetNodeId) {
    return [{ id: node.targetNodeId, floor: node.targetFloor || node.floor }];
  }

  return [];
}

function buildGraph(allNodesByFloor) {
  const graph = new Map();

  Object.entries(allNodesByFloor).forEach(([floor, nodes]) => {
    nodes.forEach((node) => {
      const key = `${floor}:${node.id}`;
      graph.set(key, []);
    });
  });

  Object.entries(allNodesByFloor).forEach(([floor, nodes]) => {
    nodes.forEach((node) => {
      const sourceKey = `${floor}:${node.id}`;

      getTargets(node).forEach((target) => {
        const targetKey = `${target.floor}:${target.id}`;
        if (!graph.has(targetKey)) return;

        graph.get(sourceKey).push(targetKey);

        // Make ordinary node links navigable both directions even if the
        // exported JSON only contains one side of the connection.
        if (!graph.get(targetKey).includes(sourceKey)) {
          graph.get(targetKey).push(sourceKey);
        }
      });
    });
  });

  return graph;
}

function shortestPath(allNodesByFloor, start, destination) {
  if (!start || !destination) return [];

  const startKey = `${start.floor}:${start.id}`;
  const destinationKey = `${destination.floor}:${destination.id}`;

  if (startKey === destinationKey) {
    return [{ node: start, edgeFromPrevious: null }];
  }

  const graph = buildGraph(allNodesByFloor);
  const queue = [startKey];
  const visited = new Set([startKey]);
  const previous = new Map();

  while (queue.length) {
    const currentKey = queue.shift();

    if (currentKey === destinationKey) break;

    for (const nextKey of graph.get(currentKey) || []) {
      if (visited.has(nextKey)) continue;

      visited.add(nextKey);
      previous.set(nextKey, currentKey);
      queue.push(nextKey);
    }
  }

  if (!visited.has(destinationKey)) return [];

  const pathKeys = [];
  let cursor = destinationKey;

  while (cursor) {
    pathKeys.unshift(cursor);
    cursor = previous.get(cursor);
  }

  const nodeLookup = new Map();

  Object.entries(allNodesByFloor).forEach(([floor, nodes]) => {
    nodes.forEach((node) => {
      nodeLookup.set(`${floor}:${node.id}`, node);
    });
  });

  return pathKeys.map((key, index) => ({
    node: nodeLookup.get(key),
    edgeFromPrevious: index === 0 ? null : pathKeys[index - 1],
  }));
}

function nodeDistance(a, b) {
  if (!a || !b) return 0;

  const dx = Number(a.x || 0) - Number(b.x || 0);
  const dy = Number(a.y || 0) - Number(b.y || 0);

  return Math.sqrt(dx * dx + dy * dy);
}

export function useLibverseDirectoryData({
  apiBaseUrl,
  currentFloor,
  currentNode,
  query,
  selectedDestination,
  floors,
}) {
  const [allNodesByFloor, setAllNodesByFloor] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;

    async function loadDirectoryData() {
      setLoading(true);
      setError(null);

      try {
        const entries = await Promise.all(
          floors.map(async (floor) => {
            const response = await fetch(
              `${apiBaseUrl}/api/floors/${floor}/nodes`
            );

            if (!response.ok) {
              throw new Error(
                `HTTP ${response.status}: Failed to load ${floor}`
              );
            }

            const data = await response.json();

            if (!Array.isArray(data.nodes)) {
              throw new Error(`Invalid node data received for ${floor}`);
            }

            return [floor, data.nodes.map(normalizeNode)];
          })
        );

        if (!mounted) return;

        setAllNodesByFloor(Object.fromEntries(entries));
      } catch (loadError) {
        if (!mounted) return;

        console.error("Failed to load directory data:", loadError);
        setError(loadError.message);
        setAllNodesByFloor({});
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    loadDirectoryData();

    return () => {
      mounted = false;
    };
  }, [apiBaseUrl, floors.join("|")]);

  const allNodes = useMemo(
    () => Object.values(allNodesByFloor).flat(),
    [allNodesByFloor]
  );

  // Normalize separators/spacing so "main hall" hits "main_hall" (and vice versa).
function normalizeMatch(text) {
  return (text || "").toLowerCase().replace(/[\s_-]+/g, " ").trim();
}

const searchResults = useMemo(() => {
    const term = normalizeMatch(query);

    if (!term) return [];

    return allNodes.filter((node) => normalizeMatch(node.searchText).includes(term));
  }, [allNodes, query]);

  const route = useMemo(() => {
    if (!selectedDestination || !currentNode) return [];

    return shortestPath(allNodesByFloor, currentNode, selectedDestination);
  }, [allNodesByFloor, currentNode, selectedDestination]);

  const routeDistance = useMemo(() => {
    if (route.length < 2) return 0;

    let total = 0;

    for (let index = 1; index < route.length; index += 1) {
      const from = route[index - 1].node;
      const to = route[index].node;

      if (from.floor === to.floor) {
        total += nodeDistance(from, to);
      } else {
        total += FLOOR_CHANGE_METERS;
      }
    }

    return total;
  }, [route]);

  // Cross-floor hops in the active route, in travel order. `stairNode` is the
  // node the visitor stands on before the change; `arrivalNode` is the node
  // they land on. Routes are contiguous, so this is normally 0 or 1 entries.
  const routeTransitions = useMemo(() => {
    const transitions = [];

    for (let index = 1; index < route.length; index += 1) {
      const from = route[index - 1].node;
      const to = route[index].node;

      if (!from || !to || from.floor === to.floor) continue;

      transitions.push({
        fromFloor: from.floor,
        toFloor: to.floor,
        stairNode: from,
        arrivalNode: to,
      });
    }

    return transitions;
  }, [route]);

  const routeNodeCount = Math.max(route.length - 1, 0);

  return {
    allNodesByFloor,
    allNodes,
    searchResults,
    route,
    routeTransitions,
    routeDistance,
    routeNodeCount,
    loading,
    error,
  };
}

export { nodeDistance };