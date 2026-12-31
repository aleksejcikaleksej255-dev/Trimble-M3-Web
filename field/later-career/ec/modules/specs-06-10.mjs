// F05_PHYSICAL_SIGNED_REPAIR_V1
// GeoLab F03 physical PRE repair v2
/* Canonical mission specifications for GeoLab №6–10 (F03, F04, F05, U01, U02).
 * Exact coordinates, datums, tolerances, and scenario rules from GeoLab-Career-Astra-v1.1.zip
 * and career-core/src/career/f01.js (K1=0,0; K2=30,20; K3_HOLD=0.031,59.978; K4=-15,40).
 */
export const INSTRUMENT_HI = {
  focus: 1.50683,
  nikon: 1.50333,
};

// Exact F01 catalog (local ENU relative to K1=[0,0] = X=1000, Y=2000; Russian X=N, Y=E)
export const F01_CATALOG = {
  K1: { e: 0.0,   n: 0.0,  x: 1000.0, y: 2000.0, status: 'accepted' },
  K2: { e: 30.0,  n: 20.0, x: 1020.0, y: 2030.0, status: 'accepted' },
  K3: { e: 0.0,   n: 60.0, x: 1060.0, y: 2000.0, status: 'hold' },
  K4: { e: -15.0, n: 40.0, x: 1040.0, y: 1985.0, status: 'accepted' },
};

// Shared rotated building frame for F04 & F05
const A1_E = 24.0;
const A1_N = 32.0;
const UH = [0.8, 0.6];
const VH = [0.6, -0.8];
export const ROT_U = Math.atan2(UH[1], UH[0]); // 36.8698976° CCW from East

export function bldToEnu(u, v, z = 0) {
  return [
    Number((A1_E + u * UH[0] + v * VH[0]).toFixed(4)),
    Number((A1_N + u * UH[1] + v * VH[1]).toFixed(4)),
    z,
  ];
}

export function enuToBld(e, n) {
  const de = e - A1_E;
  const dn = n - A1_N;
  return [de * UH[0] + dn * UH[1], de * VH[0] + dn * VH[1]];
}

// F03 canonical plane: H(u,v) = 100.10 + 0.02u - 0.02v with datum H0 = 99.800 m
export const F03_ORIGIN = [78.0, 2.0, 0.0];
export const F03_DATUM_H0 = 99.800;

export function f03BermZ(u, v) {
  const d1 = ((u - 15.5) / 3.8) ** 2 + ((v - 3.5) / 6.2) ** 2;
  const ridge = 2.15 * Math.exp(-d1 * 1.4);
  const step = 0.45 * (1.0 / (1.0 + Math.exp(-(u - 19.5) * 1.6)));
  const ripple = 0.08 * Math.sin(u * 0.9) * Math.cos(v * 0.8);
  return Math.max(0.0, ridge + step + ripple);
}

// Dynamic F04 batterboards
export const F04_BATTERBOARDS = [
  { id: 'BB_AW', nodeName: 'MEAS_BB_AW', assetId: 'f04-bb-aw', label: 'A/W (u=−4, v=0)',  u: -4.0, v: 0.0,  enu: bldToEnu(-4.0, 0.0, 0.0) },
  { id: 'BB_AE', nodeName: 'MEAS_BB_AE', assetId: 'f04-bb-ae', label: 'A/E (u=52, v=0)',  u: 52.0, v: 0.0,  enu: bldToEnu(52.0, 0.0, 0.0) },
  { id: 'BB_DW', nodeName: 'MEAS_BB_DW', assetId: 'f04-bb-dw', label: 'D/W (u=−4, v=30)', u: -4.0, v: 30.0, enu: bldToEnu(-4.0, 30.0, 0.0) },
  { id: 'BB_7S', nodeName: 'MEAS_BB_7S', assetId: 'f04-bb-7s', label: '7/S (u=48, v=−4)', u: 48.0, v: -4.0, enu: bldToEnu(48.0, -4.0, 0.0) },
  { id: 'BB_1S', nodeName: 'MEAS_BB_1S', assetId: 'f04-bb-1s', label: '1/S (u=0, v=−4)', u: 0.0, v: -4.0, enu: bldToEnu(0.0, -4.0, 0.0) },
];

// Dynamic F05 parallel offset stakes for BOTH fence faces framing corner (-4,-3) = (19.0, 32.0)
export const F05_OFFSETS = [
  { id: 'OFF_1A', pair: 'v=-3', nodeName: 'MEAS_OFF_1A', assetId: 'f05-off-1a', label: 'Грань v=−3 · 1A (u=0, v=−5)',  u: 0.0,  v: -5.0, enu: bldToEnu(0.0, -5.0, 0.0),  shiftSign: 'v' },
  { id: 'OFF_1B', pair: 'v=-3', nodeName: 'MEAS_OFF_1B', assetId: 'f05-off-1b', label: 'Грань v=−3 · 1B (u=12, v=−5)', u: 12.0, v: -5.0, enu: bldToEnu(12.0, -5.0, 0.0), shiftSign: 'v' },
  { id: 'OFF_2A', pair: 'u=-4', nodeName: 'MEAS_OFF_2A', assetId: 'f05-off-2a', label: 'Грань u=−4 · 2A (u=−6, v=0)',  u: -6.0, v: 0.0,  enu: bldToEnu(-6.0, 0.0, 0.0),  shiftSign: 'u' },
  { id: 'OFF_2B', pair: 'u=-4', nodeName: 'MEAS_OFF_2B', assetId: 'f05-off-2b', label: 'Грань u=−4 · 2B (u=−6, v=12)', u: -6.0, v: 12.0, enu: bldToEnu(-6.0, 12.0, 0.0), shiftSign: 'u' },
];

