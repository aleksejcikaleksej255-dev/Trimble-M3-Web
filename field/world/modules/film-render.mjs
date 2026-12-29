// Pivot per connected island, including the panels packed into the crown mesh.
export function pivots(pos, idx) {
  const n = pos.length / 3;
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const out = new Float32Array(pos.length);
  function root(i) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  }
  for (let i = 0; i < idx.length; i += 3) {
    const a = root(idx[i]);
    parent[root(idx[i + 1])] = a;
    parent[root(idx[i + 2])] = a;
  }

  // Merge duplicated hard-normal faces only within a verified rectangular component.
  // Adjacent wall panels can share a corner, so never weld the entire facade.
  const cx = new Float32Array(9), cy = new Float32Array(9), cz = new Float32Array(9);
  for (let i = 0; i + 35 < idx.length; i += 36) {
    let uniq = 0;
    for (let j = i; j < i + 36 && uniq <= 8; j++) {
      const v = 3 * idx[j];
      const x = pos[v], y = pos[v + 1], z = pos[v + 2];
      let found = false;
      for (let k = 0; k < uniq; k++) {
        if (cx[k] === x && cy[k] === y && cz[k] === z) { found = true; break; }
      }
      if (!found) {
        cx[uniq] = x; cy[uniq] = y; cz[uniq] = z;
        uniq++;
      }
    }
    if (uniq !== 8) continue;
    const a = root(idx[i]);
    for (let j = i + 1; j < i + 36; j++) parent[root(idx[j])] = a;
  }
  const count = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const j = root(i);
    parent[i] = j;
    count[j]++;
    for (let k = 0; k < 3; k++) out[j * 3 + k] += pos[i * 3 + k];
  }
  for (let i = 0; i < n; i++) if (count[i]) for (let k = 0; k < 3; k++) out[3 * i + k] /= count[i];
  for (let i = 0; i < n; i++) if (i !== parent[i]) out.copyWithin(i * 3, parent[i] * 3, parent[i] * 3 + 3);
  return out;
}

// Structural intro disassembly layer classifier for review-shell/motion.glsl (v3 reverse construction).
export function motionKind(id, mat) {
  if (id === 'forest-horizon' && mat === 'Perimeter turf') return 5;
  if (/^pre6-/.test(id) && /Field_clay|SculptedBerm|ControlSoil|PadRimDark/.test(mat)) return 1;
  if (id === 'landscape.masterplan.final') {
    if (/MP_Bark|Foliage|^Leaf|Hedge|plant|tree|crown/i.test(mat) || (mat.startsWith('Street ') && /leaf|planting/.test(mat))) return 13;
    if (mat === 'Porch granite') return 17;
    if (/^(Atrium|Lobby glass|Bronze reveals|Metal trim|Lights|MP_ArchSteel)$/.test(mat)) return 16;
    if (mat === 'MP_Lawn') return 7;
    if (mat === 'MP_Paver') return 8;
    if (mat.startsWith('Street ')) return /glass/.test(mat) ? 11 : /walk/.test(mat) ? 12 : /asphalt/.test(mat) ? 14 : 15;
    if (/glass|atrium/i.test(mat)) return 16;
    return 14;
  }
  if (/cin-|vis-|truck|delivery|dozer/.test(id)) {
    if (/tyre|tire|rubber|track|sidewall/i.test(mat)) return 9;
    if (/window|glass|windshield|glazing/i.test(mat)) return 2;
    if (/body|steel|metal|paint|hood|panel|cab|loader|yellow|orange|alloy|bucket|zinc|liner|pearl|enamel/i.test(mat)) return 10;
  }
  if (/^(terrain\.bare|s05-terrain|s05-pre-R1)/.test(id)) return 1;
  if (/^amber[.-]/.test(id)) {
    if (/glass|reflect|glaz/i.test(mat)) return 2;
    if (/copper|bronze|roof|steel|louver/i.test(mat)) return 4;
    return 3;
  }
  if (/^tower\./.test(id)) {
    if (/glass|reflect|glaz/i.test(mat)) return 2;
    if (/paving/i.test(mat)) return 8;
    return /concrete|stone|cast|ivory|column|structure/i.test(mat) ? 3 : 4;
  }
  if (/^(s0|visual-)/.test(id) && mat === 'green') return 5;
  if (/^(s0|visual-)/.test(id) && /^(gravel|mud|asphalt)$/.test(mat)) return 6;
  if (/concrete|precast|cement|^fresh$/i.test(mat)) return 3;
  return 0;
}

