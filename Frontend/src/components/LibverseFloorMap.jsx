import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Expand, MapPin, Accessibility, DoorOpen, ZoomIn, ZoomOut, RotateCcw } from "lucide-react";
import { humanNodeName, zoneLabelFor } from "../utils/LibverseNodeLabels.js";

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
  kioskMode = false,
  onSetStart = null,
}) {
  const [imageSize, setImageSize] = useState(null);
  const [mapTransform, setMapTransform] = useState({ x: 0, y: 0, scale: 1 });
  // Which place marker is showing its preview. Click/focus/hover opens it; an
  // outside press, blur, Escape or choosing it again closes it.
  const [previewId, setPreviewId] = useState(null);
  const dragRef = useRef(null);
  const viewportRef = useRef(null);
  const mapImageRef = useRef(null);

  // Pan/zoom reset per floor. `imageSize` is deliberately NOT cleared: every
  // shipped map is the same 5669x3307, and nulling it dropped the map to
  // node-extent bounds until the new image loaded, which snapped the dot and
  // markers across the card mid-fade (measured: dot at 100% instead of 74%).
  // onLoad still corrects the size if a future floor ever differs.
  useEffect(() => {
    setMapTransform({ x: 0, y: 0, scale: 1 });
  }, [floorMapUrl]);

  // A cached image can finish loading before React attaches onLoad, and then
  // onLoad never fires. Without this the map falls back to node-derived bounds
  // and every pin, dot and route position shifts by ~23% of the card.
  useEffect(() => {
    const image = mapImageRef.current;
    if (image?.complete && image.naturalWidth && image.naturalHeight) {
      setImageSize({ width: image.naturalWidth, height: image.naturalHeight });
    }
  }, [floorMapUrl]);

  const bounds = useMemo(
    () => imageSize ? imageBounds(imageSize) : fallbackBounds(nodes),
    [imageSize, nodes]
  );

  // Escape, or a press anywhere else on the page, closes the place preview. The
  // overlay registry's own Escape handler is separate and only runs when a panel
  // is open. Listening on the document (capture) rather than the viewport means
  // a press on the topbar or the viewer closes it too.
  useEffect(() => {
    if (!previewId) return undefined;

    const handleKey = (event) => {
      if (event.key === "Escape") setPreviewId(null);
    };

    const handleDown = (event) => {
      const target = event.target;
      if (target instanceof Element && target.closest(".libverse-node-anchor, .libverse-map-place-preview")) {
        return;
      }
      setPreviewId(null);
    };

    window.addEventListener("keydown", handleKey);
    document.addEventListener("pointerdown", handleDown, true);
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.removeEventListener("pointerdown", handleDown, true);
    };
  }, [previewId]);

  const routePoints = routeNodes.map((node) => {
    const p = position(node, bounds);
    return { x: parseFloat(p.left), y: parseFloat(p.top) };
  });

  // P3 place markers: only nodes with a real type carry meaning (a floor is
  // otherwise 60-130 anonymous "standard" nodes), and kiosk stays clean (MM-0).
  const placeMarkers = kioskMode
    ? []
    : nodes.filter((node) => node.type === "door" || node.type === "stair" || node.type === "pwd");

  const previewNode = placeMarkers.find((node) => node.id === previewId) || null;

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

  // Vector-effect moves dash units into screen pixels, so the draw distance is
  // measured off the rendered path instead of normalised with pathLength.
  const routeRef = useRef(null);
  const drawnRouteRef = useRef(null);

  useLayoutEffect(() => {
    const element = routeRef.current;
    if (!element) return undefined;

    const total = element.getTotalLength();
    const matrix = element.getScreenCTM();
    if (!total || !matrix) return undefined;

    let length = 0;
    let previous = null;
    for (let step = 0; step <= 96; step += 1) {
      const point = element.getPointAtLength((total * step) / 96);
      const screen = new DOMPoint(point.x, point.y).matrixTransform(matrix);
      if (previous) {
        length += Math.hypot(screen.x - previous.x, screen.y - previous.y);
      }
      previous = screen;
    }
    if (!(length > 2)) return undefined;

    // Sampling a curve always undershoots its true length; a dash shorter than
    // the path leaves an unpainted sliver at the far end. Overshoot slightly -
    // the start state stays hidden either way.
    const dashLength = length * 1.04 + 2;
    element.style.strokeDasharray = `${dashLength}px`;

    // Before the plan image loads the overlay is card-height, not image-height,
    // so the first measurement is ~28% long and the draw finishes early. Hold
    // the line hidden until the map art gives the real geometry.
    if (!imageSize?.width || !imageSize?.height) {
      element.style.strokeDashoffset = `${dashLength}px`;
      return undefined;
    }

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    // The image can arrive after the first measurement; that re-run only needs
    // to correct the length, not replay the draw on a line already on screen.
    if (reducedMotion || drawnRouteRef.current === routeKey) {
      element.style.strokeDashoffset = "0";
      drawnRouteRef.current = routeKey;
      return undefined;
    }

    element.style.strokeDashoffset = `${dashLength}px`;
    drawnRouteRef.current = routeKey;
    const draw = element.animate(
      [
        { strokeDashoffset: `${dashLength}px` },
        { strokeDashoffset: "0px" },
      ],
      {
        duration: 1100,
        easing: "cubic-bezier(0.33, 0, 0.2, 1)",
        fill: "forwards",
      }
    );
    return () => draw.cancel();
  }, [routeKey, imageSize]);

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
    <div
      className={fullscreen ? "libverse-map-canvas libverse-map-canvas-fullscreen" : "libverse-map-card"}
      style={!fullscreen && imageSize ? { aspectRatio: `${imageSize.width} / ${imageSize.height}` } : undefined}
    >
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
        onPointerDown={(event) => {
          setPreviewId(null);
          onPointerDown(event);
        }}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onWheel={onWheel}
      >
        <div className="libverse-map-content" style={mapContentStyle}>
          {/* Keyed by src so a floor change remounts the element and the P6
              cross-fade replays; without it React reuses the node and the
              animation never restarts. */}
          <img
            ref={mapImageRef}
            key={floorMapUrl}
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
                  ref={routeRef}
                  points={routePoints.map((p) => `${p.x},${p.y}`).join(" ")}
                />
              </svg>
            </div>
          )}

          {placeMarkers.map((node) => (
            <div
              key={node.id}
              className="libverse-node-anchor"
              style={position(node, bounds)}
              /* Open only. Closing on mouse-leave or blur made the strip
                 unreachable: moving toward its button fired the leave first,
                 and tabbing to the button left the marker's focus. The preview
                 is dismissed by an outside press, Escape, picking another
                 place, or the action itself. */
              onMouseEnter={() => setPreviewId(node.id)}
              onFocus={() => setPreviewId(node.id)}
            >
              <button
                type="button"
                className={
                  node.type === "stair"
                    ? "libverse-node-marker libverse-node-marker--stair"
                    : node.type === "pwd"
                      ? "libverse-node-marker libverse-node-marker--pwd"
                      : "libverse-node-marker"
                }
                aria-label={`${humanNodeName(node)}, ${currentFloorLabel || currentFloor}`}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => setPreviewId((current) => (current === node.id ? null : node.id))}
              >
                {node.type === "stair" ? (
                  <StairsIcon size={11} />
                ) : node.type === "pwd" ? (
                  <Accessibility size={11} />
                ) : (
                  <DoorOpen size={11} />
                )}
              </button>
            </div>
          ))}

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

        {/* Panel #5: the preview lives on the map, as a strip inside the card
            rather than a bubble at the marker. A bubble has to guess how tall
            the wrapped text is and gets clipped on a 216px phone card; a strip
            has fixed geometry at every size and never covers the plan. */}
        {previewNode && (
          <div
            className="libverse-map-place-preview"
            role="status"
            aria-label={`${humanNodeName(previewNode)} details`}
          >
            <div>
              <strong>{humanNodeName(previewNode)}</strong>
              <span>
                {currentFloorLabel || currentFloor}
                {zoneLabelFor(previewNode.zone) ? ` · ${zoneLabelFor(previewNode.zone)}` : ""}
              </span>
            </div>
            {onSetStart && (
              <button
                type="button"
                className="libverse-node-preview-start"
                /* The strip passes pointers through, so this is the only part
                   that receives them; without stopping propagation the viewport
                   would clear the preview and unmount it before the click. */
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => {
                  onSetStart(previewNode);
                  setPreviewId(null);
                }}
              >
                Start from here
              </button>
            )}
          </div>
        )}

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
