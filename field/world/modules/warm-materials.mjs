// Visual-only lookdev; exact material names and asset families. No scene geometry/target changes.
// Scalars are linear reflectance, not sRGB. Preserve textured atlas and IBL glass priority.
const TOWER_PALETTE = {
  'Glass glacier': [[0.030, 0.054, 0.074, 1], 0.08, 0.08],
  'Glass silver-blue': [[0.032, 0.056, 0.076, 1], 0.08, 0.085],
  'Glass shadow': [[0.026, 0.048, 0.068, 1], 0.08, 0.095],
  'Glass pale reflection': [[0.034, 0.059, 0.079, 1], 0.08, 0.075],
  'B growth cast concrete': [[0.45, 0.42, 0.37, 1], 0.02, 0.86],
  'B growth core concrete': [[0.37, 0.35, 0.31, 1], 0.02, 0.89],
  'Base stone': [[0.46, 0.44, 0.40, 1], 0.02, 0.83],
  'Structure interior': [[0.32, 0.31, 0.29, 1], 0.02, 0.87],
  'Quiet aluminium': [[0.34, 0.38, 0.43, 1], 0.72, 0.32],
  'Deep metallic mullion': [[0.14, 0.17, 0.20, 1], 0.64, 0.36],
  'B growth structural steel': [[0.28, 0.31, 0.35, 1], 0.65, 0.36],
  'B growth safety rail': [[0.68, 0.48, 0.09, 1], 0.16, 0.50],
};
const AMBER_PALETTE = {
  AMBER_ivory: [[0.58, 0.54, 0.49, 1], 0.02, 0.62],
  AMBER_concrete: [[0.45, 0.42, 0.37, 1], 0.01, 0.85],
  AMBER_column: [[0.48, 0.45, 0.40, 1], 0.02, 0.74],
  AMBER_paving: [[0.42, 0.39, 0.35, 1], 0.0, 0.82],
  AMBER_copper: [[0.62, 0.37, 0.21, 1], 0.68, 0.34],
  AMBER_bronze: [[0.40, 0.29, 0.19, 1], 0.58, 0.40],
};
const FAR_ATLAS_TINT = {
  'B04_far.glb': [0.97, 0.92, 0.85, 1],
  'M01_far.glb': [0.96, 0.95, 0.92, 1],
  'O05_far.glb': [0.91, 0.96, 1.00, 1],
  'P09_far.glb': [0.98, 0.96, 0.91, 1],
};
const EARLY_TERRAINS = new Set([
  'tools/career-51-stage-preview/assets/terrain-bare-complete.glb',
  'tools/career-51-stage-preview/ranges/01-10-assets/terrain-bare-pre-cutout.glb',
  'range11-20.terrain-pre-retained-and-podium-open',
]);
const EARLY_SITE_KITS = new Set([
  'tools/career-51-stage-preview/ranges/01-10-assets/s00-survey-pads.glb',
  'tools/career-51-stage-preview/ranges/01-10-assets/s01-network-reviewed.glb',
  'tools/career-51-stage-preview/ranges/01-10-assets/s02-access-road.glb',
  'tools/career-51-stage-preview/ranges/01-10-assets/s02-gate-before.glb',
  'tools/career-51-stage-preview/ranges/01-10-assets/s03-gallery-common.glb',
  'tools/career-51-stage-preview/ranges/01-10-assets/s03-gate-open.glb',
  'tools/career-51-stage-preview/ranges/01-10-assets/s04-gallery-detour.glb',
  'tools/career-51-stage-preview/ranges/01-10-assets/s05-fence-relocated.glb',
  'range11-20.pit-retaining-and-two-run-access',
  'range11-20.stockyard-l-and-clear-passage',
  'range11-20.checked-ramp-after-review',
  'range11-20.observed-original-ramp',
  'range11-20.as-built-piles-p01-hold-p02-logged',
  'range11-20.column-axes-shields',
  'range11-20.f03-same-public-area-post-visual',
  'range11-20.lower-control-strut-reference',
  'range11-20.pile-centres-offsets-and-installation',
  'range11-20.rbl-physical-mark-candidate',
  'range11-20.separately-approved-grading-epoch',
  'range11-20.sump-visual-foundation-edge',
  'range11-20.uncontrolled-bottom-before-regrading',
  'range11-20.verified-upper-anchors',
]);