// Comprehensive PBR surface material classifier for textures & normal relief (1..16).
// Real survey instruments (intro.m3.k1 / dl-site / Trimble *) remain 0 (original authored PBR).
export function finish(id, mat) {
  if (!mat) return 0;
  if (/^(arrival\.|ext-inst-|intro\.m3|m3-site|dl-site|focus-site|nikon-site)/.test(id) || /^(Trimble |SOUTH|FOCUS|Nikon)/i.test(mat)) return 0;

  const isVeh = /^(\/fleet\/|cin-|site-moving-|city-moving-|vis-|truck|delivery|dozer|s06-staged-dozer)/.test(id);

  // 17: Vehicle headlights, amber warning beacons & tail markers (match before paint/metal!)
  if (isVeh && (/^(VEH_lamp|Signal amber|Signal|Lens|Marker|Stop|tail|lamp|light)$/i.test(mat))) return 17;

  // 13: Foliage, tree crowns, hedges & street planting
  if (/_leaf_spray$/i.test(mat) || /^Foliage|^Leaf|Hedge/.test(mat) || (mat.startsWith('Street ') && /leaf|planting/.test(mat))) return 13;

  // 20: True birch bark ONLY (weathered off-white with dark lenticels)
  if (/^birch_cambium$/i.test(mat)) return 20;

  // 16: Non-birch bark, trunks, timber, wood pallets, plywood formwork & batterboards
  if (/_cambium$/i.test(mat) || /^(barkwood|tinted-wood|ply|Oak|MP_LarchWood|MP_Bark)$/i.test(mat) || /plywood|PROP_Wood|rough wood/i.test(mat)) return 16;

  // 7: Bright daylight lawns, parks & outer urban turf
  if (mat === 'MP_Lawn' || mat === 'Outer_UrbanTurf' || mat === 'Perimeter turf') return 7;

  // 8 / 12: Granite plaza pavers & urban sidewalks
  if (mat === 'MP_Paver' || /^AMBER_paving/.test(mat)) return 8;
  if (mat.startsWith('Street ') && /walk/.test(mat)) return 12;

  // 21/22/23: Dedicated Amber A/B/C architectural finishes (copper cassettes, recessed office windows, EPDM roof)
  if (/^AMBER_(copper|bronze)/i.test(mat)) return 21;
  if (/^AMBER_(smokeglass|amberglass)/i.test(mat) || mat === 'Roof skylight glass') return 22;
  if (/^AMBER_roof/i.test(mat)) return 23;

  // 11 / 2: Architectural & vehicle glazing
  if (mat.startsWith('Street ') && /glass/.test(mat)) return 11;
  if (/glass|reflect|glaz|atrium|windshield|opaque_window|Optical|плотное стекло/i.test(mat) || (/window/i.test(mat) && isVeh)) return 2;

  // 19: Dedicated puddle mesh (e.g. kit-e02-playable OffsetPuddle) -> dark muddy reflective rainwater
  if (/OffsetPuddle/i.test(mat)) return 19;

  // 14: Asphalt roads, crossings & access lanes (preserves bright crosswalk paint)
  if (mat === 'city-asphalt-pavers-drainage' || mat === 'MP_Asphalt' || mat === 'MP_Crosswalk' || mat === 'asphalt' || mat === 'LaneSurface' || (mat.startsWith('Street ') && /asphalt/.test(mat))) return 14;

  // 15: Surrounding city buildings (near & far facades, roofs, plinths & street buildings)
  if (mat === 'Horizon elevation atlas' || mat.startsWith('GeoLab city exterior') || mat === 'GL / минеральный фасад' || mat.startsWith('Street ')) return 15;

  // 1: Construction terrain, earthworks, spoil piles, berms, raised ruts & wet excavator soil (shader untouched!)
  if (/^(terrain\.bare|s05-terrain|s05-pre-R1)/.test(id)) return 1;
  // Same approved terrain atlas/UVs, only the retained pit-cut asset has a new instance ID.
  if (/^visual-terrain-pre-retained-and-podium-open(?:\.|$)/.test(id) && /^(TER_GroundBlend|TER_CityPass_Graded|TER_SoilOchre)$/.test(mat)) return 1;
  if (/^pre6-/.test(id) && /Field_clay|SculptedBerm|ControlSoil|PadRimDark/.test(mat)) return 1;
  if (/^(dark-earth|earth)$/i.test(mat)) return 1;
  if (/^RG \/ (loose sandy fill|disturbed dry loam|compacted damp clay|mineral clod)/.test(mat) || mat === 'Field_wet') return 1;

  // 6: Crushed granite gravel, ballast, muddy tracks & truck aggregate cargo
  if (/^(gravel|gravel-dirt|granite|tracked-mud|mud|VEH_aggregate)$/i.test(mat) || /grav/i.test(id)) return 6;

  // 5: Corrugated construction fencing, cabins, containers & screens
  if ((/^(s0|visual-)/.test(id) && mat === 'green') || /green protective screen|storage-cladding|utility-housing/i.test(mat) || (/enamel & galvanised/i.test(mat) && /cabin/i.test(id))) return 5;

  // 9: Rubber tires, tracks, hoses, seals & dark charcoal chassis frames
  if (/tyre|tire|rubber|track|sidewall|Tread rubber|PROP_RubberPaint|VEH_charcoal|Frame graphite/i.test(mat) || (isVeh && /^(Seal|Cable|frame)$/i.test(mat))) return 9;

  // 10: Painted machinery, vehicles, cranes, safety barriers & enamel equipment
  if (
    /Fleet enamel|VEH_safety_ochre|VEH_edge_amber|VEH_marker_red|VEH_cab_ivory|VEH_truck_bed_green|Yard-04 \| enamel|PROP_Reflector|SafetyBand|StripeYellow/i.test(mat) ||
    (isVeh && (/^(ochre|cream|oxide|Safety yellow|Body ridge|Garnet|Ocean|Cab blue|Pearl)$/i.test(mat) || /body|paint|hood|panel|cab|loader|yellow|orange|bucket|liner|pearl|enamel/i.test(mat))) ||
    (/^(s0|visual-)/.test(id) && /^(orange|yellow|warning|blue|red)$/.test(mat))
  ) return 10;

  // 18: Construction brick / masonry stacks
  if (/brick|masonry/i.test(mat)) return 18;

  // 3: Architectural concrete, ivory stone, plinths, curbs, gallery beams & precast elements
  if (
    /concrete|precast|cement|^fresh$|Base stone|Structure interior|AMBER_ivory|AMBER_column|MP_GraniteCurb|cut concrete|pipe inner|PROP_ConcreteWarm|cast-concrete|BeamUnderside|BeamUpperFlange|FootingConc/i.test(mat) ||
    (mat === 'Yard-04 | mineral & timber' && /ring|skip|barrier|culv|concrete/i.test(id))
  ) return 3;

  // 16 fallback for wooden yard props (pallets, reels, offcuts)
  if (mat === 'Yard-04 | mineral & timber') return /grav/i.test(id) ? 6 : 16;

  // 4: Architectural & vehicle metals, mullions, steel, chrome, alloys, copper, bronze, rust & rebar
  if (
    /mullion|aluminium|aluminum|steel|metal|galv|copper|bronze|rebar|rust|safety rail|Nickel|Patina|Petrol|PROP_Galvanized|PROP_RebarOxide|VEH_steel|GL \/ металл|dark-steel|alloy|zinc|Bucket wear|Step plate|Rotor|silver|Trim|GallerySteel|SignFrame/i.test(mat) ||
    (/^(tower\.|amber[.-])/.test(id))
  ) return 4;

  return 0;
}

