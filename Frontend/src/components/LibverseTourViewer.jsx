import React, { useEffect, useMemo, useRef } from "react";
import {
  LocateFixed,
  Maximize2,
  Minus,
  Plus,
} from "lucide-react";
import { calculateHotspots } from "../utils/LibverseHotspotCalculator.js";
import { humanNodeName } from "../utils/LibverseNodeLabels.js";

export default function LibverseTourViewer({
  currentNode,
  allNodes,
  routeTransition = null,
  onNavigate,
  onYawChange,
  onInteractableSelect,
  interactables = [],
  apiBaseUrl = "http://localhost:8000",
}) {
  const viewerRef = useRef(null);
  const pannellumInstance = useRef(null);
  const onNavigateRef = useRef(onNavigate);
  const onYawChangeRef = useRef(onYawChange);
  const onInteractableSelectRef = useRef(onInteractableSelect);
  const currentNodeRef = useRef(currentNode);
  const pointerStartRef = useRef(null);
  const blurFrameRef = useRef(null);

  const hotspots = useMemo(
    () => (currentNode ? calculateHotspots(currentNode, allNodes) : []),
    [currentNode, allNodes]
  );
  const hotspotsRef = useRef(hotspots);

  // The arrow that leads to the next floor, so the route can point at it.
  const stairHotspotIndex = useMemo(() => {
    if (!routeTransition?.arrivalNode) return -1;

    return hotspots.findIndex(
      (hotspot) => hotspot.targetNodeId === routeTransition.arrivalNode.id
    );
  }, [hotspots, routeTransition]);

  useEffect(() => {
    onNavigateRef.current = onNavigate;
    onYawChangeRef.current = onYawChange;
    onInteractableSelectRef.current = onInteractableSelect;
    currentNodeRef.current = currentNode;
    hotspotsRef.current = hotspots;
  }, [onNavigate, onYawChange, onInteractableSelect, currentNode, hotspots]);

  useEffect(() => () => {
    if (blurFrameRef.current !== null) cancelAnimationFrame(blurFrameRef.current);
  }, []);

  useEffect(() => {
    if (
      !Array.isArray(allNodes) ||
      allNodes.length === 0 ||
      !window.pannellum ||
      !viewerRef.current
    ) {
      return undefined;
    }

    const scenes = {};

    allNodes.forEach((node) => {
      scenes[node.id] = {
        title: humanNodeName(node),
        type: "equirectangular",
        panorama: `${apiBaseUrl}${node.panorama}`,
        autoLoad: true,
        hotSpots: [],
      };
    });

    if (pannellumInstance.current) {
      pannellumInstance.current.destroy();
    }

    let yawFrame = null;

    pannellumInstance.current = window.pannellum.viewer(viewerRef.current, {
      default: {
        firstScene: currentNodeRef.current?.id || allNodes[0].id,
        sceneFadeDuration: 0,
        autoLoad: true,
        compass: false,
        showControls: false,
        hfov: 100,
      },
      scenes,
      // Explicitly keep direct mouse/touch navigation enabled.
      draggable: true,
      mouseZoom: true,
      keyboardZoom: true,
      doubleClickZoom: true,
    });

    // Pannellum 2.5.6 has no continuous yaw event, so read the viewer's yaw
    // each frame and report only meaningful changes.
    let lastReportedYaw = null;
    const reportYaw = () => {
      const viewer = pannellumInstance.current;
      if (viewer) {
        try {
          const yaw = viewer.getYaw();
          if (
            typeof yaw === "number" &&
            (lastReportedYaw === null ||
              Math.abs(yaw - lastReportedYaw) >= 0.5)
          ) {
            lastReportedYaw = yaw;
            onYawChangeRef.current?.(yaw);
          }
        } catch {
          // Viewer not ready yet; the next frame will try again.
        }
      }
      yawFrame = requestAnimationFrame(reportYaw);
    };
    yawFrame = requestAnimationFrame(reportYaw);

    return () => {
      if (yawFrame !== null) cancelAnimationFrame(yawFrame);
      if (pannellumInstance.current) {
        pannellumInstance.current.destroy();
        pannellumInstance.current = null;
      }
    };
  }, [allNodes, apiBaseUrl]);

  useEffect(() => {
    if (!currentNode || !pannellumInstance.current) return;

    try {
      const viewer = pannellumInstance.current;
      if (viewer.getScene() !== currentNode.id) {
        const pitch = viewer.getPitch();
        const yaw = viewer.getYaw();
        const hfov = viewer.getHfov();
        const wrap = (deg) => ((deg + 180) % 360 + 360) % 360 - 180;

        const host = viewerRef.current;

        // Enter the new scene tight and off-angle, then punch back to the
        // preserved heading with a short, strong speed blur.
        const glide = () => {
          viewer.off("load", glide);
          const started = performance.now();
          const step = (now) => {
            const progress = Math.min(1, (now - started) / 300);
            if (!host) return;
            host.style.filter = `blur(${(Math.sin(progress * Math.PI) * 6).toFixed(2)}px)`;
            if (progress < 1) {
              blurFrameRef.current = requestAnimationFrame(step);
            } else {
              host.style.filter = "";
              blurFrameRef.current = null;
            }
          };
          blurFrameRef.current = requestAnimationFrame(step);
          try {
            viewer.lookAt(pitch, yaw, hfov, 350);
          } catch {
            // Scene may have changed again before the glide started.
          }
        };
        viewer.on("load", glide);
        viewer.loadScene(
          currentNode.id,
          pitch - 3,
          wrap(yaw - 10),
          Math.max(45, hfov - 18)
        );
        return () => {
          viewer.off("load", glide);
          if (blurFrameRef.current !== null) {
            cancelAnimationFrame(blurFrameRef.current);
            blurFrameRef.current = null;
          }
          if (host) host.style.filter = "";
        };
      }
    } catch (error) {
      console.warn("Pannellum scene transition failed:", error);
    }
  }, [currentNode]);

  // One low, forward arrow per available direction. These are signs only —
  // they never handle clicks; a click anywhere on the panorama walks.
  useEffect(() => {
    const viewer = pannellumInstance.current;
    if (!viewer || !currentNode) return undefined;

    const ids = hotspots.map((_, index) => `libverse-direction-${index}`);
    let cancelled = false;

    const place = () => {
      if (cancelled) return;
      try {
        ids.forEach((id) => viewer.removeHotSpot(id));
        hotspots.forEach((hotspot, index) => {
          viewer.addHotSpot({
            id: ids[index],
            pitch: -18,
            yaw: hotspot.yaw,
            cssClass:
              index === stairHotspotIndex
                ? "libverse-direction libverse-direction-route"
                : "libverse-direction",
          });
        });
      } catch (error) {
        console.warn("Could not show direction arrows:", error);
      }
    };

    if (typeof viewer.isLoaded === "function" && !viewer.isLoaded()) {
      viewer.on("load", place);
    } else {
      place();
    }

    return () => {
      cancelled = true;
      try {
        viewer.off("load", place);
      } catch {
        // Viewer may already be destroyed.
      }
      ids.forEach((id) => {
        try {
          viewer.removeHotSpot(id);
        } catch {
          // Viewer may already be destroyed.
        }
      });
    };
  }, [hotspots, currentNode, stairHotspotIndex]);

  // Clickable objects: real hotspots that open an information panel. They are
  // signs, not navigation, so the panorama click handler ignores clicks on them.
  useEffect(() => {
    const viewer = pannellumInstance.current;
    if (!viewer || !currentNode) return undefined;

    const items = interactables.filter(
      (item) =>
        item &&
        Number.isFinite(Number(item.yaw)) &&
        Number.isFinite(Number(item.pitch))
    );
    const ids = items.map((item) => `libverse-poi-${item.id}`);
    let cancelled = false;

    const place = () => {
      if (cancelled) return;
      try {
        ids.forEach((id) => viewer.removeHotSpot(id));
        items.forEach((item, index) => {
          viewer.addHotSpot({
            id: ids[index],
            pitch: Number(item.pitch),
            yaw: Number(item.yaw),
            cssClass: `libverse-poi libverse-poi-${item.kind || "info"}`,
            clickHandlerFunc: () => onInteractableSelectRef.current?.(item),
          });
        });
      } catch (error) {
        console.warn("Could not show interactable objects:", error);
      }
    };

    if (typeof viewer.isLoaded === "function" && !viewer.isLoaded()) {
      viewer.on("load", place);
    } else {
      place();
    }

    return () => {
      cancelled = true;
      try {
        viewer.off("load", place);
      } catch {
        // Viewer may already be destroyed.
      }
      ids.forEach((id) => {
        try {
          viewer.removeHotSpot(id);
        } catch {
          // Viewer may already be destroyed.
        }
      });
    };
  }, [interactables, currentNode]);

  const handlePanoramaClick = (event) => {
    const start = pointerStartRef.current;
    if (
      start &&
      Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5
    ) {
      return;
    }
    if (event.target.closest?.(".libverse-viewer-toolbar")) return;
    // A click on an interactable object opens its panel; it must not walk.
    if (event.target.closest?.(".libverse-poi")) return;

    const viewer = pannellumInstance.current;
    if (!viewer || typeof viewer.mouseEventToCoords !== "function") return;

    try {
      const coords = viewer.mouseEventToCoords(event);
      if (!Array.isArray(coords)) return;
      const clickedYaw = coords[1];
      const wrap = (deg) => ((deg + 180) % 360 + 360) % 360 - 180;

      let best = null;
      let bestDiff = Infinity;
      const routeArrivalId = routeTransition?.arrivalNode?.id || null;

      hotspotsRef.current.forEach((hotspot) => {
        const diff = Math.abs(wrap(hotspot.yaw - clickedYaw));
        // The stair can share its yaw with the node you came from (both
        // straight behind you), so the route's stair arrow wins exact ties.
        const isRouteStair =
          routeArrivalId && hotspot.targetNodeId === routeArrivalId;

        if (
          diff < bestDiff ||
          (isRouteStair && diff <= bestDiff + 0.5)
        ) {
          bestDiff = diff;
          best = hotspot;
        }
      });

      if (best && bestDiff <= 90) {
        onNavigateRef.current?.(best.targetNodeId, best.targetFloor);
      }
    } catch (error) {
      console.warn("Direction selection failed:", error);
    }
  };

  const viewerAction = (action) => {
    const viewer = pannellumInstance.current;
    if (!viewer) return;

    try {
      if (action === "zoomIn") viewer.setHfov(Math.max(45, viewer.getHfov() - 10));
      if (action === "zoomOut") viewer.setHfov(Math.min(120, viewer.getHfov() + 10));
      if (action === "center") {
        viewer.setYaw(currentNode?.heading || 0);
        viewer.setPitch(0);
      }
      if (action === "fullscreen") {
        viewer.toggleFullscreen();
      }
    } catch (error) {
      console.warn("Viewer control failed:", error);
    }
  };

  return (
    <div className="libverse-tour-viewer">
      <div
        ref={viewerRef}
        className="libverse-pannellum-host"
        aria-label="Libverse 360 panorama"
        onPointerDown={(event) => {
          pointerStartRef.current = { x: event.clientX, y: event.clientY };
        }}
        onClick={handlePanoramaClick}
      />

      {routeTransition && currentNode?.id === routeTransition.stairNode?.id && (
        <div className="libverse-route-cue" role="status">
          Stairs to {routeTransition.toFloorLabel}
        </div>
      )}

      <div className="libverse-viewer-toolbar">
        <button onClick={() => viewerAction("zoomIn")} title="Zoom in">
          <Plus size={18} />
        </button>
        <button onClick={() => viewerAction("zoomOut")} title="Zoom out">
          <Minus size={18} />
        </button>
        <button onClick={() => viewerAction("center")} title="Face forward">
          <LocateFixed size={18} />
        </button>
        <button onClick={() => viewerAction("fullscreen")} title="Fullscreen">
          <Maximize2 size={18} />
        </button>
      </div>
    </div>
  );
}
