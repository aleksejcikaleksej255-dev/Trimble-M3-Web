/* Complete Russian foreman briefs, physical landmarks, dimensions/tolerances, SVG diagrams
 * & mode-aware help for ALL 17 playable GeoLab Career missions (VIS-07 Variant B chronology).
 *
 * Instrument assignments strictly match real `specs-06-10.mjs`:
 *   F01:M3, F02:SOUTH, E01:FOCUS, E02:Nikon, E03:FOCUS,
 *   F03:FOCUS, F04:FOCUS, F05:FOCUS,
 *   E04:M3, E06:SOUTH, F06:FOCUS, F07:SOUTH, F08:SOUTH,
 *   U01:FOCUS, U02:SOUTH, U03:FOCUS, U04:Nikon
 */

export const VARIANT_B_ORDER = Object.freeze([
  'F01', 'F02', 'E01', 'E02', 'E03', 'F03', 'F04', 'F05',
  'E04', 'E06', 'F06', 'F07', 'F08',
  'U01', 'U02', 'U03', 'U04',
  'F09', 'F10', 'F11',
]);
export const FIRST_TWENTY_ORDER = VARIANT_B_ORDER;

export const MISSION_BRIEFS = Object.freeze([
  {
    ordinal: 1, id: 'F01', stationId: 'K1', instrument: 'Trimble M3', instrumentKey: 'M3',
    title: 'Проверка опорных знаков',
    task: 'Проверьте опорные знаки до разбивки осей: со станции K1 снимите K2, K3 и K4, затем перейдите на K4 и повторите K2 и K3.',
    landmark: 'K2 — у восточного ограждения возле двух низких секций; K3 — у северного ограждения; K4 — у западного ограждения.',
    acceptedNote: 'Опорная сеть проверена — открыта дорога к площадке и репер Rp-А.',
    dimensions: 'Допуск отклонения ≤ 15 мм · 5 контрольных наблюдений',
    jobHint: 'MENU → Проекты → Нов → F4 до экрана 3/3 → «Создать» (F2). Затем наведитесь на K2 и нажмите MEAS / ENT.',
    practiceHint: 'Начните с K2 для ориентирования, затем снимите K3 и K4 с K1 и повторите K2 и K3 со станции K4.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><line x1="56" y1="88" x2="210" y2="54" stroke="#f4ca74" stroke-dasharray="4 3"/><line x1="56" y1="88" x2="120" y2="26" stroke="#7ab8d9" stroke-dasharray="4 3"/><line x1="56" y1="88" x2="40" y2="28" stroke="#7ab8d9" stroke-dasharray="4 3"/><circle cx="56" cy="88" r="7" fill="#f4ca74"/><text x="48" y="108" fill="#f4ca74" font-size="11">K1</text><circle cx="210" cy="54" r="6" fill="#5bd19a"/><text x="218" y="58" fill="#ecf4f6" font-size="11">K2</text><circle cx="120" cy="26" r="6" fill="#5bd19a"/><text x="128" y="30" fill="#ecf4f6" font-size="11">K3</text><circle cx="40" cy="28" r="6" fill="#5bd19a"/><text x="48" y="32" fill="#ecf4f6" font-size="11">K4</text></svg>',
  },
  {
    ordinal: 2, id: 'F02', stationId: 'S1', instrument: 'SOUTH DL-202', instrumentKey: 'SOUTH',
    title: 'Передача высоты на репер Б',
    task: 'Передайте отметку (высоту) от исходного репера Rp-А на рабочий репер Rp-Б двумя установками S1 и S2 через связующую точку. Репер — закреплённый высотный знак; связующая точка — промежуточная рейка, которую нельзя сдвигать при переносе нивелира.',
    landmark: 'Rp-А — исходный знак у подъезда; TP — связующая рейка в середине хода; Rp-Б — рабочий репер на площадке.',
    acceptedNote: 'Высота передана на Rp-Б — закреплены контрольные отметки и въезд.',
    dimensions: 'Rp-А 101,250 м · Rp-Б 100,526 м · Невязка хода ≤ 4 мм · 4 отсчёта (задняя/передняя × 2)',
    jobHint: 'Откройте 1.Measure → 3.Leveling → 1.Auto save. Введите номер проекта и нажмите ENT. На BS GH? введите 101 DIST 250 и нажмите ENT. На S1 снимите заднюю (BS) на Rp-А и переднюю (FS) на TP.',
    practiceHint: 'Не сдвигайте рейку TP между установками S1 и S2; уравняйте ход по длинам плеч.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><line x1="28" y1="78" x2="232" y2="78" stroke="#3a596c" stroke-width="2"/><circle cx="36" cy="78" r="6" fill="#5bd19a"/><text x="20" y="100" fill="#ecf4f6" font-size="11">Rp-А</text><circle cx="82" cy="54" r="6" fill="#f4ca74"/><text x="74" y="42" fill="#f4ca74" font-size="11">S1</text><circle cx="130" cy="78" r="6" fill="#7ab8d9"/><text x="122" y="100" fill="#ecf4f6" font-size="11">TP</text><circle cx="176" cy="54" r="6" fill="#f4ca74"/><text x="168" y="42" fill="#f4ca74" font-size="11">S2</text><circle cx="224" cy="78" r="6" fill="#5bd19a"/><text x="208" y="100" fill="#ecf4f6" font-size="11">Rp-Б</text></svg>',
  },
  {
    ordinal: 3, id: 'E01', stationId: 'ST1', instrument: 'FOCUS 6+', instrumentKey: 'FOCUS',
    title: 'Чистая ширина проезда',
    task: 'Измерьте внутренние кромки проезда в двух поперечных сечениях и определите минимальную свободную ширину для спецтехники. Сравниваем ширину в двух местах: техника должна пройти даже в самом узком. После исправления повторите измерения, а не принимайте старые данные.',
    landmark: 'Въездные ворота на подъездной дороге: снимите внутренние грани стоек в ближнем и дальнем створе.',
    acceptedNote: 'Проезд расширен и проверен — смонтирована общая пешеходная галерея.',
    dimensions: 'Требуемый проезд 7,000 м · проверка двух сечений',
    jobHint: 'MENU → Проекты → MSR1. Создайте рабочий проект (до 8 символов) и подтвердите ENT.',
    practiceHint: 'Снимите по две противоположные внутренние кромки в двух поперечниках без отражателя.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><rect x="70" y="20" width="12" height="80" fill="#566873"/><rect x="178" y="20" width="12" height="80" fill="#566873"/><line x1="82" y1="42" x2="178" y2="42" stroke="#f4ca74" stroke-width="2"/><line x1="82" y1="78" x2="178" y2="78" stroke="#7ab8d9" stroke-width="2"/><text x="108" y="36" fill="#f4ca74" font-size="10">Сечение 1</text><text x="108" y="94" fill="#7ab8d9" font-size="10">Сечение 2</text></svg>',
  },
  {
    ordinal: 4, id: 'E02', stationId: 'ST1', instrument: 'Nikon Nivo', instrumentKey: 'Nikon',
    title: 'Просвет под галереей',
    task: 'Проверьте габарит проезда под пешеходной галереей: снимите покрытие и нижнюю грань балки в одной вертикали для двух сечений. Так выясняем, пройдёт ли высокая машина под балкой. Если цель перекрыта, не записывайте ложный отсчёт: закройте сообщение Nikon клавишей ESC и повторите после устранения помехи.',
    landmark: 'Пешеходная галерея рядом с въездом: две контрольные вертикали под нижней балкой перекрытия.',
    acceptedNote: 'Габарит галереи подтверждён — подготовлен обход и контур переноса забора.',
    dimensions: 'Минимальный габарит 4,450 м · 2 вертикальных створа',
    jobHint: 'MENU → Проекты → MSR1. Заведите проект до 8 символов и подтвердите ENT.',
    practiceHint: 'Цельтесь точно в нижнюю грань балки (не в верхний фланец) и повторите критический створ.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><rect x="40" y="24" width="180" height="14" fill="#6b7e8a"/><line x1="40" y1="96" x2="220" y2="96" stroke="#8b7355" stroke-width="4"/><line x1="95" y1="38" x2="95" y2="96" stroke="#f4ca74" stroke-dasharray="4 3"/><line x1="165" y1="38" x2="165" y2="96" stroke="#7ab8d9" stroke-dasharray="4 3"/><text x="100" y="68" fill="#f4ca74" font-size="11">H₁</text><text x="170" y="68" fill="#7ab8d9" font-size="11">H₂</text></svg>',
  },
  {
    ordinal: 5, id: 'E03', stationId: 'ST1', instrument: 'FOCUS 6+', instrumentKey: 'FOCUS',
    title: 'Перенос временного ограждения',
    task: 'Сохраните линию ограждения при переносе: вынесите две контрольные риски со смещением влево и проверьте восстановленную линию. Риски сохраняют положение исходной линии, даже если ограда исчезнет. При восстановлении переносите на обратную сторону на то же расстояние; контролируйте оба конца.',
    landmark: 'Временное ограждение вдоль въезда: базовые знаки A и B и две выносные риски слева от линии.',
    acceptedNote: 'Ограждение перенесено — площадка готова к базовой съёмке рельефа.',
    dimensions: 'База A–B = 20,000 м · перенос 2 м + выноски 1 м',
    jobHint: 'Используйте уже созданный проект FOCUS или откройте его через MENU → Проекты.',
    practiceHint: 'Контролируйте сторону смещения (влево от A→B) и перпендикулярное отстояние.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><line x1="40" y1="88" x2="220" y2="88" stroke="#6b7e8a" stroke-width="3"/><line x1="40" y1="60" x2="220" y2="60" stroke="#f4ca74" stroke-width="2" stroke-dasharray="5 3"/><line x1="40" y1="34" x2="220" y2="34" stroke="#5bd19a" stroke-width="2" stroke-dasharray="3 3"/><text x="44" y="106" fill="#c4d2da" font-size="10">База A → B (20 м)</text><text x="44" y="54" fill="#f4ca74" font-size="10">Линия −2 м</text><text x="44" y="28" fill="#5bd19a" font-size="10">Риски −1 м</text></svg>',
  },
  {
    ordinal: 6, id: 'F03', stationId: 'S1', instrument: 'FOCUS 6+', instrumentKey: 'FOCUS',
    title: 'Исходная съёмка рельефа',
    task: 'Выполните базовую съёмку PRE (поверхность грунта до выемки) со структурными линиями: бровка — верхний перелом откоса, подошва — нижняя граница откоса. Сохранённая исходная поверхность нужна для расчёта объёма выемки. Снимите все заданные точки и отдельно контрольную отметку; сопоставьте её с моделью.',
    landmark: 'Участок карты Б: неровная бровка, подошва насыпи, край бетонного покрытия и контрольный колодец.',
    acceptedNote: 'Базовый рельеф PRE снят — расставлены маркеры зоны работ.',
    dimensions: 'Модель PRE · поверхность до выемки, привязка к исходной сети',
    jobHint: 'Откройте рабочий проект FOCUS 6+, сориентируйтесь на исходную марку и снимайте коды переломов.',
    practiceHint: 'Не пропускайте бровку и подошву откоса — по модели PRE позже считается объём выемки.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><polyline points="20,86 76,84 112,50 182,48 240,76" fill="none" stroke="#c89e64" stroke-width="3"/><circle cx="76" cy="84" r="4" fill="#f4ca74"/><circle cx="112" cy="50" r="4" fill="#f4ca74"/><circle cx="182" cy="48" r="4" fill="#f4ca74"/><text x="118" y="38" fill="#ecf4f6" font-size="10">Бровка PRE</text></svg>',
  },
  {
    ordinal: 7, id: 'F04', stationId: 'K1', instrument: 'FOCUS 6+', instrumentKey: 'FOCUS',
    title: 'Разбивка осей здания',
    task: 'Вынесите главные оси здания на обноску за зоной земляных работ и проверьте их с независимой станции. Обноски сохраняют оси вне котлована, когда исходная разметка будет уничтожена. Проверьте угол бригады, закрепите все пять обносок, затем измерьте контрольные с K4.',
    landmark: 'Обноски главных осей по периметру будущего здания и контрольные пункты за зоной работ.',
    acceptedNote: 'Оси закреплены на обносках за границей будущей выемки.',
    dimensions: 'Контроль от принятых опор (прибор FOCUS 6+)',
    jobHint: 'Сориентируйтесь по принятой базе в FOCUS 6+ и фиксируйте свежий замер для каждой обноски.',
    practiceHint: 'Спорную опору использовать нельзя; проверяйте остатки со второй станции.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><rect x="74" y="30" width="112" height="60" fill="none" stroke="#7ab8d9" stroke-width="2"/><line x1="50" y1="30" x2="210" y2="30" stroke="#f4ca74" stroke-dasharray="4 3"/><line x1="50" y1="90" x2="210" y2="90" stroke="#f4ca74" stroke-dasharray="4 3"/><line x1="74" y1="16" x2="74" y2="104" stroke="#f4ca74" stroke-dasharray="4 3"/><line x1="186" y1="16" x2="186" y2="104" stroke="#f4ca74" stroke-dasharray="4 3"/></svg>',
  },
  {
    ordinal: 8, id: 'F05', stationId: 'ST1', instrument: 'FOCUS 6+', instrumentKey: 'FOCUS',
    title: 'Выноски ограждения котлована',
    task: 'Закрепите вынесенный угол ограждения за пределами земляных работ и подтвердите обе грани независимой проверкой. Четыре выноски сохраняют обе линии угла после выемки. Закрепите каждую новым замером и только затем независимо проверьте обе пары.',
    landmark: 'Ограждение будущего котлована: выносные пары на гранях с отступами 3 м и 4 м.',
    acceptedNote: 'Выноски ограждения подтверждены — открыта подготовка площадки складирования.',
    dimensions: 'Две ортогональные грани · отступы 3 м и 4 м',
    jobHint: 'Каждая вынесенная точка подтверждается свежим измерением в FOCUS 6+.',
    practiceHint: 'Соблюдайте знак смещения и сторону относительно линии котлована; проверьте обе пары со ST2.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><rect x="86" y="40" width="110" height="52" fill="#2c241b" stroke="#8b7355"/><line x1="66" y1="26" x2="196" y2="26" stroke="#5bd19a" stroke-width="2"/><line x1="66" y1="26" x2="66" y2="92" stroke="#5bd19a" stroke-width="2"/><text x="95" y="20" fill="#5bd19a" font-size="10">Выноска v = −3 м</text><text x="16" y="64" fill="#5bd19a" font-size="10">u=−4</text></svg>',
  },
  {
    ordinal: 9, id: 'E04', stationId: 'ST1', instrument: 'Trimble M3', instrumentKey: 'M3',
    title: 'Площадка складирования',
    task: 'Снимите реальную границу западной площадки складирования по порядку углов, определите площадь и сохраните архив проекта в M3. Площадь нужна, чтобы рассчитать, сколько материалов поместится. Измерьте контуры, вычислите полезную площадь и проверьте восстановление нативного архива.',
    landmark: 'Западная терраса площадки: контур хранения материалов и труб.',
    acceptedNote: 'Площадка складирования утверждена — материалы разложены по границе.',
    dimensions: 'Безотражательный режим (DR) · архив для резервной копии',
    jobHint: 'Задайте уникальные имена и коды точек. Экспорт архива выполняется из меню передачи M3.',
    practiceHint: 'Обойдите контур площадки строго по порядку, чтобы полигон не самопересекался.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><polygon points="56,30 198,26 208,90 48,84" fill="#2d3b32" stroke="#f4ca74" stroke-width="2"/><text x="96" y="64" fill="#ecf4f6" font-size="11">Склад · S</text></svg>',
  },
  {
    ordinal: 10, id: 'E06', stationId: 'S1', instrument: 'SOUTH DL-202', instrumentKey: 'SOUTH',
    title: 'Профиль временного пандуса',
    task: 'Проверьте уклон каждого участка временного пандуса до заезда техники. Средний уклон не заменяет проверку переломов. Короткий крутой участок может быть опасным, даже если средний уклон нормальный. Вычислите уклон каждого участка и примите решение по измеренному профилю.',
    landmark: 'Временный грунтовый пандус: исходная марка и точки перелома вдоль съезда.',
    acceptedNote: 'Профиль пандуса записан в проект.',
    dimensions: 'Каждый пролёт оценивается отдельно',
    jobHint: 'Снимите исходный репер и последовательно все точки перелома пандуса.',
    practiceHint: 'Отдельно проверьте нижний, средний и верхний участки после исправления профиля.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><polyline points="24,88 92,82 162,48 236,34" fill="none" stroke="#f4ca74" stroke-width="3"/><circle cx="92" cy="82" r="4" fill="#7ab8d9"/><circle cx="162" cy="48" r="4" fill="#7ab8d9"/><text x="108" y="88" fill="#ecf4f6" font-size="10">Уклон по участкам</text></svg>',
  },
  {
    ordinal: 11, id: 'F06', stationId: 'S1', instrument: 'FOCUS 6+ 5″', instrumentKey: 'FOCUS',
    title: 'Баланс выемки карты Б',
    task: 'Снимите поверхность POST после выемки и сопоставьте её с сохранённой моделью PRE из этапа F03 для подсчёта объёма. Сравнение высот PRE и POST показывает объём удалённого и насыпанного грунта; участок без исходного покрытия нельзя считать нулевым.',
    landmark: 'Выкопанная карта Б внутри закреплённого ограждения.',
    acceptedNote: 'Объём выемки подписан — переход к глубокому котловану.',
    dimensions: 'PRE из F03 + съёмка POST · расчёт объёма',
    jobHint: 'Проверьте границы покрытия поверхности перед расчётом объёма.',
    practiceHint: 'Не включайте в расчёт непроверенные зоны за контуром карты Б.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><polyline points="24,42 236,42" stroke="#7ab8d9" stroke-dasharray="5 3"/><polyline points="24,42 68,44 92,84 172,84 196,44 236,42" fill="#2c241b" stroke="#f4ca74" stroke-width="2"/><text x="104" y="34" fill="#7ab8d9" font-size="10">PRE</text><text x="112" y="70" fill="#f4ca74" font-size="10">ΔV</text></svg>',
  },
  {
    ordinal: 12, id: 'F07', stationId: 'L1', instrument: 'SOUTH DL-202', instrumentKey: 'SOUTH',
    title: 'Отметка на дне котлована',
    task: 'Передайте отметку на дно котлована двумя независимыми ходами и выполните проверку резервной копии архива E04 перед обслуживанием M3. Два независимых хода нужны, чтобы обнаружить ошибку переноса высоты. Сравните результаты, закрепите рабочий репер RB-L и проверьте архив до обслуживания.',
    landmark: 'Укреплённый котлован и нижний репер RB-L на дне выемки.',
    acceptedNote: 'Отметка RB-L закреплена внизу — можно проверять ровность дна.',
    dimensions: 'Два хода + подтверждённое восстановление архива E04',
    jobHint: 'Примите допуски, завершите оба нивелирных хода и выполните цикл выгрузка → проверка → восстановление.',
    practiceHint: 'Сравните расхождение двух независимых ходов до закрепления рабочего репера RB-L.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><polyline points="26,34 86,34 110,88 186,88" fill="none" stroke="#f4ca74" stroke-width="2"/><polyline points="26,34 186,34 186,88" fill="none" stroke="#5bd19a" stroke-dasharray="4 3"/><text x="122" y="78" fill="#ecf4f6" font-size="10">RB-L</text></svg>',
  },
  {
    ordinal: 13, id: 'F08', stationId: 'L-F08', instrument: 'SOUTH DL-202', instrumentKey: 'SOUTH',
    title: 'Ровность дна котлована',
    task: 'От рабочего репера RB-L проверьте четыре точки дна котлована, отметьте участки доработки и повторите съёмку после исправления. Дно должно быть на проектной отметке перед следующим этапом. По серии ДО определите отклонения, после исправления убедитесь по новой серии, что все четыре точки в допуске.',
    landmark: 'Четыре контрольные точки на дне котлована от репера RB-L.',
    acceptedNote: 'Дно котлована принято — возведён каркас до рабочего горизонта Г06.',
    dimensions: '4 точки дна · проверка ДО и ПОСЛЕ',
    jobHint: 'Привяжитесь к принятой отметке RB-L из F07.',
    practiceHint: 'Завершите серию ДО, подтвердите доработку и выполните контрольные отсчёты ПОСЛЕ.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><rect x="52" y="28" width="156" height="64" fill="#2c241b" stroke="#8b7355"/><circle cx="88" cy="48" r="5" fill="#f4ca74"/><circle cx="172" cy="48" r="5" fill="#f4ca74"/><circle cx="88" cy="74" r="5" fill="#f4ca74"/><circle cx="172" cy="74" r="5" fill="#5bd19a"/></svg>',
  },
  {
    ordinal: 14, id: 'U01', stationId: 'D1', instrument: 'FOCUS 6+', instrumentKey: 'FOCUS',
    title: 'Монтажный горизонт 18 × 12 м',
    task: 'На готовом рабочем настиле Г06 перенесите систему осей, проверьте прямоугольник 18 × 12 м и диагональ с независимым контролем направления. На новом этаже важно перенести знакомые оси, не развернув их случайно. Измерьте стороны и диагональ, проверьте внешнюю марку независимо.',
    landmark: 'Рабочий настил Г06 (5-й этаж): углы прямоугольника 18 × 12 м и внешняя контрольная точка EXT_CTRL.',
    acceptedNote: 'Система осей на настиле Г06 принята — установлены контрольные марки.',
    dimensions: '18,000 × 12,000 м · диагональ 21,633 м · допуск ≤ 6 мм',
    jobHint: 'Используйте FOCUS 6+: выполните независимый контроль направления с внешней точки.',
    practiceHint: 'Не перепутайте стороны прямоугольника и сверьте контрольную точку EXT_CTRL.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><rect x="52" y="24" width="156" height="72" fill="none" stroke="#f4ca74" stroke-width="2"/><line x1="52" y1="24" x2="208" y2="96" stroke="#7ab8d9" stroke-dasharray="4 3"/><text x="112" y="18" fill="#f4ca74" font-size="10">18,0 м</text><text x="16" y="64" fill="#f4ca74" font-size="10">12 м</text></svg>',
  },
  {
    ordinal: 15, id: 'U02', stationId: 'FWD-1', instrument: 'SOUTH DL-202', instrumentKey: 'SOUTH',
    title: 'Передача отметки на 6-й горизонт',
    task: 'Передайте высоту от исходной марки на стене на рабочий репер монтажного настила прямым и обратным ходом. Прямой и обратный ход независимо переносят отметку; сравнение выявляет невязку. Отличайте реальную отметку репера от проектного горизонта.',
    landmark: 'Исходная марка на стене у башни и рабочий репер РП-6 на настиле.',
    acceptedNote: 'Отметка РП-6 подтверждена прямым и обратным ходом.',
    dimensions: 'Невязка прямого и обратного хода ≤ 4 мм',
    jobHint: 'Снимайте чёткий отсчёт по рейке только после точной фокусировки.',
    practiceHint: 'Контролируйте замыкание прямого и обратного хода перед сдачей отметки РП-6.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><line x1="40" y1="90" x2="40" y2="24" stroke="#6b7e8a" stroke-width="6"/><line x1="40" y1="36" x2="216" y2="36" stroke="#f4ca74" stroke-width="2"/><text x="52" y="30" fill="#f4ca74" font-size="10">РП-6</text><text x="52" y="88" fill="#c4d2da" font-size="10">+3,6 м ход</text></svg>',
  },
  {
    ordinal: 16, id: 'U03', stationId: 'S1', instrument: 'FOCUS 6+', instrumentKey: 'FOCUS',
    title: 'Разбивка ряда колонн',
    task: 'От принятой отметки РП-6 вынесите и проверьте риски осей колонн с двух станций до установки щитов опалубки. Выноски сохраняют центр колонны после монтажа. Найдите пересечения осей, передайте бригаде обратную поправку и повторите контроль с другой станции.',
    landmark: 'Ряд колонн на настиле Г06: станции S1 и S2 с общими ориентирами.',
    acceptedNote: 'Риски ряда колонн закреплены — можно проверять щит опалубки.',
    dimensions: 'Привязка к принятой отметке U02 · 2 станции',
    jobHint: 'Проверьте ориентирование на каждой станции перед нанесением рисок.',
    practiceHint: 'Закрепляйте выноски там, где они сохранятся после монтажа арматуры.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><line x1="30" y1="60" x2="230" y2="60" stroke="#f4ca74" stroke-dasharray="4 3"/><rect x="58" y="48" width="20" height="24" fill="#566873"/><rect x="120" y="48" width="20" height="24" fill="#566873"/><rect x="182" y="48" width="20" height="24" fill="#566873"/></svg>',
  },
  {
    ordinal: 17, id: 'U04', stationId: 'S1', instrument: 'Nikon Nivo', instrumentKey: 'Nikon',
    title: 'Вертикальность щита опалубки',
    task: 'До бетонирования проверьте наклон щита K1 в нижнем и верхнем сечениях с двух станций; после регулировки повторите съёмку. Сравнение центра нижнего и верхнего сечений показывает наклон щита. Измеряйте плоскости, вычислите вектор смещения, повторите после регулировки.',
    landmark: 'Щит опалубки K1 на рабочем настиле: запад/юг со S1, восток/север со S2.',
    acceptedNote: 'Вертикальность щита K1 принята — переходим к нижней станции под распорками.',
    dimensions: 'Между сечениями 4,000 м · допуск ≤ 10 мм',
    jobHint: 'Безотражательный режим (MSR2): снимайте именно плоскости граней, а не крепёжный болт.',
    practiceHint: 'Вычитайте подписанный отступ от координат грани; усредняйте две оценки по оси.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><polygon points="106,96 146,96 154,24 114,24" fill="#465864" stroke="#f4ca74" stroke-width="2"/><line x1="106" y1="96" x2="106" y2="24" stroke="#5bd19a" stroke-dasharray="3 3"/><text x="164" y="64" fill="#f4ca74" font-size="10">Δ ≤ 10 мм</text></svg>',
  },
  {
    ordinal: 18, id: 'F09', stationId: 'L-F09', instrument: 'SOUTH DL-202 + FOCUS 6+', instrumentKey: 'SOUTH',
    title: 'Новая станция под распорками',
    task: 'Передайте высоту от нижнего репера RB-L на новую станцию S, проверьте перекрытие на S0, перенесите прибор на S и выполните обратную засечку по W1–W3 с независимым контролем W4. Нужны координаты и высота безопасной новой станции. Измерьте высоту, пройдите контроль перекрытия, выполните засечку и проверьте W4 независимо.',
    landmark: 'Нижний репер RB-L, стальная распорка на линии S0 → W4, отражатели W1–W4 вокруг котлована.',
    acceptedNote: 'Новая станция S закреплена под распорками — каркас 5 этажей сохранён без скачка.',
    dimensions: 'Нивелирный ход SOUTH + засечка FOCUS по 3 маркам + независимый контроль W4',
    jobHint: 'Сначала снимите RB-L и S-height в SOUTH, затем проверьте распорку с S0, перейдите на S и выберите актуальную ревизию каталога.',
    practiceHint: 'Проверяйте невязку независимой марки W4: старая ревизия каталога не должна приниматься.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><line x1="36" y1="88" x2="128" y2="62" stroke="#f4ca74" stroke-dasharray="4 3"/><line x1="128" y1="62" x2="220" y2="30" stroke="#7ab8d9" stroke-dasharray="4 3"/><line x1="128" y1="62" x2="205" y2="90" stroke="#7ab8d9" stroke-dasharray="4 3"/><line x1="168" y1="20" x2="188" y2="76" stroke="#d97a6c" stroke-width="4"/><circle cx="36" cy="88" r="5" fill="#5bd19a"/><text x="20" y="106" fill="#ecf4f6" font-size="10">RB-L</text><circle cx="128" cy="62" r="6" fill="#f4ca74"/><text x="122" y="80" fill="#f4ca74" font-size="10">S</text><circle cx="220" cy="30" r="5" fill="#5bd19a"/><text x="228" y="34" fill="#ecf4f6" font-size="10">W1–W4</text></svg>',
  },
  {
    ordinal: 19, id: 'F10', stationId: 'S', instrument: 'FOCUS 6+', instrumentKey: 'FOCUS',
    title: 'Центры свай, не центры краски',
    task: 'Со станции S сориентируйтесь на W2, вынесите и закрепите центры свай P01/P02 и четыре выноски (P01A/B, P02A/B). После потери краски на P02 перейдите на S2, сориентируйтесь на W4 и восстановите P02 по выноскам. Выноски дают восстановить центр сваи, даже если краска стёрлась. Сначала закрепите оба центра и четыре выноски, затем восстановите P02 с новой станции по измеренным приращениям.',
    landmark: 'Станции S и S2 у свайного поля, отражатели W2 и W4, выноски P01A/B и P02A/B.',
    acceptedNote: 'Плановые центры свай проверены и восстановлены — доступные этапы №1–19 приняты.',
    dimensions: '9 реальных наблюдений FOCUS · восстановление P02 по двум выноскам · проверка межосевого расстояния',
    jobHint: 'Откройте актуальную ревизию, сориентируйтесь на W2, перемещайте веху по схеме и фиксируйте вертикально перед каждым измерением MSR1.',
    practiceHint: 'После потери краски P02 ориентируйте S2 на W4 и используйте координаты выносок P02A/P02B с их приращениями.',
    diagram: '<svg viewBox="0 0 260 120"><rect x="4" y="4" width="252" height="112" rx="10" fill="#0d1922" stroke="#2c4454"/><circle cx="76" cy="60" r="10" fill="none" stroke="#f4ca74" stroke-width="2"/><circle cx="76" cy="60" r="3" fill="#f4ca74"/><text x="64" y="84" fill="#f4ca74" font-size="10">P01</text><circle cx="184" cy="60" r="10" fill="none" stroke="#5bd19a" stroke-dasharray="3 2" stroke-width="2"/><circle cx="184" cy="60" r="3" fill="#5bd19a"/><text x="172" y="84" fill="#5bd19a" font-size="10">P02</text><line x1="154" y1="60" x2="214" y2="60" stroke="#7ab8d9" stroke-dasharray="3 3"/><line x1="184" y1="30" x2="184" y2="90" stroke="#7ab8d9" stroke-dasharray="3 3"/><text x="192" y="34" fill="#c4d2da" font-size="9">A/B</text></svg>',
  },
  {
    ordinal:20,id:'F11',stationId:'S',instrument:'FOCUS 6+ и SOUTH DL-202',instrumentKey:'FOCUS',
    title:'Исполнительная съёмка свай',
    task:'Проверьте положение двух оголовков и их отметки перед дальнейшими работами. Плановое положение и отметка проверяются отдельно: ошибка в одной координате не означает автоматический брак второй. По реальным замерам вычислите отклонения и вынесите отдельные решения.',
    landmark:'На дне котлована найдите W2 и оголовок P01. Вторую сваю контролируют с двух станций.',
    dimensions:'План · 25 мм. Высота · ±10 мм.',
    practiceHint:'По противоположным кромкам определите центр P01. Для P02 сопоставьте два независимых направления.',
    jobHint:'Ориентируйтесь по призме в MSR1, бетон снимайте в MSR2. Замкните оба нивелирных хода на RB-L.',
    diagram:'',acceptedNote:'Решение по каждой свае занесено в проект.'
  },
]);