// Single 4x2 PBR atlas on TEXTURE14 (keeps total fragment samplers at 15/16 on WebGL2 ANGLE/D3D11,
// preserving surface.mjs activeGround.dome sky clouds, daylight toe compression & volumetric beams!).
// Row 0: (0,0) clay_loam_basecolor | (1,0) clay_loam_normal_gl | (2,0) crushed_granite | (3,0) aged_asphalt
// Row 1: (0,1) leafy_grass         | (1,1) concrete_wall_004   | (2,1) metal_plate     | (3,1) bark_brown_02
export async function surfaceAtlas(gl) {
  const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
  const tile = maxTex >= 4096 ? 1024 : 512;
  const c = document.createElement('canvas');
  c.width = tile * 4;
  c.height = tile * 2;
  const ctx = c.getContext('2d');

  const tex05 = '/world/tools/career-second-dot-visual-reference/05/textures/';
  const geo = '/world/geo/terrain/';
  const urls = [
    tex05 + 'clay_loam_basecolor.png',       // (0,0)
    tex05 + 'clay_loam_normal_gl.png',       // (1,0)
    tex05 + 'crushed_granite_basecolor.png', // (2,0)
    tex05 + 'aged_asphalt_basecolor.png',    // (3,0)
    geo + 'leafy_grass.jpg',                 // (0,1)
    geo + 'concrete_wall_004.jpg',           // (1,1)
    geo + 'metal_plate.jpg',                 // (2,1)
    geo + 'bark_brown_02.jpg',               // (3,1)
  ];

  await Promise.all(
    urls.map(async (url, i) => {
      const im = new Image();
      if(window.loadFlightImage)await window.loadFlightImage(im,url);else {im.src=url;await im.decode()}
      ctx.drawImage(im, (i % 4) * tile, Math.floor(i / 4) * tile, tile, tile);
    })
  );

  const map = gl.createTexture();
  gl.activeTexture(gl.TEXTURE14);
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const ext = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
  if (ext) {
    gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1));
  }
  gl.activeTexture(gl.TEXTURE0);
  return map;
}
