import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { X } from "lucide-react";
import LibverseTourViewer from "./components/LibverseTourViewer.jsx";
import LibverseHeader from "./components/shell/LibverseHeader.jsx";
import LibverseHeroSearch from "./components/shell/LibverseHeroSearch.jsx";
import LibverseDirectory from "./components/LibverseDirectory.jsx";
import LibverseFloorMap from "./components/LibverseFloorMap.jsx";
import LibverseDestinationPanel from "./components/LibverseDestinationPanel.jsx";
import LibverseInteractablePanel from "./components/LibverseInteractablePanel.jsx";
import LibverseDialog from "./components/LibverseDialog.jsx";
import { useLibverseFloorData } from "./hooks/useLibverseFloorData.js";
import { useLibverseDirectoryData } from "./hooks/useLibverseDirectoryData.js";
import { useLibverseInteractables } from "./hooks/useLibverseInteractables.js";
import { useLibverseOverlay } from "./hooks/useLibverseOverlay.js";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

const FLOORS = [
  { id: "eliboutside", label: "Outside", short: "OUT" },
  { id: "f1", label: "Floor 1", short: "F1" },
  { id: "f3", label: "Floor 3", short: "F3" },
  { id: "f4", label: "Floor 4", short: "F4" },
];

const FLOOR_IDS = FLOORS.map((floor) => floor.id);
const DEFAULT_FLOOR = "eliboutside";

// URL deep links: read once at init. `floor` picks the starting floor,
// `to` names a node id that becomes the route destination once data has loaded.
function readDeepLink() {
  const params = new URLSearchParams(window.location.search);
  const floor = params.get("floor");

  return {
    floor: FLOOR_IDS.includes(floor) ? floor : null,
    to: params.get("to") || null,
  };
}

// Write back with replaceState (no history spam); other params are preserved.
function syncDeepLink(floor, to) {
  const params = new URLSearchParams(window.location.search);

  if (floor) params.set("floor", floor);
  else params.delete("floor");

  if (to) params.set("to", to);
  else params.delete("to");

  const search = params.toString();
  window.history.replaceState(
    window.history.state,
    "",
    `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`
  );
}

function floorLabel(floorId) {
  return FLOORS.find((f) => f.id === floorId)?.label || floorId;
}

