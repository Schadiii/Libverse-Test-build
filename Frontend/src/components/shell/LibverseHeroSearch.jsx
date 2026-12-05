import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

export default function LibverseHeroSearch({
  value,
  onChange,
  onSubmit,
  onFocus,
}) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  if (!open) {
    return (
      <button
        type="button"
        className="libverse-hero-search-toggle"
        aria-label="Search the library"
        aria-expanded={false}
        onClick={() => setOpen(true)}
      >
        <Search size={20} aria-hidden="true" />
      </button>
    );
  }

  return (
    <form
      className="libverse-hero-search"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(event);
      }}
    >
      <Search size={18} aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        className="libverse-hero-search-input"
        placeholder="Search the library…"
        value={value}
        onChange={onChange}
        onFocus={onFocus}
        aria-label="Search the library"
        aria-expanded
      />
      <button
        type="button"
        className="libverse-hero-search-close"
        aria-label="Close search"
        onClick={() => setOpen(false)}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </form>
  );
}
