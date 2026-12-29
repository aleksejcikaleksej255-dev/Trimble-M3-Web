// Survey-safe articulated moving construction fleet for stages 1–10.
// Presentation-only: zero overlap with stations, targets, or survey ray geometry.

const TAU = Math.PI * 2;
const quatY = (a) => [0, Math.sin(a * 0.5), 0, Math.cos(a * 0.5)];
const quatZ = (a) => [0, 0, Math.sin(a * 0.5), Math.cos(a * 0.5)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth01 = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const wrapAngle = (a) => {
  let d = (a + Math.PI) % TAU;
  if (d < 0) d += TAU;
  return d - Math.PI;
};

function buildClosedLoop(points) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    segs.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], len, start: total, yaw: Math.atan2(dy, dx) });
    total += len;
  }
  return { segs, total };
}

function evalLoop(loop, dist) {
  let s = dist % loop.total;
  if (s < 0) s += loop.total;
  const { segs } = loop;
  let i = 0;
  while (i < segs.length - 1 && s > segs[i].start + segs[i].len) i++;
  const seg = segs[i];
  const local = s - seg.start;
  const u = seg.len > 1e-6 ? local / seg.len : 0;
  const x = seg.ax + (seg.bx - seg.ax) * u;
  const y = seg.ay + (seg.by - seg.ay) * u;

  // Smooth corner yaw blend near start/end of each segment for natural steering/articulation.
  const blend = Math.min(3.5, seg.len * 0.35);
  let yaw = seg.yaw;
  let yawRate = 0;
  if (local < blend) {
    const prev = segs[(i - 1 + segs.length) % segs.length];
    const d = wrapAngle(seg.yaw - prev.yaw);
    const w = 0.5 + 0.5 * (local / blend);
    yaw = prev.yaw + d * smooth01(w);
    yawRate = d * (1 - local / blend);
  } else if (seg.len - local < blend) {
    const next = segs[(i + 1) % segs.length];
    const d = wrapAngle(next.yaw - seg.yaw);
    const w = 0.5 * (1 - (seg.len - local) / blend);
    yaw = seg.yaw + d * smooth01(w);
    yawRate = d * (1 - (seg.len - local) / blend);
  }
  return { x, y, yaw, yawRate };
}

function evalShuttle(a, b, tSec, speed, dwellSec, phase = 0) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const runT = len / Math.max(0.2, speed);
  const cycle = 2 * (runT + dwellSec);
  const baseYaw = Math.atan2(dy, dx);
  let tau = (tSec + phase * cycle) % cycle;
  if (tau < 0) tau += cycle;

  let u = 0, dir = 0, dist = 0, phaseName = 'dwellA';
  if (tau < runT) {
    const e = smooth01(tau / runT);
    u = e; dir = 1; dist = e * len; phaseName = 'fwd';
  } else if (tau < runT + dwellSec) {
    u = 1; dir = 0; dist = len; phaseName = 'dwellB';
  } else if (tau < 2 * runT + dwellSec) {
    const e = smooth01((tau - runT - dwellSec) / runT);
    u = 1 - e; dir = -1; dist = len - e * len; phaseName = 'rev';
  } else {
    u = 0; dir = 0; dist = 0; phaseName = 'dwellA';
  }
  const x = a[0] + dx * u;
  const y = a[1] + dy * u;
  // Signed cumulative wheel distance (positive forward, negative reverse).
  return { x, y, yaw: baseYaw, dist, dir, phaseName, u };
}

const VAN_LOOP = buildClosedLoop([[14, -14.2], [66, -14.2], [68, -17.8], [14, -17.8]]);
const SEDAN_LOOP = buildClosedLoop([[-78, -34.5], [106, -34.5], [106, -37.8], [-78, -37.8]]);
const DELIVERY_LOOP = buildClosedLoop([[22, -14.2], [114, -14.2], [116, -18.2], [22, -18.2]]);
const DUMP_LOOP = buildClosedLoop([[36, 64.9], [84, 75.5], [86, 70.8], [38, 60.2]]);
// Outer perimeter haul loop north of the 5-storey tower ([42..86, 40..78]) & west of deep pit ([110..142, 92..130]) on stages 14–20.
const DUMP_LOOP_TOWER = buildClosedLoop([[18, 86], [90, 92], [92, 87], [20, 81]]);
const BOX_LOOP = buildClosedLoop([[134, -6], [134, 56], [138, 56], [138, -6]]);

