const citations = [
  [
    '121st Engineer Combat Battalion',
    'After action report, June 1944 · Sections A, D, F and G',
    'https://www.dday-overlord.com/en/battle-of-normandy/after-action-reports/29th-infantry/121st-engineer-combat-bn'
  ],
  [
    '29th Division Association',
    '121st Engineer Battalion · Narrative of operations, 1944–45',
    'https://29thdivisionassociation.com/29th-division-121st-engineer-battalion/'
  ],
  [
    'U.S. Army  /  Omaha Beachhead',
    'Chapter V · The Vierville draw and vehicle traffic',
    'https://www.ibiblio.org/hyperwar/USA/USA-A-Omaha/USA-A-Omaha-5.html'
  ],
  [
    'U.S. Army  /  Omaha Beachhead',
    'Chapter VI · Vierville on 7 June',
    'https://www.ibiblio.org/hyperwar/USA/USA-A-Omaha/USA-A-Omaha-6.html'
  ],
  [
    'U.S. Army  /  St-Lô',
    'Chapter III · Opening attack, 11 July, pages 56–57',
    'https://www.ibiblio.org/hyperwar/USA/USA-A-StLo/USA-A-StLo-3.html'
  ]
];
// All positions are a schematic play space. The crew budgets, phases and forecasts are game rules.
const missions = [
  {
    title: 'The Shingle',
    place: 'Omaha Beach',
    date: '06 JUN',
    time: '0710',
    tag: 'Recovery',
    hook: 'The tide is coming in. Get enough men and tools off the sand to put the company back to work.',
    steps: ['Land on Omaha', 'Recover both loads', 'Rally behind the shingle'],
    history:
      'Two B Company platoons landed at 0710. Another followed about ten minutes later. The battalion estimated that the initial landing force lost three quarters of its equipment. Survivors gathered whatever tools and stores they could find.',
    ref: [0, 1],
    cut: [
      'The ramps drop. A box breaks loose in the surf.',
      'Somebody catches the handle. Two more hands take the weight.'
    ],
    goal: 'Recover both loads, then rally the company.',
    special: 'Finish the tools and stores before the last push up the beach.',
    loc: [
      [205, 204],
      [590, 213],
      [395, 325]
    ],
    names: ['Tools', 'Stores', 'Shingle'],
    tasks: ['Recover tools', 'Recover stores', 'Rally the crews'],
    marks: [
      [0, 46],
      [0, 46],
      [0, 46]
    ],
    groups: [[], [0, 1], [2]],
    paths: [
      ['M288 37 Q249 77 208 145', 'M497 36 Q553 70 587 148'],
      ['M154 157 Q176 158 192 183', 'M637 162 Q623 172 606 191'],
      ['M223 220 Q277 291 367 315', 'M570 231 Q516 300 425 318']
    ],
    start: [404, 118],
    goalPts: [2, 2, 3],
    phases: [[0, 1], [2]],
    fire: ['', '1', '02', '2'],
    limit: 4,
    par: 3,
    after: 'Work parties form up on the high side of the beach. The next problem is a concrete wall.'
  },
  {
    title: 'Exit D-1',
    place: 'Vierville draw',
    date: '06 JUN',
    time: 'AFTERNOON',
    tag: 'Breach',
    hook: 'A concrete wall bars the way inland. Open the exit with C Company and get the first vehicles up the draw.',
    steps: ['Find the blocked exit', 'Get the wall open', 'Clear the uphill road'],
    history:
      'Men from B and C Companies worked together at the wall across Exit D-1. Shelling sent fresh debris onto the route. B Company stayed to finish the exit and clear the road into Vierville-sur-Mer. The battalion recorded the work complete by 2100.',
    ref: [0, 2],
    cut: [
      'The trucks have come as far as they can.',
      'A blade drops into the rubble. The driver waits for a wave.'
    ],
    goal: 'Supply the wall crew and open the road to Vierville.',
    special: 'Every other turn, shelling undoes one point on an unfinished road if nobody works there.',
    loc: [
      [235, 145],
      [375, 250],
      [550, 380]
    ],
    names: ['Beach stores', 'Wall', 'Road'],
    tasks: ['Bring up equipment', 'Open the wall', 'Clear the road'],
    marks: [
      [0, 46],
      [0, 48],
      [0, 50]
    ],
    groups: [[0], [1], [2]],
    paths: [['M71 113 Q135 117 201 138'], ['M264 150 Q322 159 363 222'], ['M396 275 Q428 349 518 371']],
    start: [146, 115],
    goalPts: [2, 3, 4],
    phases: [[0], [1, 2]],
    fire: ['0', '2', '1', '2', '1'],
    limit: 5,
    par: 4,
    after: 'A driver eases uphill in first gear. Inland, the company beds down south of the village.'
  },
  {
    title: 'The Rear Guard',
    place: 'Château de Vaumicel',
    date: '07 JUN',
    time: '0530',
    tag: 'Withdrawal',
    hook: 'An attack from the south has reached the manor. Cover the retreat and hold the road back in Vierville.',
    steps: ['Leave the manor', 'Cover the orchard', 'Hold in Vierville'],
    history:
      'The Army’s beachhead history records that B Company had to leave the château and fall back into Vierville. The battalion report describes the wider defense holding until Rangers with tanks arrived at about 1030. This withdrawal is the objective.',
    ref: [3, 0],
    cut: [
      'At first light a shot breaks the quiet south of the manor.',
      'The last men through the gate look back for the others.'
    ],
    goal: 'Cover the withdrawal, then hold town for two turns.',
    special:
      'Keep one crew at the orchard each turn of the retreat. Without a guard the party cannot move. Hold town on two consecutive turns.',
    loc: [
      [552, 383],
      [430, 258],
      [255, 130]
    ],
    names: ['Manor', 'Orchard', 'Vierville'],
    tasks: ['Withdraw the party', 'Guard the orchard', 'Hold the road'],
    marks: [
      [0, 48],
      [0, 48],
      [0, 48]
    ],
    groups: [[0], [1], [2]],
    paths: [['M656 466 Q626 422 580 397'], ['M532 364 Q500 301 449 278'], ['M406 238 Q335 152 288 139']],
    start: [610, 405],
    goalPts: [4, 1, 2],
    phases: [[0, 1], [2]],
    guard: 1,
    hold: 2,
    fire: ['', '0', '', '2', '2'],
    limit: 5,
    par: 4,
    after: 'The last stragglers reach Vierville. The road stays in Allied hands as relief arrives.'
  },
  {
    title: 'Two Roads',
    place: 'St-Clair-sur-l’Elle · Couvains',
    date: 'MID JUN',
    time: '1944',
    tag: 'Road repair',
    hook: 'Two damaged stretches of road stand between the supply trucks and the advancing 116th Infantry.',
    steps: ['Locate the junction', 'Split the work parties', 'Keep both routes open'],
    history:
      'During the advance toward Saint-Clair-sur-l’Elle and Couvains, B Company repaired roads for the 116th Infantry. Once the advance paused, B and C Companies set up forward stores of defensive materials. The report gives this work as a phase, without a single date.',
    ref: [0],
    cut: [
      'The lead truck rolls to a stop. Engines idle all the way back down the lane.',
      'The men in the ditch hear the next convoy before they see it.'
    ],
    goal: 'Reopen the junction, then repair both roads.',
    special:
      'An unfinished road loses one point if abandoned. Finish one at a time or leave a crew working on each.',
    loc: [
      [210, 120],
      [370, 340],
      [600, 220]
    ],
    names: ['Junction', 'Lower road', 'Upper road'],
    tasks: ['Reopen junction', 'Repair lower road', 'Repair upper road'],
    marks: [
      [0, 46],
      [0, 47],
      [0, 46]
    ],
    groups: [[0], [1, 2], [1, 2]],
    paths: [
      ['M77 62 Q123 100 179 114'],
      ['M218 152 Q244 281 346 322', 'M242 118 Q486 105 580 193'],
      ['M396 352 Q443 373 500 387', 'M630 236 Q672 262 690 305']
    ],
    start: [100, 74],
    goalPts: [3, 4, 4],
    phases: [[0], [1, 2]],
    fire: ['', '1', '2', '1', '12', ''],
    limit: 6,
    par: 5,
    after:
      'Each truck leaves a deeper rut. The line is moving again. A new order takes B Company into the fields.'
  },
  {
    title: 'The Bank',
    place: 'The Couvains sector',
    date: '20 JUN',
    time: '0700',
    tag: 'Armored support',
    hook: 'The infantry has run into the main German line. Help the tanks cross a living wall of earth and roots.',
    steps: ['Bring up the team', 'Make a tank gap', 'Protect the infantry'],
    history:
      'On 20 June, B Company opened paths for armor during an attack by the 3rd Battalion, 115th Infantry. Some gaps proved too narrow. Tanks made more progress than the infantry, and the position ahead remained in German hands. The engineers went back to training on 26 June.',
    ref: [0],
    cut: [
      'The tank commander can see the whole field. His driver sees only roots.',
      'A sleeve lifts above the dust. The driver edges forward.'
    ],
    goal: 'Open a gap under cover and get the tank through.',
    special:
      'Assign one crew to cover the infantry every turn. Without cover, no work advances. The tank needs a complete gap first.',
    loc: [
      [177, 130],
      [362, 252],
      [595, 365]
    ],
    names: ['Approach', 'Earth bank', 'Far field'],
    tasks: ['Cover the infantry', 'Open the gap', 'Guide the tank'],
    marks: [
      [0, 47],
      [0, 48],
      [0, 48]
    ],
    groups: [[0], [1], [2]],
    paths: [['M74 75 Q114 98 149 119'], ['M207 145 Q286 166 342 229'], ['M390 268 Q513 285 569 347']],
    start: [118, 94],
    goalPts: [1, 4, 3],
    phases: [
      [0, 1],
      [0, 2]
    ],
    guard: 0,
    fire: ['1', '', '1', '2', '2', ''],
    limit: 6,
    par: 4,
    after: 'The tank noses through. Behind it the infantry digs in. There is still a long way to Saint-Lô.'
  },
  {
    title: 'Six Hedgerows',
    place: 'Approaches to Saint-Lô',
    date: '11 JUL',
    time: 'MORNING',
    tag: 'Advance',
    hook: 'Six banks of earth separate the column from the ridge road. Lead the infantry through, field by field.',
    steps: ['Clear the sunken lane', 'Keep the column together', 'Mark the sixth hedge'],
    history:
      'On 11 July, B Company helped the 116th Infantry negotiate mined ground. The Army history places the regiment’s 2nd Battalion six hedgerows beyond its starting line by 1100. The advance continued toward the ridge road. Saint-Lô still lay ahead.',
    ref: [4],
    cut: [
      'From the first bank, the next field looks almost empty.',
      'A strip of tape stirs in the grass. The file of men starts forward.'
    ],
    goal: 'Open three pairs of hedges to pass the column.',
    special:
      'Each pair must be clear before the next opens. Watch which hedge is under fire and save your reserve for a tight turn.',
    loc: [
      [164, 102],
      [323, 162],
      [536, 198],
      [615, 294],
      [480, 375],
      [259, 402]
    ],
    names: ['Lane', 'Bank II', 'Bank III', 'Bank IV', 'Bank V', 'Bank VI'],
    tasks: [
      'Clear the lane',
      'Mark the path',
      'Pass the infantry',
      'Pass the tanks',
      'Cover the column',
      'Mark the last gap'
    ],
    marks: [
      [0, 48],
      [0, 48],
      [0, -39],
      [0, 48],
      [0, 50],
      [0, 49]
    ],
    groups: [
      [0, 1],
      [2, 3],
      [4, 5]
    ],
    paths: [
      ['M62 45 Q102 80 136 90', 'M192 108 Q258 117 296 148'],
      ['M354 164 Q435 165 507 190', 'M559 219 Q590 236 605 265'],
      ['M589 310 Q561 351 509 366', 'M447 379 Q369 402 291 403']
    ],
    start: [90, 53],
    goalPts: [2, 3, 3, 2, 3, 3],
    phases: [
      [0, 1],
      [2, 3],
      [4, 5]
    ],
    fire: ['1', '0', '2', '3', '4', '5', '45', ''],
    limit: 8,
    par: 6,
    after:
      'By eleven the column is six hedgerows forward. Men who came ashore with almost nothing have opened the way again.'
  }
];
