import { STAT_KEYS, STAT_META, getAccountExpForNextLevel } from '../data/stats.js';
import { STAGES } from '../data/stages.js';
import { PERK_CLASSES, PERKS, canUpgradePerk, computePerkBonuses } from '../data/perks.js';
import { SKILLS, SKILL_TREE_GROUPS, WEAPON_REQ_LABELS, getSkillMinLevel, getUnlockedNextSkills, getSkillReqLabel } from '../data/skills.js';
import { EQUIP_SLOTS, BLACKSMITH_WEAPONS, createBlacksmithItem, getEnhanceCost, getWeaponTemplateById } from '../data/items.js';
import { formatCardDeltas, getSkillBonusChance, getSkillCategoryShares } from '../data/cards.js';

export class UIManager {
  constructor(app) {
    this.app = app;
    this.activeCharTab = 'stats';
    this.activeCampTab = 'rest';
    this.activeHubAct = 'all';
    this.testUnlockAllStages = false;
    this.selectedSkillSlot = 0;
    this.selectedPerkId = null;
    this.perkView = { x: 0, y: 0, zoom: 0.85, initialized: false };
    this._perkLayoutCache = null;
    this._perkInteractionsBound = false;
    this._zoneToastTimer = null;
    this._bindStaticButtons();
  }

