import { useEffect } from "react";
import { AlertTriangle, DoorOpen, Flame, Info, X } from "lucide-react";
import LibverseDialog from "./LibverseDialog.jsx";

const KIND_ICON = {
  equipment: Flame,
  exit: DoorOpen,
  amenity: Info,
};

export default function LibverseInteractablePanel({ item, onClose }) {
  useEffect(() => {
    if (!item) return undefined;
    const handleKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [item, onClose]);

  if (!item) return null;

  const content = item.content || {};
  const steps = Array.isArray(content.steps) ? content.steps : [];
  const Icon = KIND_ICON[item.kind] || Info;
  const title = content.title || item.label || "Information";

  return (
    <div
      className="libverse-poi-overlay"
      role="presentation"
      onClick={onClose}
    >
      <LibverseDialog
        as="section"
        className="libverse-poi-panel"
        label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="libverse-poi-header">
          <span
            className={`libverse-poi-badge libverse-poi-badge-${
              item.kind || "info"
            }`}
          >
            <Icon size={20} />
          </span>

          <div className="libverse-poi-heading">
            <h2>{title}</h2>
            {content.subtitle && <p>{content.subtitle}</p>}
          </div>

          <button
            className="libverse-poi-close"
            onClick={onClose}
            aria-label="Close information"
          >
            <X size={18} />
          </button>
        </div>

        {steps.length > 0 && (
          <ol className="libverse-poi-steps">
            {steps.map((step, index) => (
              <li key={`${index}-${step}`}>{step}</li>
            ))}
          </ol>
        )}

        {content.note && (
          <p className="libverse-poi-note">
            <AlertTriangle size={15} />
            <span>{content.note}</span>
          </p>
        )}
      </LibverseDialog>
    </div>
  );
}
