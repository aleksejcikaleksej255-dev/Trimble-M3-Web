/* Authoritative mission specs for playable №3 E01, №4 E02, №5 E03.
 * Values match missions/{E01,E02,E03}.md verbatim.
 * NOTE: Foreman SMS & «Задание» briefs NEVER leak numeric answers!
 */

export const INSTRUMENT_HI = {
  FOCUS: 1.50683, // Exact opticalAxisHi_m from reports/instrument-export-audit.json
  NIKON: 1.50333,
};

export const MISSION_SPECS = {
  E01: {
    id: 'E01',
    number: 3,
    code: 'E01',
    title: 'Ворота есть, а сколько в них чистого проезда?',
    shortTitle: 'Чистый проезд',
    instrument: 'FOCUS 6+ 5″',
    instrumentPage: 'instruments/focus-6plus-ec.html?ecMission=E01',
    instrumentGlb: 'instruments/focus-6plus-articulated.glb',
    instrumentPrefix: 'FOCUS',
    originENU: [-66.0, -26.0, 0.0],
    datumH0: 100.0,
    edmRequired: 'NP', // MSR2 reflectorless
    stations: {
      ST1: { id: 'ST1', label: 'Станция ST1 (снаружи въезда)', enu: [-73.5, -27.2, 0.0], defaultAz: 90.0, defaultElev: -2.0 },
    },
    sms: {
      sender: 'ПРОРАБ-1',
      time: '07:42',
      text: '«На листе ворота семь метров. Левое ограждение поменяли. Мне нужен не размер полотна, а самое узкое место».',
    },
    brief: {
      why: 'Логист ждёт фактическую ширину чистого проезда в двух поперечных сечениях поперёк оси маршрута (u = 0 и u = 2 м). Размер полотна ворот и архивная табличка не доказывают проход.',
      steps: [
        'Включите FOCUS 6+ (PWR), проверьте уровень (ESC) и работайте в безотражательном режиме MSR2.',
        'Наведите перекрестие вручную на четыре внутренние ограничивающие кромки в сечениях u = 0 (левая, правая) и u = 2 м (выступ левого ограждения, правая стойка).',
        'Перед каждым замером обязательно настройте резкость кольцом фокусировки (кнопки − / + или колесо мыши над окуляром).',
        'Не берите наружный болт крепления и откинутые створки — они вне заданного коридора.',
        'По координатам журнала вычислите поперечные ширины (поперёк оси, Δv), минимум и дефицит относительно временного требования 7,000 м.',
      ],
      rule: 'Сначала нужны 4 валидных замера обеих кромок и заключение о несоответствии. После подтверждённого переноса планки логистом начните следующую смену, заново снимите все 4 кромки и сдайте повторный контроль. Исходный журнал сохраняется. Проезд не открывается в первой серии.',
      nextRoute: 'e02.html',
      nextLabel: 'Перейти к тестовой №4 E02 →',
    },
    diagram: {
      label: 'Схема въезда и двух поперечников (без числовых ответов)',
      station: { id: 'ST1', x: 55, y: 112 },
      points: [
        { id: 'u=0 Л', x: 165, y: 150, color: '#63e3cd' },
        { id: 'u=0 П', x: 165, y: 58, color: '#63e3cd' },
        { id: 'u=2 Л (выступ)', x: 220, y: 140, color: '#f4c24d' },
        { id: 'u=2 П', x: 220, y: 58, color: '#63e3cd' },
        { id: 'Болт (мимо)', x: 150, y: 170, color: '#f0645a' },
      ],
    },
    requiredNodes: ['MEAS_U0_LEFT', 'MEAS_U0_RIGHT', 'MEAS_U2_LEFT', 'MEAS_U2_RIGHT'],
    nodeLabels: {
      MEAS_U0_LEFT: 'u=0 · левая кромка ворот',
      MEAS_U0_RIGHT: 'u=0 · правая кромка ворот',
      MEAS_U2_LEFT: 'u=2 · выступ левого ограждения',
      MEAS_U2_RIGHT: 'u=2 · правая направляющая',
      WRONG_OUTER_BOLT: 'Наружный болт (вне коридора!)',
      WRONG_GATE_LEAF_L: 'Створка ворот (не проезд!)',
      WRONG_GATE_LEAF_R: 'Створка ворот (не проезд!)',
      WRONG_ARCHIVAL_SIGN: 'Архивная табличка (не кромка!)',
    },
    assets: [
      { id: 'e01-playable', file: 'kits/kit-e01-playable.glb', raycastable: true },
      { id: 'e01-after-playable', file: 'kits/kit-e01-after-playable.glb', raycastable: true, visible: false }, // E01_EPOCH_SPECS_V2
      { id: 'e01-decor', file: 'kits/kit-e01-decor.glb', raycastable: false },
      { id: 'e01-safety-closure', file: 'kits/e01-safety-closure.glb', raycastable: true },
    ],
    overviewCam: { position: [-82.5, -35.8, 7.6], target: [-65.0, -25.8, 1.0], fov: 46 },
    closeCam: { position: [-75.4, -29.0, 2.3], target: [-73.5, -27.2, 1.35], fov: 42 },
  },

  E02: {
    id: 'E02',
    number: 4,
    code: 'E02',
    title: 'Просвет под пешеходной галереей',
    shortTitle: 'Просвет галереи',
    instrument: 'Nikon Nivo 5.M+',
    instrumentPage: 'instruments/nikon-nivo-ec.html?ecMission=E02', // E02_MEASURED_SPECS_V1
    instrumentGlb: 'instruments/nikon-nivo-articulated.glb',
    instrumentPrefix: 'NIKON',
    originENU: [-64.0, -10.5, 0.0],
    datumH0: 100.0,
    edmRequired: 'NP', // MSR2 reflectorless
    stations: {
      ST1: { id: 'ST1', label: 'Станция ST1 (сбоку от полос)', enu: [-64.0, -19.2, 0.0], defaultAz: 0.0, defaultElev: 4.0 },
    },
    sms: {
      sender: 'ПРОРАБ-1',
      time: '08:15',
      text: '«Высота балки есть на чертеже, а покрытие за неделю поднимали. Сколько теперь от колеи до нижней грани?»',
    },
    brief: {
      why: 'Табличка «4,5 м» на галерее — архивная. После подсыпки покрытия необходимо фактически измерить чистый просвет от колеи до НИЖНЕЙ грани балки над обеими контрольными полосами в одной вертикали.',
      steps: [
        'Включите Nikon Nivo 5.M+ (PWR), проверьте уровень (ESC) и измеряйте безотражательно (MSR2).',
        'На левой и правой контрольных полосах снимите отметку покрытия (по жёлтым меткам прямо под балкой) и НИЖНЮЮ грань балки в одной вертикали.',
        'Обязательно повторите измерение критического правого поперечника (второй независимый замер пары покрытие + балка).',
        'Верхний фланец балки, лужа сбоку и перекрытый машиной луч отвергаются — проверяйте резкость и линию визирования.',
        'Вычислите оба просвета, минимум и дефицит относительно учебного габарита 4,450 м.',
      ],
      rule: 'Снимите покрытие и нижнюю грань левой полосы, затем правую пару и новый независимый повтор правой пары. Сдайте фактические просветы, минимум, дефицит и заключение. До принятия обязательно выгрузите рабочий проект Nikon и проверьте его обратным импортом. Допуск машины определяет логист, не геодезист.',
      nextRoute: 'e03.html',
      nextLabel: 'Перейти к тестовой №5 E03 →',
    },
    diagram: {
      label: 'Схема галереи и двух контрольных полос (без ответов)',
      station: { id: 'ST1', x: 150, y: 162 },
      points: [
        { id: 'Лев. полоса', x: 108, y: 68, color: '#63e3cd' },
        { id: 'Прав. полоса (повтор)', x: 192, y: 68, color: '#f4c24d' },
        { id: 'Лужа сбоку (мимо)', x: 46, y: 112, color: '#f0645a' },
      ],
    },
    requiredNodes: ['MEAS_LEFT_ROAD', 'MEAS_LEFT_BEAM', 'MEAS_RIGHT_ROAD', 'MEAS_RIGHT_BEAM'],
    nodeLabels: {
      MEAS_LEFT_ROAD: 'Левая полоса · покрытие',
      MEAS_LEFT_BEAM: 'Левая полоса · нижняя грань балки',
      MEAS_RIGHT_ROAD: 'Правая полоса · покрытие',
      MEAS_RIGHT_BEAM: 'Правая полоса · нижняя грань балки',
      WRONG_UPPER_FLANGE: 'Верхний фланец (НЕ нижняя грань!)',
      WRONG_PUDDLE_OFFSET: 'Лужа в стороне (вне вертикали!)',
      WRONG_ARCHIVAL_SIGN: 'Архивная табличка «4,5 м»!',
      OCCL_TRAFFIC_VAN: 'Автофургон перекрывает луч!',
    },
    assets: [
      { id: 'e02-playable', file: 'kits/kit-e02-playable.glb', raycastable: true },
      { id: 'e02-decor', file: 'kits/kit-e02-decor.glb', raycastable: false },
      { id: 'e02-traffic-boundary', file: 'kits/e02-traffic-boundary.glb', raycastable: false },
      { id: 'e02-occluder', file: 'kits/kit-e02-occluder.glb', positionENU: [-62.0, -14.9, 0.0], visible: false, raycastable: true },
    ],
    overviewCam: { position: [-75.5, -24.5, 7.2], target: [-64.0, -10.5, 2.4], fov: 46 },
    closeCam: { position: [-66.1, -21.2, 2.2], target: [-64.0, -19.2, 1.35], fov: 42 },
  },

  E03: {
    id: 'E03',
    number: 5,
    code: 'E03',
    title: 'Сохранить проход при переносе ограждения',
    shortTitle: 'Выноски ограждения',
    instrument: 'FOCUS 6+ 5″',
    instrumentPage: 'instruments/focus-6plus-ec.html?ecMission=E03', // E03_MEASURED_SPECS_V1
    instrumentGlb: 'instruments/focus-6plus-articulated.glb',
    instrumentPrefix: 'FOCUS',
    originENU: [-54.0, -2.0, 0.0],
    datumH0: 100.0,
    edmRequired: 'PR', // MSR1 prism
    baseline: {
      A: { u: 0.0, v: 0.0, ht: 1.500 },
      B: { u: 12.0, v: 16.0, ht: 1.500 },
      lengthM: 20.0,
      fenceOffsetLeftM: 2.0,
      witnessExtraLeftM: 1.0,
      pkStations: [10.0, 15.0],
    },
    stations: {
      ST1: { id: 'ST1', label: 'ST1 · Внешняя станция', enu: [-58.0, 2.0, 0.0], defaultAz: 55.0, defaultElev: 0.0 },
      ST2: { id: 'ST2', label: 'ST2 · Независимый контроль', enu: [-53.0, 15.5, 0.0], defaultAz: 155.0, defaultElev: -1.0 },
    },
    initialPartnerLocal: [2.0, 3.0],
    sms: {
      sender: 'ПРОРАБ-1',
      time: '09:05',
      text: '«Завтра подадут материал. Поставь выноски под новую линию ограждения так, чтобы восстанавливались, когда панель увезут».',
    },
    brief: {
      why: 'База задана постоянными пунктами A(0; 0) и B(12; 16), длина 20,000 м. Новая линия ограждения проходит на 2 м ВЛЕВО от хода A→B. Нужно поставить две постоянные выносные риски ещё на 1,000 м ЛЕВЕЕ (PK10 и PK15), подписать сторону обратного переноса и проверить их с независимой станции ST2.',
      steps: [
        'На станции ST1 включите FOCUS 6+ (PWR), выберите режим призма (MSR1) и снимите обе исходные марки базы A и B.',
        'Самостоятельно рассчитайте координаты выносных рисок W1 (PK10) и W2 (PK15) — в блокноте доступен калькулятор без подставленных ответов.',
        'Направляйте напарника с вехой (кнопки перемещения или Δu/Δv), наводитесь на его призму вручную, фокусируйте и проверяйте фактическое положение через MSR1.',
        'Закрепите физические колышки W1 и W2, указав расстояние и направление обратного переноса к линии ограды (голый «+1» не принимается!).',
        'Переключитесь на независимую станцию ST2, повторно привяжитесь к базе (A или B) и снимите обе забитые риски W1 и W2 — проверьте длину 5,000 м и отстояние слева.',
      ],
      rule: 'Точки справа от хода A→B (зеркало), маркировка без стороны («+1»), отсутствие ориентирования на A/B или отсутствие независимого контроля с ST2 отклоняются.',
      nextRoute: 'index.html',
      nextLabel: 'Вернуться в каталог №3–5',
    },
    diagram: {
      label: 'Ориентированная плоскость A→B (ход снизу вверх-вправо)',
      station: { id: 'ST1', x: 76, y: 122 },
      points: [
        { id: 'A (0;0)', x: 112, y: 158, color: '#63e3cd' },
        { id: 'B (12;16)', x: 208, y: 38, color: '#63e3cd' },
        { id: 'ST2', x: 118, y: 42, color: '#63e3cd' },
        { id: 'Левая сторона', x: 118, y: 92, color: '#f4c24d' },
        { id: 'Колея (справа)', x: 184, y: 112, color: '#f0645a' },
      ],
    },
    nodeLabels: {
      MEAS_BASE_A_PRISM: 'База A (0;0) · призма',
      MEAS_BASE_B_PRISM: 'База B (12;16) · призма',
      MEAS_PARTNER_PRISM: 'Веха напарника · призма',
      MEAS_STAKE_W1: 'Забитая риска W1 (PK10)',
      MEAS_STAKE_W2: 'Забитая риска W2 (PK15)',
      MEAS_WITNESS_STAKE: 'Выносная риска',
    },
    assets: [
      { id: 'e03-playable', file: 'kits/kit-e03-playable-optical.glb', raycastable: true },
      { id: 'e03-decor', file: 'kits/kit-e03-decor.glb', raycastable: false },
      { id: 'e03-haul-delineators', file: 'kits/e03-haul-lane-delineators.glb', raycastable: false },
      { id: 'e03-prism', file: 'kits/kit-e03-prism-optical.glb', positionENU: [-52.0, 1.0, 0.0], visible: true, raycastable: true },
      { id: 'e03-stake-w1', file: 'kits/kit-e03-stake-optical.glb', positionENU: [-54.0, -2.0, -10.0], visible: false, raycastable: true },
      { id: 'e03-stake-w2', file: 'kits/kit-e03-stake-optical.glb', positionENU: [-54.0, -2.0, -10.0], visible: false, raycastable: true },
    ],
    overviewCam: { position: [-65.0, -6.5, 11.2], target: [-48.0, 7.5, 0.6], fov: 48 },
    closeCam: { position: [-60.3, 0.1, 2.2], target: [-58.0, 2.0, 1.35], fov: 42 },
  },
};