export const SITE_FLEET_SPECS = [
  { id: 'site-moving-van-south', from: 1, assetKey: '/fleet/03_panel_van.glb', init: [20, -14.2, 0] },
  { id: 'site-moving-sedan-perimeter', from: 1, assetKey: '/fleet/01_sedan.glb', init: [-40, -34.5, 0] },
  { id: 'site-moving-delivery-haul', from: 2, assetKey: '/fleet/delivery.glb', init: [34, -14.2, 0] },
  { id: 'site-moving-dump-north', from: 3, assetKey: '/fleet/payload.glb', init: [48, 67.5, 0] },
  { id: 'site-moving-roller-nw', from: 4, assetKey: '/fleet/roller.glb', init: [-50, 44.6, 0] },
  { id: 'site-moving-dozer-grade', from: 6, assetKey: '/fleet/dozer.glb', init: [54, 18.8, 0] },
  { id: 'site-moving-excavator-east', from: 6, assetKey: '/fleet/scoop.glb', init: [110, 24, 0], yaw: 2.7 },
  { id: 'site-moving-boxtruck-east', from: 8, assetKey: '/fleet/05_box_truck.glb', init: [134, 14, 0] },
];

export const SITE_FLEET_IDS = new Set(SITE_FLEET_SPECS.map((s) => s.id));

export function attachSiteFleet(manifest, bands) {
  for (const spec of SITE_FLEET_SPECS) {
    if (!manifest.assets.some((a) => a.key === spec.assetKey)) {
      manifest.assets.push({ key: spec.assetKey, file: spec.assetKey });
    }
    bands[spec.from].push({
      id: spec.id,
      assetKey: spec.assetKey,
      position: spec.init.slice(),
      rotation: [0, 0, spec.yaw || 0],
      scale: [1, 1, 1],
      visualOnly: true,
      measurementTarget: false,
      excludeFromSurveyRays: true,
    });
  }
}

// Sun shines from elevation ~52°, azimuth ~322° (NW toward SE), so contact shadows shift (+0.13, -0.17).
const SHADOW_OFF_X = 0.13;
const SHADOW_OFF_Y = -0.17;
const putShadow = (outSh, outSz, slot, x, y, yaw, halfLen, halfWid, strength) => {
  if (!outSh || !outSz || slot >= 8) return;
  const o = slot * 4;
  outSh[o] = x + SHADOW_OFF_X;
  outSh[o + 1] = y + SHADOW_OFF_Y;
  outSh[o + 2] = Math.cos(yaw);
  outSh[o + 3] = Math.sin(yaw);
  outSz[o] = halfLen;
  outSz[o + 1] = halfWid;
  outSz[o + 2] = strength;
  outSz[o + 3] = 0;
};