// U01 6th-floor working deck geometry (verified on needle-B-wide-stage5-bare.glb)
export const U01_DECK_Z = 20.000;
export const U01_POINTS = {
  MEAS_U01_P1:       { e: 50.000, n: 48.000, designE: 50.000, designN: 48.000, label: 'Пластина P1' },
  MEAS_U01_P2:       { e: 68.002, n: 48.000, designE: 68.000, designN: 48.000, label: 'Пластина P2' },
  MEAS_U01_P3:       { e: 68.002, n: 59.998, designE: 68.000, designN: 60.000, label: 'Пластина P3' },
  MEAS_U01_P4:       { e: 50.000, n: 59.998, designE: 50.000, designN: 60.000, label: 'Пластина P4' },
  MEAS_U01_EXT_CTRL: { e: 80.002, n: 53.999, designE: 80.000, designN: 54.000, label: 'Внешний контроль EXT' },
};

// U02 exact SOUTH DL-202 setups from missions/U02.md
export const U02_BENCHMARKS = {
  lowH: 120.250,
  designG06H: 124.000,
  expectedTopH: 123.851,
  expectedDiffMm: -149,
  limitMisclosureMm: 4.0,
};

export const U02_SETUPS = [
  { id: 'FWD-1', leg: 'FWD', idx: 0, label: 'Прямой 1: РП-Н → TP1' },
  { id: 'FWD-2', leg: 'FWD', idx: 1, label: 'Прямой 2: TP1 → TP2' },
  { id: 'FWD-3', leg: 'FWD', idx: 2, label: 'Прямой 3: TP2 → РП-6' },
  { id: 'BWD-1', leg: 'BWD', idx: 0, label: 'Обратный 1: РП-6 → TP3' },
  { id: 'BWD-2', leg: 'BWD', idx: 1, label: 'Обратный 2: TP3 → TP4' },
  { id: 'BWD-3', leg: 'BWD', idx: 2, label: 'Обратный 3: TP4 → РП-Н' },
  { id: 'TRAP-MOVED', leg: 'BWD_TRAP', idx: 1, label: 'Ловушка: смещённая TP_MOVED' },
  { id: 'TRAP-STREET', leg: 'BLOCKED', idx: 0, label: 'Ловушка: визир с улицы (лифт)' },
];