const BARK_PALETTE = {
  birch_cambium: [[0.48, 0.45, 0.40, 1], 0, 0.90],
  spruce_cambium: [[0.16, 0.11, 0.08, 1], 0, 0.94],
  linden_cambium: [[0.20, 0.17, 0.14, 1], 0, 0.93],
  poplar_cambium: [[0.23, 0.21, 0.18, 1], 0, 0.92],
  hedge_cambium: [[0.15, 0.12, 0.09, 1], 0, 0.94],
  MP_Bark: [[0.19, 0.15, 0.11, 1], 0, 0.93],
};
const ROAD_KEYS = new Set([
  'tools/career-city-road-reference/straight-mobile.glb',
  'tools/career-city-road-reference/crossing-mobile.glb',
  'tools/career-city-road-reference/repair-mobile.glb',
  'tools/career-city-road-reference/crossing-east-edge-mobile.glb',
  'tools/career-city-road-reference/straight-east-edge-mobile.glb',
]);

const FLEET_PALETTE = {
  // Gloss construction yellow/ochre/red/blue/green enamels & cabs (strictly linear [0, 1])
  ochre: [[0.80, 0.45, 0.05, 1], 0.14, 0.28],
  VEH_safety_ochre: [[0.82, 0.47, 0.06, 1], 0.14, 0.28],
  'Safety yellow': [[0.84, 0.60, 0.06, 1], 0.12, 0.30],
  VEH_edge_amber: [[0.88, 0.42, 0.04, 1], 0.12, 0.32],
  'Body ridge': [[0.76, 0.18, 0.04, 1], 0.28, 0.28],
  oxide: [[0.58, 0.16, 0.08, 1], 0.22, 0.40],
  VEH_marker_red: [[0.78, 0.06, 0.03, 1], 0.08, 0.24],
  cream: [[0.76, 0.70, 0.56, 1], 0.06, 0.34],
  VEH_cab_ivory: [[0.84, 0.83, 0.77, 1], 0.08, 0.28],
  Pearl: [[0.76, 0.77, 0.74, 1], 0.12, 0.26],
  VEH_truck_bed_green: [[0.12, 0.31, 0.26, 1], 0.20, 0.40],
  Garnet: [[0.46, 0.04, 0.03, 1], 0.44, 0.24],
  Ocean: [[0.04, 0.16, 0.28, 1], 0.42, 0.24],
  'Cab blue': [[0.04, 0.20, 0.40, 1], 0.38, 0.26],
  // Chrome rods, alloy rims, weathered bucket/blade steel & chassis
  'Steel chrome': [[0.78, 0.80, 0.84, 1], 0.94, 0.14],
  'Steel rim': [[0.56, 0.54, 0.48, 1], 0.78, 0.30],
  Alloy: [[0.58, 0.62, 0.66, 1], 0.84, 0.24],
  silver: [[0.62, 0.66, 0.68, 1], 0.82, 0.26],
  Zinc: [[0.46, 0.45, 0.42, 1], 0.72, 0.36],
  steel: [[0.26, 0.28, 0.29, 1], 0.66, 0.48],
  VEH_steel: [[0.21, 0.22, 0.23, 1], 0.60, 0.56],
  'Steel weathered': [[0.24, 0.17, 0.12, 1], 0.68, 0.48],
  'Bucket wear': [[0.28, 0.21, 0.14, 1], 0.64, 0.50],
  'Step plate': [[0.32, 0.29, 0.25, 1], 0.68, 0.44],
  Rotor: [[0.26, 0.24, 0.22, 1], 0.76, 0.36],
  Trim: [[0.52, 0.56, 0.54, 1], 0.50, 0.38],
  // Vulcanized rubber tires, tracks, hoses, seals & dark frames
  rubber: [[0.032, 0.034, 0.036, 1], 0.02, 0.86],
  VEH_rubber: [[0.032, 0.034, 0.036, 1], 0.02, 0.86],
  Tyre: [[0.030, 0.028, 0.026, 1], 0.02, 0.88],
  Sidewall: [[0.042, 0.040, 0.038, 1], 0.02, 0.82],
  'Tread rubber': [[0.034, 0.031, 0.028, 1], 0.02, 0.90],
  Seal: [[0.024, 0.026, 0.030, 1], 0.02, 0.76],
  Cable: [[0.028, 0.030, 0.032, 1], 0.04, 0.72],
  frame: [[0.070, 0.078, 0.084, 1], 0.36, 0.56],
  'Frame graphite': [[0.062, 0.068, 0.072, 1], 0.46, 0.46],
  VEH_charcoal: [[0.072, 0.078, 0.084, 1], 0.32, 0.58],
  // Automotive glazing
  glass: [[0.035, 0.082, 0.125, 1], 0.48, 0.14],
  Optical: [[0.038, 0.078, 0.115, 1], 0.42, 0.16],
  VEH_opaque_window: [[0.055, 0.115, 0.165, 1], 0.42, 0.18],
  // Headlights, amber beacons & tail markers
  Lens: [[0.92, 0.94, 0.90, 1], 0.05, 0.12],
  VEH_lamp: [[0.96, 0.92, 0.78, 1], 0.04, 0.16],
  lamp: [[0.96, 0.92, 0.76, 1], 0.04, 0.16],
  light: [[0.96, 0.72, 0.24, 1], 0.04, 0.18],
  Signal: [[0.98, 0.56, 0.06, 1], 0.02, 0.18],
  'Signal amber': [[0.98, 0.42, 0.03, 1], 0.02, 0.16],
  Marker: [[0.96, 0.32, 0.02, 1], 0.02, 0.18],
  Stop: [[0.78, 0.03, 0.02, 1], 0.02, 0.18],
  tail: [[0.76, 0.04, 0.02, 1], 0.02, 0.18],
  // Dump/truck cargo
  VEH_aggregate: [[0.38, 0.33, 0.25, 1], 0.0, 0.94],
  Field_wet: [[0.14, 0.085, 0.048, 1], 0.0, 0.80],
};

