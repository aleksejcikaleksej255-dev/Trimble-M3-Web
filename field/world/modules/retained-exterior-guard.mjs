// Compatible retained-exterior guard ported read-only from Astra's
// codex/career-native-18-21 @ f6cd02a5ae153384c67f15c7c1ad8236afad8cb0
// (Geodesy-Lab/career_preparation_11_30/native1821/unified-b.mjs).
//
// Purpose: Before mounting any future F09-F12 local survey overlay on the
// retained #17 (U04) five-storey exterior, verify that the host scene keeps
// exactly `tower.floor-05` active and that the overlay never replaces any
// `tower.*` exterior group (preventing an unintended 5 -> 10 floor jump).
//
// NOTE: This guard does NOT unlock missions 18-21, enable routes, perform
// measurements, authorize crew releases, or alter grades/world coordinates.

export const RETAINED_EXTERIOR_MISSIONS = Object.freeze(["F09", "F10", "F11", "F12"]);

export function retainedExterior(plan, activeGroups) {
  if (!plan || typeof plan !== "object") {
    throw new TypeError("Missing overlay plan");
  }
  if (!Array.isArray(activeGroups)) {
    throw new TypeError("activeGroups must be an array");
  }
  const floors = activeGroups.filter((id) => typeof id === "string" && id.startsWith("tower.floor-"));
  if (floors.length !== 1 || floors[0] !== "tower.floor-05") {
    throw new Error("Missing verified #17 exterior");
  }
  const replaceGroups = Array.isArray(plan.replaceGroups) ? plan.replaceGroups : [];
  const staticRows = Array.isArray(plan.staticRows) ? plan.staticRows : [];
  if (
    !RETAINED_EXTERIOR_MISSIONS.includes(plan.missionId) ||
    replaceGroups.some((id) => typeof id === "string" && id.startsWith("tower.")) ||
    staticRows.some((row) => row && typeof row.id === "string" && row.id.startsWith("tower."))
  ) {
    throw new Error("Unsupported survey overlay");
  }
  return { ...plan, floorCount: 5 };
}
