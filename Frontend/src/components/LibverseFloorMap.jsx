import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Expand, MapPin, Accessibility, DoorOpen, ZoomIn, ZoomOut, RotateCcw } from "lucide-react";

function StairsIcon({ size = 24, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M4 20h4v-4h4v-4h4V8h4" />
      <path d="M4 16h4" />
      <path d="M8 12h4" />
      <path d="M12 8h4" />
    </svg>
  );
}

const PX_PER_METER = 50;

function imageBounds(imageSize) {
  if (!imageSize?.width || !imageSize?.height) {
    return { minX: 0, maxX: 1, minY: 0, maxY: 1 };
  }

  return {
    minX: 0,
    maxX: imageSize.width / PX_PER_METER,
    minY: 0,
    maxY: imageSize.height / PX_PER_METER,
  };
}

function fallbackBounds(nodes) {
  if (!nodes.length) return { minX: 0, maxX: 1, minY: 0, maxY: 1 };

  const xs = nodes.map((node) => Number(node.x) || 0);
  const ys = nodes.map((node) => Number(node.y) || 0);
  return {
    minX: 0,
    maxX: Math.max(...xs, 1),
    minY: 0,
    maxY: Math.max(...ys, 1),
  };
}

function position(node, bounds) {
  const x = Number(node?.x) || 0;
  const y = Number(node?.y) || 0;
  const rangeX = Math.max(bounds.maxX - bounds.minX, 1e-6);
  const rangeY = Math.max(bounds.maxY - bounds.minY, 1e-6);

  return {
    left: `${Math.max(0, Math.min(100, ((x - bounds.minX) / rangeX) * 100))}%`,
    top: `${Math.max(0, Math.min(100, 100 - ((y - bounds.minY) / rangeY) * 100))}%`,
  };
}

// Small next-floor map shown beside the route so the handoff is visible, not
// just named. The arrival pin needs the next floor image's natural size.
function FloorPreview({ floorLabel, mapUrl, arrivalNode }) {
  const [size, setSize] = useState(null);
  const bounds = size ? imageBounds(size) : null;
  const pin = bounds && arrivalNode ? position(arrivalNode, bounds) : null;

  return (
    <div
      className="libverse-floor-preview"
      aria-label={`Next floor: ${floorLabel}`}
    >
      <div className="libverse-floor-preview-head">
        <span>Next</span>
        <strong>{floorLabel}</strong>
      </div>
      <div
        className="libverse-floor-preview-map"
        style={size ? { aspectRatio: `${size.width} / ${size.height}` } : undefined}
      >
        <img
          src={mapUrl}
          alt=""
          draggable={false}
          onLoad={(event) => {
            const { naturalWidth, naturalHeight } = event.currentTarget;
            if (naturalWidth && naturalHeight) {
              setSize({ width: naturalWidth, height: naturalHeight });
            }
          }}
        />
        {pin && <span className="libverse-floor-preview-pin" style={pin} />}
      </div>
    </div>
  );
}