function baseAmberKey(name) {
  return name.replace(/\.\d+$/, '');
}

export function warmMaterialOverrides(asset, materials, glassOverrides = null) {
  const out = { ...glassOverrides };
  const key = asset.key || '';
  for (const mat of materials || []) {
    if (!mat.name || Object.hasOwn(out, mat.name) || (mat.alphaMode && mat.alphaMode !== 'OPAQUE')) continue;
    const hasTex = Boolean(mat.pbrMetallicRoughness?.baseColorTexture);
    let values;
    if (Object.hasOwn(BARK_PALETTE, mat.name)) {
      values = BARK_PALETTE[mat.name];
    } else if (key.startsWith('tools/career-needle-b-wide-staggered-glazing/chunks/') || key.startsWith('tools/career-needle-b-wide-crown-strict/chunks/')) {
      if (!hasTex && Object.hasOwn(TOWER_PALETTE, mat.name)) {
        const base = out[mat.name];
        const v = TOWER_PALETTE[mat.name];
        out[mat.name] = base
          ? { ...base, baseColorLinear: [...v[0]], metallic: v[1], roughness: v[2] }
          : { baseColorLinear: [...v[0]], metallic: v[1], roughness: v[2] };
        continue;
      }
    } else if (key.startsWith('tools/career-amber-blocks/')) {
      const ak = baseAmberKey(mat.name);
      if (!hasTex && Object.hasOwn(AMBER_PALETTE, ak)) values = AMBER_PALETTE[ak];
    } else if (EARLY_TERRAINS.has(key)) {
      if (mat.name === 'TER_GroundBlend' && hasTex) values = [[0.86, 0.82, 0.75, 1], 0, 0.96];
      else if (mat.name === 'TER_SoilOchre' && !hasTex) values = [[0.30, 0.21, 0.14, 1], 0, 0.96];
    } else if (key === 'career_unified_17_v2/assets/landscape-masterplan-final.glb') {
      if (mat.name === 'MP_Asphalt' && hasTex) values = [[0.90, 0.91, 0.94, 1], 0, 0.88];
      else if (mat.name === 'MP_GraniteCurb' && hasTex) values = [[0.96, 0.94, 0.90, 1], 0, 0.78];
      else if (mat.name === 'MP_Paver' && hasTex) values = [[0.98, 0.95, 0.90, 1], 0, 0.80];
      else if (mat.name === 'MP_Lawn' && hasTex) values = [[0.93, 1.0, 0.86, 1], 0, 0.95];
    } else if (key === 'career_unified_17_v2/assets/outer-city-ground-skirt.glb' && mat.name === 'Outer_UrbanTurf' && hasTex) {
      values = [[0.93, 1.0, 0.86, 1], 0, 0.96];
    } else if (EARLY_SITE_KITS.has(key)) {
      if (mat.name === 'concrete' && hasTex) values = [[0.96, 0.93, 0.88, 1], 0, 0.86];
      else if (mat.name === 'asphalt' && hasTex) values = [[0.89, 0.90, 0.93, 1], 0, 0.88];
      else if (mat.name === 'earth' && hasTex) values = [[0.92, 0.87, 0.80, 1], 0, 0.94];
      else if (mat.name === 'gravel' && hasTex) values = [[0.95, 0.93, 0.89, 1], 0, 0.94];
      else if (mat.name === 'steel' && hasTex) values = [[0.92, 0.94, 0.97, 1], 0.56, 0.44];
      else if (mat.name === 'galv' && hasTex) values = [[0.95, 0.96, 0.98, 1], 0.44, 0.48];
    } else if (ROAD_KEYS.has(key) && mat.name === 'city-asphalt-pavers-drainage' && hasTex) {
      values = [[0.92, 0.93, 0.95, 1], 0, 0.89];
    } else if (key.startsWith('tools/career-city-architecture-reference/models/')) {
      const file = key.split('/').pop();
      if (mat.name === 'Horizon elevation atlas' && hasTex && Object.hasOwn(FAR_ATLAS_TINT, file)) {
        values = [FAR_ATLAS_TINT[file], 0, 0.88];
      } else if (mat.name.startsWith('GeoLab city exterior') && hasTex) {
        values = [[0.98, 0.96, 0.93, 1], 0.08, 0.82];
      }
    } else if (key.startsWith('tools/career-second-dot-visual-reference/01/models/') && !hasTex) {
      if (mat.name === 'GL / минеральный фасад') values = [[0.62, 0.58, 0.53, 1], 0, 0.82];
      else if (mat.name === 'GL / плотное стекло') values = [[0.14, 0.20, 0.27, 1], 0.28, 0.20];
      else if (mat.name === 'GL / металл') values = [[0.34, 0.37, 0.41, 1], 0.45, 0.42];
    } else if (key.startsWith('tools/career-prop-kit/generated/') && !hasTex) {
      if (mat.name === 'PROP_ConcreteWarm') values = [[0.56, 0.53, 0.48, 1], 0, 0.88];
      else if (mat.name === 'PROP_Galvanized') values = [[0.62, 0.65, 0.68, 1], 0.70, 0.42];
    } else if (key.startsWith('tools/career-rough-ground-props/') && mat.name === 'RG / precast concrete' && !hasTex) {
      values = [[0.54, 0.52, 0.48, 1], 0, 0.85];
    } else if ((key.startsWith('/fleet/') || key.includes('/vehicles/') || key.includes('career-visible-vehicles')) && !hasTex && Object.hasOwn(FLEET_PALETTE, mat.name)) {
      values = FLEET_PALETTE[mat.name];
    }
    if (values) out[mat.name] = { baseColorLinear: [...values[0]], metallic: values[1], roughness: values[2] };
  }
  return Object.keys(out).length ? out : null;
}
