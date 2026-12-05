import React from "react";
import { ArrowRight, MapPin, Route, X } from "lucide-react";
import LibverseDialog from "./LibverseDialog.jsx";

export default function LibverseDestinationPanel({
  destination,
  currentNode,
  routeDistance,
  routeNodeCount,
  route,
  onNavigate,
  onClose,
  getFloorLabel,
}) {
  const sameNode = currentNode?.id === destination?.id;
  const title = destination.displayName || destination.title || destination.id;

  return (
    <LibverseDialog
      as="section"
      className="libverse-destination-sheet"
      label={title}
    >
      <div className="libverse-panel-header">
        <div>
          <h3>{title}</h3>
          <p>
            {getFloorLabel ? getFloorLabel(destination.floor) : destination.floor} ·{" "}
            {destination.categoryLabel || destination.type || "Destination"}
          </p>
        </div>
        <button className="libverse-panel-close" onClick={onClose} aria-label="Close destination">
          <X size={18} />
        </button>
      </div>

      <div className="libverse-route-summary">
        {destination.zoneLabel && (
          <span className="libverse-route-chip">
            <MapPin size={11} /> {destination.zoneLabel}
          </span>
        )}

        {sameNode ? (
          <span className="libverse-route-chip">You are here</span>
        ) : route.length ? (
          <>
            <span className="libverse-route-chip">
              <Route size={11} /> {routeNodeCount} nodes
            </span>
            <span className="libverse-route-chip">
              ~{routeDistance.toFixed(0)} m
            </span>
          </>
        ) : (
          <span className="libverse-route-chip">Route unavailable</span>
        )}
      </div>

      {!sameNode && route.length > 0 && (
        <button className="libverse-primary" onClick={onNavigate}>
          Start navigation
          <ArrowRight size={17} />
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
    </LibverseDialog>
  );
}