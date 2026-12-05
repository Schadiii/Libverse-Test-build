// Human-readable labels for node data.
// Exported titles look like "ELIBOUTSIDE Node 7" until real names exist (see D-1),
// so any raw machine string is replaced by a floor-worthy label before it reaches the UI.

export const ZONE_LABELS = {
  mainpathway: "Main path",
  mainpathway_bot: "Lower path",
  main_hall: "Main hall",
};

const CATEGORY_LABELS = {
  standard: "Destination",
  door: "Entrance / Door",
  stair: "Stairs",
  pwd: "Accessible / PWD",
};

const MACHINE_TITLE = /\bnode\s*\d+\s*$/i;

export function categoryLabelFor(node) {
  return (
    node.category ||
    node.typeLabel ||
    CATEGORY_LABELS[node.type] ||
    "Destination"
  );
}

export function zoneLabelFor(zone) {
  return ZONE_LABELS[zone] || "";
}

export function humanNodeName(node) {
  const categoryLabel = categoryLabelFor(node);

  const rawTitle = (node.title || "")
    .replace(/\s*\((standard|door|stair|pwd)\)\s*$/i, "")
    .trim();

  const trailingNumber = (
    rawTitle.match(/(\d+)\s*$/) || (node.id || "").match(/(\d+)\s*$/)
  )?.[1];

  const fallbackName = trailingNumber
    ? `${categoryLabel} ${Number(trailingNumber)}`
    : categoryLabel;

  const isMachineName =
    !rawTitle ||
    MACHINE_TITLE.test(rawTitle) ||
    rawTitle.toLowerCase() === String(node.id || "").toLowerCase();

  return node.name || node.label || (isMachineName ? fallbackName : rawTitle);
}
