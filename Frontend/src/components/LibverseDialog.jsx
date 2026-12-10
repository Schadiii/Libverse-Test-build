import { useEffect, useRef } from "react";

// Shared dialog contract, extracted from LibverseInteractablePanel.
// role=dialog + aria-modal + accessible name, focus-on-open,
// Escape handled once by the overlay registry, and focus-return on close.
// One registry (useLibverseOverlay) still enforces one panel at a time.
export default function LibverseDialog({
  label,
  className,
  as: Tag = "div",
  autoFocus = true,
  returnFocus = true,
  // True for scrimmed modals (POI, fullscreen map). A floating panel that leaves
  // the page usable behind it - the destination preview card - is not modal and
  // must not tell assistive tech to treat everything else as inert.
  modal = true,
  children,
  ...rest
}) {
  const dialogRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    // Remember what had focus before the panel opened (the trigger).
    triggerRef.current = document.activeElement;

    const node = dialogRef.current;
    if (autoFocus) {
      const firstFocusable = node?.querySelector(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      // Focus the first control, else the dialog itself.
      (firstFocusable || node)?.focus();
    }

    return () => {
      const trigger = triggerRef.current;
      // Return focus to the trigger if it is still in the document.
      if (returnFocus && trigger && trigger.isConnected && typeof trigger.focus === "function") {
        trigger.focus();
      }
    };
  }, [autoFocus, returnFocus]);

  return (
    <Tag
      ref={dialogRef}
      className={className}
      role="dialog"
      aria-modal={modal ? "true" : undefined}
      aria-label={label}
      tabIndex={-1}
      {...rest}
    >
      {children}
    </Tag>
  );
}
