/**
 * Dual Input Manager:
 * - Mobile Landscape Multi-Touch: Left Virtual Joystick + Right Action Cluster
 * - Desktop PC: WASD/Arrows, J/Click Attack, K/Space Dodge, 1-4 Skills, Q Potion, E Interact
 */
export class InputManager {
  constructor(callbacks) {
    this.cb = callbacks;
    this.keys = new Set();

    // Virtual joystick state
    this.joyActive = false;
    this.joyTouchId = null;
    this.joyCenter = { x: 0, y: 0 };
    this.joyVec = { x: 0, y: 0 };
    this.joyMaxRadius = 46;

    // Hold-to-attack flag
    this.attackHeld = false;
    this.mouseWorldDir = null;

    this._bindKeyboard();
    this._bindTouchControls();
    this._bindCanvasMouse();
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) return;
      const code = e.code;
      this.keys.add(code);

      if (code === 'KeyJ' || code === 'Space') {
        if (code === 'Space') e.preventDefault();
        this.mouseWorldDir = null;
        this.attackHeld = true;
        this.cb.onAttack?.();
      } else if (code === 'Digit1') {
        this.cb.onSkill?.(0);
      } else if (code === 'Digit2') {
        this.cb.onSkill?.(1);
      } else if (code === 'Digit3') {
        this.cb.onSkill?.(2);
      } else if (code === 'Digit4') {
        this.cb.onSkill?.(3);
      } else if (code === 'KeyQ') {
        this.cb.onPotion?.();
      } else if (code === 'KeyE') {
        this.cb.onInteract?.();
      } else if (code === 'KeyC' || code === 'KeyI') {
        this.cb.onToggleCharacter?.();
      } else if (code === 'Escape') {
        this.cb.onEscape?.();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyJ' || e.code === 'Space') {
        this.attackHeld = false;
      }
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.attackHeld = false;
      this._resetJoystick();
    });
  }

  _bindCanvasMouse() {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) return;
    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      const rect = canvas.getBoundingClientRect();
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const dx = e.clientX - rect.left - cx;
      const dy = e.clientY - rect.top - cy;
      if (this.cb.onCanvasClick?.(dx, dy)) return;
      const len = Math.hypot(dx, dy) || 1;
      this.mouseWorldDir = { x: dx / len, y: dy / len };
      this.attackHeld = true;
      this.cb.onAttack?.(this.mouseWorldDir);
    });
    canvas.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      if (!t) return;
      const rect = canvas.getBoundingClientRect();
      const dx = t.clientX - rect.left - rect.width / 2;
      const dy = t.clientY - rect.top - rect.height / 2;
      if (this.cb.onCanvasClick?.(dx, dy)) {
        e.preventDefault();
      }
    }, { passive: false });
    window.addEventListener('mouseup', () => {
      this.attackHeld = false;
      this.mouseWorldDir = null;
    });
  }

  _bindTouchControls() {
    const zone = document.getElementById('joystick-zone');
    const base = document.getElementById('joystick-base');
    const knob = document.getElementById('joystick-knob');

    if (zone && base && knob) {
      const updateKnob = (clientX, clientY) => {
        const dx = clientX - this.joyCenter.x;
        const dy = clientY - this.joyCenter.y;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(dist, this.joyMaxRadius);
        const ang = Math.atan2(dy, dx);
        const nx = dist > 4 ? (Math.cos(ang) * clamped) / this.joyMaxRadius : 0;
        const ny = dist > 4 ? (Math.sin(ang) * clamped) / this.joyMaxRadius : 0;
        this.joyVec.x = nx;
        this.joyVec.y = ny;
        knob.style.transform = `translate(${nx * this.joyMaxRadius}px, ${ny * this.joyMaxRadius}px)`;
      };

      zone.addEventListener('touchstart', (e) => {
        if (this.joyTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        const zRect = zone.getBoundingClientRect();
        const zcx = zRect.left + zRect.width / 2;
        const zcy = zRect.top + zRect.height / 2;
        const maxZoneR = zRect.width / 2;
        // Only activate within the circular flexible zone
        if (Math.hypot(t.clientX - zcx, t.clientY - zcy) > maxZoneR) return;

        e.preventDefault();
        this.joyTouchId = t.identifier;
        this.joyActive = true;

        // Spawn the joystick origin right where the finger first touched!
        this.joyCenter.x = t.clientX;
        this.joyCenter.y = t.clientY;
        base.style.left = `${t.clientX - zRect.left}px`;
        base.style.top = `${t.clientY - zRect.top}px`;
        base.classList.add('active');
        this.joyVec.x = 0;
        this.joyVec.y = 0;
        knob.style.transform = 'translate(0px, 0px)';
      }, { passive: false });

      zone.addEventListener('touchmove', (e) => {
        if (this.joyTouchId === null) return;
        for (const t of e.changedTouches) {
          if (t.identifier === this.joyTouchId) {
            e.preventDefault();
            updateKnob(t.clientX, t.clientY);
            break;
          }
        }
      }, { passive: false });

      const endJoy = (e) => {
        if (this.joyTouchId === null) return;
        for (const t of e.changedTouches) {
          if (t.identifier === this.joyTouchId) {
            this._resetJoystick();
            break;
          }
        }
      };
      zone.addEventListener('touchend', endJoy);
      zone.addEventListener('touchcancel', endJoy);
    }

    // Attack button (supports hold-to-attack)
    const btnAttack = document.getElementById('btn-attack');
    if (btnAttack) {
      btnAttack.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.attackHeld = true;
        btnAttack.classList.add('pressed');
        this.cb.onAttack?.();
      }, { passive: false });
      const endAtk = () => {
        this.attackHeld = false;
        btnAttack.classList.remove('pressed');
      };
      btnAttack.addEventListener('touchend', endAtk);
      btnAttack.addEventListener('touchcancel', endAtk);
      btnAttack.addEventListener('click', () => this.cb.onAttack?.());
    }

    // Potion button
    const btnPotion = document.getElementById('btn-potion');
    if (btnPotion) {
      btnPotion.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.cb.onPotion?.();
      }, { passive: false });
      btnPotion.addEventListener('click', () => this.cb.onPotion?.());
    }

    // Skill buttons 0..3
    for (let i = 0; i < 4; i++) {
      const btn = document.getElementById(`btn-skill-${i}`);
      if (!btn) continue;
      btn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.cb.onSkill?.(i);
      }, { passive: false });
      btn.addEventListener('click', () => this.cb.onSkill?.(i));
    }

    // Interact button
    const btnInteract = document.getElementById('btn-interact');
    if (btnInteract) {
      btnInteract.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.cb.onInteract?.();
      }, { passive: false });
      btnInteract.addEventListener('click', () => this.cb.onInteract?.());
    }
  }

  _resetJoystick() {
    this.joyActive = false;
    this.joyTouchId = null;
    this.joyVec.x = 0;
    this.joyVec.y = 0;
    const base = document.getElementById('joystick-base');
    const knob = document.getElementById('joystick-knob');
    if (base) {
      base.classList.remove('active');
      base.style.left = '50%';
      base.style.top = '50%';
    }
    if (knob) knob.style.transform = 'translate(0px, 0px)';
  }

  getMoveVector() {
    let x = this.joyVec.x;
    let y = this.joyVec.y;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;

    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }
}
