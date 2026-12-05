import { Map, ChevronDown, Settings, Compass } from "lucide-react";

export default function LibverseHeader({
  floorName,
  onOpenFloor,
  onToggleSettings,
  onToggleKiosk,
  kioskMode,
  floorOpen = false,
  settingsOpen = false,
}) {
  return (
    <header className="libverse-topbar">
      <div className="libverse-brand">
        <div className="libverse-brand-mark">L</div>
        <div>
          <strong>LIBVERSE</strong>
          <small>360 DIRECTORY</small>
        </div>
      </div>

      <button
        className="libverse-floor-button"
        onClick={onOpenFloor}
        aria-label={`Floor: ${floorName}`}
        aria-expanded={floorOpen}
      >
        <Map size={18} />
        <span className="libverse-floor-label">{floorName}</span>
        <ChevronDown className="libverse-floor-chevron" size={18} />
      </button>

      <button
        className="libverse-icon-button"
        onClick={onToggleSettings}
        aria-label="Settings"
        aria-expanded={settingsOpen}
      >
        <Settings size={19} />
      </button>

      <button
        className="libverse-kiosk-toggle"
        onClick={onToggleKiosk}
        aria-expanded={kioskMode}
        aria-controls="libverse-app"
      >
        <Compass size={18} />
        {kioskMode ? "Exit kiosk mode" : "Kiosk mode"}
      </button>
    </header>
  );
}