export function getMissionBrief(ordinalOrId) {
  return typeof ordinalOrId === 'number'
    ? MISSION_BRIEFS.find((m) => m.ordinal === ordinalOrId) || MISSION_BRIEFS[0]
    : MISSION_BRIEFS.find((m) => m.id === ordinalOrId) || MISSION_BRIEFS[0];
}

// Called only after the career core has accepted the saved journal. Signing the
// survey is not the same as signing off the ramp or a later repair.
export function getE06AcceptedNote(project) {
  const result = project?.lateReceipts?.E06?.journal?.receipt;
  const profile = result?.profile;
  const verdict = profile?.decision;
  if (!result?.accepted || result.missionId !== 'E06' || result.projectId !== project?.projectId ||
      !['ACCEPT', 'HOLD_FIRST_4M'].includes(verdict)) return getMissionBrief('E06').acceptedNote;
  const grades = profile.gradesPercent;
  const measured = Array.isArray(grades) && grades.length === 2 && grades.every(Number.isFinite)
    ? 'Уклоны 0–4 м и 4–10 м: ' + grades.map(g => g.toLocaleString('ru-RU', {maximumFractionDigits: 2}) + ' %').join(' и ') + '. '
    : '';
  return measured + (verdict === 'HOLD_FIRST_4M'
    ? 'Проезд закрыт. Первые 4 м нужно исправить и измерить повторно.'
    : 'Оба измеренных участка в допуске 3 %.');
}