  _bindStaticButtons() {
    // Close modal buttons
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeModal(btn.dataset.close));
    });

    // Hub buttons
    document.getElementById('btn-open-perks')?.addEventListener('click', () => this.openPerkModal());
    document.getElementById('btn-open-skill-tree')?.addEventListener('click', () => this.openSkillTreeModal());
    document.getElementById('btn-open-save-modal')?.addEventListener('click', () => this.openSaveModal());
    document.querySelectorAll('#act-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeHubAct = btn.dataset.act;
        document.querySelectorAll('#act-tabs .tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        this.renderHub();
      });
    });
    document.getElementById('btn-toggle-test-unlock')?.addEventListener('click', () => {
      this.testUnlockAllStages = !this.testUnlockAllStages;
      this.renderHub();
    });
    document.getElementById('btn-resume-run')?.addEventListener('click', () => this.app.resumeSavedRun());
    document.getElementById('btn-abandon-run')?.addEventListener('click', () => {
      if (confirm('진행 중인 세계를 포기하고 초기화할까요?')) {
        this.app.abandonSavedRun();
      }
    });

    // HUD buttons
    document.getElementById('btn-hud-char')?.addEventListener('click', () => this.toggleCharacterModal());
    document.getElementById('hud-stat-alert')?.addEventListener('click', () => this.openCharacterModal('stats'));
    document.getElementById('btn-hud-audio')?.addEventListener('click', () => {
      const muted = this.app.audio.toggleMute();
      document.getElementById('btn-hud-audio').textContent = muted ? '🔇' : '🔊';
    });
    document.getElementById('btn-hud-pause')?.addEventListener('click', () => this.openPauseModal());
    document.getElementById('minimap-box')?.addEventListener('click', (e) => {
      e.currentTarget.classList.toggle('expanded');
    });

    // Character tabs
    document.querySelectorAll('#char-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCharTab = btn.dataset.tab;
        document.querySelectorAll('#char-tabs .tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        this.renderCharacterModal();
      });
    });

    // Camp tabs
    document.querySelectorAll('#camp-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCampTab = btn.dataset.campTab;
        document.querySelectorAll('#camp-tabs .tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        this.renderCampModal();
      });
    });

    // Perk reset
    document.getElementById('btn-reset-perks')?.addEventListener('click', () => {
      if (confirm('투자한 모든 영혼력을 초기화하고 돌려받을까요?')) {
        this.app.resetAllPerks();
        this.renderPerkModal();
        this.renderHub();
      }
    });

    // Pause modal actions
    document.getElementById('btn-pause-resume')?.addEventListener('click', () => this.closeModal('modal-pause'));
    document.getElementById('btn-pause-fullscreen')?.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });
    document.getElementById('btn-pause-update')?.addEventListener('click', () => {
      this.app.forceUpdateCheck();
    });
    document.getElementById('btn-force-update')?.addEventListener('click', () => {
      this.app.forceUpdateCheck();
    });
    document.getElementById('btn-pause-hub')?.addEventListener('click', () => {
      this.closeModal('modal-pause');
      this.app.returnToHub(true);
    });
    document.getElementById('btn-pause-restart')?.addEventListener('click', () => {
      if (confirm('현재 스테이지 진행이 초기화되고 처음부터 시작합니다. 계속할까요?')) {
        this.closeModal('modal-pause');
        this.app.startStage(this.app.engine.stage.id);
      }
    });

    // Save Export / Import
    document.getElementById('btn-export-save')?.addEventListener('click', () => {
      const box = document.getElementById('save-code-box');
      box.value = this.app.save.exportAccountCode(this.app.account);
      box.select();
      navigator.clipboard?.writeText(box.value).catch(() => {});
      this.showToast('백업 코드를 생성했습니다! (안전한 곳에 보관하세요)');
    });
    document.getElementById('btn-import-save')?.addEventListener('click', () => {
      const box = document.getElementById('save-code-box');
      if (!box.value.trim()) return;
      try {
        this.app.account = this.app.save.importAccountCode(box.value);
        this.renderHub();
        this.closeModal('modal-save');
        this.showToast('계정 데이터를 성공적으로 복원했습니다!');
      } catch (err) {
        alert(err.message || '복원에 실패했습니다.');
      }
    });
    document.getElementById('btn-wipe-save')?.addEventListener('click', () => {
      if (confirm('정말로 모든 계정 레벨, 영혼력, 해금 기록을 초기화할까요?')) {
        this.app.account = this.app.save.wipeAll();
        this.renderHub();
        this.closeModal('modal-save');
        this.showToast('모든 데이터를 초기화했습니다.');
      }
    });

    // Dismiss landscape rotate prompt
    document.getElementById('btn-dismiss-rotate')?.addEventListener('click', () => {
      this.app.rotateDismissed = true;
      document.getElementById('rotate-overlay')?.classList.add('hidden');
    });
  }

  showScreen(screenId) {
    document.getElementById('screen-hub')?.classList.toggle('hidden', screenId !== 'hub');
    document.getElementById('screen-game')?.classList.toggle('hidden', screenId !== 'game');
  }

  openModal(modalId) {
    document.getElementById(modalId)?.classList.remove('hidden');
    if (this.app.engine.active) this.app.engine.paused = true;
  }

  closeModal(modalId) {
    document.getElementById(modalId)?.classList.add('hidden');
    if (!this.hasOpenModal() && this.app.engine.active) {
      this.app.engine.paused = false;
    }
  }

  hasOpenModal() {
    return Array.from(document.querySelectorAll('.modal-backdrop')).some((el) => !el.classList.contains('hidden'));
  }

  closeTopModal() {
    const open = Array.from(document.querySelectorAll('.modal-backdrop')).filter((el) => !el.classList.contains('hidden'));
    if (open.length > 0) {
      this.closeModal(open[open.length - 1].id);
      return true;
    }
    return false;
  }

  showToast(message, type = 'event') {
    if (type === 'zone') {
      // Single-slot top-center transparent text: replaces previous zone notification immediately in-place!
      const slot = document.getElementById('zone-toast-slot');
      if (!slot) return;
      if (this._zoneToastTimer) clearTimeout(this._zoneToastTimer);
      slot.classList.remove('fade-out');
      slot.textContent = message;
      slot.classList.add('visible');
      this._zoneToastTimer = setTimeout(() => {
        slot.classList.add('fade-out');
        this._zoneToastTimer = setTimeout(() => {
          slot.classList.remove('visible', 'fade-out');
          slot.textContent = '';
        }, 300);
      }, 2100);
      return;
    }

    // Side transparent event feed (no opaque box, max 4 lines)
    const container = document.getElementById('toast-container');
    if (!container) return;
    while (container.children.length >= 4) {
      container.firstElementChild?.remove();
    }
    const el = document.createElement('div');
    el.className = 'toast-item';
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.classList.add('fade-out');
      setTimeout(() => el.remove(), 300);
    }, 3200);
  }

  // === HUB SCREEN ===
  renderHub() {
    const acc = this.app.account;
    const nextExp = getAccountExpForNextLevel(acc.accountLevel);
    const availSoul = this.app.save.getAvailableSoulPoints(acc);

    document.getElementById('hub-acc-level').textContent = `Lv. ${acc.accountLevel}`;
    document.getElementById('hub-acc-exp-fill').style.width = `${Math.min(100, (acc.accountExp / nextExp) * 100)}%`;
    document.getElementById('hub-acc-exp-text').textContent = `${acc.accountExp} / ${nextExp} EXP`;
    document.getElementById('hub-soul-points').textContent = `✦ ${availSoul} (누적 ${acc.soulPointsTotal})`;

    // Resume Banner
    const savedRun = this.app.save.loadActiveRun();
    const banner = document.getElementById('resume-banner');
    if (savedRun && savedRun.player) {
      banner.classList.remove('hidden');
      document.getElementById('resume-title').textContent = `${savedRun.stageName} 진행 중`;
      document.getElementById('resume-detail').textContent = `스테이지 Lv.${savedRun.player.level} · HP ${Math.round(savedRun.player.hp)}/${savedRun.player.maxHp} · 처치 ${savedRun.player.kills}`;
    } else {
      banner.classList.add('hidden');
    }

    // Update Test Unlock Toggle button
    const testBtn = document.getElementById('btn-toggle-test-unlock');
    if (testBtn) {
      testBtn.textContent = this.testUnlockAllStages ? '🔓 테스트용 전체 개방: ON' : '🔒 테스트용 전체 개방: OFF';
      testBtn.classList.toggle('btn-soul', this.testUnlockAllStages);
      testBtn.classList.toggle('btn-ghost', !this.testUnlockAllStages);
    }

    // Stage Cards (filtered by Act tab)
    const list = document.getElementById('stage-list');
    list.innerHTML = '';
    const visibleStages = this.activeHubAct === 'all'
      ? STAGES
      : STAGES.filter((s) => String(s.act || 1) === String(this.activeHubAct));

    for (const st of visibleStages) {
      const unlocked = this.testUnlockAllStages || st.id <= acc.unlockedStage;
      const clears = acc.clearedStages[st.id] || 0;
      const card = document.createElement('div');
      card.className = `stage-card ${unlocked ? '' : 'locked'}`;
      card.style.setProperty('--stage-accent', st.themeColor);
      card.innerHTML = `
        <div class="stage-card-top">
          <span class="stage-num">STAGE ${st.id}</span>
          ${clears > 0 ? `<span class="clear-badge">✓ 구원 완료 (${clears}회)</span>` : unlocked ? `<span class="open-badge">${this.testUnlockAllStages && st.id > acc.unlockedStage ? '테스트 개방' : '도전 가능'}</span>` : `<span class="lock-badge">🔒 이전 세계 클리어 필요</span>`}
        </div>
        <h3>${st.name}</h3>
        <div class="stage-sub">${st.subtitle}</div>
        <p class="stage-desc">${st.description}</p>
        <div class="stage-card-foot">
          <span class="stage-reward">✦ ${st.recommendedText}</span>
          <button class="btn ${unlocked ? 'btn-primary' : 'btn-ghost'}" ${unlocked ? '' : 'disabled'} data-start-stage="${st.id}">
            ${clears > 0 ? '↺ 재도전' : '▶ 세계 진입'}
          </button>
        </div>
      `;
      list.appendChild(card);
    }

    list.querySelectorAll('[data-start-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = Number(btn.dataset.startStage);
        const saved = this.app.save.loadActiveRun();
        if (saved && !confirm('진행 중인 다른 세계 저장이 덮어씌워집니다. 새 세계에 진입할까요?')) return;
        this.app.startStage(sid);
      });
    });
  }

  // === LIVE HUD ===
  updateHud() {
    const eng = this.app.engine;
    if (!eng.active || !eng.player) return;
    const p = eng.player;

    document.getElementById('hud-level').textContent = p.level;
    document.getElementById('hud-hp-fill').style.width = `${Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100))}%`;
    document.getElementById('hud-hp-text').textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    document.getElementById('hud-mp-fill').style.width = `${Math.max(0, Math.min(100, (p.mp / p.maxMp) * 100))}%`;
    document.getElementById('hud-mp-text').textContent = `${Math.floor(p.mp)} / ${p.maxMp}`;
    document.getElementById('hud-xp-fill').style.width = `${Math.max(0, Math.min(100, (p.exp / p.nextExp) * 100))}%`;
    document.getElementById('hud-xp-text').textContent = `${p.exp} / ${p.nextExp}`;
    document.getElementById('hud-gold').textContent = `🪙 ${p.gold}`;
    document.getElementById('hud-potion-count').textContent = p.potions;

    const statAlert = document.getElementById('hud-stat-alert');
    const charDot = document.getElementById('char-dot');
    const pendingTotal = eng.getTotalPendingDrafts();
    const hasSkillBonus = (p.pendingSkillDrafts || 0) > 0;
    if (pendingTotal > 0) {
      statAlert.classList.remove('hidden');
      statAlert.textContent = hasSkillBonus
        ? `✨ 보너스 스킬 +${p.pendingSkillDrafts}`
        : `🃏 레벨업 +${pendingTotal}`;
      statAlert.classList.add('ready');
      charDot.classList.remove('hidden');
    } else {
      statAlert.classList.add('hidden');
      charDot.classList.add('hidden');
    }

    // Zone Banner
    document.getElementById('hud-stage-name').textContent = `제${eng.stage.id}세계`;
    if (eng.currentZone) {
      document.getElementById('hud-zone-name').textContent = eng.currentZone.name;
      const tag = document.getElementById('hud-danger-tag');
      tag.textContent = eng.currentZone.danger;
      tag.className = `danger-tag ${eng.currentZone.dangerClass}`;
    }

    // Kingdom / Village / Camp / Final War Status Bar (Stage 1)
    const warBar = document.getElementById('war-status-bar');
    if (warBar) {
      if (eng.world && eng.world.kingdom) {
        warBar.classList.remove('hidden');
        const kPct = Math.ceil((eng.world.kingdom.hp / eng.world.kingdom.maxHp) * 100);
        const totalV = eng.world.villages.length;
        const aliveV = eng.world.villages.filter((v) => !v.fallen).length;
        const activeCamps = eng.world.goblinCamps.filter((c) => !c.destroyed).length;
        const remGoblins = eng._countRemainingStage1Goblins();
        if (eng.world.bossDefeated) {
          warBar.classList.add('final-war');
          warBar.textContent = eng.world.bossAscensionDone
            ? `👑 고블린 킹 승천 완료 · 남은 고블린 ${remGoblins}마리 (모두 토벌 시 클리어!)`
            : `👑 고블린 킹 영혼 승천 중... · 남은 고블린 ${remGoblins}마리`;
        } else if (eng.world.finalWarStarted) {
          warBar.classList.add('final-war');
          warBar.textContent = `⚔️ 최종 결전! 왕국 ${kPct}% · 마을 ${aliveV}/${totalV} · 고블린 ${remGoblins}마리 — 고블린 킹 & 군단 토벌!`;
        } else {
          warBar.classList.remove('final-war');
          warBar.textContent = `🏰 왕국 ${kPct}% · 🏘️ 마을 ${aliveV}/${totalV} · ⛺ 고블린 캠프 ${activeCamps}`;
        }
      } else {
        warBar.classList.add('hidden');
      }
    }

    // Boss Bar
    const bossWrap = document.getElementById('boss-bar-wrap');
    if (eng.activeBoss && !eng.activeBoss.dead) {
      bossWrap.classList.remove('hidden');
      document.getElementById('boss-name').textContent = `☠️ Lv.${eng.activeBoss.level || 20} ${eng.activeBoss.name}`;
      document.getElementById('boss-hp-fill').style.width = `${Math.max(0, (eng.activeBoss.hp / eng.activeBoss.maxHp) * 100)}%`;
      document.getElementById('boss-hp-text').textContent = `${Math.ceil(eng.activeBoss.hp)} / ${eng.activeBoss.maxHp}`;
    } else {
      bossWrap.classList.add('hidden');
    }

    // Interact Prompt
    const iPrompt = document.getElementById('interact-prompt');
    if (eng.nearestInteractable) {
      iPrompt.classList.remove('hidden');
      document.getElementById('btn-interact').textContent = eng.nearestInteractable.label;
    } else {
      iPrompt.classList.add('hidden');
    }

    // Auto-Magic Global Toggle Button
    const btnAutoMagic = document.getElementById('btn-auto-magic');
    const autoMagicLabel = document.getElementById('auto-magic-label');
    if (btnAutoMagic && autoMagicLabel) {
      const on = p.autoMagicEnabled !== false;
      btnAutoMagic.classList.toggle('active', on);
      btnAutoMagic.classList.toggle('off', !on);
      autoMagicLabel.textContent = on ? '자동마법 ON' : '자동마법 OFF';
    }

    // Skill Buttons & Cooldowns (5 Slots)
    const curWeaponType = eng.derived ? eng.derived.weaponType : 'sword';
    const autoFlags = p.skillAutoCast || [true, true, true, true, true];
    for (let i = 0; i < 5; i++) {
      const btn = document.getElementById(`btn-skill-${i}`);
      if (!btn) continue;
      const sid = p.equippedSkills[i];
      const sk = sid ? SKILLS[sid] : null;
      const mask = btn.querySelector('.cd-mask');
      const autoDot = btn.querySelector('.sk-auto-dot');
      if (sk) {
        btn.classList.remove('empty');
        const lockedByWeapon = Boolean(sk.weaponReq && !eng._matchesWeaponReq(sk.weaponReq));
        const isBeam = Boolean(p.channelBeam && p.channelBeam.slotIndex === i);
        const isGrapple = Boolean(p.grappleState && p.grappleState.slotIndex === i);
        const isChanneling = isBeam || isGrapple;
        const isAutoOn = Boolean(autoFlags[i]) && (sk.damageType !== 'mag' || p.autoMagicEnabled !== false);
        btn.classList.toggle('weapon-locked', lockedByWeapon);
        btn.classList.toggle('channeling', isChanneling);
        btn.classList.toggle('auto-on', isAutoOn);
        if (autoDot) autoDot.classList.toggle('hidden', !autoFlags[i]);
        btn.querySelector('.sk-icon').textContent = lockedByWeapon ? '🔒' : sk.icon;
        btn.querySelector('.sk-name').textContent = lockedByWeapon
          ? (sk.weaponReq === 'sword' ? '검 필요' : '활 필요')
          : isGrapple
            ? '제압중'
            : isBeam
              ? '발사중'
              : sk.name.slice(0, 4);
        const cd = p.skillCooldowns[i] || 0;
        if (cd > 0 && !isChanneling) {
          const pct = Math.min(100, (cd / sk.cooldown) * 100);
          mask.style.height = `${pct}%`;
          mask.textContent = cd.toFixed(1);
        } else {
          mask.style.height = '0%';
          mask.textContent = '';
        }
      } else {
        btn.classList.add('empty');
        btn.classList.remove('weapon-locked', 'channeling', 'auto-on');
        if (autoDot) autoDot.classList.add('hidden');
        btn.querySelector('.sk-icon').textContent = '·';
        btn.querySelector('.sk-name').textContent = '비어있음';
        mask.style.height = '0%';
        mask.textContent = '';
      }
    }
  }

  // === CHARACTER MODAL (STATS / EQUIP / SKILLS / ACTIVE PERKS) ===
  toggleCharacterModal() {
    const el = document.getElementById('modal-character');
    if (el.classList.contains('hidden')) {
      this.openCharacterModal(this.activeCharTab);
    } else {
      this.closeModal('modal-character');
    }
  }

  openCharacterModal(tab = 'stats') {
    this.activeCharTab = tab;
    document.querySelectorAll('#char-tabs .tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    this.openModal('modal-character');
    this.renderCharacterModal();
  }

  renderCharacterModal() {
    const eng = this.app.engine;
    if (!eng.player) return;
    const body = document.getElementById('char-modal-body');
    const p = eng.player;
    const d = eng.derived;

    if (this.activeCharTab === 'stats') {
      const pendingLv = p.pendingLevelUps || 0;
      const pendingSk = p.pendingSkillDrafts || 0;
      const totalDrafts = pendingLv + pendingSk;
      const canDraft = totalDrafts > 0;

      body.innerHTML = `
        <div class="levelup-safe-banner ${canDraft ? 'ready' : ''}">
          <div class="lv-banner-info">
            <strong>🃏 로그라이크 레벨업 (스텟 대기: ${pendingLv}회${pendingSk > 0 ? ` · ✨ 보너스 스킬: ${pendingSk}회` : ''})</strong>
            <span>${totalDrafts > 0
              ? '어디서든 레벨업 카드를 선택할 수 있습니다! (레벨업으로 HP는 늘지 않으며, 강인함으로 HP +1·질김 +5가 상승합니다)'
              : '현재 대기 중인 레벨업이 없습니다. 몬스터를 처치해 레벨을 올리세요.'}</span>
          </div>
          <button id="btn-char-levelup" class="btn ${canDraft ? 'btn-soul' : 'btn-ghost'}" ${canDraft ? '' : 'disabled'}>
            ${pendingSk > 0 ? `✨ 보너스 스킬 (${pendingSk})` : `✨ 레벨업 (${pendingLv})`}
          </button>
        </div>

        <div class="char-stats-layout">
          <div class="panel-box">
            <div class="panel-title-row">
              <h3>6대 능력치</h3>
              <span class="muted-text">레벨업 카드로만 성장</span>
            </div>
            <div class="stat-list">
              ${STAT_KEYS.map((k) => {
                const m = STAT_META[k];
                const baseVal = p.stats[k];
                const effVal = d.totalStats[k];
                const bonus = effVal - baseVal;
                return `
                  <div class="stat-row">
                    <div class="stat-info">
                      <span class="stat-name" style="color:${m.color}">${m.icon} ${m.name}</span>
                      <span class="stat-desc">${m.desc}</span>
                    </div>
                    <div class="stat-val-box">
                      <strong class="stat-num">${effVal}${bonus > 0 ? `<small class="bonus-txt"> (+${bonus})</small>` : ''}</strong>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div class="panel-box">
            <h3>전투 & 탐험 상세 수치</h3>
            <div class="derived-grid">
              <div><span>물리 공격력</span><strong>${d.physAtk}</strong></div>
              <div><span>마법 공격력</span><strong>${d.magAtk}</strong></div>
              <div><span>무기 발휘율</span><strong>${Math.round((d.weaponMasteryRatio || 0) * 100)}% (${STAT_META[d.weaponReqStat || 'str'].short} ${d.totalStats[d.weaponReqStat || 'str']}/${d.weaponReqVal || 10})</strong></div>
              <div><span>묵직함 (단단함 관통)</span><strong>${d.heaviness || 0}</strong></div>
              <div><span>예리함 (질김 관통)</span><strong>${Math.round((d.sharpness || 0) * 100)}%</strong></div>
              <div><span>공격 속도</span><strong>${d.atkSpeed}x</strong></div>
              <div><span>명중력</span><strong>${d.accuracy}</strong></div>
              <div><span>이동 속도</span><strong>${d.moveSpeed}</strong></div>
              <div><span>회피력</span><strong>${d.evasion}</strong></div>
              <div><span>치명타 확률</span><strong>${d.critChance}%</strong></div>
              <div><span>치명타 배율</span><strong>${d.critMult}x</strong></div>
              <div><span>최대 HP</span><strong>${d.maxHp}</strong></div>
              <div><span>최대 MP</span><strong>${d.maxMp}</strong></div>
              <div><span>단단함 (물리 절대방어)</span><strong>${d.hardness ?? d.defense ?? 0}</strong></div>
              <div><span>질김 (물리 상대방어)</span><strong>${d.toughness || 0} (${((d.toughnessPct || 0) * 100).toFixed(1)}%)</strong></div>
              <div><span>마법 방어력 (절대)</span><strong>${d.magDef || 0}</strong></div>
              <div><span>마법 저항력 (상대)</span><strong>${Math.round((d.magRes || 0) * 100)}%</strong></div>
              <div><span>디버프 저항</span><strong>${Math.round((d.debuffResist || 0) * 100)}%</strong></div>
              <div><span>야외 HP 재생</span><strong>${d.outdoorHpRegen > 0 ? `+${d.outdoorHpRegen}/초` : '0/초'}</strong></div>
              <div><span>마을 회복속도</span><strong>${((d.safeHealPctPerSec || 0.08) * 100).toFixed(1)}%/초</strong></div>
              <div><span>무기 사거리</span><strong>${d.weaponReach.toFixed(1)}m</strong></div>
              <div><span>시야 반경</span><strong>${d.visionRadius.toFixed(1)}m</strong></div>
              <div><span>은신 포착</span><strong>${d.stealthDetectRadius.toFixed(1)}m</strong></div>
              <div><span>스킬 등장 확률</span><strong>${Number((getSkillBonusChance(eng.perkBonus) * 100).toFixed(1))}%</strong></div>
              <div><span>처치 수</span><strong>${p.kills}</strong></div>
            </div>
          </div>
        </div>
      `;

      document.getElementById('btn-char-levelup')?.addEventListener('click', () => {
        if (eng.getTotalPendingDrafts() > 0) {
          this.openLevelUpCardModal();
        }
      });
    } else if (this.activeCharTab === 'equip') {
      const renderItemStats = (it) => {
        const parts = [];
        const mult = 1 + (it.enhance || 0) * 0.14;
        const wTpl = it.slot === 'weapon' ? getWeaponTemplateById(it.id) : null;
        const reqKey = 'str';
        const reqVal = (wTpl && wTpl.reqVal) || it.reqVal || null;
        const ratio = reqVal ? Math.min(1, (d.totalStats[reqKey] || 0) / reqVal) : 1;
        if (it.physAtk) {
          const maxV = Math.round(it.physAtk * mult);
          const curV = Math.round(maxV * ratio);
          parts.push(reqVal ? `물공 ${curV}/${maxV}` : `물공+${maxV}`);
        }
        if (it.magAtk) {
          const maxV = Math.round(it.magAtk * mult);
          const curV = Math.round(maxV * ratio);
          parts.push(reqVal ? `마공 ${curV}/${maxV}` : `마공+${maxV}`);
        }
        if (reqVal) {
          parts.push(`요구 ${STAT_META[reqKey].short} ${reqVal} (${Math.round(ratio * 100)}%)`);
        }
        const sharp = (wTpl && wTpl.sharpness) ?? it.sharpness ?? 0;
        const heavy = (wTpl && wTpl.heaviness) ?? it.heaviness ?? 0;
        const hard = (wTpl && (wTpl.hardness ?? wTpl.defense)) ?? (it.hardness ?? it.defense ?? 0);
        if (sharp) parts.push(`예리함 ${Math.round(sharp * ratio * 100)}%/${Math.round(sharp * 100)}%`);
        if (heavy) parts.push(`묵직함 ${(heavy * ratio).toFixed(1)}/${heavy}`);
        if (typeof it.reach === 'number') parts.push(`사거리 ${it.reach.toFixed(1)}m`);
        if (hard) parts.push(`단단함 ${Math.round(hard * mult * ratio)}/${Math.round(hard * mult)}`);
        if (it.evasion) parts.push(`회피 ${Math.round(it.evasion * mult * ratio)}/${Math.round(it.evasion * mult)}`);
        if (it.hp) parts.push(`HP+${Math.round(it.hp * mult * ratio)}`);
        if (it.mp) parts.push(`MP+${Math.round(it.mp * mult * ratio)}`);
        if (it.mpRegenBonus) parts.push(`MP회복+${(it.mpRegenBonus * mult * ratio).toFixed(2)}/초`);
        if (it.bonuses) {
          for (const [k, v] of Object.entries(it.bonuses)) {
            parts.push(`${STAT_META[k].short}+${Math.round(v * ratio)}`);
          }
        }
        return parts.join(' · ') || '기본 옵션';
      };

      body.innerHTML = `
        <div class="equip-layout">
          <div class="panel-box">
            <h3>장착 중인 장비 (5슬롯)</h3>
            <div class="equip-slots">
              ${EQUIP_SLOTS.map((sl) => {
                const it = p.equipment[sl.key];
                return `
                  <div class="equip-slot-row">
                    <span class="slot-label">${sl.icon} ${sl.name}</span>
                    ${it
                      ? `<div class="item-main">
                          <strong style="color:${it.rarityColor}">${it.icon} ${it.name}${it.enhance ? ` +${it.enhance}` : ''}</strong>
                          <small>${renderItemStats(it)}</small>
                        </div>`
                      : `<div class="item-main muted-text">비어있음</div>`
                    }
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div class="panel-box">
            <div class="panel-title-row">
              <h3>가방 (${p.inventory.length})</h3>
              <span class="gold-text">🪙 ${p.gold} G</span>
            </div>
            <div class="inv-list">
              ${p.inventory.length === 0 ? '<p class="muted-text">가방이 비어있습니다. 무기는 왕국 대장장이에게서 구매할 수 있습니다!</p>' : ''}
              ${p.inventory.map((it, idx) => {
                if (it.type === 'skillbook') {
                  const known = p.learnedSkills.includes(it.skillId);
                  return `
                    <div class="inv-row">
                      <div class="item-main">
                        <strong style="color:#38bdf8">${it.icon} ${it.name}</strong>
                        <small>${it.desc}</small>
                      </div>
                      <div class="inv-actions">
                        <button class="btn btn-primary btn-xs" data-use-book="${idx}">${known ? '습득됨(판매)' : '습득'}</button>
                      </div>
                    </div>
                  `;
                }
                return `
                  <div class="inv-row">
                    <div class="item-main">
                      <strong style="color:${it.rarityColor}">${it.icon} [${it.rarityName}] ${it.name}${it.enhance ? ` +${it.enhance}` : ''}</strong>
                      <small>${renderItemStats(it)}</small>
                    </div>
                    <div class="inv-actions">
                      <button class="btn btn-primary btn-xs" data-equip-idx="${idx}">장착</button>
                      <button class="btn btn-ghost btn-xs" data-sell-idx="${idx}">판매(${Math.round(it.value * 0.5)}G)</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;

      body.querySelectorAll('[data-equip-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.equipIdx);
          const item = p.inventory[idx];
          if (!item) return;
          const prev = p.equipment[item.slot];
          p.equipment[item.slot] = item;
          p.inventory.splice(idx, 1);
          if (prev) p.inventory.push(prev);
          eng.recalcStats(false);
          this.app.audio.play('perk');
          this.renderCharacterModal();
          this.updateHud();
        });
      });

      body.querySelectorAll('[data-sell-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.sellIdx);
          const item = p.inventory[idx];
          if (!item) return;
          const gain = Math.round(item.value * 0.5);
          p.gold += gain;
          p.inventory.splice(idx, 1);
          this.app.audio.play('coin');
          this.renderCharacterModal();
          this.updateHud();
        });
      });

      body.querySelectorAll('[data-use-book]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.useBook);
          const book = p.inventory[idx];
          if (!book) return;
          if (p.learnedSkills.includes(book.skillId)) {
            p.gold += 35;
            p.inventory.splice(idx, 1);
            this.app.audio.play('coin');
            this.showToast('이미 배운 스킬이라 35G에 판매했습니다.');
          } else {
            p.learnedSkills.push(book.skillId);
            const emptySlot = p.equippedSkills.findIndex((s) => !s);
            if (emptySlot !== -1) p.equippedSkills[emptySlot] = book.skillId;
            p.inventory.splice(idx, 1);
            this.app.audio.play('levelUp');
            this.showToast(`✨ 스킬 [${SKILLS[book.skillId].name}] 습득!`);
          }
          this.renderCharacterModal();
          this.updateHud();
        });
      });
    } else if (this.activeCharTab === 'skills') {
      const activeLearned = p.learnedSkills.filter((sid) => SKILLS[sid] && SKILLS[sid].kind !== 'passive');
      const passiveLearned = p.learnedSkills.filter((sid) => SKILLS[sid] && SKILLS[sid].kind === 'passive');

      const renderNextHint = (sid) => {
        const nexts = getUnlockedNextSkills(sid);
        if (nexts.length === 0) return '';
        const text = nexts.map((n) => {
          const minLv = getSkillMinLevel(n.id);
          const lvNote = minLv > 0 ? ` · Lv.${minLv}+` : '';
          return `${n.icon} ${n.name}(${n.tier}단계${lvNote})`;
        }).join(', ');
        return `<div class="skill-unlock-hint">🔓 상위 해금 경로: ${text}</div>`;
      };

      if (!Array.isArray(p.skillAutoCast)) p.skillAutoCast = [true, true, true, true, true];
      while (p.skillAutoCast.length < 5) p.skillAutoCast.push(true);

      body.innerHTML = `
        <div class="skills-layout">
          <div class="panel-box">
            <div class="panel-title-row">
              <h3>액티브 장착 슬롯 5개 (슬롯 선택 후 아래 스킬 클릭 · 슬롯별 자동 사용 설정)</h3>
              <button id="btn-char-open-skill-tree" class="btn btn-secondary btn-xs">📜 전체 스킬트리</button>
            </div>
            <p class="muted-text" style="margin:0 0 8px">물리 스킬은 공격속도에 맞춰 일반 공격 대신 자동 시전되며 MP가 들지 않습니다. 마법 스킬은 1→5번 순서대로 1초 간격으로 자동 시전(자동마법 ON 시)됩니다.</p>
            <div class="skill-slot-bar">
              ${[0, 1, 2, 3, 4].map((i) => {
                const sid = p.equippedSkills[i];
                const sk = sid ? SKILLS[sid] : null;
                const autoOn = Boolean(p.skillAutoCast[i]);
                return `
                  <div class="slot-pick-wrap ${this.selectedSkillSlot === i ? 'selected' : ''}" data-pick-slot="${i}">
                    <div class="slot-head-row">
                      <span class="slot-num">슬롯 ${i + 1}</span>
                      ${sk ? `<button class="slot-clear-btn" data-clear-slot="${i}" title="해제">✕</button>` : ''}
                    </div>
                    <strong class="slot-skill-title">${sk ? `${sk.icon} ${sk.name}` : '비어있음'}</strong>
                    <button class="slot-auto-toggle ${autoOn ? 'on' : 'off'}" data-toggle-auto-slot="${i}">
                      ${autoOn ? '⚡ 자동 ON' : '✋ 수동'}
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div class="panel-box">
            <h3>⚔️ 습득한 액티브 스킬 (${activeLearned.length})</h3>
            ${activeLearned.length === 0 ? '<p class="muted-text">아직 습득한 액티브 스킬이 없습니다. 레벨업에서 보너스 스킬 카드를 노려보세요!</p>' : ''}
            <div class="skill-grid">
              ${activeLearned.map((sid) => {
                const sk = SKILLS[sid];
                const skLv = (p.skillLevels && p.skillLevels[sid]) || 1;
                const equippedIdx = p.equippedSkills.indexOf(sid);
                const wpnBadge = sk.weaponReq ? `<span class="wpn-req-badge ${eng._matchesWeaponReq(sk.weaponReq) ? 'ok' : 'warn'}">${WEAPON_REQ_LABELS[sk.weaponReq]}</span>` : '';
                const mpDesc = sk.mpCost > 0
                  ? (sk.mpPerSec ? `MP ${sk.mpCost}(+${sk.mpPerSec}/초)` : `MP ${sk.mpCost}`)
                  : 'MP 없음';
                return `
                  <div class="skill-card ${equippedIdx !== -1 ? 'equipped' : ''}" data-assign-skill="${sid}">
                    <div class="skill-card-top">
                      <strong>${sk.icon} ${sk.name} <span class="gold">Lv.${skLv}</span></strong>
                      <span class="tag-style">${sk.tier}단계 · ${sk.style}</span>
                    </div>
                    ${wpnBadge ? `<div>${wpnBadge}</div>` : ''}
                    <p>${sk.desc}</p>
                    ${renderNextHint(sid)}
                    <div class="skill-meta">
                      <span>${mpDesc} · 쿨타임 ${sk.cooldown}초</span>
                      <span>${equippedIdx !== -1 ? `슬롯 ${equippedIdx + 1} 장착 중` : '클릭해 장착'}</span>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div class="panel-box">
            <h3>✨ 상시 발동 패시브 스킬 (${passiveLearned.length})</h3>
            ${passiveLearned.length === 0 ? '<p class="muted-text">선행 액티브 스킬(예: 가드, 파워 슬래시)을 습득하면 패링·예리한 칼날·검기 숙련·바람 가르기 등 상위 패시브 스킬이 카드 풀에 해금됩니다!</p>' : ''}
            <div class="skill-grid">
              ${passiveLearned.map((sid) => {
                const sk = SKILLS[sid];
                const skLv = (p.skillLevels && p.skillLevels[sid]) || 1;
                return `
                  <div class="skill-card passive-card">
                    <div class="skill-card-top">
                      <strong>${sk.icon} ${sk.name} <span class="gold">Lv.${skLv}</span></strong>
                      <span class="tag-style passive-tag">${sk.tier}단계 패시브</span>
                    </div>
                    <p>${sk.desc}</p>
                    ${renderNextHint(sid)}
                    <div class="skill-meta">
                      <span>${sk.style}</span>
                      <span class="cyan">상시 적용 중</span>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;

      document.getElementById('btn-char-open-skill-tree')?.addEventListener('click', () => {
        this.openSkillTreeModal();
      });

      body.querySelectorAll('[data-pick-slot]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          if (e.target.closest('[data-toggle-auto-slot]') || e.target.closest('[data-clear-slot]')) return;
          this.selectedSkillSlot = Number(btn.dataset.pickSlot);
          this.renderCharacterModal();
        });
      });

      body.querySelectorAll('[data-toggle-auto-slot]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const idx = Number(btn.dataset.toggleAutoSlot);
          p.skillAutoCast[idx] = !p.skillAutoCast[idx];
          this.app.audio.play(p.skillAutoCast[idx] ? 'perk' : 'coin');
          this.renderCharacterModal();
          this.updateHud();
        });
      });

      body.querySelectorAll('[data-clear-slot]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const idx = Number(btn.dataset.clearSlot);
          p.equippedSkills[idx] = null;
          this.app.audio.play('coin');
          this.renderCharacterModal();
          this.updateHud();
        });
      });

      body.querySelectorAll('[data-assign-skill]').forEach((card) => {
        card.addEventListener('click', () => {
          const sid = card.dataset.assignSkill;
          const prevIdx = p.equippedSkills.indexOf(sid);
          if (prevIdx !== -1) p.equippedSkills[prevIdx] = null;
          p.equippedSkills[this.selectedSkillSlot] = sid;
          this.app.audio.play('perk');
          this.renderCharacterModal();
          this.updateHud();
        });
      });
    } else if (this.activeCharTab === 'active-perks') {
      const alloc = this.app.account.allocatedPerks || {};
      const entries = Object.entries(alloc).filter(([, r]) => r > 0);
      body.innerHTML = `
        <div class="panel-box">
          <h3>이 세계에 영구 적용 중인 영혼력 퍽 (${entries.length}개)</h3>
          ${entries.length === 0
            ? '<p class="muted-text">아직 투자한 영혼력 퍽이 없습니다. 세계를 구원해 계정 레벨을 올려 영혼력을 획득하세요!</p>'
            : `<div class="active-perk-list">
                ${entries.map(([id, rank]) => {
                  const pk = PERKS[id];
                  return `
                    <div class="active-perk-row">
                      <strong>${pk.icon} ${pk.name} (Lv.${rank}/${pk.maxRank})</strong>
                      <span>${pk.desc(rank)}</span>
                    </div>
                  `;
                }).join('')}
              </div>`
          }
        </div>
      `;
    }
  }

  // === ROGUELIKE 3-CARD LEVEL-UP DRAFT MODAL (STAT CARDS + LUCKY BONUS SKILL ROUND) ===
  openLevelUpCardModal() {
    const eng = this.app.engine;
    const offer = eng.getOrRollLevelUpCards();
    if (!offer) return;
    this.openModal('modal-levelup');
    this.renderLevelUpCardModal();
  }

  renderLevelUpCardModal() {
    const eng = this.app.engine;
    const p = eng.player;
    const offer = eng.getOrRollLevelUpCards();
    const titleEl = document.getElementById('levelup-modal-title');
    const badge = document.getElementById('levelup-remaining-badge');

    if (!offer || !offer.cards || offer.cards.length === 0) {
      this.closeModal('modal-levelup');
      this.renderCharacterModal();
      return;
    }

    const isSkillBonus = offer.type === 'skill';
    if (titleEl) {
      titleEl.textContent = isSkillBonus ? '✨ 행운 발동! 보너스 스킬 카드' : '🃏 레벨업 스텟 카드 선택';
    }
    if (badge) {
      badge.textContent = isSkillBonus
        ? `보너스 스킬 선택: ${p.pendingSkillDrafts || 0}회`
        : `남은 스텟 레벨업: ${p.pendingLevelUps || 0}회`;
    }

    const skillChancePct = Number((getSkillBonusChance(eng.perkBonus) * 100).toFixed(1));
    const body = document.getElementById('levelup-modal-body');
    body.innerHTML = `
      ${isSkillBonus
        ? '<div class="bonus-skill-banner">✨ 행운이 따라 보너스 스킬 카드 3장이 한 번 더 등장했습니다! 원하는 스킬 1장을 획득·강화하세요!</div>'
        : `<p class="card-draft-hint">3장의 랜덤 스텟 카드 중 1장을 선택하세요. (선택 후 <strong>${skillChancePct}%</strong> 확률로 보너스 스킬 카드가 한 번 더 등장합니다!)</p>`}
      <div class="card-draft-grid">
        ${offer.cards.map((c, idx) => {
          const deltas = formatCardDeltas(c.deltas || {});
          return `
            <div class="draft-card ${c.category} ${isSkillBonus ? 'bonus-glow' : ''}" style="--card-accent:${c.color}" data-pick-card="${idx}">
              <div class="draft-card-tag">${c.tag}</div>
              <div class="draft-card-icon">${c.icon}</div>
              <h3 class="draft-card-title">${c.name}</h3>
              ${c.skillDesc ? `<p class="draft-skill-desc">${c.skillDesc}</p><div class="draft-skill-meta">${c.skillMeta}</div>` : ''}
              <div class="draft-deltas">
                ${deltas.map((d) => `<span class="delta-pill ${d.positive ? 'pos' : 'neg'}">${d.text}</span>`).join('')}
              </div>
              <button class="btn ${isSkillBonus ? 'btn-soul' : 'btn-primary'} btn-sm btn-block draft-pick-btn">이 카드 선택</button>
            </div>
          `;
        }).join('')}
      </div>
    `;

    body.querySelectorAll('[data-pick-card]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.dataset.pickCard);
        const result = eng.chooseLevelUpCard(idx);
        if (!result) return;
        this.renderCharacterModal();
        this.updateHud();
        if (eng.getTotalPendingDrafts() > 0) {
          this.renderLevelUpCardModal();
        } else {
          this.closeModal('modal-levelup');
        }
      });
    });
  }

  // === UNIFIED RADIAL SOUL POWER PERK TREE (4 CLASSES x 3 BRANCHES) ===
  _getPerkLayout() {
    if (this._perkLayoutCache) return this._perkLayoutCache;

    const BOARD = 1720;
    const CX = BOARD / 2;
    const CY = BOARD / 2;

    // 4 Cardinal directions from the central Soul Core
    const classAngles = {
      warrior: -Math.PI / 2, // Top
      archer: 0,             // Right
      rogue: Math.PI / 2,    // Bottom
      mage: Math.PI          // Left
    };

    const nodes = [];
    const edges = [];
    const labels = [];

    const ROOT_DIST = 165;
    const SKILL_DIST = 305;
    const T1_DIST = 475;
    const T2_DIST = 625;
    const BRANCH_SPREAD = (27 * Math.PI) / 180;

    for (const cls of PERK_CLASSES) {
      const baseAng = classAngles[cls.id] ?? 0;

      // Root node for this class
      const rx = Math.round(CX + Math.cos(baseAng) * ROOT_DIST);
      const ry = Math.round(CY + Math.sin(baseAng) * ROOT_DIST);
      nodes.push({
        id: cls.rootPerkId,
        perk: PERKS[cls.rootPerkId],
        classDef: cls,
        branchName: '기본 뿌리',
        x: rx,
        y: ry,
        isRoot: true,
        isSkillNode: false
      });
      edges.push({ fromX: CX, fromY: CY, toX: rx, toY: ry, perkId: cls.rootPerkId, fromPerkId: null, color: cls.color });

      // Class banner label between Soul Core & Root
      labels.push({
        x: Math.round(CX + Math.cos(baseAng) * 94),
        y: Math.round(CY + Math.sin(baseAng) * 94),
        text: `${cls.icon} ${cls.name}`,
        color: cls.color,
        kind: 'class'
      });

      // Skill Discovery trunk node between Root & 3 Sub-class branches
      const sx = Math.round(CX + Math.cos(baseAng) * SKILL_DIST);
      const sy = Math.round(CY + Math.sin(baseAng) * SKILL_DIST);
      nodes.push({
        id: cls.skillPerkId,
        perk: PERKS[cls.skillPerkId],
        classDef: cls,
        branchName: '✨ 스킬 깨달음 (핵심 길목)',
        x: sx,
        y: sy,
        isRoot: false,
        isSkillNode: true
      });
      edges.push({ fromX: rx, fromY: ry, toX: sx, toY: sy, perkId: cls.skillPerkId, fromPerkId: cls.rootPerkId, color: cls.color });

      // 3 Sub-class branches fanning outward from the Skill Discovery node
      cls.branches.forEach((br, bIdx) => {
        const offset = (bIdx - 1) * BRANCH_SPREAD;
        const ang = baseAng + offset;

        const t1Id = br.perks[0];
        const t2Id = br.perks[1];
        const x1 = Math.round(CX + Math.cos(ang) * T1_DIST);
        const y1 = Math.round(CY + Math.sin(ang) * T1_DIST);
        const x2 = Math.round(CX + Math.cos(ang) * T2_DIST);
        const y2 = Math.round(CY + Math.sin(ang) * T2_DIST);

        nodes.push({
          id: t1Id,
          perk: PERKS[t1Id],
          classDef: cls,
          branchName: `${br.icon} ${br.name} (${br.tag})`,
          x: x1,
          y: y1,
          isRoot: false,
          isSkillNode: false
        });
        nodes.push({
          id: t2Id,
          perk: PERKS[t2Id],
          classDef: cls,
          branchName: `${br.icon} ${br.name} (${br.tag})`,
          x: x2,
          y: y2,
          isRoot: false,
          isSkillNode: false
        });

        edges.push({ fromX: sx, fromY: sy, toX: x1, toY: y1, perkId: t1Id, fromPerkId: cls.skillPerkId, color: cls.color });
        edges.push({ fromX: x1, fromY: y1, toX: x2, toY: y2, perkId: t2Id, fromPerkId: t1Id, color: cls.color });

        // Outer sub-class label beyond Tier 2
        const lx = Math.round(CX + Math.cos(ang) * (T2_DIST + 68));
        const ly = Math.round(CY + Math.sin(ang) * (T2_DIST + 68));
        labels.push({
          x: lx,
          y: ly,
          text: `${br.icon} ${br.name}`,
          color: cls.color,
          kind: 'branch'
        });
      });
    }

    this._perkLayoutCache = { boardSize: BOARD, cx: CX, cy: CY, nodes, edges, labels };
    return this._perkLayoutCache;
  }

  _centerPerkViewport(resetZoom = false) {
    const vp = document.getElementById('perk-tree-body');
    const layout = this._getPerkLayout();
    if (!vp) return;
    const vw = vp.clientWidth || 800;
    const vh = vp.clientHeight || 480;
    if (resetZoom) {
      this.perkView.zoom = Math.max(0.55, Math.min(0.95, Math.min(vw, vh) / 680));
    }
    this.perkView.x = vw / 2 - layout.cx * this.perkView.zoom;
    this.perkView.y = vh / 2 - layout.cy * this.perkView.zoom;
    this.perkView.initialized = true;
    this._applyPerkTransform();
  }

  _applyPerkTransform() {
    const stage = document.getElementById('perk-canvas-stage');
    if (!stage) return;
    stage.style.transform = `translate(${this.perkView.x}px, ${this.perkView.y}px) scale(${this.perkView.zoom})`;
  }

  openPerkModal() {
    this.openModal('modal-perks');
    this.renderPerkModal();
    requestAnimationFrame(() => {
      if (!this.perkView.initialized) {
        this._centerPerkViewport(true);
      } else {
        this._applyPerkTransform();
      }
    });
  }

  renderPerkModal() {
    const acc = this.app.account;
    const avail = this.app.save.getAvailableSoulPoints(acc);
    const alloc = acc.allocatedPerks || {};
    const layout = this._getPerkLayout();

    const perkBonus = computePerkBonuses(alloc);
    const skillChancePct = Number((getSkillBonusChance(perkBonus) * 100).toFixed(1));
    const catShares = getSkillCategoryShares(['warrior', 'archer', 'rogue', 'mage'], perkBonus);

    document.getElementById('perk-modal-points').textContent = `보유 영혼력: ✦ ${avail}  ·  ✨ 레벨업 스킬 등장 확률: ${skillChancePct}%`;

    const vp = document.getElementById('perk-tree-body');
    if (!vp) return;

    // Build SVG edges
    const svgEdges = layout.edges.map((ed) => {
      const toRank = alloc[ed.perkId] || 0;
      const fromOk = !ed.fromPerkId || (alloc[ed.fromPerkId] || 0) > 0;
      const cls = toRank > 0 ? 'edge-active' : fromOk ? 'edge-avail' : 'edge-locked';
      return `<line x1="${ed.fromX}" y1="${ed.fromY}" x2="${ed.toX}" y2="${ed.toY}" class="perk-edge ${cls}" style="--edge-color:${ed.color}" />`;
    }).join('');

    // Build Nodes
    const nodesHtml = layout.nodes.map((n) => {
      const pk = n.perk;
      const rank = alloc[pk.id] || 0;
      const locked = pk.requires && !(alloc[pk.requires] > 0);
      const canUp = canUpgradePerk(pk.id, alloc, avail);
      const maxed = rank >= pk.maxRank;
      const selected = this.selectedPerkId === pk.id;

      const stateClass = [
        locked ? 'locked' : '',
        rank > 0 ? 'invested' : '',
        canUp ? 'available' : '',
        maxed ? 'maxed' : '',
        selected ? 'selected' : '',
        n.isRoot ? 'root-node' : '',
        n.isSkillNode ? 'skill-node' : ''
      ].filter(Boolean).join(' ');

      return `
        <button class="radial-perk-node ${stateClass}"
                style="left:${n.x}px; top:${n.y}px; --node-color:${n.classDef.color}"
                data-perk-node="${pk.id}"
                title="${pk.name}">
          <span class="rnode-icon">${pk.icon}</span>
          <span class="rnode-rank">${rank}/${pk.maxRank}</span>
          <span class="rnode-name">${pk.name}</span>
        </button>
      `;
    }).join('');

    // Labels
    const labelsHtml = layout.labels.map((lb) => `
      <div class="perk-map-label ${lb.kind}" style="left:${lb.x}px; top:${lb.y}px; color:${lb.color}">
        ${lb.text}
      </div>
    `).join('');

    // Selected Perk Inspector Panel
    let inspectorHtml = `
      <div class="perk-inspector-empty">
        <span>✦ 스킬 등장 확률 <strong>${skillChancePct}%</strong> (전사 ${Math.round((catShares.warrior || 0.25) * 100)}% · 궁수 ${Math.round((catShares.archer || 0.25) * 100)}% · 도적 ${Math.round((catShares.rogue || 0.25) * 100)}% · 마법사 ${Math.round((catShares.mage || 0.25) * 100)}%) — 드래그해 이동하고 퍽을 눌러 투자하세요.</span>
      </div>
    `;
    if (this.selectedPerkId && PERKS[this.selectedPerkId]) {
      const node = layout.nodes.find((n) => n.id === this.selectedPerkId);
      const pk = PERKS[this.selectedPerkId];
      const rank = alloc[pk.id] || 0;
      const locked = pk.requires && !(alloc[pk.requires] > 0);
      const canUp = canUpgradePerk(pk.id, alloc, avail);
      const maxed = rank >= pk.maxRank;
      const reqName = pk.requires && PERKS[pk.requires] ? PERKS[pk.requires].name : '';

      inspectorHtml = `
        <div class="perk-inspector-card" style="border-left-color:${node.classDef.color}">
          <div class="pinsp-left">
            <div class="pinsp-head">
              <span class="pinsp-icon">${pk.icon}</span>
              <strong>${pk.name}</strong>
              <span class="pinsp-tag" style="color:${node.classDef.color}">${node.classDef.name} · ${node.branchName}</span>
              <span class="perk-rank">${rank} / ${pk.maxRank}</span>
            </div>
            <div class="pinsp-desc">
              ${pk.desc(Math.max(1, rank))}
              ${rank > 0 && !maxed ? `<span class="perk-next"> &nbsp;→ 다음 랭크: ${pk.desc(rank + 1)}</span>` : ''}
            </div>
          </div>
          <div class="pinsp-actions">
            <button id="btn-invest-selected-perk" class="btn ${canUp ? 'btn-soul' : 'btn-ghost'} btn-sm" ${canUp ? '' : 'disabled'}>
              ${maxed ? '최대 랭크' : locked ? `선행: ${reqName}` : avail <= 0 ? '영혼력 부족' : '✦ 영혼력 1 투자'}
            </button>
          </div>
        </div>
      `;
    }

    vp.innerHTML = `
      <div class="perk-canvas-stage" id="perk-canvas-stage" style="width:${layout.boardSize}px; height:${layout.boardSize}px;">
        <svg class="perk-svg-layer" width="${layout.boardSize}" height="${layout.boardSize}" viewBox="0 0 ${layout.boardSize} ${layout.boardSize}">
          ${svgEdges}
        </svg>
        <div class="soul-core-node" style="left:${layout.cx}px; top:${layout.cy}px;">
          <span class="soul-core-glyph">✦</span>
          <span class="soul-core-label">영혼의 핵</span>
          <span class="soul-core-sub">Lv.${acc.accountLevel}</span>
        </div>
        ${labelsHtml}
        ${nodesHtml}
      </div>

      <div class="perk-zoom-controls">
        <button class="icon-btn" id="btn-perk-zoom-in" title="확대">＋</button>
        <button class="icon-btn" id="btn-perk-zoom-out" title="축소">－</button>
        <button class="icon-btn" id="btn-perk-recenter" title="중앙 영혼으로 이동">⌖</button>
      </div>

      <div class="perk-inspector-bar">
        ${inspectorHtml}
      </div>
    `;

    this._applyPerkTransform();

    // Node click events (ignore if user was dragging)
    vp.querySelectorAll('[data-perk-node]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._perkWasDragged) return;
        const pid = btn.dataset.perkNode;
        if (this.selectedPerkId === pid && canUpgradePerk(pid, alloc, avail)) {
          // Second tap on an already-selected upgradeable node invests immediately!
          if (this.app.investPerk(pid)) {
            this.renderPerkModal();
            this.renderHub();
            return;
          }
        }
        this.selectedPerkId = pid;
        this.renderPerkModal();
      });
    });

    // Invest button inside inspector
    document.getElementById('btn-invest-selected-perk')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.selectedPerkId) return;
      if (this.app.investPerk(this.selectedPerkId)) {
        this.renderPerkModal();
        this.renderHub();
      }
    });

    // Zoom & Recenter buttons
    const zoomBy = (factor) => {
      const vw = vp.clientWidth || 800;
      const vh = vp.clientHeight || 480;
      const oldZ = this.perkView.zoom;
      const newZ = Math.max(0.42, Math.min(1.45, oldZ * factor));
      const cx = vw / 2;
      const cy = vh / 2;
      this.perkView.x = cx - ((cx - this.perkView.x) / oldZ) * newZ;
      this.perkView.y = cy - ((cy - this.perkView.y) / oldZ) * newZ;
      this.perkView.zoom = newZ;
      this._applyPerkTransform();
    };
    document.getElementById('btn-perk-zoom-in')?.addEventListener('click', (e) => { e.stopPropagation(); zoomBy(1.18); });
    document.getElementById('btn-perk-zoom-out')?.addEventListener('click', (e) => { e.stopPropagation(); zoomBy(0.84); });
    document.getElementById('btn-perk-recenter')?.addEventListener('click', (e) => { e.stopPropagation(); this._centerPerkViewport(true); });

    this._bindPerkViewportPan(vp);
  }

  _bindPerkViewportPan(vp) {
    if (this._perkInteractionsBound) return;
    this._perkInteractionsBound = true;

    let dragging = false;
    let pointerId = null;
    let startX = 0;
    let startY = 0;
    let origX = 0;
    let origY = 0;
    this._perkWasDragged = false;

    vp.addEventListener('pointerdown', (e) => {
      this._perkWasDragged = false;
      // Do not start panning when pressing UI controls, inspector, or perk nodes directly
      if (e.target.closest('.perk-inspector-bar') || e.target.closest('.perk-zoom-controls') || e.target.closest('.radial-perk-node')) {
        return;
      }
      dragging = true;
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      origX = this.perkView.x;
      origY = this.perkView.y;
      vp.classList.add('dragging');
      vp.setPointerCapture?.(pointerId);
    });

    vp.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== pointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.hypot(dx, dy) > 5) this._perkWasDragged = true;
      this.perkView.x = origX + dx;
      this.perkView.y = origY + dy;
      this._applyPerkTransform();
    });

    const endDrag = (e) => {
      if (!dragging || e.pointerId !== pointerId) return;
      dragging = false;
      pointerId = null;
      vp.classList.remove('dragging');
    };
    vp.addEventListener('pointerup', endDrag);
    vp.addEventListener('pointercancel', endDrag);

    // Mouse wheel zoom
    vp.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const oldZ = this.perkView.zoom;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const newZ = Math.max(0.42, Math.min(1.45, oldZ * factor));
      this.perkView.x = mx - ((mx - this.perkView.x) / oldZ) * newZ;
      this.perkView.y = my - ((my - this.perkView.y) / oldZ) * newZ;
      this.perkView.zoom = newZ;
      this._applyPerkTransform();
    }, { passive: false });
  }

  // === CAMP / SHOP / BLACKSMITH MODAL ===
  openCampModal(tab = 'rest') {
    this.activeCampTab = tab;
    document.querySelectorAll('#camp-tabs .tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.campTab === tab));
    this.openModal('modal-camp');
    this.renderCampModal();
  }

  renderCampModal() {
    const eng = this.app.engine;
    const p = eng.player;
    document.getElementById('camp-gold-display').textContent = `🪙 ${p.gold} G`;
    const body = document.getElementById('camp-modal-body');
    const discount = 1 - (eng.perkBonus.shopDiscountPct || 0);

    if (this.activeCampTab === 'rest') {
      body.innerHTML = `
        <div class="camp-rest-box">
          <div class="camp-fire-big">🔥</div>
          <h3>${eng.stage.zones[0].name}</h3>
          <p class="muted-text">따뜻한 캠프파이어 옆에서 휴식하면 HP와 MP가 100% 회복됩니다.<br/>왕국 성채는 기사단이 지키고 있지만, 고블린 군단이 성문을 뚫고 침공하면 왕국도 점령당할 수 있습니다!</p>
          <button id="btn-camp-heal" class="btn btn-primary">✨ HP / MP 완전 회복 (무료)</button>
        </div>
      `;
      document.getElementById('btn-camp-heal')?.addEventListener('click', () => {
        p.hp = p.maxHp;
        p.mp = p.maxMp;
        this.app.audio.play('potion');
        this.showToast('🔥 체력과 마력이 완전히 회복되었습니다!');
        this.updateHud();
      });
    } else if (this.activeCampTab === 'shop') {
      body.innerHTML = `
        <div class="shop-list">
          <p class="muted-text">물약 등 소비품은 여기서 구매하고, 검·활 등 장비 구매와 강화는 옆의 <strong>[🔨 대장간]</strong> 탭을 이용하세요.</p>
          ${eng.shopStock.map((entry, idx) => {
            const price = Math.max(5, Math.round(entry.price * discount));
            return `
              <div class="inv-row">
                <div class="item-main">
                  <strong>${entry.icon} ${entry.name}</strong>
                  <small>현재 보유: ${p.potions}개</small>
                </div>
                <button class="btn btn-primary btn-xs" data-buy-shop="${idx}" ${p.gold >= price ? '' : 'disabled'}>구매 (${price}G)</button>
              </div>
            `;
          }).join('')}
        </div>
      `;

      body.querySelectorAll('[data-buy-shop]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.buyShop);
          const entry = eng.shopStock[idx];
          const price = Math.max(5, Math.round(entry.price * discount));
          if (p.gold < price) return;
          p.gold -= price;
          p.potions += 1;
          this.app.audio.play('coin');
          this.renderCampModal();
          this.updateHud();
        });
      });
    } else if (this.activeCampTab === 'smith') {
      const swords = BLACKSMITH_WEAPONS.filter((w) => w.weaponType === 'sword');
      const greatswords = BLACKSMITH_WEAPONS.filter((w) => w.weaponType === 'greatsword');
      const spears = BLACKSMITH_WEAPONS.filter((w) => w.weaponType === 'spear');
      const maces = BLACKSMITH_WEAPONS.filter((w) => w.weaponType === 'mace');
      const bows = BLACKSMITH_WEAPONS.filter((w) => w.weaponType === 'bow');
      const staves = BLACKSMITH_WEAPONS.filter((w) => w.weaponType === 'staff');
      const dStats = eng.derived ? eng.derived.totalStats : p.stats;

      const formatWeaponLine = (w) => {
        const parts = [];
        const rk = w.reqStat || 'str';
        const rv = w.reqVal || 10;
        const curS = dStats[rk] || 0;
        const ratio = Math.min(1, curS / rv);
        const pct = Math.round(ratio * 100);
        if (w.physAtk) parts.push(`최대 물공 ${w.physAtk} (현재 ${Math.round(w.physAtk * ratio)})`);
        if (w.magAtk) parts.push(`최대 마공 ${w.magAtk} (현재 ${Math.round(w.magAtk * ratio)})`);
        parts.push(`요구 ${STAT_META[rk].short} ${rv} (${pct}%)`);
        if (w.sharpness) parts.push(`예리함 +${Math.round(w.sharpness * 100)}%`);
        if (w.heaviness) parts.push(`묵직함 +${w.heaviness}`);
        if (w.hardness || w.defense) parts.push(`단단함 +${w.hardness ?? w.defense}`);
        if (w.evasion) parts.push(`회피 +${w.evasion}`);
        if (w.mp) parts.push(`MP +${w.mp}`);
        if (w.mpRegenBonus) parts.push(`MP회복 +${w.mpRegenBonus}/초`);
        if (typeof w.reach === 'number') parts.push(`사거리 ${w.reach.toFixed(1)}m`);
        return parts.join(' · ');
      };

      const renderWeaponGroup = (title, list) => `
        <div class="smith-group">
          <h4 class="smith-group-title">${title}</h4>
          <div class="smith-grid">
            ${list.map((w) => {
              const price = Math.max(10, Math.round(w.price * discount));
              const isEquipped = p.equipment.weapon && p.equipment.weapon.id === w.id;
              return `
                <div class="inv-row smith-item-row">
                  <div class="item-main">
                    <strong style="color:${w.rarityColor}">${w.icon} ${w.name} <small class="muted-text">(${w.rarityName})</small></strong>
                    <small>${formatWeaponLine(w)}</small>
                  </div>
                  <button class="btn ${isEquipped ? 'btn-ghost' : 'btn-primary'} btn-xs"
                          data-buy-weapon="${w.id}"
                          ${p.gold >= price ? '' : 'disabled'}>
                    ${isEquipped ? `재구매 (${price}G)` : `구매 (${price}G)`}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;

      body.innerHTML = `
        <div class="smith-layout">
          <p class="muted-text">모든 무기는 <strong>요구 힘</strong>에 비례해 공격력·옵션(예리함/묵직함 등)이 발휘되며, 요구 힘 초과분은 그대로 <strong>묵직함(단단함 관통)</strong>으로 전환됩니다.</p>
          ${renderWeaponGroup('⚔️ 한손 검 (베기 · 주 예리함+부 묵직함 · 단단함/회피 · 요구: 힘)', swords)}
          ${renderWeaponGroup('🗡️ 양손검 (베기 · 주 예리함+강한 묵직함 · 2.1m · 요구: 힘)', greatswords)}
          ${renderWeaponGroup('🔱 창 (찌르기 · 높은 예리함 · 질김 관통 · 2.0m · 요구: 힘)', spears)}
          ${renderWeaponGroup('🔨 둔기 (타격 · 높은 묵직함 · 단단함 파쇄 · 1.4m · 요구: 힘)', maces)}
          ${renderWeaponGroup('🏹 활 (원거리 찌르기 · 예리함 · 8.5m · 요구: 힘)', bows)}
          ${renderWeaponGroup('🪄 지팡이 (마법 특화 · MP/회복 · 관통 없음 · 요구: 힘)', staves)}
          <div class="smith-group">
            <h4 class="smith-group-title">🔨 장착 중인 장비 강화 (+14%/강화)</h4>
            <div class="shop-list">
              ${EQUIP_SLOTS.map((sl) => {
                const it = p.equipment[sl.key];
                if (!it) return '';
                const cost = getEnhanceCost(it);
                return `
                  <div class="inv-row">
                    <div class="item-main">
                      <strong style="color:${it.rarityColor}">${it.icon} ${it.name} +${it.enhance || 0}</strong>
                      <small>강화 시 +${(it.enhance || 0) + 1} (성공률 100%)</small>
                    </div>
                    <button class="btn btn-soul btn-xs" data-enhance-slot="${sl.key}" ${p.gold >= cost ? '' : 'disabled'}>
                      🔨 강화 (${cost}G)
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;

      body.querySelectorAll('[data-buy-weapon]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tpl = BLACKSMITH_WEAPONS.find((w) => w.id === btn.dataset.buyWeapon);
          if (!tpl) return;
          const price = Math.max(10, Math.round(tpl.price * discount));
          if (p.gold < price) return;
          p.gold -= price;
          const newWeapon = createBlacksmithItem(tpl.id);
          const prev = p.equipment.weapon;
          p.equipment.weapon = newWeapon;
          if (prev) p.inventory.push(prev);
          eng.recalcStats(false);
          this.app.audio.play('coin');
          this.showToast(`🔨 [${newWeapon.name}] 구매 및 즉시 장착! (이전 무기는 가방 보관)`);
          this.renderCampModal();
          this.updateHud();
        });
      });

      body.querySelectorAll('[data-enhance-slot]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const it = p.equipment[btn.dataset.enhanceSlot];
          if (!it) return;
          const cost = getEnhanceCost(it);
          if (p.gold < cost) return;
          p.gold -= cost;
          it.enhance = (it.enhance || 0) + 1;
          eng.recalcStats(false);
          this.app.audio.play('levelUp');
          this.showToast(`🔨 ${it.name} +${it.enhance} 강화 성공!`);
          this.renderCampModal();
          this.updateHud();
        });
      });
    }
  }

  openPauseModal() {
    this.openModal('modal-pause');
  }

  openSkillTreeModal() {
    this.openModal('modal-skill-tree');
    this.renderSkillTreeModal();
  }

  renderSkillTreeModal() {
    const body = document.getElementById('skill-tree-body');
    if (!body) return;
    const eng = this.app.engine;
    const learned = eng.active && eng.player ? (eng.player.learnedSkills || []) : [];

    const renderNode = (sid) => {
      const sk = SKILLS[sid];
      if (!sk) return '';
      const isLearned = learned.includes(sid);
      const isPassive = sk.kind === 'passive';
      const wpnBadge = sk.weaponReq ? `<span class="wpn-req-badge">${WEAPON_REQ_LABELS[sk.weaponReq]}</span>` : '';
      const reqLabel = getSkillReqLabel(sid);
      const minLv = getSkillMinLevel(sid);
      const lvReqText = minLv > 0 ? `Lv.${minLv}+` : 'Lv.0+';
      const costInfo = isPassive
        ? '상시 패시브'
        : `${sk.mpCost > 0 ? (sk.mpPerSec ? `MP ${sk.mpCost}(+${sk.mpPerSec}/초)` : `MP ${sk.mpCost}`) : 'MP 없음'} · 쿨 ${sk.cooldown}초`;

      return `
        <div class="st-node tier-${sk.tier} ${isPassive ? 'is-passive' : 'is-active'} ${isLearned ? 'learned' : ''}">
          <div class="st-node-top">
            <span class="st-tier-pill">${sk.tier}단계 ${isPassive ? '패시브' : '액티브'} · ${lvReqText}</span>
            ${isLearned ? '<span class="st-learned-pill">✓ 습득</span>' : ''}
            ${wpnBadge}
          </div>
          <div class="st-node-title">${sk.icon} <strong>${sk.name}</strong></div>
          <p class="st-node-desc">${sk.desc}</p>
          <div class="st-node-meta">
            <span>${costInfo}</span>
            ${reqLabel ? `<span class="st-req">선행: ${reqLabel} (${lvReqText})</span>` : `<span>기본 해금 (${lvReqText})</span>`}
          </div>
        </div>
      `;
    };

    body.innerHTML = `
      <div class="skill-tree-groups">
        ${SKILL_TREE_GROUPS.map((grp) => `
          <section class="st-group" style="--grp-color:${grp.color}">
            <div class="st-group-head">
              <h3>${grp.title}</h3>
              <span>${grp.subtitle}</span>
            </div>
            <div class="st-paths">
              ${grp.paths.map((path) => `
                <div class="st-path-row">
                  ${path.map((sid, idx) => `${idx > 0 ? '<div class="st-arrow">➜</div>' : ''}${renderNode(sid)}`).join('')}
                </div>
              `).join('')}
            </div>
          </section>
        `).join('')}
      </div>
    `;
  }

  openSaveModal() {
    document.getElementById('save-code-box').value = '';
    this.openModal('modal-save');
  }

  // === VICTORY / GAME OVER MODAL ===
  showVictoryResult({ stage, playerLevel, kills, elapsedTime, expReward, gainedLevels, unlockedNew }) {
    const mins = Math.floor(elapsedTime / 60);
    const secs = elapsedTime % 60;
    const content = document.getElementById('result-content');
    content.innerHTML = `
      <div class="result-icon">👑</div>
      <h2 class="gold">세계 구원 성공!</h2>
      <p class="result-sub">${stage.id === 1 ? `${stage.name}의 고블린 킹과 모든 고블린 군단을 토벌했습니다!` : `${stage.name}의 최종 보스를 격파했습니다!`}</p>
      <div class="result-stats">
        <div><span>도달 스테이지 레벨</span><strong>Lv. ${playerLevel}</strong></div>
        <div><span>처치한 몬스터</span><strong>${kills}마리</strong></div>
        <div><span>소요 시간</span><strong>${mins}분 ${secs}초</strong></div>
        <div><span>획득 계정 경험치</span><strong class="cyan">+${expReward} EXP</strong></div>
        ${gainedLevels > 0 ? `<div><span>구원자 레벨업!</span><strong class="gold">영혼력 +${gainedLevels} ✦</strong></div>` : ''}
      </div>
      ${unlockedNew ? `<div class="unlock-banner">🎉 새로운 세계 [제${stage.id + 1}세계]가 해금되었습니다!</div>` : ''}
      <div class="result-actions">
        <button id="btn-res-perks" class="btn btn-soul btn-block">✦ 영혼력 퍽트리 보기</button>
        <button id="btn-res-hub" class="btn btn-primary btn-block">🏠 세계 선택으로</button>
      </div>
    `;
    this.openModal('modal-result');
    document.getElementById('btn-res-perks')?.addEventListener('click', () => {
      this.closeModal('modal-result');
      this.app.returnToHub(false);
      this.openPerkModal();
    });
    document.getElementById('btn-res-hub')?.addEventListener('click', () => {
      this.closeModal('modal-result');
      this.app.returnToHub(false);
    });
  }

  showDeathResult({ stage, playerLevel, kills, elapsedTime, reason }) {
    const mins = Math.floor(elapsedTime / 60);
    const secs = elapsedTime % 60;
    const isKingdomFallen = reason === 'kingdom_fallen';
    const content = document.getElementById('result-content');
    content.innerHTML = `
      <div class="result-icon">${isKingdomFallen ? '🏰🔥' : '💀'}</div>
      <h2 class="danger-text">${isKingdomFallen ? '인간 왕국이 함락되었습니다...' : '쓰러졌습니다...'}</h2>
      <p class="result-sub">${isKingdomFallen ? '고블린 군단의 총공격에 인간 왕국이 무너졌습니다.' : `로그라이크 규칙에 따라 ${stage.name}의 진행이 초기화되었습니다.`}<br/>영구 퍽과 계정 레벨은 그대로 유지됩니다.</p>
      <div class="result-stats">
        <div><span>도달 레벨</span><strong>Lv. ${playerLevel}</strong></div>
        <div><span>처치 수</span><strong>${kills}마리</strong></div>
        <div><span>생존 시간</span><strong>${mins}분 ${secs}초</strong></div>
      </div>
      <div class="result-actions">
        <button id="btn-res-retry" class="btn btn-primary btn-block">↺ 같은 세계 다시 도전</button>
        <button id="btn-res-hub" class="btn btn-ghost btn-block">🏠 세계 선택으로</button>
      </div>
    `;
    this.openModal('modal-result');
    document.getElementById('btn-res-retry')?.addEventListener('click', () => {
      this.closeModal('modal-result');
      this.app.startStage(stage.id);
    });
    document.getElementById('btn-res-hub')?.addEventListener('click', () => {
      this.closeModal('modal-result');
      this.app.returnToHub(false);
    });
  }
}
