import { getAccountExpForNextLevel } from '../data/stats.js';

const ACCOUNT_KEY = 'worlds_savior_account_v1';
const RUN_KEY = 'worlds_savior_active_run_v1';

export function createDefaultAccount() {
  return {
    version: 1,
    accountLevel: 1,
    accountExp: 0,
    soulPointsTotal: 0,
    allocatedPerks: {},
    unlockedStage: 1,
    clearedStages: {}, // { stageId: clearCount }
    totalKills: 0
  };
}

export class SaveManager {
  loadAccount() {
    try {
      const raw = localStorage.getItem(ACCOUNT_KEY);
      if (!raw) return createDefaultAccount();
      const data = JSON.parse(raw);
      return { ...createDefaultAccount(), ...data };
    } catch {
      return createDefaultAccount();
    }
  }

  saveAccount(account) {
    try {
      localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
    } catch {
      // Storage full or unavailable
    }
  }

  getSpentSoulPoints(account) {
    return Object.values(account.allocatedPerks || {}).reduce((sum, r) => sum + (r || 0), 0);
  }

  getAvailableSoulPoints(account) {
    return Math.max(0, (account.soulPointsTotal || 0) - this.getSpentSoulPoints(account));
  }

  awardAccountExp(account, expGain) {
    account.accountExp = (account.accountExp || 0) + expGain;
    let gainedLevels = 0;
    let needed = getAccountExpForNextLevel(account.accountLevel);
    while (account.accountExp >= needed) {
      account.accountExp -= needed;
      account.accountLevel += 1;
      account.soulPointsTotal += 1;
      gainedLevels += 1;
      needed = getAccountExpForNextLevel(account.accountLevel);
    }
    this.saveAccount(account);
    return { gainedLevels, nextNeeded: needed };
  }

  loadActiveRun() {
    try {
      const raw = localStorage.getItem(RUN_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      // Discard incompatible legacy-map run saves (keeps Account/Soul Power untouched!)
      if (!parsed || parsed.runVersion !== 3) {
        localStorage.removeItem(RUN_KEY);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  saveActiveRun(runState) {
    try {
      localStorage.setItem(RUN_KEY, JSON.stringify(runState));
    } catch {
      // ignore
    }
  }

  clearActiveRun() {
    try {
      localStorage.removeItem(RUN_KEY);
    } catch {
      // ignore
    }
  }

  exportAccountCode(account) {
    const json = JSON.stringify(account);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin);
  }

  importAccountCode(code) {
    const bin = atob(code.trim());
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed.accountLevel !== 'number') {
      throw new Error('올바른 세이브 코드가 아닙니다.');
    }
    const merged = { ...createDefaultAccount(), ...parsed };
    this.saveAccount(merged);
    return merged;
  }

  wipeAll() {
    localStorage.removeItem(ACCOUNT_KEY);
    localStorage.removeItem(RUN_KEY);
    return createDefaultAccount();
  }
}
