/* Defaults, photo sections, quick captions and standard house-style text. Edit freely. */
(function (g) {
  g.APP_VERSION = '4.6.2';
  const N = '–';

  const JOB_TYPES = {
    DD: { label: 'Dry Dock', attendance: 'Installation and inspection' },
    RCV: { label: 'Recommission (RCV)', attendance: 'Recommissioning' },
    INS: { label: 'Inspection', attendance: 'Inspection' },
  };
  /** The kinds of visit offered when starting a report: which report layout each uses, its attendance type and its Purpose wording. */
  const VISITS = [
    { key: 'RCV', label: 'Recommissioning', hint: 'Wet checks after a dry dock or repair', type: 'RCV', attendance: 'Recommissioning' },
    { key: 'INS', label: 'Inspection', hint: 'Routine inspection and wet checks', type: 'INS', attendance: 'Inspection' },
    { key: 'DD', label: 'Dry dock', hint: 'Hull equipment, cofferdams, undocking tests', type: 'DD', attendance: 'Installation and inspection' },
    { key: 'PDI', label: 'Pre-docking inspection', hint: 'Checks before the vessel goes into dry dock', type: 'INS', attendance: 'Pre-docking inspection' },
    { key: 'DVC', label: 'Diver change', hint: 'Anodes exchanged by divers, then reconnected', type: 'RCV', attendance: 'Diver change' },
    { key: 'SV', label: 'Service or fault finding', hint: 'Health check or a reported fault', type: 'INS', attendance: 'Service (health check)' },
    { key: 'SUR', label: 'Survey', hint: 'Condition survey of the systems', type: 'INS', attendance: 'Survey' },
  ];
  const ATTENDANCE_OPTIONS = ['Installation and inspection', 'Dry dock inspection', 'Recommissioning', 'Commissioning', 'Inspection', 'Pre-docking inspection', 'Diver change', 'Service (health check)', 'Fault finding', 'Survey'];

  // Photo sections, in report order. "row" = photo + caption row; "index" = Photograph Index grid.
  const PHOTO_SECTIONS = {
    DD: [
      { key: 'iccp_unit', label: 'ICCP control unit', hint: 'Panel open, terminations, fuses', titles: ['ICCP Control Unit', 'ICCP control unit internals'] },
      { key: 'dock_bottom', label: 'Dock bottom inspection', hint: 'Anodes, shields, reference cells as found', titles: ['ICCP anodes', 'Port anode', 'Starboard anode', 'Reference cells', 'Dielectric shield'] },
      { key: 'replacement', label: 'Hull equipment replacement', hint: 'Removal and new equipment fitted (skip if none)', titles: ['Disc anode removal', 'Anode removal', 'New anodes installed', 'New reference cells', 'Dielectric shield applied'] },
      { key: 'cofferdams', label: 'Cofferdams / junction boxes', hint: 'Inside each cofferdam, connections, gaskets', titles: ['Anode cofferdams', 'Reference cell cofferdams', 'Junction boxes'] },
      { key: 'undocking', label: 'Undocking tests', hint: 'Meter readings on the hull equipment cables', titles: ['Resistance checks', 'Insulation test'] },
      { key: 'mgps_unit', label: 'MGPS control unit', hint: 'Panel, settings, terminations', titles: ['MGPS Control Unit'] },
      { key: 'mgps_inspection', label: 'MGPS inspection', hint: 'Anodes in sea chests / strainers', titles: ['Port main engine', 'Starboard main engine', 'Sea chest anodes', 'Strainer anodes', 'Box cooler anodes'] },
      { key: 'mgps_tests', label: 'MGPS output tests', hint: 'Meter on anode cables, panel display', titles: ['MGPS output voltage test', 'MGPS current output checks', 'MGPS display settings'] },
      { key: 'additional', label: 'Additional pictures', hint: 'Anything else, with your own caption', titles: [] },
    ],
    RCV: [
      { key: 'iccp_unit', label: 'ICCP control unit', hint: 'Shown in the System Description', titles: ['ICCP Control Unit'] },
      { key: 'mgps_unit', label: 'MGPS control unit', hint: 'Shown in the System Description', titles: ['MGPS Control Unit'] },
      { key: 'testing', label: 'Testing (Photograph Index)', hint: 'Meter readings, displays', titles: ['Mains input voltage', 'Anode voltage tests', 'Reference cell voltage tests', 'Resistance checks', 'Earth continuity checks', 'Automatic mode display', 'Manual mode display', 'Load share tests', 'System alarm'] },
      { key: 'cofferdams', label: 'Cofferdams (Photograph Index)', hint: '', titles: ['Anode cofferdams inspected', 'Reference cell cofferdams', 'Junction boxes'] },
      { key: 'mgps_inspection', label: 'MGPS inspection (Photograph Index)', hint: 'Control panel, junction boxes, safety caps, anodes', titles: ['MGPS control panel', 'MGPS junction boxes', 'MGPS safety caps', 'MGPS anodes', 'Box cooler anodes'] },
      { key: 'mgps_tests', label: 'MGPS output tests (Photograph Index)', hint: 'Meter on anode cables, panel display', titles: ['MGPS output voltage test', 'MGPS current output checks', 'MGPS display settings'] },
      { key: 'cellplot', label: 'Cell plot (Photograph Index)', hint: '', titles: [`Cell plot ${N} system OFF`, `Cell plot ${N} system ON`] },
      { key: 'additional', label: 'Other (Photograph Index)', hint: 'Custom caption', titles: ['Hull equipment locations (general arrangement)', 'Reference cell location', 'Shaft earthing', 'Rudder stock bonding', 'Removed anode', 'New anode installed by divers', 'mV generator and shorting strap tests'] },
    ],
  };
  PHOTO_SECTIONS.INS = PHOTO_SECTIONS.RCV;

  /** One-tap captions for each photo section (the photo's section decides which are offered). */
  const QUICK_CAPTIONS = {
    iccp_unit: ['Securely mounted, all conductors correctly terminated', 'Good condition internally', 'Large build-up of dust inside the unit', 'No signs of overheating or burning', 'Display and controls working correctly', 'Running in automatic mode', 'Thyristor cables found disconnected', 'Fuses checked – none blown'],
    mgps_unit: ['Securely mounted, all conductors correctly terminated', 'Good condition internally', 'Settings correct for the vessel’s operation', 'Mounted in a high-vibration area', 'Display and indicator lamps working', 'Alarm working correctly'],
    dock_bottom: ['Ample life remaining', 'Wearing evenly and correctly', 'Minimal pitting and wear', 'Dielectric shield intact', 'Dielectric shield damaged – repair required', 'Coated in marine growth', 'Cleaned of marine growth', 'Painted over – to be cleaned before undocking', 'Reference electrode face intact', 'Requires replacement'],
    replacement: ['Old anode removed', 'New anode fitted and connected', 'Dielectric shield renewed', 'Cable gland and seals renewed', 'Cofferdam cleaned before fitting', 'Reference electrode replaced'],
    cofferdams: ['No water ingress, cables secure', 'Dry and clean', 'Cables secure and correctly terminated', 'Signs of water ingress – cleaned and dried', 'Gaskets to be replaced by the crew', 'All cover bolts present and tight', 'Not accessible during this attendance'],
    undocking: ['O.L. – insulation good', 'Low insulation reading – to be investigated', 'Enclosure earth below 0.2 Ω', 'Cables meggered at the cofferdam', 'Tests carried out before undocking'],
    testing: ['Reading within the expected range', 'O.L. – insulation good', 'Earth continuity below 0.2 Ω', 'Low insulation reading – to be investigated', 'Display showing the expected readings', 'Running in automatic mode', 'Load shared evenly between the anodes', 'Alarm activated and reset correctly'],
    cellplot: ['System OFF reading', 'System ON reading', 'Half-cell lowered over the side at the waterline', 'Readings taken port and starboard'],
    mgps_inspection: ['All safety caps in good condition', 'No dirt, damage or water ingress', 'Junction box secure, cables correctly terminated', 'Anodes mounted in the sea chest', 'Anodes mounted in the strainer', 'Ample anode life remaining', 'To be replaced in service when required', 'Gaskets to be replaced by the crew'],
    mgps_tests: ['Output voltage correct on all anodes', 'Displayed current matches the measured current', 'Current measured with a clamp meter', 'Settings correct for “in use”'],
    additional: ['Good condition', 'Securely fitted', 'Shaft earthing assembly in good condition', 'Shaft earthing brushes worn – replacement required', 'Rudder stock bonding cable secure', 'Removed anode', 'New anode installed by divers'],
    default: ['Good condition', 'Securely mounted', 'Requires replacement', 'To be replaced in service when required'],
  };
  const quickCaptions = (sec) => QUICK_CAPTIONS[sec] || QUICK_CAPTIONS.default;


  const STANDARD_RECS = (weeks) => [
    `Leave the ICCP system switched off for ${weeks} weeks after undocking to allow the hull to depolarise and the paint systems to fully cure. After this period, it is recommended that we attend to commission and calibrate the system.`,
    'Observe the MGPS “in use / out of use” settings stated in the manual for maximum anode life.',
    'Always refer to the system manuals before operating the systems.',
  ];

  /** Purpose of Attendance wording for each kind of visit (from past reports). */
  function purposeFor(visit, type, inc) {
    const iccp = inc.iccp, mgps = inc.mgps;
    const sys = [iccp && 'ICCP', mgps && 'MGP'].filter(Boolean).join(' and ') + (iccp && mgps ? ' systems' : ' system');
    const mg = [mgps && '- Inspect the MGP system.', mgps && '- Test the MGP system output.'];
    const L = (intro, items) => [intro, ...items.filter(Boolean), '- Report all findings.'].join('\n');
    if (visit === 'PDI') return L(`The vessel is due to enter dry dock and has requested a pre-docking inspection of its ${sys}. The purpose of this attendance was to:`, [
      iccp && '- Carry out a full range of pre-docking ‘wet checks’ to test the functionality of the ICCP system.',
      iccp && '- Inspect all accessible areas of the ICCP system.', ...mg,
      '- Inspect the ancillary equipment (shaft earthing / rudder stock bonding).']);
    if (visit === 'DVC') return L('A previous attendance found that the ICCP anodes had failed and required exchanging by divers to ensure adequate cathodic protection. The purpose of this attendance was to:', [
      '- Liaise with the divers on the replacement of the ICCP anodes.', '- Connect the newly installed anodes.',
      '- Carry out a full range of commissioning ‘wet checks’ to test the functionality of the ICCP system.',
      '- Inspect all accessible areas of the ICCP system.', ...mg]);
    if (visit === 'SV') return L(`The vessel requested a service attendance on its ${sys}. The purpose of this attendance was to:`, [
      iccp && '- Carry out a full range of system ‘wet checks’, testing voltage, current, load, alarms, and automatic and manual modes.',
      '- Investigate any reported faults and rectify them where possible.',
      iccp && '- Inspect the control unit, all wiring and all accessible cofferdams.', ...mg]);
    if (visit === 'SUR') return L(`The vessel requested a survey of its ${sys}. The purpose of this attendance was to:`, [
      '- Survey and record the condition of all accessible equipment.',
      iccp && '- Carry out a full range of system ‘wet checks’ to confirm the ICCP system is operating correctly.', ...mg]);
    return null;
  }
  function defaultText(type, inc, visit) {
    const iccp = inc.iccp, mgps = inc.mgps;
    const out = defaultTextBase(type, inc);
    const pv = purposeFor(visit, type, inc);
    if (pv) out.purpose = pv;
    return out;
  }
  function defaultTextBase(type, inc) {
    const iccp = inc.iccp, mgps = inc.mgps;
    if (type === 'DD') {
      return {
        purpose: ['The vessel entered dry dock for periodic maintenance and repairs. The purpose of this attendance was to:',
          iccp && '- Inspect all relevant areas of the ICCP system, including the hull equipment and cofferdams.',
          iccp && '- Test and inspect the control unit, including undocking resistance checks of all hull equipment.',
          mgps && '- Inspect the MGPS anodes and control unit.',
          '- Report all findings.'].filter(Boolean).join('\n'),
        findings: '',
        findingsIccp: '', findingsMgps: '', findingsOther: '',
        iccpDesc: '',
        dockBottom: 'A dock bottom inspection was carried out to assess the physical condition of the hull equipment.',
        dockBottomNote: '',
        replacement: '', replacementNote: '',
        cofferdams: '', cofferdamsNote: '',
        undocking: '',
        mgpsDesc: mgps ? '- The expected life span of these anodes is 2 years, depending on use. Please observe the “in use / out of use” settings stated in the manual for maximum life span.' : '',
        mgpsInspection: '', mgpsInspectionNote: '',
        conclusion: '',
        recommendations: STANDARD_RECS(4).filter((r, i) => (i === 0 ? iccp : i === 1 ? mgps : true)).map((r) => '- ' + r).join('\n'),
      };
    }
    const rcv = type === 'RCV';
    return {
      purpose: [rcv ? 'The purpose of this attendance was to:' : 'The purpose of this attendance was to:',
        iccp && `- Carry out a full range of system ‘wet checks’, testing voltage, current, load, alarms, and automatic and manual modes.`,
        iccp && '- Inspect the control unit and all wiring.',
        iccp && '- Inspect all accessible cofferdams.',
        iccp && '- Carry out a cell plot with the system OFF and ON.',
        mgps && '- Inspect the MGPS control unit and anode outputs.',
        '- Report all findings.'].filter(Boolean).join('\n'),
      findings: '',
      findingsIccp: '', findingsMgps: '', findingsOther: '',
      iccpDesc: '', mgpsDesc: '',
      testing: '',
      autoMode: '',
      manualMode: '',
      loadShare: '',
      alarm: '',
      cofferdams: '',
      mgpsInspection: '',
      cellPlot: '',
      conclusion: '',
      recommendations: STANDARD_RECS(4).slice(mgps ? 1 : 2).map((r) => '- ' + r).join('\n'),
    };
  }

  // Text sections shown on the Text step, per job type: [key, label, hint]
  const TEXT_SECTIONS = {
    DD: [
      ['purpose', 'Purpose of Attendance', ''],
      ['findings', 'Findings on Arrival – intro', ''],
      ['findingsIccp', 'Findings – ICCP', 'Bullets with "- "'],
      ['findingsMgps', 'Findings – MGPS', ''],
      ['findingsOther', 'Findings – other systems', 'Start a sub-heading with "## ", e.g. "## Shaft earthing"'],
      ['iccpDesc', 'ICCP System Description – notes', 'Shown under the equipment tables'],
      ['dockBottom', 'Dock Bottom Inspection', ''],
      ['dockBottomNote', 'Dock Bottom – Note callout (after photos)', 'e.g. All ICCP hull equipment to be replaced.'],
      ['replacement', 'Hull Equipment Replacement', 'Leave empty with no photos to omit the section'],
      ['cofferdams', 'Cofferdams', ''],
      ['undocking', 'Undocking Tests – comments', ''],
      ['mgpsDesc', 'MGPS System Description – notes', ''],
      ['mgpsInspection', 'MGPS inspection – other comments', 'Shown after control panel / junction boxes / safety caps / anodes (filled on the Tests page)'],
      ['mgpsTesting', 'MGPS output tests – comments', 'Shown under the MGPS output test results'],
      ['conclusion', 'Conclusion', ''],
      ['recommendations', 'Recommendations', ''],
    ],
    RCV: [
      ['purpose', 'Purpose of Attendance', ''],
      ['iccpDesc', 'ICCP System Description – notes', ''],
      ['mgpsDesc', 'MGPS System Description – notes', ''],
      ['findings', 'Findings on Arrival – intro', ''],
      ['findingsIccp', 'Findings – ICCP', ''],
      ['findingsMgps', 'Findings – MGPS', ''],
      ['findingsOther', 'Findings – other systems', 'Start a sub-heading with "## "'],
      ['testing', 'System testing – comments', 'Shown after the earth continuity table'],
      ['autoMode', 'Automatic mode – comments', ''],
      ['manualMode', 'Manual mode – comments', ''],
      ['loadShare', 'Load share – comments', ''],
      ['alarm', 'System alarm', ''],
      ['cofferdams', 'Cofferdams (and junction boxes)', ''],
      ['mgpsInspection', 'MGPS inspection – other comments', 'Shown after control panel / junction boxes / safety caps / anodes (filled on the Tests page)'],
      ['mgpsTesting', 'MGPS output tests – comments', 'Shown under the MGPS output test results'],
      ['cellPlot', 'Cell plot – comments', ''],
      ['conclusion', 'Conclusion', ''],
      ['recommendations', 'Recommendations', ''],
    ],
  };
  TEXT_SECTIONS.INS = TEXT_SECTIONS.RCV;

  // One-tap standard sentences for each text box (never pre-filled, so nothing claims a result you did not record).
  const STANDARD_TEXT = {
    findings: ['On arrival, I was introduced to the Chief Engineer, who reported no issues or alarms with either system.', 'After reviewing all logs and manuals, I was shown around the vessel to the relevant locations. My initial summary of each system is below.', 'On arrival, I met the Chief Engineer and ETO, who reported no issues or alarms with the systems.', 'Additional wet checks and inspections were then carried out, as detailed in the following sections.'],
    undocking: ['All anode and reference electrode cables showed a good resistance value, indicating that none of the equipment is grounded.'],
    manualMode: ['The reference cell values are correctly influenced by the output current.'],
    loadShare: ['The load is shared evenly between the anodes.'],
    alarm: ['With the system set manually above the alarm setting, the over-protection alarm triggered correctly after 15 minutes.'],
    cofferdams: ['All accessible cofferdams are free from water ingress, with secure and undamaged cables.'],
    cellPlot: ['These results demonstrate that the output current is adequately influencing the hull potential.'],
    autoMode: ['The system was operating correctly in automatic mode, with the reference cell values within the set limits.'],
    mgpsTesting: ['The MGPS was found to be fully operational, with all anode outputs correct.'],
  };

  // MGPS inspection items on the Tests page: one-tap sentences (from the older-style reports).
  const MGPS_INSP_TEXT = {
    panel: ['The control panel was found in good condition and is securely fixed and mounted.', 'The control panel is mounted in a relatively high-vibration area.', 'The conductor connections throughout the panel were checked: each anode cable is terminated in the correct connector block, with all conductors secure.'],
    jbox: ['All junction boxes were free from damage, with secure and correctly terminated cables.', 'All junction boxes were free from damage, with secure and correctly terminated cables (plug system).'],
    caps: ['All safety caps are in good condition, with no dirt, damage or signs of water ingress.'],
    anodes: ['All anodes are mounted vertically in their sea chests and can only be exchanged in dry dock.', 'All anodes are mounted vertically in their sea strainers and can be exchanged in service when required.', 'Anode lifespan is approximately 5 years (depending on use – please observe the “in use / out of use” settings in the system manual).', 'Anode lifespan is approximately 2.5 years (depending on use – please observe the “in use / out of use” settings in the system manual).', 'All anodes have ample life remaining.', 'The anodes are fitted in the box coolers.'],
  };

  // Text sections that belong to one system: with several units each unit gets its own box (unit 1 = key, unit n = key@n-1).
  const UNIT_TEXT = {
    iccpUnits: ['findingsIccp', 'iccpDesc', 'dockBottom', 'dockBottomNote', 'replacement', 'replacementNote', 'cofferdams', 'cofferdamsNote', 'undocking', 'testing', 'autoMode', 'manualMode', 'loadShare', 'alarm'],
    mgpsUnits: ['findingsMgps', 'mgpsDesc', 'mgpsInspection', 'mgpsInspectionNote', 'mgpsTesting'],
  };

  function newTests(type) {
    const RC = g.ReportCore;
    if (type === 'DD') return { undocking: [{ group: 'AFT', rows: [] }] };
    return {
      checklist: RC.CHECKLIST.map((c) => ({ q: c.q, a: c.def })),
      refCount: 2,
      mains: ['A ' + N + ' B', 'A ' + N + ' C', 'B ' + N + ' C', 'A ' + N + ' G', 'B ' + N + ' G', 'C ' + N + ' G'].map((m) => ({ m, v: '' })),
      backEmf: [{ n: '1', emf: '', res: '' }, { n: '2', emf: '', res: '' }],
      refCells: [{ n: '1', pot: '', res: '' }, { n: '2', pot: '', res: '' }],
      earth: ['Negative terminal to ground', 'Enclosure earth to ground', 'Reference cell screen to earth'].map((m) => ({ m, v: '' })),
      auto: { output: '', current: '', voltage: '', refs: ['', ''] },
      manual: [0, 5, 10, 15, 20].map((pct) => ({ pct, v: '', a: '', refs: ['', ''] })),
      loadShare: [{ n: 'Anode 1', a: '' }, { n: 'Anode 2', a: '' }],
      cellPlot: { electrode: 'Zinc', rows: ['Forward', 'Midships', 'Aft'].map((pos) => ({ pos, pOff: '', pOn: '', sOff: '', sOn: '' })) },
    };
  }

  const newHull = () => [['Anode 1 ' + N + ' 2', '', ''], ['Reference electrode 1 ' + N + ' 2', 'Push-in', 'Zinc']];
  const newAnodes = () => [['MG 1 ' + N + ' 2', 'Copper'], ['TC 1 ' + N + ' 2', 'Aluminium']];
  function newJob(type, settings, visitKey, mode) {
    const inc = { iccp: true, mgps: true };
    const visit = VISITS.find((v) => v.key === visitKey) || VISITS.find((v) => v.key === type);
    return {
      id: 'job-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      created: new Date().toISOString(),
      updated: new Date().toISOString(),
      type,
      vessel: { name: '', imo: '' },
      dateStart: new Date().toISOString().slice(0, 10),
      dateEnd: '',
      cover: { customer: '', systems: 'ICCP and MGPS', engineer: settings.engineer || '', location: '', attendanceType: visit ? visit.attendance : JOB_TYPES[type].attendance, yourRef: '', caRef: '' },
      visit: visit ? visit.key : type, mode: mode || 'live',
      include: inc,
      iccpUnits: [{ title: 'ICCP UNIT 1', fields: [['Manufacturer', g.Brand ? g.Brand.get().maker : ''], ['Panel location', ''], ['Serial no.', ''], ['Dated', ''], ['Input', ''], ['Output', '']], hull: newHull() }],
      hullEquipment: [],
      ancillary: [],
      mgpsUnits: [{ title: 'MGPS UNIT 1', fields: [['Panel location', ''], ['Input', ''], ['Output', ''], ['Panel type', ''], ['Serial no.', ''], ['Dated', '']], anodes: newAnodes() }],
      mgpsAnodes: [],
      spares: [],
      text: defaultText(type, inc, visit && visit.key),
      tests: newTests(type),
      photos: [],
      vesselPhotoId: null,
      signoff: {},
      unconfirmed: [],
    };
  }

  const SIGNOFF_FIELDS = [
    ['customer', 'Customer'], ['vessel', 'Vessel'], ['imo', 'IMO number'], ['yard', 'Yard / address'], ['system', 'System'], ['date', 'Date'],
    ['dateStart', 'First day of attendance (YYYY-MM-DD)'], ['dateEnd', 'Last day of attendance (YYYY-MM-DD)'],
    ['poNo', 'PO no.'], ['caRef', 'Our job reference'], ['attendanceTicks', 'Attendance type (ticked)'],
    ['workUndertaken', 'Work undertaken', true], ['comments', 'Comments / recommendations', true], ['spares', 'Spares used', true],
    ['days', 'No. of days'], ['attendanceDates', 'Attendance dates'], ['customerName', 'Customer name'], ['customerRank', 'Rank'],
  ];

  g.AppData = { quickCaptions, VISITS, purposeFor, MGPS_INSP_TEXT, newHull, newAnodes, STANDARD_TEXT, UNIT_TEXT, JOB_TYPES, ATTENDANCE_OPTIONS, PHOTO_SECTIONS, QUICK_CAPTIONS, STANDARD_RECS, TEXT_SECTIONS, SIGNOFF_FIELDS, defaultText, newTests, newJob };
})(typeof window !== 'undefined' ? window : globalThis);