export function updateSiteFleet(tSec, activeIds, instances, renderer, outSh = null, outSz = null) {
  const t = Number.isFinite(tSec) ? tSec : 0;
  if (outSh) outSh.fill(0);
  if (outSz) outSz.fill(0);
  let slot = 0;

  // 1. Survey Panel Van (stages 1–10)
  if (activeIds.has('site-moving-van-south') && instances.has('site-moving-van-south')) {
    const d = t * 5.2 + 8;
    const p = evalLoop(VAN_LOOP, d);
    const spin = { rotation: quatZ(-d / 0.36) };
    renderer.updateAssetTransform('site-moving-van-south', {
      position: [p.x, p.y, 0],
      rotation: [0, 0, p.yaw],
      scale: [1, 1, 1],
      nodePatches: { front: spin, rear: spin },
    });
    putShadow(outSh, outSz, slot++, p.x, p.y, p.yaw, 2.7, 1.22, 0.64);
  }

  // 2. Perimeter Sedan (stages 1–10)
  if (activeIds.has('site-moving-sedan-perimeter') && instances.has('site-moving-sedan-perimeter')) {
    const d = t * 7.0 + 42;
    const p = evalLoop(SEDAN_LOOP, d);
    const spin = { rotation: quatZ(-d / 0.31) };
    renderer.updateAssetTransform('site-moving-sedan-perimeter', {
      position: [p.x, p.y, 0],
      rotation: [0, 0, p.yaw],
      scale: [1, 1, 1],
      nodePatches: { front: spin, rear: spin },
    });
    putShadow(outSh, outSz, slot++, p.x, p.y, p.yaw, 2.4, 1.12, 0.60);
  }

  // 3. 6-wheel Delivery Truck (stages 2–10)
  if (activeIds.has('site-moving-delivery-haul') && instances.has('site-moving-delivery-haul')) {
    const d = t * 4.4 + 28;
    const p = evalLoop(DELIVERY_LOOP, d);
    const spin = { rotation: quatZ(-d / 0.54) };
    renderer.updateAssetTransform('site-moving-delivery-haul', {
      position: [p.x, p.y, 0],
      rotation: [0, 0, p.yaw],
      scale: [1, 1, 1],
      nodePatches: {
        wheel_left_0: spin, wheel_left_1: spin, wheel_left_2: spin,
        wheel_right_0: spin, wheel_right_1: spin, wheel_right_2: spin,
      },
    });
    putShadow(outSh, outSz, slot++, p.x, p.y, p.yaw, 4.3, 1.45, 0.68);
  }

  // 4. AD-32 Articulated Dump Truck (stages 3–20) with unloading pause, bed tip & tower-safe routing on stages 14–20!
  if (activeIds.has('site-moving-dump-north') && instances.has('site-moving-dump-north')) {
    const towerUp = activeIds.has('tower.chunk.floors-01-05');
    const activeLoop = towerUp ? DUMP_LOOP_TOWER : DUMP_LOOP;
    const speed = 3.8;
    const travelT = activeLoop.total / speed;
    const dwellT = 3.2;
    const cycle = travelT + dwellT;
    const dumpAt = towerUp ? Math.hypot(90 - 18, 92 - 86) : Math.hypot(84 - 36, 75.5 - 64.9);
    const dumpTime = dumpAt / speed;
    let tau = (t + 4.0) % cycle;
    if (tau < 0) tau += cycle;
    let d, bedAngle = 0;
    if (tau < dumpTime) {
      d = tau * speed;
    } else if (tau < dumpTime + dwellT) {
      d = dumpAt;
      const u = (tau - dumpTime) / dwellT;
      bedAngle = 0.58 * Math.sin(clamp(u, 0, 1) * Math.PI);
    } else {
      d = (tau - dwellT) * speed;
    }
    const p = evalLoop(activeLoop, d);
    const spin = { rotation: quatZ(-d / 0.76) };
    const waist = clamp(p.yawRate * 0.42, -0.35, 0.35);
    renderer.updateAssetTransform('site-moving-dump-north', {
      position: [p.x, p.y, 0],
      rotation: [0, 0, p.yaw],
      scale: [1, 1, 1],
      nodePatches: {
        'AD-32 | Rear frame': { rotation: quatY(waist) },
        'AD-32 | Bed hinge': { rotation: quatZ(bedAngle) },
        'barrel AD-32 | Tractor': { translation: [0, 0.82, 0] },
        'piston AD-32 | Tractor': { translation: [0, 0.82 + bedAngle * 0.85, 0] },
        'AD-32 | Wheel fore L': spin, 'AD-32 | Wheel fore R': spin,
        'AD-32 | Wheel mid L': spin, 'AD-32 | Wheel mid R': spin,
        'AD-32 | Wheel rear L': spin, 'AD-32 | Wheel rear R': spin,
      },
    });
    putShadow(outSh, outSz, slot++, p.x, p.y, p.yaw, 4.6, 1.55, 0.72);
  }

  // 5. RC-05 Vibratory Road Roller (stages 4–10)
  if (activeIds.has('site-moving-roller-nw') && instances.has('site-moving-roller-nw')) {
    const s = evalShuttle([-62, 42.0], [-34, 48.2], t, 2.2, 1.5, 0.12);
    const drumSpin = { rotation: quatZ(-s.dist / 0.64) };
    const rearSpin = { rotation: quatZ(-s.dist / 0.62) };
    const steer = s.dir * 0.06 * Math.sin(t * 0.85);
    renderer.updateAssetTransform('site-moving-roller-nw', {
      position: [s.x, s.y, 0],
      rotation: [0, 0, s.yaw],
      scale: [1, 1, 1],
      nodePatches: {
        'RC-05 | Front drum': drumSpin,
        'RC-05 | Rear wheel L': rearSpin,
        'RC-05 | Rear wheel R': rearSpin,
        'RC-05 | Steering fork': { rotation: quatY(steer) },
      },
    });
    putShadow(outSh, outSz, slot++, s.x, s.y, s.yaw, 2.3, 1.25, 0.68);
  }

  // 6. Tracked Bulldozer grading earth (stages 6–20, strictly clear of U02 [58,26] & tower [42..86,40..78])
  if (activeIds.has('site-moving-dozer-grade') && instances.has('site-moving-dozer-grade')) {
    const s = evalShuttle([46, 17.5], [68, 20.5], t, 2.0, 1.4, 0.35);
    const rollerSpin = { rotation: quatZ(-s.dist / 0.32) };
    const sprocketSpin = { rotation: quatZ(-s.dist / 0.36) };
    const blade = s.phaseName === 'fwd' ? -0.14 : s.phaseName === 'rev' ? 0.18 : 0.02;
    renderer.updateAssetTransform('site-moving-dozer-grade', {
      position: [s.x, s.y, 0],
      rotation: [0, 0, s.yaw],
      scale: [1, 1, 1],
      nodePatches: {
        blade_lift: { rotation: quatZ(blade) },
        roller_left_1: rollerSpin, roller_left_2: rollerSpin, roller_left_3: rollerSpin, roller_left_4: rollerSpin,
        roller_right_1: rollerSpin, roller_right_2: rollerSpin, roller_right_3: rollerSpin, roller_right_4: rollerSpin,
        sprocket_left: sprocketSpin, sprocket_right: sprocketSpin,
      },
    });
    putShadow(outSh, outSz, slot++, s.x, s.y, s.yaw, 2.6, 1.45, 0.72);
  }

  // 7. EX-24 Excavator digging/slewing/dumping (stages 6–10)
  if (activeIds.has('site-moving-excavator-east') && instances.has('site-moving-excavator-east')) {
    const u = ((t % 14) + 14) % 14 / 14;
    let slew, boom, stick, bucket;
    if (u < 0.25) {
      const k = smooth01(u / 0.25);
      slew = -0.35 * (1 - k); boom = 0.08 - 0.30 * k; stick = -0.10 + 0.42 * k; bucket = -0.20 + 0.65 * k;
    } else if (u < 0.55) {
      const k = smooth01((u - 0.25) / 0.30);
      slew = 0.85 * k; boom = -0.22 + 0.44 * k; stick = 0.32 - 0.40 * k; bucket = 0.45 - 0.15 * k;
    } else if (u < 0.75) {
      const k = smooth01((u - 0.55) / 0.20);
      slew = 0.85; boom = 0.22 - 0.06 * k; stick = -0.08 - 0.28 * k; bucket = 0.30 - 0.90 * k;
    } else {
      const k = smooth01((u - 0.75) / 0.25);
      slew = 0.85 * (1 - k) - 0.35 * k; boom = 0.16 - 0.08 * k; stick = -0.36 + 0.26 * k; bucket = -0.60 + 0.40 * k;
    }
    renderer.updateAssetTransform('site-moving-excavator-east', {
      position: [110, 24, 0],
      rotation: [0, 0, 2.7],
      scale: [1, 1, 1],
      nodePatches: {
        'EX-24 | Slew housing': { rotation: quatY(slew) },
        'EX-24 | Boom pivot': { rotation: quatZ(boom) },
        'EX-24 | Stick pivot': { rotation: quatZ(stick) },
        'EX-24 | Bucket pin': { rotation: quatZ(bucket) },
      },
    });
    putShadow(outSh, outSz, slot++, 110, 24, 2.7, 2.7, 1.65, 0.74);
  }

  // 8. Eastern Stockyard Box Truck (stages 8–10)
  if (activeIds.has('site-moving-boxtruck-east') && instances.has('site-moving-boxtruck-east')) {
    const d = t * 4.8 + 18;
    const p = evalLoop(BOX_LOOP, d);
    const spin = { rotation: quatZ(-d / 0.39) };
    renderer.updateAssetTransform('site-moving-boxtruck-east', {
      position: [p.x, p.y, 0],
      rotation: [0, 0, p.yaw],
      scale: [1, 1, 1],
      nodePatches: { front: spin, rear: spin },
    });
    putShadow(outSh, outSz, slot++, p.x, p.y, p.yaw, 3.1, 1.30, 0.66);
  }
}