export const MISSIONS_06_10 = {
  F03: {
    id: 'F03',
    number: 6,
    code: 'F03',
    shortTitle: 'Рельеф PRE',
    title: 'Пока не сняли грунт',
    instrument: 'FOCUS 6+ 5″',
    instrumentPrefix: 'focus',
    instrumentGlb: 'instruments/focus-6plus-articulated.glb',
    instrumentPage: 'instruments/focus-6plus-ec.html?ecMission=F03',
    edmRequired: 'NP',
    useDistrict: false,
    originENU: F03_ORIGIN,
    datumH0: F03_DATUM_H0,
    sms: {
      sender: 'Прораб Илья',
      time: '07:45',
      text: 'Сними исходный рельеф до бульдозера! Нужны треугольник, ОБА конца бровки и подошвы уступа (для структурных линий TIN), плита, люк и обратный склон с S2. Сохрани сырые наблюдения и честно покажи непокрытые зоны.',
    },
    brief: {
      why: 'Поверхность строится связными треугольниками только в подтверждённых наблюдениями полигонах. Бровка и подошва — реальные структурные рёбра; границы покрытия не соединяют непроверенные участки. Точки на грунте имеют известную толщину марки 1 мм, которая явно вычитается. Профиль пересекает фактические грани TIN; после изменения исходных наблюдений открывается новая ревизия PRE.',
      steps: [
        'С S1 (MSR2, ручной фокус) снимите P0 (0;0), P1 (8;0), P2 (0;6) и независимую точку (2;1).',
        'Назначьте коды «низ уступа» и снимите оба конца подошвы (BOT_1 и BOT_2); затем «верх уступа» и снимите оба конца бровки (TOP_1 и TOP_2).',
        'Снимите край плиты и колодец; избегайте блестящего листа. Перейдите на S2 и доснимите обратный склон за валом.',
        'Откройте поперечник v=3,5 м; проверьте покрытие, обе структурные линии и отсутствие данных в ненаблюдаемой зоне.',
        'Сдайте фактическую отметку (2;1) и фактическое расхождение ΔH с TIN (допуск ≤ 20 мм; ответ проверяется относительно ИЗМЕРЕННОГО ΔH!).',
      ],
      rule: 'Приёмка: ошибка TIN ≤ 20 мм; введённые H и ΔH совпадают с измерениями (±5 мм / ±2 мм); обе структурные линии по 2 точкам; склон с S2; сырые не удалены; незаполненные зоны явно показаны.',
      nextRoute: 'f04.html',
      nextLabel: 'Перейти к №7 F04 →',
    },
    diagram: {
      label: 'Схема участка PRE (структурные линии 2-точ. сегментов и S2)',
      station: { id: 'S1', x: 30, y: 122 },
      points: [
        { id: 'S2', x: 286, y: 122, color: '#63e3cd' },
        { id: 'P0', x: 76, y: 114, color: '#f4f2e8' },
        { id: 'P1', x: 128, y: 114, color: '#f4f2e8' },
        { id: 'P2', x: 76, y: 64, color: '#f4f2e8' },
        { id: 'CHK', x: 100, y: 94, color: '#f4c24d' },
        { id: 'НИЗ', x: 158, y: 102, color: '#2ec4ad' },
        { id: 'ВЕРХ', x: 186, y: 68, color: '#f4a234' },
        { id: 'ВАЛ', x: 214, y: 102, color: '#b57b52' },
        { id: 'СКЛОН', x: 244, y: 68, color: '#2ec4ad' },
        { id: 'ПЛИТА', x: 112, y: 152, color: '#a8b8c5' },
        { id: 'ЛЮК', x: 152, y: 42, color: '#7a8a98' },
      ],
    },
    stations: {
      S1: { id: 'S1', label: 'Западная (S1)', enu: [76.0, -6.0, 0.0], defaultAz: 24, defaultElev: -9, hideNodes: [] },
      S2: { id: 'S2', label: 'Восточная за валом (S2)', enu: [108.0, 6.0, 0.0], defaultAz: 256, defaultElev: -6, hideNodes: [] },
    },
    overviewCam: { position: [64.0, -20.0, 14.5], target: [86.0, 4.5, 0.8], fov: 46 },
    closeCam: { position: [73.0, -9.5, 2.2], target: [76.0, -6.0, 1.35], fov: 38 },
    assets: [
      { id: 'f03-playable', file: 'kits/kit-f03-playable-ground-repair.glb', positionENU: [0, 0, 0], raycastable: true },
      { id: 'f03-shoulders', file: 'kits/f03-shoulders.glb', positionENU: [0,0,0], raycastable: false },
      { id: 'f03-decor', file: 'kits/f03-decor-clear.glb', positionENU: [0, 0, 0], raycastable: false },
    ],
    nodeLabels: {
      MEAS_TRI_P0: 'Вершина P0 (0;0)',
      MEAS_TRI_P1: 'Вершина P1 (8;0)',
      MEAS_TRI_P2: 'Вершина P2 (0;6)',
      MEAS_CHECK_2_1: 'Контроль (2;1)',
      MEAS_BREAK_BOT_1: 'Подошва уступа 1',
      MEAS_BREAK_BOT_2: 'Подошва уступа 2',
      MEAS_BREAK_TOP_1: 'Бровка уступа 1',
      MEAS_BREAK_TOP_2: 'Бровка уступа 2',
      MEAS_SLAB_EDGE: 'Край плиты',
      MEAS_MANHOLE: 'Колодец',
      MEAS_BACKSLOPE: 'Обратный склон',
      OCCL_BERM: 'Грунтовый вал',
      WRONG_METAL_GLINT: 'Блестящий лист',
    },
    guidanceTargets: [
      { node: 'MEAS_TRI_P0',      label: 'P0 (0;0)',      enu: [78.002, 2.002, 0.301], station: 'S1', hint: 'Базовый треугольник (MSR2).' },
      { node: 'MEAS_TRI_P1',      label: 'P1 (8;0)',      enu: [85.998, 2.002, 0.46092], station: 'S1', hint: 'Базовый треугольник (MSR2).' },
      { node: 'MEAS_TRI_P2',      label: 'P2 (0;6)',      enu: [78.002, 7.998, 0.18108], station: 'S1', hint: 'Базовый треугольник (MSR2).' },
      { node: 'MEAS_CHECK_2_1',   label: 'Контроль (2;1)', enu: [80, 3, 0.321], station: 'S1', hint: 'Независимая точка внутри треугольника.' },
      { node: 'MEAS_BREAK_BOT_1', label: 'Низ уступа 1',  enu: [88.5, 3.5, 0.1976568], station: 'S1', hint: 'Код «низ уступа».' },
      { node: 'MEAS_BREAK_BOT_2', label: 'Низ уступа 2',  enu: [88.5, 7.5, 0.1615596], station: 'S1', hint: 'Код «низ уступа» (второй конец).' },
      { node: 'MEAS_BREAK_TOP_1', label: 'Верх уступа 1', enu: [92, 3.5, 1.4866284], station: 'S1', hint: 'Код «верх уступа».' },
      { node: 'MEAS_BREAK_TOP_2', label: 'Верх уступа 2', enu: [92, 7.5, 1.4849692], station: 'S1', hint: 'Код «верх уступа» (второй конец).' },
      { node: 'MEAS_SLAB_EDGE',   label: 'Край плиты',    enu: [82, -0.21, 0.28], station: 'S1', hint: 'Край бетонной плиты.' },
      { node: 'MEAS_MANHOLE',     label: 'Колодец',       enu: [87.2, 10.5, 0.42], station: 'S1', hint: 'Обечайка колодца.' },
      { node: 'MEAS_BACKSLOPE',   label: 'Обратный склон', enu: [100, 5.5, 0.4218554], station: 'S2', hint: 'Перейдите на S2 за валом.' },
    ],
  },

  F04: {
    id: 'F04',
    number: 7,
    code: 'F04',
    shortTitle: 'Оси здания',
    title: 'Оси, которые переживут котлован',
    instrument: 'FOCUS 6+ 5″',
    instrumentPrefix: 'focus',
    instrumentGlb: 'instruments/focus-6plus-articulated.glb',
    instrumentPage: 'instruments/focus-6plus-ec.html?ecMission=F04',
    edmRequired: 'PR',
    useDistrict: false,
    originENU: [0.0, 0.0, 0.0],
    datumH0: 100.000,
    sms: {
      sender: 'Прораб Илья',
      time: '09:10',
      text: 'Сеть из F01: K1(1000;2000), K2(1020;2030), K4(1040;1985). K3 — в HOLD, не опирайся на него! Проверь шнур бригады (A/1), закрепи выноски осей A, D, 1, 7 (каждая — по СВОЕМУ свежему замеру вехи) и перепроверь с K4.',
    },
    brief: {
      why: 'Используется утверждённая сеть F01: K1=(0;0), K2=(30;20), K4=(−15;40). Пункт K3 (0,031; 59,978) имеет статус HOLD и запрещён для ориентирования. Каждая обноска требует уникального свежего замера напарника (один старый замер переиспользовать нельзя!). С K4 независимо пересчитываются координаты, остатки и азимут осей.',
      steps: [
        'С K1 ориентируйтесь на K2 или K4 (НЕ K3 HOLD!).',
        'Измерьте красную веху бригады WRONG_CREW_A1 (+250 мм по X) и отклоните её.',
        'Для каждой из пяти выносок (A/W, A/E, D/W, 7/S, 1/S) подведите веху, снимите ОТДЕЛЬНЫЙ свежий MSR1 и забейте обноску (допуск ≤ 15 мм).',
        'Перейдите на K4 (−15;40), ориентируйтесь на K1 или K2 и проверьте минимум A/W и D/W.',
        'Сдайте вердикт, измеренный сдвиг, K1–A/1 и диагональ. Экспорт журнала — по желанию.',
      ],
      rule: 'Приёмка: K3 HOLD не использован; 5 уникальных свежих замеров вехи; с K4 пересчитаны остатки ≤ 15 мм и азимут осей (±3′).',
      nextRoute: 'f05.html',
      nextLabel: 'Перейти к №8 F05 →',
    },
    diagram: {
      label: 'Сеть F01 (K1, K2, K4; K3 HOLD) и контур A–D / 1–7',
      station: { id: 'K1', x: 58, y: 162 },
      points: [
        { id: 'K2', x: 168, y: 108, color: '#63e3cd' },
        { id: 'K4', x: 24, y: 68, color: '#63e3cd' },
        { id: 'K3!', x: 58, y: 26, color: '#f0645a' },
        { id: 'A/1?', x: 146, y: 66, color: '#f0645a' },
        { id: 'AW', x: 128, y: 78, color: '#f4c24d' },
        { id: 'AE', x: 256, y: 38, color: '#f4c24d' },
        { id: 'DW', x: 178, y: 142, color: '#f4c24d' },
        { id: '7S', x: 240, y: 22, color: '#f4c24d' },
      ],
    },
    stations: {
      K1: { id: 'K1', label: 'Станция K1 (0;0)', enu: [0.0, 0.0, 0.0], defaultAz: 37, defaultElev: 0, hideNodes: ['MEAS_REF_K1_PRISM'] },
      K4: { id: 'K4', label: 'Контроль K4 (−15;40)', enu: [-15.0, 40.0, 0.0], defaultAz: 104, defaultElev: 0, hideNodes: ['MEAS_REF_K4_PRISM'] },
    },
    overviewCam: { position: [-26.0, -18.0, 28.0], target: [34.0, 32.0, 1.2], fov: 48 },
    closeCam: { position: [-3.2, -3.5, 2.3], target: [0.0, 0.0, 1.35], fov: 38 },
    assets: [
      { id: 'f04-playable', file: 'kits/kit-f04-playable-v2.glb', positionENU: [0, 0, 0], raycastable: true },
      { id: 'f04-decor', file: 'kits/kit-f04-decor-v2.glb', positionENU: [0, 0, 0], raycastable: false },
      { id: 'f04-accepted-axes', file: 'kits/kit-f04-accepted-axes.glb', positionENU:[0,0,0], visible:false, raycastable:false },
      { id: 'f04-prism', file: 'kits/kit-f04-prism-v2.glb', positionENU: bldToEnu(-4.25, 0.12, 0.0), raycastable: true },
      ...F04_BATTERBOARDS.map(b => ({
        id: b.assetId,
        file: `kits/kit-f04-bb-${b.id.replace('BB_','').toLowerCase()}-v2.glb`,
        nodeNameOverride: b.nodeName,
        positionENU: b.enu,
        rotationZ: ROT_U,
        visible: false,
        raycastable: true,
      })),
    ],
    nodeLabels: {
      MEAS_REF_K1_PRISM: 'Опора K1',
      MEAS_REF_K2_PRISM: 'Опора K2',
      MEAS_REF_K4_PRISM: 'Опора K4 (−15;40)',
      WRONG_REF_K3_HOLD: 'K3 · HOLD (запрещён)',
      WRONG_CREW_A1: 'Веха бригады (A/1?)',
      MEAS_PARTNER_PRISM: 'Веха напарника',
      MEAS_BB_AW: 'Обноска A/W',
      MEAS_BB_AE: 'Обноска A/E',
      MEAS_BB_DW: 'Обноска D/W',
      MEAS_BB_7S: 'Обноска 7/S',
      MEAS_BB_1S: 'Обноска 1/S',
    },
    guidanceTargets: [
      { node: 'MEAS_REF_K2_PRISM', label: 'Ориентир K2', enu: [30.0, 20.0, 1.67], station: 'K1', hint: 'Ориентирный отсчёт с K1 (не K3!).' },
      { node: 'WRONG_CREW_A1', label: 'Разметка бригады A/1', enu: [24.0, 32.25, 1.50], station: 'K1', hint: 'Снимите и проверьте сдвиг по X.' },
      { node: 'MEAS_PARTNER_PRISM', label: 'Веха напарника', enu: bldToEnu(-4.25, 0.12, 1.50), station: 'K1', hint: 'Для каждой обноски — отдельный свежий MSR1!' },
      { node: 'MEAS_REF_K1_PRISM', label: 'Обратный K1', enu: [0.0, 0.0, 1.67], station: 'K4', hint: 'Ориентирование на K4 (−15;40).' },
      { node: 'MEAS_BB_AW', label: 'Обноска A/W', enu: bldToEnu(-4.0, 0.0, 1.15), station: 'K4', hint: 'Контроль A/W с K4.' },
      { node: 'MEAS_BB_DW', label: 'Обноска D/W', enu: bldToEnu(-4.0, 30.0, 1.15), station: 'K4', hint: 'Контроль D/W с K4.' },
    ],
  },

  F05: {
    id: 'F05',
    number: 8,
    code: 'F05',
    shortTitle: 'Выноски угла ограждения',
    title: 'Отступ, а не стенка',
    instrument: 'FOCUS 6+ 5″',
    instrumentPrefix: 'focus',
    instrumentGlb: 'instruments/focus-6plus-articulated.glb',
    instrumentPage: 'instruments/focus-6plus-ec.html?ecMission=F05',
    edmRequired: 'PR',
    useDistrict: false,
    originENU: [0.0, 0.0, 0.0],
    datumH0: 100.000,
    sms: {
      sender: 'Прораб Илья',
      time: '11:20',
      text: 'Восстанови ОБЕ грани угла ограждения (−4;−3): пару OFF_1A/1B (на v=−5, +2 м к v=−3) и пару OFF_2A/2B (на u=−6, +2 м к u=−4). Каждая — по свежему MSR1 вехи! Старая зона за бытовкой перекрыта. Контроль с ST2.',
    },
    brief: {
      why: 'Один гвоздь с «минус два» не задаёт ни линии, ни угла. Требуется закрепить ОБЕ грани угла ограждения (−4;−3) = (1032; 2019) двумя независимыми парами параллельных выносок с однозначной стрелкой переноса. Проверка с ST2 математически восстанавливает обе линии и их пересечение из реально измеренных координат.',
      steps: [
        'С ST1 ориентируйтесь на K1, K2 или K4 (НЕ K3 HOLD!).',
        'Подведите веху и закрепите 4 уникальных выноски: OFF_1A (0;−5), OFF_1B (12;−5) с подписью «+2,000 м к линии v = −3»; и OFF_2A (−6;0), OFF_2B (−6;12) с подписью «+2,000 м к линии u = −4».',
        'Перейдите на ST2, ориентируйтесь на K1/K2/K4 и снимите все 4 выноски.',
        'При желании выгрузите ведомость FOCUS 6+. Сдайте шаг пары, отступ и направление переноса.',
      ],
      rule: 'Приёмка: 4 уникальных свежих замера; шаг обеих пар 12,000 ± 0,025 м; обе восстановленные линии и угол (−4;−3) в допуске ≤ 25 мм по ST2; сдвиг 10 м, зеркальный знак и одиночный гвоздь отклоняются.',
      nextRoute: 'u01.html',
      nextLabel: 'Перейти к №9 U01 →',
    },
    diagram: {
      label: 'Две пары выносок угла (−4;−3) и перекрытая бытовкой зона',
      station: { id: 'ST1', x: 64, y: 152 },
      points: [
        { id: 'ST2', x: 190, y: 162, color: '#63e3cd' },
        { id: '1A', x: 108, y: 118, color: '#f4c24d' },
        { id: '1B', x: 168, y: 88, color: '#f4c24d' },
        { id: '2A', x: 76, y: 92, color: '#2ec4ad' },
        { id: '2B', x: 116, y: 42, color: '#2ec4ad' },
        { id: 'БЫТ.', x: 224, y: 84, color: '#8ca0b0' },
        { id: 'СТАР.', x: 266, y: 58, color: '#f0645a' },
      ],
    },
    stations: {
      ST1: { id: 'ST1', label: 'Западная (ST1)', enu: bldToEnu(-10.0, -9.0, 0.0), defaultAz: 48, defaultElev: 0, hideNodes: [] },
      ST2: { id: 'ST2', label: 'Контроль (ST2)', enu: bldToEnu(16.0, -12.0, 0.0), defaultAz: 332, defaultElev: 0, hideNodes: [] },
    },
    overviewCam: { position: [2.0, 14.0, 19.0], target: [24.0, 36.0, 1.1], fov: 48 },
    closeCam: { position: [7.6, 28.0, 2.3], target: bldToEnu(-10.0, -9.0, 1.35), fov: 38 },
    assets: [
      { id: 'f05-playable', file: 'kits/kit-f05-playable-optical.glb', positionENU: [0, 0, 0], raycastable: true },
      { id: 'f05-decor', file: 'kits/kit-f05-decor.glb', positionENU: [0, 0, 0], raycastable: false },
      { id: 'f05-prism', file: 'kits/kit-f05-prism-optical.glb', positionENU: bldToEnu(0.0, -5.0, 0.0), raycastable: true },
      ...F05_OFFSETS.map(o => ({
        id: o.assetId,
        file: 'kits/kit-f05-offset-stake-optical.glb',
        nodeNameOverride: o.nodeName,
        positionENU: o.enu,
        rotationZ: ROT_U + (o.shiftSign === 'u' ? Math.PI / 2 : 0),
        visible: false,
        raycastable: true,
      })),
    ],
    nodeLabels: {
      MEAS_REF_K1_PRISM: 'Опора K1',
      MEAS_REF_K2_PRISM: 'Опора K2',
      MEAS_REF_K4_PRISM: 'Опора K4 (−15;40)',
      WRONG_REF_K3_HOLD: 'K3 · HOLD (запрещён)',
      OCCL_SITE_CABIN: 'Бытовка (помеха)',
      WRONG_DEPRECATED_ZONE: 'Старая зона',
      MEAS_PARTNER_PRISM: 'Веха напарника',
      MEAS_OFF_1A: 'Выноска OFF_1A (v=−5)',
      MEAS_OFF_1B: 'Выноска OFF_1B (v=−5)',
      MEAS_OFF_2A: 'Выноска OFF_2A (u=−6)',
      MEAS_OFF_2B: 'Выноска OFF_2B (u=−6)',
    },
    guidanceTargets: [
      { node: 'MEAS_REF_K1_PRISM', label: 'Ориентир K1', enu: [0.0, 0.0, 1.67], station: 'ST1', hint: 'Ориентирный отсчёт (не K3!).' },
      { node: 'MEAS_PARTNER_PRISM', label: 'Веха напарника', enu: bldToEnu(0.0, -5.0, 1.50), station: 'ST1', hint: 'Закрепите обе пары: 1A/1B и 2A/2B.' },
      { node: 'MEAS_REF_K2_PRISM', label: 'Ориентир K2', enu: [30.0, 20.0, 1.67], station: 'ST2', hint: 'Ориентир с ST2.' },
      { node: 'MEAS_OFF_1A', label: 'OFF_1A', enu: bldToEnu(0.0, -5.0, 1.05), station: 'ST2', hint: 'Контроль первой пары с ST2.' },
      { node: 'MEAS_OFF_2A', label: 'OFF_2A', enu: bldToEnu(-6.0, 0.0, 1.05), station: 'ST2', hint: 'Контроль второй пары с ST2.' },
    ],
  },

  U01: {
    id: 'U01',
    number: 9,
    code: 'U01',
    shortTitle: 'Перенос осей 18×12 м',
    title: 'На шестой горизонт переносится система, а не просто крест',
    instrument: 'FOCUS 6+ 5″',
    instrumentPrefix: 'focus',
    instrumentGlb: 'instruments/focus-6plus-articulated.glb',
    instrumentPage: 'instruments/focus-6plus-ec.html?ecMission=U01',
    edmRequired: 'PR',
    useDistrict: true,
    originENU: [50.0, 48.0, U01_DECK_Z],
    datumH0: 124.000,
    sms: {
      sender: 'Прораб Илья',
      time: '13:15',
      text: 'На настиле 6-го горизонта закреплены 4 приёмные пластины (18×12 м). Проверь форму двумя сериями (D1 и D2) и НЕЗАВИСИМО проконтролируй внешний пункт EXT_CTRL. Осторожно: спутанные пластины сохраняют диагональ, но разворачивают оси на 90°!',
    },
    brief: {
      why: 'Проектный прямоугольник на настиле Г06 имеет стороны 18,000 × 12,000 м (диагональ √(18²+12²) = 21,6333 м). Одни стороны и диагонали не доказывают правильность ориентации: необходим отложенный независимый пункт EXT_CTRL, не участвовавший в установке (предел модуля невязки 6 мм; геометрия связей ≤ 5 мм).',
      steps: [
        'Сверьте утверждённую схему Г05 → Г06: ревизия Г06-R2, дата выдачи 28.12.2026 (учебное задание).',
        'На D1 вручную наведитесь и сфокусируйтесь на ORI, выполните MSR1 для ориентирования. Затем измерьте четыре пластины и отдельный EXT_CTRL.',
        'На D2 независимо выполните ориентирование ORI и полностью повторите съёмку четырёх пластин и внешнего контроля.',
        'Введите контрольный пункт, измеренные значения, ревизию, дату опоры и решение. Если обнаружен поворот схемы, оформите измеренный отказ; повторите обе серии после исправления.',
        'Сохранение учебного журнала JSON доступно при необходимости; это не нативный USB-обмен прибора и не условие приёмки.',
      ],
      rule: 'Допуск связей и повторов 5 мм; внешняя плановая невязка 6 мм. Две независимые серии и ориентирование обязательны. Сравните форму и независимое направление отдельно.',
      nextRoute: 'u02.html',
      nextLabel: 'Перейти к №10 U02 →',
    },
    diagram: {
      label: 'Настил Г06: прямоугольник 18×12 м, D1/D2 и внешний контроль',
      station: { id: 'D1', x: 38, y: 146 },
      points: [
        { id: 'D2', x: 244, y: 48, color: '#63e3cd' },
        { id: 'P1', x: 74, y: 128, color: '#f4c24d' },
          { id: 'ORI', x: 154, y: 138, color: '#78aee8' },
        { id: 'P2', x: 194, y: 128, color: '#f4c24d' },
        { id: 'P3', x: 194, y: 64, color: '#f4c24d' },
        { id: 'P4', x: 74, y: 64, color: '#f4c24d' },
        { id: 'EXT', x: 274, y: 96, color: '#2ec4ad' },
      ],
    },
    stations: {
      D1: { id: 'D1', label: 'Настил D1 (ЮЗ)', enu: [46.5, 45.0, U01_DECK_Z], defaultAz: 62, defaultElev: 0, hideNodes: [] },
      D2: { id: 'D2', label: 'Настил D2 (СВ)', enu: [74.5, 62.5, U01_DECK_Z], defaultAz: 240, defaultElev: 0, hideNodes: [] },
    },
    overviewCam: { position: [34.0, 26.0, 38.0], target: [61.0, 54.0, 20.8], fov: 48 },
    closeCam: { position: [43.0, 41.5, 22.8], target: [46.5, 45.0, 21.3], fov: 40 },
    assets: [
      { id: 'u01-playable', file: 'kits/kit-u01-playable-optical.glb', positionENU: [0, 0, 0], raycastable: true },
      { id: 'u01-reference', file: 'kits/kit-u01-reference-optical.glb', positionENU: [0, 0, 0], raycastable: true },
      { id: 'u01-decor', file: 'kits/kit-u01-decor.glb', positionENU: [0, 0, 0], raycastable: true },
      { id: 'u01-swap', file: 'kits/kit-u01-swap-optical.glb', positionENU: [0, 0, 0], visible: false, raycastable: true },
    ],
    nodeLabels: {
      MEAS_U01_ORI: 'ORI — утверждённая ориентирная опора (не контроль)',
      MEAS_U01_P1: 'Пластина P1',
      MEAS_U01_P2: 'Пластина P2',
      MEAS_U01_P3: 'Пластина P3',
      MEAS_U01_P4: 'Пластина P4',
      MEAS_U01_EXT_CTRL: 'Внешний контроль EXT_CTRL',
      WRONG_U01_OLD_SCRATCH: 'Старая засечка',
      WRONG_U01_SWAP_P1: 'Спутанная P1 (90°)',
      WRONG_U01_SWAP_P2: 'Спутанная P2 (90°)',
      WRONG_U01_SWAP_P3: 'Спутанная P3 (90°)',
      WRONG_U01_SWAP_P4: 'Спутанная P4 (90°)',
    },
    guidanceTargets: [
      { node: "MEAS_U01_ORI", label: "ORI", enu: [62, 46.2, 21.5], station: "D1", hint: "Ориентирование по утверждённой опоре" },
      { node: 'MEAS_U01_P1', label: 'P1', enu: [50.0, 48.0, 21.50], station: 'D1', hint: 'Первая серия (D1, MSR1).' },
      { node: 'MEAS_U01_P2', label: 'P2', enu: [68.002, 48.0, 21.50], station: 'D1', hint: 'Сторона P1–P2 (18 м).' },
      { node: 'MEAS_U01_P3', label: 'P3', enu: [68.002, 59.998, 21.50], station: 'D1', hint: 'Диагональ P1–P3.' },
      { node: 'MEAS_U01_P4', label: 'P4', enu: [50.0, 59.998, 21.50], station: 'D1', hint: 'Сторона P3–P4.' },
      { node: 'MEAS_U01_EXT_CTRL', label: 'EXT_CTRL', enu: [80.002, 53.999, 21.50], station: 'D1', hint: 'Независимый внешний контроль.' },
      { node: 'MEAS_U01_EXT_CTRL', label: 'EXT_CTRL (D2)', enu: [80.002, 53.999, 21.50], station: 'D2', hint: 'Повтор со станции D2.' },
    ],
  },

  U02: {
    id: 'U02',
    number: 10,
    code: 'U02',
    shortTitle: 'Передача высоты (DL-202)',
    title: 'Высота монтажного горизонта: ошибка знака живёт четыре метра',
    instrument: 'SOUTH DL-202',
    instrumentPrefix: 'dl',
    instrumentGlb: 'm3-articulated.glb',
    instrumentPage: 'instruments/south-dl-202-ec.html?ecMission=U02',
    edmRequired: 'LEVEL',
    useDistrict: true,
    originENU: [60.0, 36.6, 0.0],
    datumH0: 120.250,
    sms: {
      sender: 'Мастер участка',
      time: '14:40',
      text: 'На стене Г06 висит табличка. Докажи оригинальным SOUTH DL-202 (прямой и обратный ход по лестнице), где истинный репер, а где проектный горизонт Г06 (124,000 м). Уличный визир перекрыт подъёмником. Не забудь выгрузку 5.File Output TSV!',
    },
    brief: {
      why: 'Нижняя рабочая марка РП-Н имеет H = 120,250 м. Проектная плоскость Г06 задана на H = 124,000 м, однако физический репер РП-6 на стене может стоять ниже. Прямой и обратный ходы ведутся по устойчивым точкам лестницы с равными весами (n₁ = n₂ = 3). Невязка цикла ≤ 4 мм; уравнивать 18 мм нельзя! Суммы отображаются только после прохождения соответствующей ветви.',
      steps: [
        'Откройте SOUTH DL-202 и выполните 3 установки прямого хода (FWD-1..3): наводитесь на рейку A (BS) и B (FS), настраивайте #Focus вручную и снимайте отсчёт кнопкой MEAS.',
        'Выполните 3 независимые установки обратного хода (BWD-1..3). (Для проверки отказа попробуйте TRAP-MOVED — даст невязку 18 мм — и TRAP-STREET — перекрыт подъёмником.)',
        'После появления сумм проверьте замкнутую невязку (≤ 4 мм) и вычислите уравненное превышение и H(РП-6).',
        'Выгрузите и повторно импортируйте файл TSV через блок «Обмен SOUTH DL-202 (5.File Output)».',
        'Подпишите ОТДЕЛЬНО «Репер на стене» и «Проектный горизонт Г06», укажите разницу и вердикт.',
      ],
      rule: 'Приёмка: |f_h| ≤ 4 мм; равные веса n_fwd=n_bwd=3; раздельные подписи РП-6 (123,851 м) и Г06 (124,000 м); разница −149 мм («не брак»); обмен TSV подтверждён.',
      nextRoute: 'index.html',
      nextLabel: 'Вернуться к каталогу №6–10',
    },
    diagram: {
      label: 'Схема хода РП-Н (120,250) ↔ РП-6 (стена) и проект Г06 (124,000)',
      station: { id: 'РП-Н', x: 46, y: 152 },
      points: [
        { id: 'TP1', x: 100, y: 122, color: '#f4c24d' },
        { id: 'TP2', x: 162, y: 92, color: '#f4c24d' },
        { id: 'РП-6', x: 242, y: 58, color: '#2ec4ad' },
        { id: 'Г06', x: 242, y: 30, color: '#63e3cd' },
        { id: 'TP3', x: 174, y: 128, color: '#e4edf3' },
        { id: 'TP4', x: 112, y: 156, color: '#e4edf3' },
      ],
    },
    stations: {
      'FWD-1': { id: 'FWD-1', label: 'Прямой 1', enu: [58.0, 26.0, 0.0], hideNodes: [] },
      'BWD-1': { id: 'BWD-1', label: 'Обратный 1', enu: [66.0, 28.0, 0.0], hideNodes: [] },
    },
    // Preserves the approved №10 hero construction yard framing!
    overviewCam: { position: [5, -63, 32], target: [68, 46, 8], fov: 44 },
    closeCam: { position: [64.0, 31.5, 20.5], target: [64.0, 37.45, 20.55], fov: 36 },
    assets: [
      { id: 'u02-wall-marks', file: 'kits/kit-u02-wall-marks.glb', positionENU: [0, 0, 0], raycastable: false },
    ],
    nodeLabels: {},
    guidanceTargets: [
      { node: 'U02_LOWER_BENCH', label: 'РП-Н (120,250 м)', enu: [60.0, 36.2, 1.25], station: 'FWD-1', hint: 'Исходная нижняя марка хода.' },
      { node: 'U02_WALL_PLAQUE', label: 'РП-6 / Г06 (стена)', enu: [64.0, 37.3, 20.6], station: 'BWD-1', hint: 'Нажмите «Стена РП-6», чтобы рассмотреть табличку крупно.' },
    ],
  },
};

/* U02-physical-v2 */
import {patchU02Spec} from './u02-field.mjs';
patchU02Spec(MISSIONS_06_10.U02);
