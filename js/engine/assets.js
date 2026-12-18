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
