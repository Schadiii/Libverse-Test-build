import React, { useMemo, useState } from "react";
import { Accessibility, Building2, DoorOpen, X } from "lucide-react";
import LibverseDialog from "./LibverseDialog.jsx";

const StairsIcon = ({ size = 24, ...props }) => (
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

const CATEGORIES = [
  { id: "all", label: "All", icon: Building2 },
  { id: "standard", label: "Destinations", icon: Building2 },
  { id: "door", label: "Entrances", icon: DoorOpen },
  { id: "stair", label: "Stairs", icon: StairsIcon },
  { id: "pwd", label: "Accessible", icon: Accessibility },
];

export default function LibverseDirectory({
  currentFloor,
  nodes,
  results,
  query,
  getFloorLabel,
  onClose,
  onSelect,
  onClearSearch,
}) {
  const [category, setCategory] = useState("all");
  const [visibleCount, setVisibleCount] = useState(50);

  const term = query.trim().toLowerCase();

  // Category counts and rows derive from the CURRENT QUERY (then category),
  // not from the full unfiltered set.
  const queryMatched = useMemo(() => {
    const source = term ? results : nodes;
    return source;
  }, [results, nodes, term]);

  const filtered = useMemo(
    () => queryMatched.filter((node) => category === "all" || node.type === category),
    [queryMatched, category]
  );

  const visible = filtered.slice(0, visibleCount);

  const chooseCategory = (id) => {
    setCategory(id);
    setVisibleCount(50);
  };

  const clearSearch = () => {
    onClearSearch?.();
    setCategory("all");
    setVisibleCount(50);
  };

  return (
    <LibverseDialog
      as="aside"
      className="libverse-directory-panel"
      label="Search"
      autoFocus={false}
    >
      <div className="libverse-sheet-grip" aria-hidden="true" />

      <div className="libverse-panel-header">
        <div>
          <h2>Search</h2>
          <p>Currently on {getFloorLabel(currentFloor)}.</p>
        </div>
        <button
          className="libverse-panel-close"
          onClick={onClose}
          aria-label="Close search"
        >
          <X size={18} />
        </button>
      </div>

      <div className="libverse-category-grid">
        {CATEGORIES.map(({ id, label, icon: Icon }) => {
          const count =
            id === "all"
              ? queryMatched.length
              : queryMatched.filter((node) => node.type === id).length;

          return (
            <button
              key={id}
              className={`libverse-category ${
                category === id ? "active" : ""
              }`}
              onClick={() => chooseCategory(id)}
            >
              <span className="libverse-directory-category-icon">
                <Icon size={17} />
              </span>
              <strong>{label}</strong>
              <span>{count} locations</span>
            </button>
          );
        })}
      </div>

      <div className="libverse-destination-list">
        {visible.map((node) => (
          <button
            key={`${node.floor}:${node.id}`}
            className="libverse-destination"
            onClick={() => onSelect(node)}
          >
            <div className="libverse-destination-top">
              <span className="libverse-destination-icon">
                {node.type === "stair" ? (
                  <StairsIcon size={18} />
                ) : node.type === "pwd" ? (
                  <Accessibility size={18} />
                ) : node.type === "door" ? (
                  <DoorOpen size={18} />
                ) : (
                  <Building2 size={18} />
                )}
              </span>
              <span>
                <strong>{node.displayName}</strong>
                <small>{node.categoryLabel || node.type}</small>
              </span>
            </div>

            <div className="libverse-destination-meta">
              <span>{getFloorLabel(node.floor)}</span>
              {node.zoneLabel && (
                <>
                  <span>·</span>
                  <span>{node.zoneLabel}</span>
                </>
              )}
            </div>
          </button>
        ))}

        {visibleCount < filtered.length && (
          <button
            className="libverse-secondary"
            onClick={() => setVisibleCount((count) => count + 50)}
          >
            Show more ({filtered.length - visibleCount} remaining)
          </button>
        )}

        {!filtered.length && (
          <div className="libverse-directory-empty">
            <p style={{ color: "var(--lv-muted)", fontSize: 12 }}>
              {term
                ? `No destinations match "${query.trim()}"${category !== "all" ? ` in this category` : ""}.`
                : "No destinations match this search."}
            </p>
            <button className="libverse-secondary" onClick={clearSearch}>
              {term ? "Clear search" : "Clear filters"}
            </button>
          </div>
        )}
      </div>
    </LibverseDialog>
  );
}