export default function LibverseFloorMap({
  currentFloor,
  currentFloorLabel,
  currentNode,
  nodes,
  routeNodes = [],
  routeTransition = null,
  floorMapUrl,
  onExpand,
  fullscreen = false,
  expanded = false,
}) {
  const [imageSize, setImageSize] = useState(null);
  const [mapTransform, setMapTransform] = useState({ x: 0, y: 0, scale: 1 });
  const dragRef = useRef(null);
  const viewportRef = useRef(null);

  useEffect(() => {
    setImageSize(null);
    setMapTransform({ x: 0, y: 0, scale: 1 });
  }, [floorMapUrl]);

  const bounds = useMemo(
    () => imageSize ? imageBounds(imageSize) : fallbackBounds(nodes),
    [imageSize, nodes]
  );

  const routePoints = routeNodes.map((node) => {
    const p = position(node, bounds);
    return { x: parseFloat(p.left), y: parseFloat(p.top) };
  });

  // Only the floor the visitor is leaving shows the handoff; once they cross,
  // the remaining route on the new floor draws on its own.
  const transitionOnThisFloor =
    routeTransition && routeTransition.fromFloor === currentFloor
      ? routeTransition
      : null;

  // Remounting the line restarts the self-draw whenever the route changes.
  const routeKey = `${currentFloor}:${routePoints
    .map((point) => `${point.x},${point.y}`)
    .join(";")}`;

  const updateZoom = (delta) => {
    setMapTransform((current) =>
      clampOffset({
        ...current,
        scale: Math.max(0.75, Math.min(3, current.scale + delta)),
      })
    );
  };

  const resetMap = () => setMapTransform({ x: 0, y: 0, scale: 1 });

  // Keep the scaled floor plan covering the viewport so it can never be
  // dragged off-screen and leave the empty grid behind.
  const clampOffset = (next) => {
    const viewport = viewportRef.current;
    const content = viewport?.querySelector(".libverse-map-content");
    if (!viewport || !content) return next;

    const maxX = Math.max(
      0,
      (content.offsetWidth * next.scale - viewport.clientWidth) / 2
    );
    const maxY = Math.max(
      0,
      (content.offsetHeight * next.scale - viewport.clientHeight) / 2
    );

    return {
      ...next,
      x: Math.max(-maxX, Math.min(maxX, next.x)),
      y: Math.max(-maxY, Math.min(maxY, next.y)),
    };
  };

  const onPointerDown = (event) => {
    if (!fullscreen || event.button !== 0) return;
    if (event.target.closest?.(".libverse-map-zoom-controls")) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: mapTransform.x,
      originY: mapTransform.y,
    };
  };

  const onPointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    const originX = drag.originX;
    const originY = drag.originY;
    setMapTransform((current) =>
      clampOffset({
        ...current,
        x: originX + dx,
        y: originY + dy,
      })
    );
  };

  const endDrag = (event) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
    }
  };

  const onWheel = (event) => {
    if (!fullscreen) return;
    event.preventDefault();
    updateZoom(event.deltaY < 0 ? 0.12 : -0.12);
  };

  const mapContentStyle = {
    aspectRatio: imageSize ? `${imageSize.width} / ${imageSize.height}` : "auto",
    transform: fullscreen
      ? `translate3d(${mapTransform.x}px, ${mapTransform.y}px, 0) scale(${mapTransform.scale})`
      : undefined,
  };

  return (
    <div className={fullscreen ? "libverse-map-canvas libverse-map-canvas-fullscreen" : "libverse-map-card"}>
      {!fullscreen && (
        <div className="libverse-map-card-header">
          <div className="libverse-map-title">
            <strong>Directory Map</strong>
            <span>{currentFloorLabel || currentFloor}</span>
          </div>
          <button className="libverse-map-expand" onClick={onExpand} aria-label="Expand map" aria-expanded={expanded}>
            <Expand size={16} />
          </button>
        </div>
      )}

      <div
        ref={viewportRef}
        className="libverse-map-viewport"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onWheel={onWheel}
      >
        <div className="libverse-map-content" style={mapContentStyle}>
          <img
            src={floorMapUrl}
            alt={`${currentFloorLabel || currentFloor} floor map`}
            draggable={false}
            onLoad={(event) => {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              if (naturalWidth && naturalHeight) {
                setImageSize({ width: naturalWidth, height: naturalHeight });
              }
            }}
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />

          {routePoints.length > 1 && (
            <div className="libverse-map-route">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                <polyline
                  key={routeKey}
                  pathLength={1}
                  points={routePoints.map((p) => `${p.x},${p.y}`).join(" ")}
                />
              </svg>
            </div>
          )}

          {currentNode && (
            <div className="libverse-you-are-here" style={position(currentNode, bounds)} title="You are here" />
          )}

          {transitionOnThisFloor && (
            <div
              className="libverse-floor-badge"
              style={position(transitionOnThisFloor.stairNode, bounds)}
            >
              <ArrowUp size={11} aria-hidden="true" />
              <span>To {transitionOnThisFloor.toFloorLabel}</span>
            </div>
          )}
        </div>

        <div className="libverse-map-legend">
          <span><MapPin size={9} /> You</span>
          <span><StairsIcon size={9} /> Stairs</span>
          <span><Accessibility size={9} /> PWD</span>
          <span><DoorOpen size={9} /> Door</span>
        </div>

        {transitionOnThisFloor && (
          <FloorPreview
            floorLabel={transitionOnThisFloor.toFloorLabel}
            mapUrl={transitionOnThisFloor.nextFloorMapUrl}
            arrivalNode={transitionOnThisFloor.arrivalNode}
          />
        )}

        {fullscreen && (
          <div className="libverse-map-zoom-controls">
            <button onClick={() => updateZoom(0.15)} aria-label="Zoom in"><ZoomIn size={17} /></button>
            <button onClick={() => updateZoom(-0.15)} aria-label="Zoom out"><ZoomOut size={17} /></button>
            <button onClick={resetMap} aria-label="Reset map"><RotateCcw size={17} /></button>
          </div>
        )}
      </div>
    </div>
  );
}