export default function LibverseApp() {
  const {
    active,
    payload,
    open: openOverlay,
    toggle: toggleOverlay,
    close: closeOverlay,
    closeAll: closeAllOverlays,
    dismiss: dismissOverlay,
    lastDestination,
    isOpen,
  } = useLibverseOverlay();

  const [search, setSearch] = useState("");
  const [kioskMode, setKioskMode] = useState(false);
  const [showNodeNames, setShowNodeNames] = useState(false);
  const [dismissedPreviewId, setDismissedPreviewId] = useState(null);

  // One panel at a time: these are reads from the overlay registry, not state.
  const directoryOpen = isOpen("directory");
  const floorOpen = isOpen("floor");
  const mapOpen = isOpen("map");
  const settingsOpen = isOpen("settings");
  // The route target and the sheet that names it are two things: the map can
  // open over the sheet, and the way there has to stay drawn. The sheet steps
  // aside for any other overlay and only returns when none is open, so nothing
  // stacks; the destination is forgotten only when the sheet is dismissed.
  const selectedDestination = isOpen("destination") ? payload : lastDestination;
  // "Done" on the preview card hides it but keeps the route: that needs a memory
  // of which destination was dismissed, otherwise `active === null` below would
  // put the card straight back.
  const previewDismissed =
    dismissedPreviewId !== null && dismissedPreviewId === selectedDestination?.id;
  const destinationSheetOpen =
    Boolean(selectedDestination) &&
    !previewDismissed &&
    (active?.id === "destination" || active === null);
  const activeInteractable = isOpen("poi") ? payload : null;

  const yawRef = useRef(0);
  const headingRef = useRef(0);

  // Deep-link params are read once, before any data loads.
  const [initialDeepLink] = useState(readDeepLink);

  const {
    currentFloor,
    currentNode,
    nodesData,
    isLoading,
    error,
    handleNodeTransition,
    setCurrentFloor,
  } = useLibverseFloorData(initialDeepLink.floor || DEFAULT_FLOOR, API_BASE_URL);

  const {
    allNodes,
    searchResults,
    route,
    routeTransitions,
    routeDistance,
    routeNodeCount,
  } = useLibverseDirectoryData({
    apiBaseUrl: API_BASE_URL,
    currentFloor,
    currentNode,
    query: search,
    selectedDestination,
    floors: FLOORS.map((f) => f.id),
  });

  const { interactables } = useLibverseInteractables(
    API_BASE_URL,
    currentNode?.id
  );

  const floorMapUrl = `${API_BASE_URL}/assets/maps/${currentFloor}.jpg`;

  // Keep the viewer's callback identity stable so panning is not destroyed
  // every time the app re-renders (search typing, panels opening, etc.).
  const navigateRef = useRef(handleNodeTransition);
  useEffect(() => {
    navigateRef.current = handleNodeTransition;
  }, [handleNodeTransition]);
  const stableNavigate = useCallback(
    (nodeId, floor) => {
      // A panel belongs to the panorama it was opened in; walking closes it.
      closeOverlay("poi");
      navigateRef.current?.(nodeId, floor);
    },
    [closeOverlay]
  );
  const handleYawChange = useCallback((yaw) => {
    yawRef.current = yaw;
    document.documentElement.style.setProperty(
      "--lv-view-yaw",
      `${yaw + headingRef.current}deg`
    );
  }, []);

  useEffect(() => {
    headingRef.current = Number(currentNode?.heading) || 0;
    document.documentElement.style.setProperty(
      "--lv-view-yaw",
      `${yawRef.current + headingRef.current}deg`
    );
  }, [currentNode]);

  const navigateToNode = (node) => {
    if (!node) return;
    closeAllOverlays();
    setSearch("");
    handleNodeTransition(node.id, node.floor || currentFloor);
  };

  const selectSearchResult = (node) => {
    // Opening the sheet closes the directory by itself (one overlay at a time).
    setDismissedPreviewId(null);
    openOverlay("destination", node);
    setSearch("");
  };

  // "Start from here" on a place marker: the visitor says where they actually
  // are, and every route recomputes from there. Same handler the tour uses, so
  // the you-are-here dot, map position and route all move together.
  const setStartNode = (node) => {
    if (!node) return;
    handleNodeTransition(node.id, node.floor || currentFloor);
  };

  // "Show on the map" from the preview card. The destination is remembered, so
  // the route survives the map taking the overlay slot.
  const expandPreview = () => openOverlay("map");

  // "Done": hide the card, keep the route. The id is remembered so the card does
  // not reappear just because no overlay is open any more.
  const finishPreview = () => {
    setDismissedPreviewId(selectedDestination?.id ?? null);
    dismissOverlay("destination");
  };

  const changeFloor = (floorId) => {
    closeAllOverlays();
    if (floorId !== currentFloor) {
      setCurrentFloor(floorId);
    }
  };

  const activeRoute = useMemo(
    () => route.map((item) => item.node),
    [route]
  );

  // Restore `to=` once the directory has loaded; resolve exactly once.
  const deepLinkRestoredRef = useRef(false);
  const deepLinkTo = initialDeepLink.to;

  useEffect(() => {
    if (deepLinkRestoredRef.current || !deepLinkTo) return;
    if (!allNodes.length) return;

    deepLinkRestoredRef.current = true;
    const node = allNodes.find((item) => item.id === deepLinkTo);
    // No dismissal to clear: this runs once, before anything can be dismissed.
    if (node) openOverlay("destination", node);
  }, [allNodes, deepLinkTo, openOverlay]);

  // Mirror floor + destination into the URL (replaceState, not React state).
  const selectedDestinationId = selectedDestination?.id ?? null;

  useEffect(() => {
    syncDeepLink(currentFloor, selectedDestinationId);
  }, [currentFloor, selectedDestinationId]);

  // The floor change this route makes from the floor the visitor is on. Null
  // once they have crossed, because fromFloor is then behind them.
  const routeTransition = useMemo(() => {
    const transition = routeTransitions.find(
      (item) => item.fromFloor === currentFloor
    );

    if (!transition) return null;

    return {
      ...transition,
      toFloorLabel: floorLabel(transition.toFloor),
      nextFloorMapUrl: `${API_BASE_URL}/assets/maps/${transition.toFloor}.jpg`,
    };
  }, [routeTransitions, currentFloor]);

  return (
    <main
      id="libverse-app"
      className={`libverse-app ${kioskMode ? "libverse-kiosk" : ""} ${
        directoryOpen ? "libverse-dir-open" : ""
      } ${selectedDestination ? "libverse-has-destination" : ""} ${
        showNodeNames ? "" : "libverse-hide-names"
      }`}
    >
      <LibverseHeader
        floorName={floorLabel(currentFloor)}
        onOpenFloor={() => toggleOverlay("floor")}
        onToggleSettings={() => toggleOverlay("settings")}
        onToggleKiosk={() => setKioskMode((value) => !value)}
        kioskMode={kioskMode}
        floorOpen={floorOpen}
        settingsOpen={settingsOpen}
      />

      <LibverseHeroSearch
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          if (event.target.value) openOverlay("directory");
        }}
        onSubmit={() => openOverlay("directory")}
        expanded={directoryOpen}
      />

      <div className="libverse-settings-dock">
        {settingsOpen && (
          <LibverseDialog className="libverse-settings-panel" label="Settings">
            <strong>Settings</strong>
            <label>
              <input
                type="checkbox"
                checked={showNodeNames}
                onChange={(event) => setShowNodeNames(event.target.checked)}
              />
              Show node names
            </label>
          </LibverseDialog>
        )}
      </div>

      {floorOpen && (
        <LibverseDialog className="libverse-floor-menu" label="Choose floor">
          {FLOORS.map((floor) => (
            <button
              key={floor.id}
              className={`libverse-floor-option ${
                floor.id === currentFloor ? "active" : ""
              }`}
              onClick={() => changeFloor(floor.id)}
            >
              <strong>{floor.label}</strong>
              <span>{floor.short}</span>
            </button>
          ))}
        </LibverseDialog>
      )}

      {directoryOpen && (
        <LibverseDirectory
          currentFloor={currentFloor}
          nodes={allNodes}
          results={searchResults}
          query={search}
          getFloorLabel={floorLabel}
          onClose={() => closeOverlay("directory")}
          onSelect={selectSearchResult}
          onClearSearch={() => setSearch("")}
        />
      )}

      <LibverseFloorMap
        currentFloor={currentFloor}
        currentFloorLabel={floorLabel(currentFloor)}
        currentNode={currentNode}
        nodes={nodesData}
        routeNodes={activeRoute.filter((n) => n.floor === currentFloor)}
        routeTransition={routeTransition}
        floorMapUrl={floorMapUrl}
        onExpand={() => openOverlay("map")}
        expanded={mapOpen}
        kioskMode={kioskMode}
        onSetStart={setStartNode}
      />

      {mapOpen && (
        <div className="libverse-map-fullscreen">
          <LibverseDialog className="libverse-map-fullscreen-inner" label="Directory Map">
            <div className="libverse-map-fullscreen-header">
              <div className="libverse-map-fullscreen-title">
                <strong>Directory Map</strong>
                <span>{floorLabel(currentFloor)}</span>
              </div>
              <button
                className="libverse-map-close"
                onClick={() => closeOverlay("map")}
                aria-label="Close map"
              >
                <X size={19} />
              </button>
            </div>

            <LibverseFloorMap
              fullscreen
              currentFloor={currentFloor}
              currentFloorLabel={floorLabel(currentFloor)}
              currentNode={currentNode}
              nodes={nodesData}
              routeNodes={activeRoute.filter(
                (n) => n.floor === currentFloor
              )}
              routeTransition={routeTransition}
              floorMapUrl={floorMapUrl}
              onExpand={() => closeOverlay("map")}
              kioskMode={kioskMode}
              onSetStart={setStartNode}
            />
          </LibverseDialog>
        </div>
      )}

      {destinationSheetOpen && (
        <LibverseDestinationPanel
          destination={selectedDestination}
          currentNode={currentNode}
          getFloorLabel={floorLabel}
          routeDistance={routeDistance}
          routeNodeCount={routeNodeCount}
          route={route}
          apiBaseUrl={API_BASE_URL}
          onNavigate={() => navigateToNode(selectedDestination)}
          onExpand={expandPreview}
          onDone={finishPreview}
          onClose={() => closeOverlay("destination")}
        />
      )}

      {activeInteractable && (
        <LibverseInteractablePanel
          item={activeInteractable}
          onClose={() => closeOverlay("poi")}
        />
      )}

      {isLoading ? (
        <div className="libverse-status">
          <div className="libverse-status-card">
            <div className="libverse-spinner" />
            <h2>Loading Libverse</h2>
            <p>Preparing the 360 view and directory.</p>
          </div>
        </div>
      ) : error ? (
        <div className="libverse-status">
          <div className="libverse-status-card">
            <h2>Unable to load Libverse</h2>
            <p>{error}</p>
            <button
              className="libverse-secondary"
              onClick={() => window.location.reload()}
            >
              Reload
            </button>
          </div>
        </div>
      ) : !currentNode ? (
        <div className="libverse-status">
          <div className="libverse-status-card">
            <h2>No panorama available</h2>
            <p>Select another floor or check the node dataset.</p>
          </div>
        </div>
      ) : null}

      <section className="libverse-viewer">
        <LibverseTourViewer
          currentNode={currentNode}
          allNodes={nodesData}
          routeTransition={routeTransition}
          onNavigate={stableNavigate}
          onYawChange={handleYawChange}
          onInteractableSelect={(item) => openOverlay("poi", item)}
          interactables={interactables}
          apiBaseUrl={API_BASE_URL}
        />
      </section>
    </main>
  );
}
