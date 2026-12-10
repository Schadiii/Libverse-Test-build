import React from "react";
import { ArrowRight, Check, MapPin, Maximize2, Route } from "lucide-react";
import LibverseDialog from "./LibverseDialog.jsx";

// P5 preview card: the destination, shown rather than named. Art comes from the
// node's own panorama (already shipped, no new assets, no photos/F2 rule
// applies). Expand opens the fullscreen map on this destination; Done hides the
// card but keeps the route drawn, because the route is the thing being read.
export default function LibverseDestinationPanel({
  destination,
  currentNode,
  routeDistance,
  routeNodeCount,
  route,
  apiBaseUrl = "",
  onNavigate,
  onClose,
  onDone,
  onExpand,
  getFloorLabel,
}) {
  const sameNode = currentNode?.id === destination?.id;
  const title = destination.displayName || destination.title || destination.id;
  const floorLabel = getFloorLabel
    ? getFloorLabel(destination.floor)
    : destination.floor;
  const category =
    destination.categoryLabel || destination.type || "Destination";
  const meta = [floorLabel, category, destination.zoneLabel]
    .filter(Boolean)
    .join(" · ");

  const panorama = destination.panorama;
  const artUrl = panorama
    ? panorama.startsWith("http")
      ? panorama
      : `${apiBaseUrl}${panorama}`
    : null;

  const facts = sameNode
    ? "You are here"
    : route.length
      ? `${routeNodeCount} nodes · ~${routeDistance.toFixed(0)} m`
      : "Route unavailable";

  return (
    <LibverseDialog
      as="section"
      className="libverse-preview-card"
      label={title}
      modal={false}
    >
      <div className="libverse-preview-art">
        {artUrl ? (
          <img src={artUrl} alt="" draggable={false} />
        ) : (
          <div className="libverse-preview-art-fallback">
            <MapPin size={22} aria-hidden="true" />
          </div>
        )}

        <div className="libverse-preview-actions">
          <button
            className="libverse-preview-action"
            onClick={onExpand}
            aria-label="Show on the map"
          >
            <Maximize2 size={15} aria-hidden="true" />
          </button>
          <button
            className="libverse-preview-action"
            onClick={onDone}
            aria-label="Done"
          >
            <Check size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="libverse-preview-heading">
          <h3>{title}</h3>
          <p>{meta}</p>
        </div>
      </div>

      <div className="libverse-preview-body">
        <span className="libverse-preview-facts">
          {!sameNode && route.length > 0 && <Route size={12} aria-hidden="true" />}
          {facts}
        </span>

        {!sameNode && route.length > 0 && (
          <button className="libverse-primary" onClick={onNavigate}>
            Start navigation
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        )}

        {sameNode && (
          <button className="libverse-primary" onClick={onClose}>
            Close
          </button>
        )}

        {!sameNode && route.length === 0 && (
          <button className="libverse-secondary" onClick={onClose}>
            Close
          </button>
        )}
      </div>
    </LibverseDialog>
  );
}
