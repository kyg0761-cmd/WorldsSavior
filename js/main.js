import { AssetManager } from './engine/assets.js';
import { AudioEngine } from './engine/audio.js';
import { InputManager } from './engine/input.js';
import { SaveManager } from './engine/save.js';
import { GameEngine } from './game/gameEngine.js';
import { Renderer } from './game/renderer.js';
import { UIManager } from './ui/uiManager.js';
import { STAGES } from './data/stages.js';
import { canUpgradePerk } from './data/perks.js';

class WorldsSaviorApp {
  constructor() {
    this.assets = new AssetManager();
    this.audio = new AudioEngine();
    this.save = new SaveManager();
    this.account = this.save.loadAccount();
    this.rotateDismissed = false;

    this.engine = new GameEngine({
      audio: this.audio,
      onToast: (msg, type) => this.ui.showToast(msg, type),
      onStageVictory: (info) => this.handleStageVictory(info),
      onPlayerDeath: (info) => this.handlePlayerDeath(info),
      onOpenCamp: (tab) => this.ui.openCampModal(tab),
      onHudDirty: () => this.ui.updateHud(),
      onAutoSave: () => this.persistActiveRun()
    });

    this.ui = new UIManager(this);
    this.renderer = new Renderer(
      document.getElementById('game-canvas'),
      document.getElementById('minimap-canvas'),
      this.assets
    );

    this.input = new InputManager({
      onCanvasClick: (dx, dy) => this.engine.tryClickCampfire(dx, dy),
      onToggleAutoMagic: () => this.engine.toggleAutoMagic(),
      onSkill: (slot) => this.engine.useSkill(slot, this.input.getMoveVector()),
      onPotion: () => this.engine.usePotion(),
      onInteract: () => this.engine.interact(),
      onToggleCharacter: () => {
        if (this.engine.active) this.ui.toggleCharacterModal();
      },
      onEscape: () => {
        if (this.ui.closeTopModal()) return;
        if (this.engine.active) this.ui.openPauseModal();
      }
    });

    this.lastTime = 0;
    this.hudTick = 0;
  }

  async init() {
    this._registerServiceWorker();
    await this.assets.init();
    this._checkOrientation();
    window.addEventListener('resize', () => this._checkOrientation());
    window.addEventListener('beforeunload', () => this.persistActiveRun());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.persistActiveRun();
    });

    this.ui.renderHub();
    this.ui.showScreen('hub');

    requestAnimationFrame((ts) => this._loop(ts));
  }

  _registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;

    // On local development servers, clear stale Service Workers/caches so updates show immediately!
    if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        for (const r of regs) r.unregister();
      }).catch(() => {});
      if (window.caches) {
        caches.keys().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {});
      }
      return;
    }

    // On deployed HTTPS (e.g., GitHub Pages), register Service Worker with instant update detection
    if (location.protocol === 'https:') {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController && !refreshing) {
          refreshing = true;
          window.location.reload();
        }
      });

      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch(() => {});
    }
  }

  async forceUpdateCheck() {
    this.persistActiveRun();
    try {
      if (window.caches) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update()));
      }
    } catch {
      // ignore if offline
    }
    window.location.reload();
  }

  _checkOrientation() {
    const overlay = document.getElementById('rotate-overlay');
    if (!overlay || this.rotateDismissed) return;
    const isNarrowPortrait = window.innerHeight > window.innerWidth && window.innerWidth < 720;
    overlay.classList.toggle('hidden', !isNarrowPortrait);
  }

  startStage(stageId) {
    this.audio.unlock();
    this.save.clearActiveRun();
    this.engine.startNewRun(stageId, this.account);
    this.persistActiveRun();
    this.ui.showScreen('game');
    this.ui.updateHud();
    this.ui.showToast(`🌍 ${this.engine.stage.name} 진입! 보스를 찾아 격파하세요.`);
  }

  resumeSavedRun() {
    const saved = this.save.loadActiveRun();
    if (!saved) return;
    this.audio.unlock();
    this.engine.restoreRun(saved, this.account);
    this.ui.showScreen('game');
    this.ui.updateHud();
    this.ui.showToast(`▶ ${this.engine.stage.name} 이어하기!`);
  }

  abandonSavedRun() {
    this.save.clearActiveRun();
    this.ui.renderHub();
  }

  persistActiveRun() {
    if (this.engine.active) {
      const snap = this.engine.serializeRun();
      if (snap) this.save.saveActiveRun(snap);
    }
  }

  returnToHub(keepRun = true) {
    if (keepRun && this.engine.active) {
      this.persistActiveRun();
    }
    this.engine.active = false;
    this.engine.paused = false;
    this.ui.renderHub();
    this.ui.showScreen('hub');
  }

  handleStageVictory(info) {
    this.save.clearActiveRun();
    const sid = info.stage.id;
    const expReward = info.stage.accountExpReward;
    const prevUnlocked = this.account.unlockedStage;

    this.account.clearedStages[sid] = (this.account.clearedStages[sid] || 0) + 1;
    this.account.totalKills = (this.account.totalKills || 0) + info.kills;
    if (sid >= this.account.unlockedStage && sid < STAGES.length) {
      this.account.unlockedStage = sid + 1;
    }

    const { gainedLevels } = this.save.awardAccountExp(this.account, expReward);
    this.ui.showVictoryResult({
      ...info,
      expReward,
      gainedLevels,
      unlockedNew: this.account.unlockedStage > prevUnlocked
    });
  }

  handlePlayerDeath(info) {
    // Roguelike rule: clear active stage progress on death!
    this.save.clearActiveRun();
    this.account.totalKills = (this.account.totalKills || 0) + info.kills;
    this.save.saveAccount(this.account);
    this.ui.showDeathResult(info);
  }

  investPerk(perkId) {
    const avail = this.save.getAvailableSoulPoints(this.account);
    if (!canUpgradePerk(perkId, this.account.allocatedPerks, avail)) return false;
    this.account.allocatedPerks[perkId] = (this.account.allocatedPerks[perkId] || 0) + 1;
    this.save.saveAccount(this.account);
    this.audio.play('perk');
    return true;
  }

  resetAllPerks() {
    this.account.allocatedPerks = {};
    this.save.saveAccount(this.account);
    this.audio.play('coin');
  }

  _loop(ts) {
    requestAnimationFrame((t) => this._loop(t));
    const dt = this.lastTime ? (ts - this.lastTime) / 1000 : 0.016;
    this.lastTime = ts;

    if (this.engine.active) {
      try {
        this.engine.update(dt, this.input);
        this.renderer.render(this.engine, dt);

        this.hudTick += dt;
        if (this.hudTick >= 0.1) {
          this.hudTick = 0;
          this.ui.updateHud();
        }
      } catch (err) {
        console.error('[WorldsSavior] Game loop error:', err);
      }
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const app = new WorldsSaviorApp();
  window.__worldsSavior = app;
  app.init();
});
