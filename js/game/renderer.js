import { TILE, TILE_SIZE } from '../world/mapGenerator.js';

export class Renderer {
  constructor(canvas, minimapCanvas, assets) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.miniCanvas = minimapCanvas;
    this.miniCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
    this.assets = assets;
    this.time = 0;
    this.minimapTimer = 0;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    this.viewW = w;
    this.viewH = h;
  }

  /**
   * Draws a crisp circular clock-sweep timer:
   * Red pie fills clockwise from 12 o'clock as progress goes 0 -> 1, with a clock hand!
   */
  _drawClockTimer(ctx, x, y, radius, progress, isRanged = false) {
    const p = Math.max(0, Math.min(1, progress));
    const startAng = -Math.PI / 2;
    const endAng = startAng + Math.PI * 2 * p;

    ctx.save();
    // Base danger zone backdrop
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = isRanged ? 'rgba(15, 23, 42, 0.72)' : 'rgba(239, 68, 68, 0.14)';
    ctx.fill();

    // Clockwise red pie fill
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, radius, startAng, endAng);
    ctx.closePath();
    ctx.fillStyle = isRanged ? 'rgba(239, 68, 68, 0.82)' : `rgba(239, 68, 68, ${0.34 + p * 0.34})`;
    ctx.fill();

    // Outer clock ring
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = p > 0.8 ? '#fef08a' : 'rgba(248, 113, 113, 0.95)';
    ctx.lineWidth = isRanged ? 2 : 2.2;
    ctx.stroke();

    // 12-o'clock reference tick
    ctx.beginPath();
    ctx.moveTo(x, y - radius);
    ctx.lineTo(x, y - radius + Math.min(7, radius * 0.3));
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Moving clock hand needle
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(endAng) * radius, y + Math.sin(endAng) * radius);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Center hub dot
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  render(engine, dt) {
    if (!engine.active || !engine.world) return;
    this.time += dt;
    this.resize();

    const ctx = this.ctx;
    const world = engine.world;
    const stage = engine.stage;
    const pal = stage.palette;
    const p = engine.player;

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    const shakeX = engine.camera.shake > 0 ? (Math.random() - 0.5) * engine.camera.shake : 0;
    const shakeY = engine.camera.shake > 0 ? (Math.random() - 0.5) * engine.camera.shake : 0;
    const camX = Math.round(engine.camera.x - this.viewW / 2 + shakeX);
    const camY = Math.round(engine.camera.y - this.viewH / 2 + shakeY);

    ctx.save();
    ctx.translate(-camX, -camY);

    // 1. Visible Tiles
    const startX = Math.max(0, Math.floor(camX / TILE_SIZE) - 1);
    const endX = Math.min(world.width - 1, Math.ceil((camX + this.viewW) / TILE_SIZE) + 1);
    const startY = Math.max(0, Math.floor(camY / TILE_SIZE) - 1);
    const endY = Math.min(world.height - 1, Math.ceil((camY + this.viewH) / TILE_SIZE) + 1);

    for (let ty = startY; ty <= endY; ty++) {
      for (let tx = startX; tx <= endX; tx++) {
        const idx = ty * world.width + tx;
        const fogState = world.fog[idx];
        const px = tx * TILE_SIZE;
        const py = ty * TILE_SIZE;

        if (fogState === 0) {
          ctx.fillStyle = '#090d14';
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          continue;
        }

        const t = world.tiles[idx];
        const checker = (tx + ty) % 2 === 0;

        if (t === TILE.FLOOR) {
          ctx.fillStyle = checker ? pal.floor1 : pal.floor2;
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        } else if (t === TILE.PATH) {
          ctx.fillStyle = pal.path;
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          ctx.fillStyle = 'rgba(0,0,0,0.09)';
          if (checker) ctx.fillRect(px + 4, py + 4, 8, 8);
        } else if (t === TILE.CAMP) {
          ctx.fillStyle = pal.campFloor;
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          ctx.strokeStyle = 'rgba(255,255,255,0.06)';
          ctx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
        } else if (t === TILE.BOSS) {
          ctx.fillStyle = pal.bossFloor;
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          ctx.strokeStyle = 'rgba(239,68,68,0.12)';
          ctx.strokeRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        } else if (t === TILE.STONE_WALL) {
          // Human Kingdom Fortress Stone Battlements
          ctx.fillStyle = '#475569';
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          ctx.fillStyle = '#64748b';
          ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 8);
          ctx.fillStyle = '#334155';
          ctx.fillRect(px + 2, py + TILE_SIZE - 6, TILE_SIZE - 4, 6);
          ctx.strokeStyle = '#1e293b';
          ctx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
        } else if (t === TILE.GOBLIN_WALL) {
          // Goblin Colony Spiked Palisade Wall
          ctx.fillStyle = '#291512';
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          ctx.fillStyle = '#5c2419';
          ctx.fillRect(px + 3, py + 4, 10, TILE_SIZE - 6);
          ctx.fillRect(px + 18, py + 4, 10, TILE_SIZE - 6);
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(px + 6, py + 1, 4, 5);
          ctx.fillRect(px + 21, py + 1, 4, 5);
        } else if (t === TILE.ACCENT_WALL) {
          ctx.fillStyle = pal.accent || (stage.id === 1 ? '#1d4ed8' : '#312e81');
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          ctx.fillStyle = 'rgba(255,255,255,0.2)';
          ctx.fillRect(px + 4, py + 8 + Math.sin(this.time * 2 + tx) * 2, 12, 3);
        } else {
          ctx.fillStyle = pal.wall;
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          const ws = stage.wallStyle || (stage.id === 1 ? 'forest' : 'mine');
          if (ws === 'forest' || ws === 'swamp') {
            ctx.fillStyle = pal.wallTop || '#14532d';
            ctx.fillRect(px + 3, py + 2, TILE_SIZE - 6, TILE_SIZE - 8);
            ctx.fillStyle = pal.wallDetail || '#166534';
            ctx.fillRect(px + 6, py + 4, TILE_SIZE - 12, TILE_SIZE - 14);
          } else if (ws === 'ocean' || ws === 'abyss_sea') {
            ctx.fillStyle = pal.wallTop || '#0284c7';
            const waveY = 8 + Math.sin(this.time * 2.2 + tx * 0.7 + ty * 0.4) * 2.5;
            ctx.fillRect(px + 4, py + waveY, 14, 3);
            ctx.fillStyle = 'rgba(255,255,255,0.16)';
            ctx.fillRect(px + 12, py + waveY + 10, 12, 2);
          } else if (ws === 'lava' || ws === 'hell') {
            const glow = 0.45 + 0.35 * Math.sin(this.time * 3 + tx + ty);
            ctx.fillStyle = pal.wallDetail || '#dc2626';
            ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            ctx.fillStyle = `rgba(251, 146, 60, ${glow})`;
            ctx.fillRect(px + 5, py + 6, TILE_SIZE - 10, 4);
            ctx.fillRect(px + 9, py + 18, TILE_SIZE - 14, 4);
          } else if (ws === 'sky') {
            ctx.fillStyle = 'rgba(255,255,255,0.22)';
            const drift = Math.sin(this.time * 0.8 + ty) * 2;
            ctx.fillRect(px + 4 + drift, py + 6, 18, 8);
            ctx.fillRect(px + 10 - drift, py + 16, 16, 7);
          } else if (ws === 'cosmos' || ws === 'void') {
            const hash = ((tx * 73 + ty * 137) % 19);
            if (hash < 4) {
              const tw = 0.4 + 0.6 * Math.abs(Math.sin(this.time * 2.5 + hash + tx));
              ctx.fillStyle = hash === 0 ? `rgba(232,121,249,${tw})` : `rgba(255,255,255,${tw})`;
              ctx.fillRect(px + 6 + (hash * 5) % 18, py + 6 + (hash * 7) % 18, 2, 2);
            }
          } else if (ws === 'ice') {
            ctx.fillStyle = pal.wallTop || '#38bdf8';
            ctx.fillRect(px + 3, py + 3, TILE_SIZE - 6, TILE_SIZE - 8);
            ctx.fillStyle = 'rgba(255,255,255,0.35)';
            ctx.fillRect(px + 5, py + 5, 8, 5);
          } else {
            ctx.fillStyle = pal.wallTop || '#2d2629';
            ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 6);
            ctx.fillStyle = pal.wallDetail || '#141013';
            ctx.fillRect(px + 2, py + TILE_SIZE - 4, TILE_SIZE - 4, 4);
          }
        }
      }
    }

    // 2. Floor Decor Props
    for (const d of world.decor) {
      if (d.x < camX - 20 || d.x > camX + this.viewW + 20 || d.y < camY - 20 || d.y > camY + this.viewH + 20) continue;
      const idx = Math.floor(d.y / TILE_SIZE) * world.width + Math.floor(d.x / TILE_SIZE);
      if (world.fog[idx] === 0) continue;
      ctx.fillStyle = d.color;
      if (d.kind === 'crystal' || d.kind === 'cactus') {
        ctx.fillRect(d.x - 2, d.y - 5, 4, 8);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(d.x - 1, d.y - 4, 2, 3);
      } else if (d.kind === 'star' || d.kind === 'ember') {
        ctx.fillRect(d.x - 1, d.y - 3, 2, 6);
        ctx.fillRect(d.x - 3, d.y - 1, 6, 2);
      } else if (d.kind === 'gear') {
        ctx.fillRect(d.x - 3, d.y - 3, 6, 6);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(d.x - 1, d.y - 1, 2, 2);
      } else if (d.kind === 'bone') {
        ctx.fillRect(d.x - 4, d.y - 1, 8, 2);
        ctx.fillRect(d.x - 4, d.y - 2, 2, 4);
        ctx.fillRect(d.x + 2, d.y - 2, 2, 4);
      } else if (d.kind === 'flower' || d.kind === 'snow') {
        ctx.fillRect(d.x - 2, d.y - 2, 4, 4);
      } else {
        ctx.fillRect(d.x - 2, d.y - 1, 5, 2);
      }
    }

    // 3. Buildings (Kingdom Houses, Banners, Village Houses, Colony Warning Signs)
    for (const b of world.buildings || []) {
      if (b.x < camX - 60 || b.x > camX + this.viewW + 60 || b.y < camY - 60 || b.y > camY + this.viewH + 60) continue;
      const idx = Math.floor(b.y / TILE_SIZE) * world.width + Math.floor(b.x / TILE_SIZE);
      if (world.fog[idx] === 0) continue;
      const fallenV = b.villageId && world.villages?.find((v) => v.id === b.villageId)?.fallen;
      ctx.save();
      if (fallenV) ctx.globalAlpha = 0.45;
      this._drawSprite(ctx, b.sprite, b.x, b.y, b.size || 40, 1);
      ctx.restore();
      if (b.label) {
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#000000';
        ctx.fillText(b.label, b.x + 1, b.y - (b.size || 40) / 2 - 4);
        ctx.fillStyle = b.sprite === 'warning_sign' ? '#fca5a5' : '#fde047';
        ctx.fillText(b.label, b.x, b.y - (b.size || 40) / 2 - 5);
      }
    }

    // 4. Village Status Labels & HP Bars + Kingdom HP Bar
    for (const v of world.villages || []) {
      if (v.x < camX - 100 || v.x > camX + this.viewW + 100 || v.y < camY - 100 || v.y > camY + this.viewH + 100) continue;
      const idx = Math.floor(v.y / TILE_SIZE) * world.width + Math.floor(v.x / TILE_SIZE);
      if (world.fog[idx] === 0) continue;
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = v.fallen ? '#fca5a5' : v.underAttackTimer > 0 ? '#fb923c' : '#86efac';
      ctx.fillText(v.fallen ? `⛓️ ${v.name} (고블린 점령 중)` : `🏘️ ${v.name}`, v.x, v.y - 42);
      if (!v.fallen && v.hp < v.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillRect(v.x - 32, v.y - 28, 64, 6);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(v.x - 31, v.y - 27, 62 * (v.hp / v.maxHp), 4);
      }
    }

    if (world.kingdom && world.kingdom.hp < world.kingdom.maxHp) {
      const k = world.kingdom;
      if (k.x > camX - 120 && k.x < camX + this.viewW + 120 && k.y > camY - 120 && k.y < camY + this.viewH + 120) {
        ctx.fillStyle = 'rgba(0,0,0,0.78)';
        ctx.fillRect(k.x - 44, k.y - 40, 88, 8);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(k.x - 43, k.y - 39, 86 * (k.hp / k.maxHp), 6);
      }
    }

    // 5. Destructible Goblin Camp War Totems
    for (const camp of world.goblinCamps || []) {
      if (camp.destroyed) continue;
      if (camp.x < camX - 80 || camp.x > camX + this.viewW + 80 || camp.y < camY - 80 || camp.y > camY + this.viewH + 80) continue;
      const idx = Math.floor(camp.y / TILE_SIZE) * world.width + Math.floor(camp.x / TILE_SIZE);
      if (world.fog[idx] === 0) continue;

      ctx.strokeStyle = 'rgba(239,68,68,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(camp.x, camp.y + 4, 24 + Math.sin(this.time * 4) * 3, 0, Math.PI * 2);
      ctx.stroke();

      this._drawSprite(ctx, 'goblin_totem', camp.x, camp.y, 44, 1);

      // If this camp occupies a fallen village, render captured villagers in cages!
      if (camp.isOccupiedVillage) {
        this._drawSprite(ctx, 'villager_captive', camp.x - 48, camp.y + 18, 34, 1);
        this._drawSprite(ctx, 'villager_captive', camp.x + 48, camp.y + 18, 34, -1);
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde047';
        const bob = Math.sin(this.time * 4) * 2;
        ctx.fillText('⛓️ 살려주세요!', camp.x - 48, camp.y - 4 + bob);
        ctx.fillText('⛓️ 주민 포로', camp.x + 48, camp.y - 4 - bob);
      }

      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fca5a5';
      ctx.fillText(camp.isOccupiedVillage ? `⛺ ${camp.name} (파괴 시 해방!)` : `⛺ ${camp.name}`, camp.x, camp.y - 32);

      // Camp HP bar
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(camp.x - 28, camp.y - 27, 56, 6);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(camp.x - 27, camp.y - 26, Math.max(0, 54 * (camp.hp / camp.maxHp)), 4);
    }

    // 5.5. Pending Goblin Camp Construction Sites (10-second Pioneer Occupation!)
    for (const site of world.pendingCampSites || []) {
      if (site.x < camX - 110 || site.x > camX + this.viewW + 110 || site.y < camY - 110 || site.y > camY + this.viewH + 110) continue;
      const idx = Math.floor(site.y / TILE_SIZE) * world.width + Math.floor(site.x / TILE_SIZE);
      if (world.fog[idx] === 0) continue;

      const pct = Math.max(0, Math.min(1, site.progress / (site.duration || 10)));
      ctx.save();
      // Dashed occupation perimeter circle
      ctx.strokeStyle = site.occupying ? 'rgba(251, 146, 60, 0.85)' : 'rgba(250, 204, 21, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(site.x, site.y, 58, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Translucent emerging Goblin Totem as construction progresses (0% -> 100%)
      if (pct > 0) {
        ctx.globalAlpha = 0.25 + pct * 0.65;
        this._drawSprite(ctx, 'goblin_totem', site.x, site.y, 26 + pct * 18, 1);
        ctx.globalAlpha = 1;
      }

      // Label & 10-second progress bar
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = site.occupying ? '#fde047' : '#cbd5e1';
      ctx.fillText(
        site.occupying
          ? `⛺ 캠프 건설 중 (${site.progress.toFixed(1)}s / ${site.duration}s)`
          : '⛺ 고블린 개척 예정지',
        site.x,
        site.y - 34
      );
      if (pct > 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.78)';
        ctx.fillRect(site.x - 32, site.y - 28, 64, 6);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(site.x - 31, site.y - 27, Math.max(0, 62 * pct), 4);
      }
      ctx.restore();
    }

    // 6. Ground Attack Wind-up & Special AoE Clock-Sweep Timers!
    for (const e of world.enemies) {
      if (e.dead) continue;
      if (e.x < camX - 180 || e.x > camX + this.viewW + 180 || e.y < camY - 180 || e.y > camY + this.viewH + 180) continue;

      if (e.telegraph) {
        const tg = e.telegraph;
        const prog = 1 - tg.timer / tg.maxTimer;
        this._drawClockTimer(ctx, tg.x, tg.y, tg.radius, prog, false);
      }
      if (e.attackWindup && e.attackWindup.kind === 'melee') {
        const aw = e.attackWindup;
        const prog = 1 - aw.timer / aw.maxTimer;
        this._drawClockTimer(ctx, aw.x, aw.y, aw.radius, prog, false);
      }
      if (e.attackWindup && e.attackWindup.kind === 'dash') {
        // Straight-line red dash-slash corridor telegraph!
        const aw = e.attackWindup;
        const prog = 1 - aw.timer / aw.maxTimer;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(aw.angle);
        // Full danger corridor outline
        ctx.fillStyle = `rgba(239, 68, 68, ${0.14 + prog * 0.18})`;
        ctx.fillRect(0, -13, aw.dashDist, 26);
        // Progress fill sweeping down the corridor
        ctx.fillStyle = 'rgba(244, 63, 94, 0.42)';
        ctx.fillRect(0, -13, aw.dashDist * prog, 26);
        ctx.strokeStyle = prog > 0.75 ? '#fef08a' : 'rgba(248, 113, 113, 0.95)';
        ctx.lineWidth = 2;
        ctx.strokeRect(0, -13, aw.dashDist, 26);
        // Forward arrow tip
        ctx.beginPath();
        ctx.moveTo(aw.dashDist, -15);
        ctx.lineTo(aw.dashDist + 14, 0);
        ctx.lineTo(aw.dashDist, 15);
        ctx.closePath();
        ctx.fillStyle = 'rgba(248, 113, 113, 0.85)';
        ctx.fill();
        ctx.restore();
        // Crisp circular clock timer right above the assassin
        this._drawClockTimer(ctx, e.x, e.y - 28, 11, prog, true);
      }
      if (e.dashAnim) {
        // High-speed crimson slash streak following actual slid dash path!
        const da = e.dashAnim;
        const pts = da.trail && da.trail.length >= 2 ? da.trail : [{ x: da.startX, y: da.startY }, { x: e.x, y: e.y }];
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.lineTo(e.x, e.y);
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 7. Camp & Village NPCs
    for (const npc of world.npcs) {
      if (npc.x < camX - 60 || npc.x > camX + this.viewW + 60 || npc.y < camY - 60 || npc.y > camY + this.viewH + 60) continue;
      if (npc.villageId && world.villages?.find((v) => v.id === npc.villageId)?.fallen) continue;
      const idx = Math.floor(npc.y / TILE_SIZE) * world.width + Math.floor(npc.x / TILE_SIZE);
      if (world.fog[idx] === 0) continue;
      if (npc.kind === 'campfire') {
        const glow = 54 + Math.sin(this.time * 7) * 6;
        const grad = ctx.createRadialGradient(npc.x, npc.y, 4, npc.x, npc.y, glow);
        grad.addColorStop(0, 'rgba(251, 146, 60, 0.35)');
        grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(npc.x, npc.y, glow, 0, Math.PI * 2);
        ctx.fill();
      }
      this._drawSprite(ctx, npc.sprite, npc.x, npc.y, 34, 1);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(npc.name, npc.x, npc.y - 22);
    }

    // 8. Treasure Chests
    const detectPx = engine.derived.stealthDetectRadius * TILE_SIZE;
    for (const c of world.chests) {
      if (c.x < camX - 40 || c.x > camX + this.viewW + 40 || c.y < camY - 40 || c.y > camY + this.viewH + 40) continue;
      const idx = Math.floor(c.y / TILE_SIZE) * world.width + Math.floor(c.x / TILE_SIZE);
      if (world.fog[idx] === 0) continue;
      const dist = Math.hypot(c.x - p.x, c.y - p.y);
      if (c.hidden && !c.opened && dist > detectPx + 35) {
        if (world.fog[idx] === 2 && Math.sin(this.time * 5 + c.x) > 0.7) {
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(c.x - 2, c.y - 2, 4, 4);
        }
        continue;
      }
      const key = c.opened ? 'chest_open' : c.rare ? 'chest_rare' : 'chest_closed';
      this._drawSprite(ctx, key, c.x, c.y, 28, 1);
    }

    // 9. Allied Village Guards & Royal Knights
    for (const ally of world.allies || []) {
      if (ally.dead) continue;
      if (ally.x < camX - 50 || ally.x > camX + this.viewW + 50 || ally.y < camY - 50 || ally.y > camY + this.viewH + 50) continue;
      const idx = Math.floor(ally.y / TILE_SIZE) * world.width + Math.floor(ally.x / TILE_SIZE);
      if (world.fog[idx] !== 2) continue;

      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(ally.x, ally.y + 10, 11, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      this._drawSprite(ctx, ally.sprite, ally.x, ally.y, ally.kind === 'knight' ? 38 : 34, ally.facing);
      if (ally.hp < ally.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(ally.x - 16, ally.y - 24, 32, 5);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(ally.x - 15, ally.y - 23, Math.max(0, 30 * (ally.hp / ally.maxHp)), 3);
      }
    }

    // 10. Enemies (only in visible fog tiles!)
    for (const e of world.enemies) {
      if (e.dead) continue;
      if (e.x < camX - 80 || e.x > camX + this.viewW + 80 || e.y < camY - 80 || e.y > camY + this.viewH + 80) continue;
      const idx = Math.floor(e.y / TILE_SIZE) * world.width + Math.floor(e.x / TILE_SIZE);
      if (world.fog[idx] !== 2) continue;
      if (e.stealthed && !e.revealed) continue;

      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + e.radius * 0.72, e.radius * 0.85, e.radius * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();

      if (e.isElite || e.isBoss) {
        ctx.strokeStyle = e.isBoss ? 'rgba(239,68,68,0.65)' : 'rgba(250,204,21,0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y + 4, e.radius + 5 + Math.sin(this.time * 5) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      const size = e.isBoss ? 64 : e.isElite ? 48 : 34;
      let lungeX = 0;
      let lungeY = 0;
      if (e.thrustAnim) {
        const tNorm = 1 - e.thrustAnim.timer / e.thrustAnim.maxTimer; // 0 -> 1
        const ext = tNorm < 0.35 ? tNorm / 0.35 : Math.max(0, 1 - (tNorm - 0.35) / 0.65);
        lungeX = Math.cos(e.thrustAnim.angle) * (ext * 7);
        lungeY = Math.sin(e.thrustAnim.angle) * (ext * 7);
      }

      ctx.save();
      if (e.stealthed) ctx.globalAlpha = 0.78;
      this._drawSprite(ctx, e.sprite, e.x + lungeX, e.y + lungeY, size, e.facing);
      if (e.hitFlash > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.arc(e.x + lungeX, e.y + lungeY, e.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Forward Sword Thrust visual (Goblin extends sword cleanly forward!)
      if (e.thrustAnim) {
        const ta = e.thrustAnim;
        const tNorm = 1 - ta.timer / ta.maxTimer;
        const ext = tNorm < 0.32 ? tNorm / 0.32 : Math.max(0, 1 - (tNorm - 0.32) / 0.68);
        const reach = 10 + ext * (ta.length - 8);
        ctx.save();
        ctx.translate(e.x + lungeX, e.y + lungeY + 2);
        ctx.rotate(ta.angle);
        // Subtle white thrust motion streak
        ctx.fillStyle = `rgba(248, 250, 252, ${0.42 * ext})`;
        ctx.fillRect(6, -5, reach + 6, 10);
        // Sword hilt
        ctx.fillStyle = '#78350f';
        ctx.fillRect(2, -2, 7, 4);
        // Crossguard
        ctx.fillStyle = '#facc15';
        ctx.fillRect(8, -5, 3, 10);
        // Metallic blade thrusting forward
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(11, -3, Math.max(6, reach - 11), 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(11, -2, Math.max(6, reach - 13), 2);
        // Pointed blade tip
        ctx.beginPath();
        ctx.moveTo(reach, -3);
        ctx.lineTo(reach + 8, 0);
        ctx.lineTo(reach, 3);
        ctx.closePath();
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
        ctx.restore();
      }

      // Ranged / Mage Attack Windup Clock Timer right above the enemy + faint aim line!
      if (e.attackWindup && e.attackWindup.kind === 'ranged') {
        const aw = e.attackWindup;
        const prog = 1 - aw.timer / aw.maxTimer;
        ctx.save();
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(aw.angle) * 140, e.y + Math.sin(aw.angle) * 140);
        ctx.stroke();
        ctx.restore();
        this._drawClockTimer(ctx, e.x, e.y - size / 2 - 16, 12, prog, true);
      }

      if (!e.isBoss && e.hp < e.maxHp) {
        const bw = e.isElite ? 46 : 30;
        const bx = e.x - bw / 2;
        const by = e.y - size / 2 - 6;
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(bx, by, bw, 5);
        ctx.fillStyle = e.isElite ? '#f59e0b' : '#ef4444';
        ctx.fillRect(bx + 1, by + 1, Math.max(0, (bw - 2) * (e.hp / e.maxHp)), 3);
      }
      if (e.isElite || e.isBoss) {
        ctx.fillStyle = e.isBoss ? '#fca5a5' : '#fde047';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`Lv.${e.level || 1} ${e.name}`, e.x, e.y - size / 2 - 10);
      } else if (e.expandSiteId) {
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⛺ 개척대', e.x, e.y - size / 2 - 9);
      } else if (e.raidMode) {
        // Raider badge!
        ctx.fillStyle = '#fb923c';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚔ 습격대', e.x, e.y - size / 2 - 9);
      }
    }

    // 11. Player
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 11, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (p.buffs.guardShout > 0) {
      ctx.strokeStyle = 'rgba(250,204,21,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.buffs.deflectStance > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 21 + Math.sin(this.time * 10) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (p.buffs.hawkEye > 0) {
      ctx.strokeStyle = 'rgba(56,189,248,0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    if (p.invulnTimer > 0 && Math.floor(this.time * 24) % 2 === 0) ctx.globalAlpha = 0.55;
    if (p.buffs.smokeStep > 0) ctx.globalAlpha = 0.65;
    this._drawSprite(ctx, 'player', p.x, p.y, 36, p.facingX);
    ctx.restore();

    // Active Guard Directional Barrier (arched energy wall only — no shield icon!)
    if (p.buffs.guardBlock > 0) {
      const ga = p.buffs.guardAngle || 0;
      ctx.save();
      // Soft outer barrier glow
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 24, ga - 0.72, ga + 0.72);
      ctx.stroke();
      // Main arched barrier wall
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.95)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 24, ga - 0.72, ga + 0.72);
      ctx.stroke();
      // Crisp bright inner edge
      ctx.strokeStyle = 'rgba(240, 249, 255, 0.92)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 25.5, ga - 0.65, ga + 0.65);
      ctx.stroke();
      ctx.restore();
    }

    // Active Grapple Hold visual (interlocking clash rings + binding lines + remaining hold bar!)
    if (p.grappleState) {
      const gr = p.grappleState;
      const t = world.enemies.find((e) => e.uid === gr.targetUid && !e.dead);
      if (t) {
        const remRatio = Math.max(0, 1 - gr.elapsed / gr.maxDuration);
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(t.x, t.y);
        ctx.stroke();

        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.radius + 7 + Math.sin(this.time * 16) * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Grapple remaining duration bar above target
        ctx.fillStyle = 'rgba(0,0,0,0.78)';
        ctx.fillRect(t.x - 24, t.y - t.radius - 20, 48, 5);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(t.x - 23, t.y - t.radius - 19, Math.max(0, 46 * remRatio), 3);
        ctx.restore();
      }
    }

    // 11.5. Goblin King Spirit Ascension (semi-transparent gray ghost + golden halo ring floating skyward!)
    for (const asc of engine.bossAscensions || []) {
      const prog = 1 - asc.timer / asc.maxTimer; // 0 -> 1
      const alpha = Math.max(0, Math.min(0.68, (1 - prog * 0.85) * 0.72));
      const sx = asc.x + Math.sin(asc.swayPhase) * 6;
      const sy = asc.y;
      ctx.save();
      // Ethereal ascending light column
      const colGrad = ctx.createLinearGradient(sx, sy + 40, sx, sy - 65);
      colGrad.addColorStop(0, 'rgba(226, 232, 240, 0)');
      colGrad.addColorStop(0.5, `rgba(226, 232, 240, ${alpha * 0.35})`);
      colGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = colGrad;
      ctx.fillRect(sx - 28, sy - 65, 56, 105);

      // Semi-transparent grayscale Goblin King sprite
      ctx.globalAlpha = alpha;
      try { ctx.filter = 'grayscale(100%) brightness(1.35) contrast(0.9)'; } catch {}
      this._drawSprite(ctx, asc.sprite, sx, sy, 64, 1);
      try { ctx.filter = 'none'; } catch {}

      // Glowing Halo Ring floating above the Goblin King's head!
      const haloY = sy - 38 + Math.sin(asc.swayPhase * 1.4) * 2;
      ctx.globalAlpha = Math.min(0.95, alpha * 1.45);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(sx, haloY, 17, 5.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(sx, haloY, 17, 5.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(sx, haloY, 15.5, 4.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 11.6. 4-Tier Lightning Beam (천둥의 뇌광: thick continuous fantasy thunder laser!)
    if (p.channelBeam) {
      const bm = p.channelBeam;
      const pulse = Math.sin(this.time * 42) * 3.5;
      const dx = bm.endX - p.x;
      const dy = bm.endY - p.y;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);

      ctx.save();
      ctx.lineCap = 'round';
      // Wide outer cyan thunder aura
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
      ctx.lineWidth = bm.width + 10 + pulse;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(bm.endX, bm.endY);
      ctx.stroke();

      // Thick main beam body
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = bm.width * 0.65 + pulse * 0.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(bm.endX, bm.endY);
      ctx.stroke();

      // Blinding white-yellow core
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = Math.max(4, bm.width * 0.28);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(bm.endX, bm.endY);
      ctx.stroke();

      // Crackling jagged lightning helix along the beam
      const segs = Math.max(4, Math.floor(len / 24));
      const perpX = -Math.sin(ang);
      const perpY = Math.cos(ang);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      for (let s = 1; s < segs; s++) {
        const t = s / segs;
        const jit = (Math.sin(this.time * 55 + s * 2.7) * 0.65 + (Math.random() - 0.5) * 0.7) * (bm.width * 0.55);
        ctx.lineTo(p.x + dx * t + perpX * jit, p.y + dy * t + perpY * jit);
      }
      ctx.lineTo(bm.endX, bm.endY);
      ctx.stroke();

      // Origin & impact flares
      for (const [fx, fy, r] of [[p.x + Math.cos(ang) * 14, p.y + Math.sin(ang) * 14, 14], [bm.endX, bm.endY, 17]]) {
        const g = ctx.createRadialGradient(fx, fy, 2, fx, fy, r + pulse * 0.5);
        g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        g.addColorStop(0.5, 'rgba(56, 189, 248, 0.7)');
        g.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(fx, fy, r + pulse * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 11.7. Chain Lightning Jagged Arcs
    for (const arc of engine.lightningArcs || []) {
      const alpha = Math.max(0, arc.timer / arc.maxTimer);
      const dx = arc.x2 - arc.x1;
      const dy = arc.y2 - arc.y1;
      const len = Math.hypot(dx, dy);
      const segs = Math.max(3, Math.floor(len / 22));
      const perpX = len > 0 ? -dy / len : 0;
      const perpY = len > 0 ? dx / len : 0;
      const pts = [{ x: arc.x1, y: arc.y1 }];
      for (let s = 1; s < segs; s++) {
        const t = s / segs;
        const off = (Math.random() - 0.5) * 18;
        pts.push({ x: arc.x1 + dx * t + perpX * off, y: arc.y1 + dy * t + perpY * off });
      }
      pts.push({ x: arc.x2, y: arc.y2 });

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = arc.color || '#38bdf8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.stroke();
      ctx.restore();
    }

    // 12. Slash & AoE Waves
    for (const sl of engine.slashes) {
      const alpha = Math.max(0, sl.timer / sl.maxTimer);
      ctx.save();
      ctx.globalAlpha = alpha * 0.65;
      ctx.fillStyle = sl.color;
      ctx.beginPath();
      ctx.moveTo(sl.x, sl.y);
      ctx.arc(sl.x, sl.y, sl.range, sl.angle - sl.arc / 2, sl.angle + sl.arc / 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 13. Projectiles
    for (const pr of engine.projectiles) {
      if (pr.shape === 'crescent') {
        // 4단계 바람 가르기(검풍): 날카로운 초승달 모양 검풍 투사체!
        const ang = pr.angle ?? Math.atan2(pr.vy, pr.vx);
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(ang);
        // Outer cyan wind aura crescent
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.88)';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-6, 0, pr.radius + 5, -Math.PI * 0.44, Math.PI * 0.44);
        ctx.stroke();
        // Sharp bright white inner wind blade
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(-4, 0, pr.radius + 5, -Math.PI * 0.38, Math.PI * 0.38);
        ctx.stroke();
        // Trailing wind streaks
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-4, -10);
        ctx.lineTo(-22, -12);
        ctx.moveTo(-4, 10);
        ctx.lineTo(-22, 12);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      if (pr.shape === 'lightning_bolt') {
        // 1단계 졸트 & 일렉트릭볼 전격탄: 날카로운 지그재그 번개 투사체
        const ang = Math.atan2(pr.vy, pr.vx);
        const len = pr.radius * 3.1;
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(ang);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = pr.color || '#38bdf8';
        ctx.lineWidth = pr.radius * 0.9;
        ctx.beginPath();
        ctx.moveTo(-len * 0.6, 0);
        ctx.lineTo(-len * 0.2, -3.5);
        ctx.lineTo(len * 0.15, 3.5);
        ctx.lineTo(len * 0.6, 0);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        ctx.lineTo(-len * 0.2, -2.5);
        ctx.lineTo(len * 0.15, 2.5);
        ctx.lineTo(len * 0.55, 0);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      if (pr.shape === 'electric_ball') {
        // 2단계 일렉트릭볼: 플레이어보다 살짝 작은 거대한 전격 구체 + 주변 방전 아크!
        const pulse = Math.sin(this.time * 24) * 1.4;
        ctx.save();
        // Faint zap range ring
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.zapRadius || 118, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Outer electric glow
        const grad = ctx.createRadialGradient(pr.x, pr.y, 2, pr.x, pr.y, pr.radius + 9 + pulse);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
        grad.addColorStop(0.42, 'rgba(56, 189, 248, 0.92)');
        grad.addColorStop(0.75, 'rgba(37, 99, 235, 0.45)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.radius + 9 + pulse, 0, Math.PI * 2);
        ctx.fill();

        // Main solid electric sphere
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.radius * 0.55, 0, Math.PI * 2);
        ctx.fill();

        // Crackling sparks orbiting the orb
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.6;
        for (let k = 0; k < 3; k++) {
          const a0 = this.time * 9 + (k * Math.PI * 2) / 3;
          const r1 = pr.radius + 2;
          const r2 = pr.radius + 6;
          ctx.beginPath();
          ctx.moveTo(pr.x + Math.cos(a0) * r1, pr.y + Math.sin(a0) * r1);
          ctx.lineTo(pr.x + Math.cos(a0 + 0.35) * r2, pr.y + Math.sin(a0 + 0.35) * r2);
          ctx.lineTo(pr.x + Math.cos(a0 + 0.7) * r1, pr.y + Math.sin(a0 + 0.7) * r1);
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    // 14. Particles
    for (const pt of engine.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // 15. Explored-but-dim Fog Pass
    ctx.fillStyle = 'rgba(8, 12, 20, 0.56)';
    for (let ty = startY; ty <= endY; ty++) {
      for (let tx = startX; tx <= endX; tx++) {
        if (world.fog[ty * world.width + tx] === 1) {
          ctx.fillRect(tx * TILE_SIZE, ty * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }
      }
    }

    // 16. Floating Texts
    ctx.textAlign = 'center';
    for (const ft of engine.floatingTexts) {
      ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.font = 'bold 13px sans-serif';
      ctx.fillStyle = '#000000';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // Throttled Minimap Redraw (5Hz -> zero lag even on 150x120 world!)
    this.minimapTimer -= dt;
    if (this.minimapTimer <= 0) {
      this.minimapTimer = 0.2;
      this.renderMinimap(engine);
    }
  }

  _drawSprite(ctx, key, x, y, size, facing = 1) {
    const img = this.assets.get(key);
    if (!img) return;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (facing < 0) ctx.scale(-1, 1);
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  renderMinimap(engine) {
    if (!this.miniCtx || !engine.world) return;
    const ctx = this.miniCtx;
    const world = engine.world;
    const mw = this.miniCanvas.width;
    const mh = this.miniCanvas.height;
    const sx = mw / world.width;
    const sy = mh / world.height;

    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, mw, mh);

    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        const idx = y * world.width + x;
        const f = world.fog[idx];
        if (f === 0) continue;
        const t = world.tiles[idx];
        if (t === TILE.WALL || t === TILE.ACCENT_WALL) {
          ctx.fillStyle = f === 2 ? '#293548' : '#18202c';
        } else if (t === TILE.STONE_WALL) {
          ctx.fillStyle = '#94a3b8';
        } else if (t === TILE.GOBLIN_WALL) {
          ctx.fillStyle = '#b91c1c';
        } else if (t === TILE.CAMP) {
          ctx.fillStyle = '#22c55e';
        } else if (t === TILE.BOSS) {
          ctx.fillStyle = '#7f1d1d';
        } else if (t === TILE.PATH) {
          ctx.fillStyle = f === 2 ? '#c2a67a' : '#6e5e46';
        } else {
          ctx.fillStyle = f === 2 ? '#475569' : '#26303f';
        }
        ctx.fillRect(Math.floor(x * sx), Math.floor(y * sy), Math.ceil(sx), Math.ceil(sy));
      }
    }

    // Human Kingdom landmark (always known to the player!)
    if (world.kingdom) {
      const kx = (world.kingdom.x / TILE_SIZE) * sx;
      const ky = (world.kingdom.y / TILE_SIZE) * sy;
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(kx - 4, ky - 4, 8, 8);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(kx - 4, ky - 4, 8, 8);
    }

    // Villages (green = safe, orange = under attack, red-orange = occupied by goblins!)
    for (const v of world.villages || []) {
      const vx = (v.x / TILE_SIZE) * sx;
      const vy = (v.y / TILE_SIZE) * sy;
      ctx.fillStyle = v.fallen ? '#dc2626' : v.underAttackTimer > 0 ? '#f97316' : '#4ade80';
      ctx.beginPath();
      ctx.arc(vx, vy, v.fallen ? 3.8 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      if (v.fallen) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Goblin Camps (shown in red-orange once explored, or pulsing during raids/war)
    for (const c of world.goblinCamps || []) {
      if (c.destroyed) continue;
      const idx = c.tileY * world.width + c.tileX;
      if (world.fog[idx] === 0 && !world.finalWarStarted) continue;
      const cx = (c.x / TILE_SIZE) * sx;
      const cy = (c.y / TILE_SIZE) * sy;
      ctx.fillStyle = '#f97316';
      ctx.fillRect(cx - 2.5, cy - 2.5, 5, 5);
    }

    // Pending Goblin Camp Construction Sites (blinking yellow-orange ring on minimap!)
    for (const site of world.pendingCampSites || []) {
      const sxPos = (site.x / TILE_SIZE) * sx;
      const syPos = (site.y / TILE_SIZE) * sy;
      ctx.strokeStyle = site.occupying ? '#fde047' : '#fb923c';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(sxPos, syPos, 3.6 + Math.sin(this.time * 6) * 0.7, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Active Raiding & Pioneer Goblin Squads (and ALL remaining goblins once Goblin King is defeated!)
    for (const e of world.enemies) {
      if (e.dead) continue;
      if (!e.raidMode && !e.expandSiteId && !world.bossDefeated) continue;
      const ex = (e.x / TILE_SIZE) * sx;
      const ey = (e.y / TILE_SIZE) * sy;
      ctx.fillStyle = e.isBoss ? '#facc15' : e.expandSiteId ? '#fb923c' : '#ef4444';
      const sz = e.isBoss ? 4.5 : 2.5;
      ctx.fillRect(ex - sz / 2, ey - sz / 2, sz, sz);
    }

    // Explored chests
    for (const c of world.chests) {
      if (c.opened || c.hidden) continue;
      const idx = Math.floor(c.y / TILE_SIZE) * world.width + Math.floor(c.x / TILE_SIZE);
      if (world.fog[idx] === 0) continue;
      ctx.fillStyle = '#facc15';
      ctx.fillRect((c.x / TILE_SIZE) * sx - 1, (c.y / TILE_SIZE) * sy - 1, 2.5, 2.5);
    }

    // Boss / Goblin Colony beacon (tracks Goblin King's live position while alive!)
    if (!world.bossDefeated) {
      const liveBoss = world.enemies.find((e) => !e.dead && e.isBoss);
      const bx = ((liveBoss ? liveBoss.x : world.bossPos.x) / TILE_SIZE) * sx;
      const by = ((liveBoss ? liveBoss.y : world.bossPos.y) / TILE_SIZE) * sy;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(bx, by, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player dot
    const px = (engine.player.x / TILE_SIZE) * sx;
    const py = (engine.player.y / TILE_SIZE) * sy;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(px, py, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}
