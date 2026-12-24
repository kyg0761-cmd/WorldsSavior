/**
 * AssetManager:
 * 1) Generates crisp 16x16 procedural pixel-art sprites out of the box.
 * 2) Automatically loads custom PNG/WebP overrides defined in ./assets/custom-assets.json
 */

function renderPixelGrid(grid, palette, scale = 2) {
  const h = grid.length;
  const w = grid[0].length;
  const c = document.createElement('canvas');
  c.width = w * scale;
  c.height = h * scale;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const col = palette[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return c;
}

const SPRITE_DEFS = {
  player: {
    palette: {
      o: '#0f172a',
      h: '#fde68a',
      s: '#fbd38d',
      e: '#1e293b',
      b: '#2563eb',
      c: '#dc2626',
      g: '#e2e8f0',
      y: '#facc15',
      k: '#475569'
    },
    grid: [
      '....oooooo......',
      '...ohhhhhho.....',
      '..ohhhhhhhho....',
      '..osssssssso....',
      '..oseosseoso....',
      '..osssssssso..g.',
      '...oooccooo..gg.',
      '..ocbbbbbbco.gg.',
      '..ocbbyybbco.g..',
      '..ocbbbbbbco.y..',
      '..osbbbbbbso.k..',
      '...obbbbbbo.....',
      '...okko.kko.....',
      '...okko.kko.....',
      '...ooo..ooo.....',
      '................'
    ]
  },
  npc_merchant: {
    palette: { o: '#0f172a', h: '#166534', s: '#fbd38d', e: '#1e293b', g: '#facc15', b: '#92400e', c: '#22c55e' },
    grid: [
      '....oooooo......',
      '...ohhhhhho.....',
      '..ohggggghho....',
      '..osssssssso....',
      '..oseosseoso....',
      '...osssssso.....',
      '..ooccccccoo....',
      '..occcggccco....',
      '..occcccccco....',
      '..obbbbbbbbo....',
      '...occcccco.....',
      '...obbo.bbo.....',
      '...obbo.bbo.....',
      '...ooo..ooo.....',
      '................',
      '................'
    ]
  },
  npc_smith: {
    palette: { o: '#0f172a', h: '#7c2d12', s: '#fdba74', e: '#1e293b', a: '#475569', m: '#94a3b8', b: '#78350f' },
    grid: [
      '....oooooo......',
      '...ohhhhhho.....',
      '..osssssssso....',
      '..oseosseoso....',
      '..ohhhhhhhho.mm.',
      '...ohhhhhho..mm.',
      '..ooaaaaaaoo.bb.',
      '..oaaaaaaaao.b..',
      '..oaaammaaao.b..',
      '..oaaaaaaaao....',
      '...oaaaaaao.....',
      '...obbo.bbo.....',
      '...obbo.bbo.....',
      '...ooo..ooo.....',
      '................',
      '................'
    ]
  },
  campfire: {
    palette: { o: '#1c1917', w: '#78350f', r: '#ef4444', y: '#facc15', f: '#f97316', s: '#78716c' },
    grid: [
      '.......y........',
      '......yyy.......',
      '.....yffyy......',
      '....yfrrfy......',
      '....ffrrff......',
      '...frryyrff.....',
      '...frryyrff.....',
      '....frrrrf......',
      '..oowwwwwwoo....',
      '.owwwoooowwwo...',
      '..osssosssso....',
      '...oooooooo.....',
      '................',
      '................',
      '................',
      '................'
    ]
  },
  chest_closed: {
    palette: { o: '#1c1917', w: '#92400e', l: '#b45309', g: '#facc15', d: '#78350f' },
    grid: [
      '................',
      '................',
      '..oooooooooooo..',
      '.ogllllllllllgo.',
      '.ogwwwwwwwwwwgo.',
      '.oggggggggggggo.',
      '.odddddggdddddo.',
      '.odddddggdddddo.',
      '.odwwwwwwwwwwdo.',
      '.odwwwwwwwwwwdo.',
      '.ogddddddddddgo.',
      '..oooooooooooo..',
      '................',
      '................',
      '................',
      '................'
    ]
  },
  chest_rare: {
    palette: { o: '#0f172a', w: '#1d4ed8', l: '#3b82f6', g: '#fbbf24', c: '#38bdf8' },
    grid: [
      '......cc........',
      '....c....c......',
      '..oooooooooooo..',
      '.ogllllllllllgo.',
      '.ogwwwwwwwwwwgo.',
      '.oggggggggggggo.',
      '.owwwwwccwwwwwo.',
      '.owwwwwggwwwwwo.',
      '.owwwwwwwwwwwwo.',
      '.owwwwwwwwwwwwo.',
      '.ogwwwwwwwwwwgo.',
      '..oooooooooooo..',
      '................',
      '................',
      '................',
      '................'
    ]
  },
  chest_open: {
    palette: { o: '#1c1917', w: '#78350f', l: '#451a03', g: '#a16207' },
    grid: [
      '..oooooooooooo..',
      '.ollllllllllllo.',
      '.ollllllllllllo.',
      '..oooooooooooo..',
      '.ogwwwwwwwwwwgo.',
      '.owllllllllllwo.',
      '.owllllllllllwo.',
      '.owwwwwwwwwwwwo.',
      '.owwwwwwwwwwwwo.',
      '.ogwwwwwwwwwwgo.',
      '..oooooooooooo..',
      '................',
      '................',
      '................',
      '................',
      '................'
    ]
  },
  goblin_scout: {
    palette: { o: '#0f172a', g: '#4ade80', d: '#16a34a', e: '#ef4444', b: '#78350f', s: '#cbd5e1' },
    grid: [
      '................',
      '..oo......oo....',
      '.oggooooooggo...',
      '..oggggggggo....',
      '..ogeoggeogo....',
      '...oggggggo.....',
      '...ooddddoo..s..',
      '..odbbbbbbdo.s..',
      '..ogbbbbbbgo.b..',
      '...obbbbbbo.....',
      '...oddo.ddo.....',
      '...oddo.ddo.....',
      '...ooo..ooo.....',
      '................',
      '................',
      '................'
    ]
  },
  goblin_spear: {
    palette: { o: '#0f172a', g: '#22c55e', d: '#15803d', e: '#ef4444', b: '#92400e', s: '#e2e8f0', a: '#64748b' },
    grid: [
      '..............s.',
      '..oo......oo.ss.',
      '.oggooooooggo.b.',
      '..oggggggggo..b.',
      '..ogeoggeogo..b.',
      '...oggggggo...b.',
      '..ooaaaaaaoo..b.',
      '..ogaaaaaaao..b.',
      '..ogaaaaaaao..b.',
      '...oaaaaaao...b.',
      '...oddo.ddo.....',
      '...oddo.ddo.....',
      '...ooo..ooo.....',
      '................',
      '................',
      '................'
    ]
  },
  goblin_archer: {
    palette: { o: '#0f172a', g: '#4ade80', d: '#166534', e: '#facc15', b: '#92400e', c: '#3f6212' },
    grid: [
      '................',
      '..oo......oo..b.',
      '.oggooooooggo..b',
      '..oggggggggo...b',
      '..ogeoggeogo...b',
      '...oggggggo....b',
      '..ooccccccoo...b',
      '..ogccccccgo..b.',
      '..ogccccccgo.b..',
      '...occcccco.....',
      '...oddo.ddo.....',
      '...oddo.ddo.....',
      '...ooo..ooo.....',
      '................',
      '................',
      '................'
    ]
  },
  goblin_shaman: {
    palette: { o: '#0f172a', g: '#4ade80', e: '#c084fc', p: '#7e22ce', m: '#a855f7', b: '#78350f', y: '#facc15' },
    grid: [
      '....oyyyyo...m..',
      '..oooggggooo.mm.',
      '.oggoggggogg.b..',
      '..ogeoggeogo.b..',
      '...oggggggo..b..',
      '..ooppppppoo.b..',
      '..opppmmpppo.b..',
      '..oppppppppo.b..',
      '..oppppppppo....',
      '..oppppppppo....',
      '...oppo.ppo.....',
      '...ooo..ooo.....',
      '................',
      '................',
      '................',
      '................'
    ]
  },
  goblin_assassin: {
    palette: { o: '#0f172a', g: '#4ade80', c: '#16a34a', d: '#15803d', e: '#f43f5e', r: '#dc2626', k: '#1e293b', m: '#334155', s: '#e2e8f0', b: '#78350f' },
    grid: [
      '................',
      '..oo.oooo.oo....',
      '.oggokmmkoggo...',
      '..okmkkkkkko....',
      '..okegokgeko..s.',
      '..ookkkkkkoo.ss.',
      '..ooccccccoo.s..',
      '..ogccrrccgo.b..',
      '..ogccccccgo....',
      '...odccccdo.....',
      '...oddo.ddo.....',
      '...oddo.ddo.....',
      '...ooo..ooo.....',
      '................',
      '................',
      '................'
    ]
  },
  hobgoblin_chief: {
    palette: { o: '#0f172a', g: '#ea580c', d: '#9a3412', e: '#fef08a', a: '#475569', r: '#dc2626', s: '#e2e8f0' },
    grid: [
      '...oooooooo.....',
      '..orrrrrrrro....',
      '.oggooooooggo...',
      '.oggggggggggo...',
      '.oggeogggeggo.s.',
      '..oggggggggo.ss.',
      '.ooaaaaaaaaao.s.',
      '.ogaaaaaaaaao.a.',
      '.ogaarrrraaao.a.',
      '.ogaaaaaaaaao...',
      '..oaaaaaaaaao...',
      '..odddo.odddo...',
      '..odddo.odddo...',
      '..oooo...oooo...',
      '................',
      '................'
    ]
  },
  goblin_king: {
    palette: { o: '#0f172a', y: '#facc15', r: '#ef4444', g: '#22c55e', d: '#14532d', e: '#fde047', p: '#991b1b', s: '#e2e8f0' },
    grid: [
      '...y..yy..y.....',
      '..oyyryyryyo....',
      '..oyyyyyyyyo....',
      '.oggooooooggo...',
      '.oggggggggggo...',
      '.oggeogggeggo.ss',
      '..oggggggggo..ss',
      '.ooppppppppoo.yy',
      '.opppyyyypppo.ss',
      '.oppppppppppo...',
      '.opppggggpppo...',
      '.oppppppppppo...',
      '..odddo.odddo...',
      '..odddo.odddo...',
      '..oooo...oooo...',
      '................'
    ]
  },
  kobold_miner: {
    palette: { o: '#0f172a', b: '#b45309', d: '#78350f', e: '#facc15', h: '#f59e0b', s: '#cbd5e1', c: '#475569' },
    grid: [
      '....oooooo......',
      '...ohhyyhho.....',
      '..ohhhhhhhho....',
      '..obbbbbbbbo..ss',
      '..obeobbeobo...s',
      '...obbbbbbo...d.',
      '..ooccccccoo..d.',
      '..obccccccbo..d.',
      '..obccccccbo..d.',
      '...occcccco.....',
      '...oddo.ddo.....',
      '...oddo.ddo.....',
      '...ooo..ooo.....',
      '................',
      '................',
      '................'
    ]
  },
  kobold_bomber: {
    palette: { o: '#0f172a', b: '#9a3412', r: '#ef4444', y: '#facc15', e: '#fde047', k: '#1e293b', f: '#f97316' },
    grid: [
      '.............y..',
      '...oooooooo..f..',
      '..orrrrrrrro.kk.',
      '..obbbbbbbbo.kk.',
      '..obeobbeobo....',
      '...obbbbbbo.....',
      '..ookkkkkkoo....',
      '..obkkrrkkbo....',
      '..obkkkkkkbo....',
      '...okkkkkko.....',
      '...obbo.bbo.....',
      '...obbo.bbo.....',
      '...ooo..ooo.....',
      '................',
      '................',
      '................'
    ]
  },
  cave_slime: {
    palette: { o: '#0f172a', c: '#06b6d4', l: '#67e8f9', d: '#0e7490', e: '#0f172a' },
    grid: [
      '................',
      '................',
      '................',
      '.....oooooo.....',
      '...ooccccccoo...',
      '..occllccccccoo.',
      '.occllcccccccco.',
      '.occeocceccccco.',
      '.occcccccccdddo.',
      '.occdddddddddo..',
      '..oddddddddddo..',
      '...oooooooooo...',
      '................',
      '................',
      '................',
      '................'
    ]
  },
  cave_stalker: {
    palette: { o: '#020617', p: '#312e81', d: '#1e1b4b', e: '#38bdf8', c: '#6366f1' },
    grid: [
      '................',
      '..oo......oo....',
      '.oppooooooppo...',
      '..oppppppppo....',
      '..opeoppeopo....',
      '...oppppppo.....',
      '..ooddddddoo....',
      '.odddccccdddo...',
      '.oddddddddddo...',
      '..oddo..oddo....',
      '..oddo..oddo....',
      '..ooo....ooo....',
      '................',
      '................',
      '................',
      '................'
    ]
  },
  crystal_slime: {
    palette: { o: '#0f172a', p: '#a855f7', l: '#e9d5ff', c: '#38bdf8', d: '#6b21a8' },
    grid: [
      '......cc........',
      '.....cllc.......',
      '....ooocooo.....',
      '..oopppppppoo...',
      '.opplllppppppo..',
      '.opplpppppcppo..',
      'opppeoppeppcppo.',
      'oppppppppppddpo.',
      'oppddddddddddpo.',
      '.opddddddddddo..',
      '..odddddddddo...',
      '...ooooooooo....',
      '................',
      '................',
      '................',
      '................'
    ]
  },
  ancient_golem: {
    palette: { o: '#0f172a', s: '#64748b', l: '#94a3b8', d: '#334155', c: '#38bdf8', y: '#f59e0b' },
    grid: [
      '....oooooooo....',
      '...osssssssso...',
      '..osllssssllso..',
      '..osscossscoso..',
      '..osssssssssso..',
      '.ooosddddddsooo.',
      'osssoossyysoosso',
      'osllsssyccyssllo',
      'osssossyyyyssoso',
      'odddossssssodddo',
      '.oo.osddddso.oo.',
      '....osddo.so....',
      '...osddo.odso...',
      '...odddo.dddo...',
      '...oooo..oooo...',
      '................'
    ]
  },
  guard_village: {
    palette: { o: '#0f172a', m: '#94a3b8', l: '#cbd5e1', s: '#fbd38d', e: '#1e293b', b: '#2563eb', w: '#78350f' },
    grid: [
      '....oooooo....l.',
      '...omllllmo..ll.',
      '..ommmmmmmmo..w.',
      '..osssssssso..w.',
      '..oseosseoso..w.',
      '...osssssso...w.',
      '..oobbbbbboo..w.',
      '..obbbmmbbbo..w.',
      '..obbbbbbbbo..w.',
      '...obbbbbbo.....',
      '...ommo.mmo.....',
      '...ommo.mmo.....',
      '...ooo..ooo.....',
      '................',
      '................',
      '................'
    ]
  },
  guard_knight: {
    palette: { o: '#0f172a', m: '#cbd5e1', l: '#f8fafc', y: '#facc15', r: '#dc2626', b: '#1d4ed8', s: '#64748b' },
    grid: [
      '.....oyyo.......',
      '...ooyyyyoo...l.',
      '..omllllllmo.ll.',
      '..ommooommmo.ll.',
      '..ommmmmmmmo.ll.',
      '..oorrrrrroo..y.',
      '.ormmmyymmmro.s.',
      '.ormmmmmmmmro...',
      '.orbmmbbmmbro...',
      '..orbbbbbbro....',
      '...ommo.mmo.....',
      '...osso.sso.....',
      '...ooo..ooo.....',
      '................',
      '................',
      '................'
    ]
  },
  goblin_totem: {
    palette: { o: '#0f172a', w: '#78350f', d: '#451a03', s: '#e2e8f0', r: '#dc2626', f: '#f97316', y: '#facc15' },
    grid: [
      '.....o....o.....',
      '....osooooos....',
      '....osssssso....',
      '....osossoso....',
      '.....osssso.....',
      '..oorrrrrrrroo..',
      '.orrrryyyyrrrro.',
      '.orrrwwwwwwrrro.',
      '..oorrwwwwrroo..',
      '.....owwwwo.....',
      '.....owddwo.....',
      '....oowddwoo....',
      '...owwwddwwwo...',
      '..oowwwwwwwwoo..',
      '..oooooooooooo..',
      '................'
    ]
  },
  house: {
    palette: { o: '#1c1917', r: '#991b1b', l: '#dc2626', w: '#e7e5e4', s: '#d6d3d1', d: '#78350f', y: '#fde047' },
    grid: [
      '.......oo.......',
      '.....oorroo.....',
      '...oorrllrrro...',
      '..orrrllllrrro..',
      '.orrrrrrrrrrrro.',
      'oorrrrrrrrrrrroo',
      '.owwwwwwwwwwwwo.',
      '.owwyywwwwyywwo.',
      '.owwyywwwwyywwo.',
      '.owwwwwwwwwwwwo.',
      '.owwwwddddwwwwo.',
      '.owwwwddddwwwwo.',
      '.ossssddddsssso.',
      '.oooooooooooooo.',
      '................',
      '................'
    ]
  },
  castle_banner: {
    palette: { o: '#0f172a', y: '#facc15', b: '#1d4ed8', l: '#38bdf8', s: '#94a3b8', w: '#f8fafc' },
    grid: [
      '......oyyo......',
      '.....oyyyyo.....',
      '......oyyo......',
      '..oooooooooooo..',
      '..obbbbbbbbbbo..',
      '..obbbyyyybbbo..',
      '..obbywllwybbo..',
      '..obbbyyyybbbo..',
      '..obbbbbbbbbbo..',
      '...obbbbbbbbo...',
      '....obbbbbbo....',
      '.....obbbbo.....',
      '......osso......',
      '......osso......',
      '.....oossso.....',
      '................'
    ]
  },
  warning_sign: {
    palette: { o: '#0f172a', w: '#92400e', d: '#78350f', r: '#ef4444', s: '#f8fafc' },
    grid: [
      '................',
      '..oooooooooooo..',
      '.owwwwwwwwwwwwo.',
      '.owwrrrsssrrwwo.',
      '.owwrrsososrwwo.',
      '.owwrrsssssrwwo.',
      '.owwrrrrsrrrwwo.',
      '.owwwwwwwwwwwwo.',
      '..oooooooooooo..',
      '......oddo......',
      '......oddo......',
      '......oddo......',
      '......oddo......',
      '.....ooddoo.....',
      '................',
      '................'
    ]
  },
  villager_captive: {
    palette: { o: '#0f172a', w: '#78350f', l: '#b45309', s: '#fbd38d', e: '#1e293b', c: '#60a5fa', h: '#92400e' },
    grid: [
      '.oooooooooooooo.',
      '.olwwwwwwwwwwlo.',
      '.ow..ohhhho..wo.',
      '.ow..osssso..wo.',
      '.ow.wseoesw..wo.',
      '.ow.wosssow..wo.',
      '.ow.wocccow..wo.',
      '.ow.wocccow..wo.',
      '.ow.wocccow..wo.',
      '.ow..occcco..wo.',
      '.ow.wo.oo.ow.wo.',
      '.ow.wo.oo.ow.wo.',
      '.olwwwwwwwwwwlo.',
      '.oooooooooooooo.',
      '................',
      '................'
    ]
  }
};

// === ARCHETYPE PIXEL GRIDS FOR STAGES 3 ~ 20 MONSTERS & BOSSES ===
const ARCH_GRIDS = {
  knight: [
    '....oooooooo....',
    '...oohhhhhhoo...',
    '..ohhhhlhhhhho..',
    '..ohheohheohho..',
    '...ohhhhhhhho.s.',
    '..ooaaaaaaaaao.s',
    '.oaaammmmmmaaao.',
    '.oaaammmmmmaaa.b',
    '.oaaaaaaaaaaao.b',
    '..oaaaaaaaaao...',
    '...odddo.dddo...',
    '...odddo.dddo...',
    '...oooo..oooo...',
    '................',
    '................',
    '................'
  ],
  archer: [
    '....oooooo......',
    '...ohhhhhho..b..',
    '..ohhhhhhhho..b.',
    '..oheohheoho...b',
    '...ohhhhhho....b',
    '..ooccccccoo...b',
    '..occcmmccco..b.',
    '..occcccccco.b..',
    '...occcccco.....',
    '...oddo.ddo.....',
    '...oddo.ddo.....',
    '...ooo..ooo.....',
    '................',
    '................',
    '................',
    '................'
  ],
  mage: [
    '......oooo...m..',
    '.....ohhhho.mm..',
    '....ohhhhhho.b..',
    '...ohheohheo.b..',
    '....ohhhhhho.b..',
    '...ooppppppo.b..',
    '..opppmmmmppob..',
    '..oppppppppo.b..',
    '..opppmmmmpo....',
    '..oppppppppo....',
    '...opp..ppo.....',
    '...ooo..ooo.....',
    '................',
    '................',
    '................',
    '................'
  ],
  beast: [
    '................',
    '................',
    '..oo......oo....',
    '.ohhoooooohho...',
    '.ohhhhhhhhhho...',
    '.ohheohheohho...',
    '.ohhhmmmmhhho...',
    '..oohhhhhhoo....',
    '.ohhddddddhho...',
    '.ohddddddddho...',
    '.ohdo.oo.odho...',
    '.odo..oo..odo...',
    '.oo........oo...',
    '................',
    '................',
    '................'
  ],
  giant: [
    '...oooooooooo...',
    '..ohhhhhhhhhho..',
    '.ohhllhhhhllhho.',
    '.ohheohhhheohho.',
    '..ohhhhhhhhhho..',
    '.ooooddddddoooo.',
    'ohhhhoommoohhhho',
    'ohhllmmmmmmllhho',
    'ohhhhoommoohhhho',
    'odddohhhhhhodddo',
    '.oo.ohddddho.oo.',
    '....ohddo.ho....',
    '...ohddo.odho...',
    '...odddo.dddo...',
    '...oooo..oooo...',
    '................'
  ],
  dragon: [
    '.oo..........oo.',
    'ohho..oooo..ohho',
    'ohhhoohhhhoohhho',
    '.ohhhheohehhhho.',
    '.oohhhhhhhhhhoo.',
    '..ohhhmmmmhhho..',
    '.ohhddddddddhho.',
    'ohhddmmmmmmddhho',
    'ohhdhddddddhdhho',
    '.oo.ohddddho.oo.',
    '....ohddddho....',
    '...ohdo..odho...',
    '...oddo..dddo...',
    '..oooo....oooo..',
    '................',
    '................'
  ],
  boss_lord: [
    '...m..mm..m.....',
    '..ommmhhmmmo....',
    '..ohhhhhhhho....',
    '.ohhoooooohho...',
    '.ohhhhhhhhhho...',
    '.ohheohheohho.ss',
    '..ohhhhhhhho..ss',
    '.ooppppppppoo.mm',
    '.opppmmmmpppo.ss',
    '.oppppppppppo...',
    '.opppddddpppo...',
    '.oppppppppppo...',
    '..odddo.odddo...',
    '..odddo.odddo...',
    '..oooo...oooo...',
    '................'
  ]
};

// Theme-matched color palettes for all Stages 3~20 sprites!
const EXTRA_SPRITE_SPECS = {
  // Stage 3: Elf World Tree Forest
  treant_corrupt: ['giant', { o: '#0f172a', h: '#5c4033', l: '#16a34a', d: '#3b2416', e: '#a855f7', m: '#22c55e' }],
  forest_spider: ['beast', { o: '#090d14', h: '#1e1b4b', d: '#312e81', e: '#84cc16', m: '#4ade80' }],
  dark_elf_archer: ['archer', { o: '#0f172a', h: '#6b21a8', c: '#1e1b4b', d: '#3b0764', e: '#f43f5e', m: '#c084fc', b: '#78350f' }],
  treant_elite: ['giant', { o: '#090d14', h: '#3f2a1d', l: '#4ade80', d: '#271811', e: '#facc15', m: '#a855f7' }],
  boss_briar_queen: ['boss_lord', { o: '#090d14', h: '#4ade80', p: '#581c87', d: '#14532d', e: '#fde047', m: '#c084fc', s: '#86efac' }],
  // Stage 4: Sun Desert
  mummy_warrior: ['knight', { o: '#1c1917', h: '#e7e5e4', l: '#fef3c7', a: '#d6d3d1', d: '#a8a29e', e: '#ef4444', m: '#facc15', s: '#fde047', b: '#92400e' }],
  desert_scorpion: ['beast', { o: '#1c1917', h: '#b45309', d: '#78350f', e: '#fef08a', m: '#f59e0b' }],
  sand_bandit: ['archer', { o: '#1c1917', h: '#d97706', c: '#92400e', d: '#451a03', e: '#fef08a', m: '#fde047', b: '#78350f' }],
  anubis_guard: ['giant', { o: '#0f172a', h: '#1e293b', l: '#facc15', d: '#0f172a', e: '#38bdf8', m: '#eab308' }],
  boss_pharaoh_lich: ['boss_lord', { o: '#0f172a', h: '#facc15', p: '#1e3a8a', d: '#92400e', e: '#38bdf8', m: '#fef08a', s: '#facc15' }],
  // Stage 5: Frost Tundra
  frost_wolf: ['beast', { o: '#0f172a', h: '#e2e8f0', d: '#94a3b8', e: '#38bdf8', m: '#bae6fd' }],
  snow_yeti: ['giant', { o: '#0f172a', h: '#f1f5f9', l: '#bae6fd', d: '#94a3b8', e: '#0ea5e9', m: '#38bdf8' }],
  ice_witch: ['mage', { o: '#0f172a', h: '#e0f2fe', p: '#0369a1', e: '#38bdf8', m: '#7dd3fc', b: '#bae6fd' }],
  frost_champion: ['giant', { o: '#0f172a', h: '#64748b', l: '#7dd3fc', d: '#334155', e: '#38bdf8', m: '#e0f2fe' }],
  boss_frost_giant: ['boss_lord', { o: '#0f172a', h: '#7dd3fc', p: '#1e3a8a', d: '#0369a1', e: '#ffffff', m: '#38bdf8', s: '#e0f2fe' }],
  // Stage 6: Poison Swamp
  lizardman: ['knight', { o: '#0f172a', h: '#65a30d', l: '#a3e635', a: '#3f6212', d: '#365314', e: '#facc15', m: '#84cc16', s: '#cbd5e1', b: '#78350f' }],
  poison_toad: ['beast', { o: '#0f172a', h: '#4d7c0f', d: '#365314', e: '#facc15', m: '#a3e635' }],
  hydra_spawn: ['dragon', { o: '#0f172a', h: '#22c55e', d: '#15803d', e: '#facc15', m: '#84cc16' }],
  swamp_witch: ['mage', { o: '#0f172a', h: '#4ade80', p: '#14532d', e: '#fde047', m: '#a3e635', b: '#78350f' }],
  boss_hydra: ['dragon', { o: '#090d14', h: '#84cc16', d: '#14532d', e: '#ef4444', m: '#fde047' }],
  // Stage 7: Pirate Archipelago
  pirate_blade: ['knight', { o: '#0f172a', h: '#dc2626', l: '#fbd38d', a: '#1e293b', d: '#0f172a', e: '#ffffff', m: '#facc15', s: '#e2e8f0', b: '#78350f' }],
  pirate_bomber: ['archer', { o: '#0f172a', h: '#1e293b', c: '#991b1b', d: '#450a0a', e: '#facc15', m: '#f97316', b: '#475569' }],
  siren_mage: ['mage', { o: '#0f172a', h: '#38bdf8', p: '#0e7490', e: '#fef08a', m: '#67e8f9', b: '#0284c7' }],
  pirate_captain: ['boss_lord', { o: '#0f172a', h: '#ef4444', p: '#1e293b', d: '#7c2d12', e: '#fde047', m: '#facc15', s: '#f8fafc' }],
  boss_kraken: ['dragon', { o: '#041c24', h: '#06b6d4', d: '#164e63', e: '#facc15', m: '#67e8f9' }],
  // Stage 8: Volcano Fortress
  salamander: ['beast', { o: '#1c0c0a', h: '#ea580c', d: '#9a3412', e: '#fef08a', m: '#facc15' }],
  fire_elemental: ['mage', { o: '#240b08', h: '#f97316', p: '#dc2626', e: '#fef08a', m: '#fde047', b: '#f97316' }],
  lava_knight: ['knight', { o: '#0f172a', h: '#1c1917', l: '#f97316', a: '#292524', d: '#44403c', e: '#facc15', m: '#ef4444', s: '#fb923c', b: '#7c2d12' }],
  obsidian_giant: ['giant', { o: '#090d14', h: '#292524', l: '#f97316', d: '#1c1917', e: '#fde047', m: '#ef4444' }],
  boss_ifrit: ['boss_lord', { o: '#1c0c0a', h: '#f97316', p: '#7f1d1d', d: '#450a0a', e: '#fef08a', m: '#fde047', s: '#fb923c' }],
  // Stage 9: Ruined Undead Empire
  skeleton_soldier: ['knight', { o: '#0f172a', h: '#f1f5f9', l: '#ffffff', a: '#475569', d: '#334155', e: '#a855f7', m: '#cbd5e1', s: '#e2e8f0', b: '#64748b' }],
  crypt_ghoul: ['beast', { o: '#0f172a', h: '#64748b', d: '#334155', e: '#c084fc', m: '#94a3b8' }],
  death_knight: ['knight', { o: '#090d14', h: '#1e1b4b', l: '#a855f7', a: '#0f172a', d: '#1e293b', e: '#38bdf8', m: '#7c3aed', s: '#c084fc', b: '#312e81' }],
  bone_warden: ['dragon', { o: '#0f172a', h: '#e2e8f0', d: '#64748b', e: '#a855f7', m: '#c084fc' }],
  boss_archlich: ['boss_lord', { o: '#090d14', h: '#e2e8f0', p: '#4c1d95', d: '#1e1b4b', e: '#38bdf8', m: '#c084fc', s: '#a855f7' }],
  // Stage 10: Clockwork City
  clock_soldier: ['knight', { o: '#1c1917', h: '#d97706', l: '#fde047', a: '#78350f', d: '#451a03', e: '#38bdf8', m: '#f59e0b', s: '#cbd5e1', b: '#92400e' }],
  steam_drone: ['beast', { o: '#1c1917', h: '#94a3b8', d: '#475569', e: '#f59e0b', m: '#facc15' }],
  mad_engineer: ['mage', { o: '#1c1917', h: '#fbbf24', p: '#78350f', e: '#38bdf8', m: '#f97316', b: '#94a3b8' }],
  brass_colossus: ['giant', { o: '#1c1917', h: '#b45309', l: '#fde047', d: '#78350f', e: '#38bdf8', m: '#f59e0b' }],
  boss_clock_titan: ['boss_lord', { o: '#1c1917', h: '#f59e0b', p: '#78350f', d: '#451a03', e: '#38bdf8', m: '#fef08a', s: '#fbbf24' }],
  // Stage 11: Sky Floating Islands
  sky_harpy: ['archer', { o: '#0f172a', h: '#f8fafc', c: '#38bdf8', d: '#0284c7', e: '#facc15', m: '#bae6fd', b: '#e2e8f0' }],
  sky_griffin: ['dragon', { o: '#0f172a', h: '#f8fafc', d: '#d97706', e: '#38bdf8', m: '#facc15' }],
  storm_elemental: ['mage', { o: '#0f172a', h: '#7dd3fc', p: '#1d4ed8', e: '#fef08a', m: '#fde047', b: '#38bdf8' }],
  storm_valkyrie: ['knight', { o: '#0f172a', h: '#f8fafc', l: '#fde047', a: '#3b82f6', d: '#1d4ed8', e: '#38bdf8', m: '#fef08a', s: '#e0f2fe', b: '#facc15' }],
  boss_thunderbird: ['dragon', { o: '#0f172a', h: '#38bdf8', d: '#1d4ed8', e: '#ffffff', m: '#fde047' }],
  // Stage 12: Atlantis
  deep_merfolk: ['knight', { o: '#041c24', h: '#2dd4bf', l: '#99f6e4', a: '#0f766e', d: '#115e59', e: '#facc15', m: '#5eead4', s: '#38bdf8', b: '#14b8a6' }],
  electric_eel: ['beast', { o: '#041c24', h: '#0ea5e9', d: '#0369a1', e: '#fef08a', m: '#38bdf8' }],
  coral_golem: ['giant', { o: '#041c24', h: '#fb7185', l: '#fda4af', d: '#0f766e', e: '#5eead4', m: '#2dd4bf' }],
  atlantis_warden: ['giant', { o: '#041c24', h: '#14b8a6', l: '#fde047', d: '#134e4a', e: '#38bdf8', m: '#5eead4' }],
  boss_leviathan: ['dragon', { o: '#041c24', h: '#14b8a6', d: '#0f766e', e: '#fde047', m: '#38bdf8' }],
  // Stage 13: Blood Moon Vampire Estate
  werewolf: ['beast', { o: '#090d14', h: '#475569', d: '#1e293b', e: '#ef4444', m: '#94a3b8' }],
  gargoyle: ['dragon', { o: '#090d14', h: '#64748b', d: '#334155', e: '#f43f5e', m: '#94a3b8' }],
  vampire_noble: ['mage', { o: '#090d14', h: '#f1f5f9', p: '#881337', e: '#f43f5e', m: '#e11d48', b: '#1e293b' }],
  vampire_countess: ['boss_lord', { o: '#090d14', h: '#ffe4e6', p: '#9f1239', d: '#4c0519', e: '#f43f5e', m: '#fb7185', s: '#f8fafc' }],
  boss_vampire_lord: ['boss_lord', { o: '#090d14', h: '#f8fafc', p: '#4c0519', d: '#0f172a', e: '#ef4444', m: '#e11d48', s: '#fb7185' }],
  // Stage 14: Giant Plateau
  plateau_ogre: ['giant', { o: '#1c1917', h: '#a16207', l: '#ca8a04', d: '#713f12', e: '#ef4444', m: '#d97706' }],
  cyclops: ['giant', { o: '#1c1917', h: '#92400e', l: '#f59e0b', d: '#451a03', e: '#fef08a', m: '#fbbf24' }],
  rock_giant: ['giant', { o: '#1c1917', h: '#78716c', l: '#a8a29e', d: '#44403c', e: '#f59e0b', m: '#d97706' }],
  titan_gladiator: ['giant', { o: '#1c1917', h: '#d97706', l: '#fef08a', d: '#78350f', e: '#ef4444', m: '#facc15' }],
  boss_war_titan: ['boss_lord', { o: '#1c1917', h: '#f59e0b', p: '#7c2d12', d: '#451a03', e: '#fef08a', m: '#fde047', s: '#f8fafc' }],
  // Stage 15: Dragon Canyon
  dragonnewt: ['knight', { o: '#1c0c0a', h: '#dc2626', l: '#f87171', a: '#7f1d1d', d: '#450a0a', e: '#fde047', m: '#f97316', s: '#e2e8f0', b: '#78350f' }],
  canyon_wyvern: ['dragon', { o: '#1c0c0a', h: '#b91c1c', d: '#7f1d1d', e: '#fde047', m: '#f97316' }],
  fire_whelp: ['dragon', { o: '#1c0c0a', h: '#ef4444', d: '#991b1b', e: '#fef08a', m: '#facc15' }],
  crimson_drake: ['dragon', { o: '#1c0c0a', h: '#dc2626', d: '#450a0a', e: '#ffffff', m: '#fde047' }],
  boss_elder_dragon: ['dragon', { o: '#090d14', h: '#ef4444', d: '#7f1d1d', e: '#fef08a', m: '#facc15' }],
  // Stage 16: Twisted Temple of Time
  time_wraith: ['mage', { o: '#090d14', h: '#c4b5fd', p: '#4c1d95', e: '#fde047', m: '#a855f7', b: '#eab308' }],
  phantom_knight: ['knight', { o: '#090d14', h: '#818cf8', l: '#e0e7ff', a: '#312e81', d: '#1e1b4b', e: '#38bdf8', m: '#c084fc', s: '#fde047', b: '#4f46e5' }],
  time_keeper: ['giant', { o: '#090d14', h: '#6366f1', l: '#fde047', d: '#312e81', e: '#38bdf8', m: '#a855f7' }],
  chrono_enforcer: ['boss_lord', { o: '#090d14', h: '#a5b4fc', p: '#312e81', d: '#1e1b4b', e: '#fde047', m: '#c084fc', s: '#fde047' }],
  boss_chrono_warden: ['boss_lord', { o: '#090d14', h: '#fde047', p: '#4c1d95', d: '#1e1b4b', e: '#38bdf8', m: '#c084fc', s: '#fef08a' }],
  // Stage 17: Fallen Silver Heaven
  spirit_paladin: ['knight', { o: '#1e293b', h: '#f8fafc', l: '#fef08a', a: '#cbd5e1', d: '#64748b', e: '#38bdf8', m: '#facc15', s: '#ffffff', b: '#eab308' }],
  light_inquisitor: ['mage', { o: '#1e293b', h: '#fef08a', p: '#e2e8f0', e: '#f59e0b', m: '#facc15', b: '#f8fafc' }],
  fallen_angel: ['dragon', { o: '#0f172a', h: '#e2e8f0', d: '#334155', e: '#facc15', m: '#a855f7' }],
  dark_cherub: ['dragon', { o: '#090d14', h: '#94a3b8', d: '#1e1b4b', e: '#fde047', m: '#c084fc' }],
  boss_seraphim: ['boss_lord', { o: '#0f172a', h: '#f8fafc', p: '#1e1b4b', d: '#475569', e: '#fde047', m: '#facc15', s: '#fef08a' }],
  // Stage 18: Abyssal Demon Hell
  hell_imp: ['archer', { o: '#090d14', h: '#ef4444', c: '#7f1d1d', d: '#450a0a', e: '#fde047', m: '#f97316', b: '#991b1b' }],
  succubus: ['mage', { o: '#090d14', h: '#fb7185', p: '#4c0519', e: '#fef08a', m: '#f43f5e', b: '#881337' }],
  hell_guard: ['knight', { o: '#090d14', h: '#9f1239', l: '#fb7185', a: '#210509', d: '#4c0519', e: '#fde047', m: '#f43f5e', s: '#fda4af', b: '#881337' }],
  hell_general: ['giant', { o: '#090d14', h: '#881337', l: '#f43f5e', d: '#4c0519', e: '#fef08a', m: '#ef4444' }],
  boss_abaddon: ['boss_lord', { o: '#090d14', h: '#f43f5e', p: '#210509', d: '#4c0519', e: '#fef08a', m: '#ef4444', s: '#fb7185' }],
  // Stage 19: Star Graveyard
  astral_wraith: ['mage', { o: '#050614', h: '#818cf8', p: '#1e1b4b', e: '#38bdf8', m: '#c084fc', b: '#6366f1' }],
  comet_spirit: ['beast', { o: '#050614', h: '#38bdf8', d: '#1d4ed8', e: '#ffffff', m: '#fef08a' }],
  star_sentinel: ['knight', { o: '#050614', h: '#6366f1', l: '#c7d2fe', a: '#1e1b4b', d: '#0f172a', e: '#fef08a', m: '#38bdf8', s: '#e0e7ff', b: '#4f46e5' }],
  nebula_warden: ['giant', { o: '#050614', h: '#4f46e5', l: '#38bdf8', d: '#1e1b4b', e: '#fef08a', m: '#e879f9' }],
  boss_astral_dragon: ['dragon', { o: '#050614', h: '#818cf8', d: '#312e81', e: '#fef08a', m: '#38bdf8' }],
  // Stage 20: Void End Throne
  void_apostle: ['mage', { o: '#07030d', h: '#e879f9', p: '#2e1065', e: '#ffffff', m: '#f0abfc', b: '#701a75' }],
  world_shadow: ['knight', { o: '#07030d', h: '#1e1b4b', l: '#e879f9', a: '#090d14', d: '#2e1065', e: '#f43f5e', m: '#a855f7', s: '#e879f9', b: '#4c1d95' }],
  void_ravager: ['giant', { o: '#07030d', h: '#4a044e', l: '#e879f9', d: '#1b0f2e', e: '#fef08a', m: '#c084fc' }],
  void_herald: ['dragon', { o: '#07030d', h: '#a21caf', d: '#2e1065', e: '#ffffff', m: '#e879f9' }],
  boss_void_end: ['boss_lord', { o: '#000000', h: '#e879f9', p: '#1b0f2e', d: '#4a044e', e: '#ffffff', m: '#f0abfc', s: '#38bdf8' }]
};

for (const [key, [arch, palette]] of Object.entries(EXTRA_SPRITE_SPECS)) {
  SPRITE_DEFS[key] = { palette, grid: ARCH_GRIDS[arch] };
}

export class AssetManager {
  constructor() {
    this.sprites = {};
  }

  async init() {
    // 1. Build crisp procedural pixel-art defaults immediately
    for (const [key, def] of Object.entries(SPRITE_DEFS)) {
      this.sprites[key] = renderPixelGrid(def.grid, def.palette, 2);
    }

    // 2. Check for custom user PNG/WebP overrides in ./assets/custom-assets.json
    try {
      const res = await fetch('./assets/custom-assets.json');
      if (res.ok) {
        const cfg = await res.json();
        if (cfg && cfg.sprites) {
          const loaders = Object.entries(cfg.sprites).map(([key, url]) =>
            this.loadImage(url)
              .then((img) => {
                this.sprites[key] = img;
              })
              .catch(() => {})
          );
          await Promise.all(loaders);
        }
      }
    } catch {
      // Offline or no custom manifest — defaults are already ready
    }
  }

  loadImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }

  get(key) {
    return this.sprites[key] || this.sprites.player;
  }
}
