import { getTalentCost, TALENT_LIST } from '../data/talents';
import type { ActiveRunState, MetaProgress, TalentId, WeaponId } from '../data/types';
import {
  getWeaponDamage,
  getWeaponFireRate,
  getWeaponUpgradeCost,
  WEAPON_LIST,
} from '../data/weapons';
import { getWorldById, WORLDS } from '../data/worlds';
import { audio } from '../engine/audio';
import { hapticLightTap } from '../engine/native';

export type MenuTab = 'play' | 'armory' | 'talents';

export interface MenuCallbacks {
  onStartRun: () => void;
  onResumeRun: () => void;
  onDiscardRun: () => void;
  onMetaChanged: (meta: MetaProgress) => void;
}

export class MainMenu {
  private activeTab: MenuTab = 'play';
  private meta: MetaProgress;
  private activeRun: ActiveRunState | null;

  constructor(
    private root: HTMLElement,
    meta: MetaProgress,
    activeRun: ActiveRunState | null,
    private callbacks: MenuCallbacks
  ) {
    this.meta = meta;
    this.activeRun = activeRun;
    this.render();
  }

  public updateData(meta: MetaProgress, activeRun: ActiveRunState | null): void {
    this.meta = meta;
    this.activeRun = activeRun;
    this.render();
  }

  private render(): void {
    const selectedWorld = getWorldById(this.meta.selectedWorld);

    this.root.innerHTML = `
      <div class="app-shell">
        <header class="top-header">
          <div class="brand-title">Neon Pulse</div>
          <div class="header-actions">
            <div class="coin-pill">◈ <span id="menu-coins">${this.meta.coins}</span></div>
            <button class="icon-btn" id="btn-menu-mute" aria-label="Silenciar">
              ${this.meta.muted ? '🔇' : '🔊'}
            </button>
          </div>
        </header>

        <main class="menu-scroll" id="menu-content"></main>

        ${
          this.activeTab === 'play'
            ? `<div class="play-footer">
                <button class="btn btn-primary btn-play-big" id="btn-start-run">
                  Jugar · ${selectedWorld.name}
                </button>
              </div>`
            : ''
        }

        <nav class="bottom-nav">
          <button class="nav-tab ${this.activeTab === 'play' ? 'active' : ''}" data-tab="play">
            <span class="nav-icon">▶</span>
            <span>Jugar</span>
          </button>
          <button class="nav-tab ${this.activeTab === 'armory' ? 'active' : ''}" data-tab="armory">
            <span class="nav-icon">⚔</span>
            <span>Armería</span>
          </button>
          <button class="nav-tab ${this.activeTab === 'talents' ? 'active' : ''}" data-tab="talents">
            <span class="nav-icon">✦</span>
            <span>Talentos</span>
          </button>
        </nav>
      </div>
    `;

    const content = this.root.querySelector<HTMLElement>('#menu-content')!;
    if (this.activeTab === 'play') {
      this.renderPlayTab(content);
    } else if (this.activeTab === 'armory') {
      this.renderArmoryTab(content);
    } else {
      this.renderTalentsTab(content);
    }

    // Bind header & nav events
    this.root.querySelector('#btn-menu-mute')?.addEventListener('click', () => {
      audio.unlock();
      this.meta.muted = !this.meta.muted;
      audio.setMuted(this.meta.muted);
      if (!this.meta.muted) audio.playUiTap();
      this.callbacks.onMetaChanged(this.meta);
      this.render();
    });

    this.root.querySelectorAll<HTMLButtonElement>('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.unlock();
        audio.playUiTap();
        hapticLightTap();
        this.activeTab = btn.dataset.tab as MenuTab;
        this.render();
      });
    });

    this.root.querySelector('#btn-start-run')?.addEventListener('click', () => {
      audio.unlock();
      audio.playUiTap();
      hapticLightTap();
      this.callbacks.onStartRun();
    });
  }

  private renderPlayTab(container: HTMLElement): void {
    let html = '';

    if (this.activeRun) {
      const runWorld = getWorldById(this.activeRun.worldId);
      html += `
        <div class="resume-card">
          <div class="resume-row">
            <div>
              <div class="resume-title">Partida guardada en curso</div>
              <div class="resume-sub">
                ${runWorld.name} · Sala ${this.activeRun.roomIndex}/10 · HP ${Math.ceil(this.activeRun.playerHp)}/${this.activeRun.playerMaxHp} · ◈ ${this.activeRun.runCoins}
              </div>
            </div>
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" style="flex:1" id="btn-resume-run">Continuar Sala ${this.activeRun.roomIndex}</button>
            <button class="btn btn-danger" id="btn-discard-run">Descartar</button>
          </div>
        </div>
      `;
    }

    html += `<div class="section-label">Selecciona Capítulo (10 Salas por Mundo)</div>`;

    for (const w of WORLDS) {
      const unlocked = this.meta.unlockedWorlds.includes(w.id);
      const cleared = this.meta.clearedWorlds.includes(w.id);
      const bestRoom = this.meta.bestRoomByWorld[w.id] ?? 0;
      const selected = this.meta.selectedWorld === w.id;

      html += `
        <div class="card ${selected ? 'selected' : ''} ${!unlocked ? 'locked' : ''}"
             style="--world-accent:${w.palette.accent}; border-left: 4px solid ${w.palette.accent}"
             data-world-id="${w.id}">
          <div class="card-head">
            <div>
              <div class="card-title">${w.id}. ${w.name}</div>
              <div class="card-sub">${w.subtitle} · ${w.description}</div>
            </div>
            ${
              cleared
                ? `<span class="badge done">Completado</span>`
                : unlocked
                ? `<span class="badge accent">Récord ${bestRoom}/10</span>`
                : `<span class="badge">Completa M${w.id - 1}</span>`
            }
          </div>
          <div class="stats-grid">
            <span>◈ Oro x${w.goldMultiplier.toFixed(1)}</span>
            <span>⚡ Dificultad x${w.difficultyScale.toFixed(1)}</span>
            <span>☠ Jefe: ${w.bossName}</span>
          </div>
        </div>
      `;
    }

    html += `
      <div class="card">
        <div class="card-title" style="font-size:13px">Controles</div>
        <div class="card-sub">
          Móvil: desliza con un pulgar para moverte y esquivar; suelta el dedo para apuntar y disparar automáticamente.
          PC: teclas WASD o Flechas.
        </div>
      </div>
    `;

    container.innerHTML = html;

    container.querySelector('#btn-resume-run')?.addEventListener('click', () => {
      audio.unlock();
      audio.playUiTap();
      hapticLightTap();
      this.callbacks.onResumeRun();
    });

    container.querySelector('#btn-discard-run')?.addEventListener('click', () => {
      audio.unlock();
      audio.playUiTap();
      this.activeRun = null;
      this.callbacks.onDiscardRun();
      this.render();
    });

    container.querySelectorAll<HTMLElement>('[data-world-id]').forEach((el) => {
      el.addEventListener('click', () => {
        const wid = Number(el.dataset.worldId);
        if (!this.meta.unlockedWorlds.includes(wid)) return;
        audio.unlock();
        audio.playUiTap();
        hapticLightTap();
        this.meta.selectedWorld = wid;
        this.callbacks.onMetaChanged(this.meta);
        this.render();
      });
    });
  }

  private renderArmoryTab(container: HTMLElement): void {
    let html = `<div class="section-label">Armamento Cibernético</div>`;

    for (const w of WEAPON_LIST) {
      const unlocked = this.meta.unlockedWeapons.includes(w.id);
      const equipped = this.meta.selectedWeapon === w.id;
      const lvl = this.meta.weaponLevels[w.id] ?? 1;
      const dmg = getWeaponDamage(w.id, lvl);
      const rate = getWeaponFireRate(w.id, lvl);
      const upgCost = getWeaponUpgradeCost(w.id, lvl);
      const isMax = lvl >= w.maxLevel;

      html += `
        <div class="card ${equipped ? 'selected' : ''}" style="--world-accent:${w.color}; border-left:4px solid ${w.color}">
          <div class="card-head">
            <div>
              <div class="card-title">${w.name} ${unlocked ? `<span style="color:${w.color}">Nv.${lvl}</span>` : ''}</div>
              <div class="card-sub">${w.description}</div>
            </div>
            ${
              equipped
                ? `<span class="badge done">Equipada</span>`
                : unlocked
                ? `<span class="badge accent">Desbloqueada</span>`
                : `<span class="badge gold">◈ ${w.unlockCost}</span>`
            }
          </div>
          <div class="stats-grid">
            <span>⚔ Daño: <b>${dmg}${w.pellets > 1 ? `×${w.pellets}` : ''}</b></span>
            <span>» Cadencia: <b>${rate}/s</b></span>
            ${w.critChanceBonus > 0 ? `<span>◎ Crit: +${Math.round(w.critChanceBonus * 100)}%</span>` : ''}
            ${w.boomerang ? `<span>⤾ Ida y vuelta</span>` : ''}
            ${w.pierce > 0 && !w.boomerang ? `<span>↣ Perforante</span>` : ''}
          </div>
          <div class="btn-row">
            ${
              !unlocked
                ? `<button class="btn btn-gold" style="flex:1" data-unlock-weapon="${w.id}" ${
                    this.meta.coins < w.unlockCost ? 'disabled' : ''
                  }>Desbloquear (◈ ${w.unlockCost})</button>`
                : `
                  <button class="btn ${equipped ? 'btn-secondary' : 'btn-primary'}" style="flex:1"
                    data-equip-weapon="${w.id}" ${equipped ? 'disabled' : ''}>
                    ${equipped ? 'Equipada' : 'Equipar'}
                  </button>
                  <button class="btn btn-gold" style="flex:1" data-upgrade-weapon="${w.id}"
                    ${isMax || this.meta.coins < upgCost ? 'disabled' : ''}>
                    ${isMax ? 'Nivel Máx' : `Mejorar (◈ ${upgCost})`}
                  </button>
                `
            }
          </div>
        </div>
      `;
    }

    container.innerHTML = html;

    container.querySelectorAll<HTMLButtonElement>('[data-unlock-weapon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.unlockWeapon as WeaponId;
        const w = WEAPON_LIST.find((x) => x.id === id);
        if (!w || this.meta.coins < w.unlockCost) return;
        audio.unlock();
        audio.playLevelUp();
        hapticLightTap();
        this.meta.coins -= w.unlockCost;
        this.meta.unlockedWeapons.push(id);
        this.meta.selectedWeapon = id;
        this.callbacks.onMetaChanged(this.meta);
        this.render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-equip-weapon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.equipWeapon as WeaponId;
        audio.unlock();
        audio.playUiTap();
        hapticLightTap();
        this.meta.selectedWeapon = id;
        this.callbacks.onMetaChanged(this.meta);
        this.render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-upgrade-weapon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.upgradeWeapon as WeaponId;
        const lvl = this.meta.weaponLevels[id] ?? 1;
        const cost = getWeaponUpgradeCost(id, lvl);
        if (this.meta.coins < cost) return;
        audio.unlock();
        audio.playPickup(true);
        hapticLightTap();
        this.meta.coins -= cost;
        this.meta.weaponLevels[id] = lvl + 1;
        this.callbacks.onMetaChanged(this.meta);
        this.render();
      });
    });
  }

  private renderTalentsTab(container: HTMLElement): void {
    let html = `<div class="section-label">Mejoras Permanentes</div>`;

    for (const t of TALENT_LIST) {
      const lvl = this.meta.talentLevels[t.id] ?? 0;
      const cost = getTalentCost(t.id, lvl);
      const isMax = lvl >= t.maxLevel;
      const totalBonus = Number((lvl * t.effectPerLevel).toFixed(1));

      html += `
        <div class="card" style="border-left: 4px solid ${t.color}">
          <div class="card-head">
            <div>
              <div class="card-title">${t.icon} ${t.name} <span style="color:${t.color}">Nv.${lvl}/${t.maxLevel}</span></div>
              <div class="card-sub">${t.description}</div>
            </div>
            <span class="badge accent">+${totalBonus} ${t.unit}</span>
          </div>
          <div class="btn-row">
            <button class="btn btn-gold" style="flex:1" data-upgrade-talent="${t.id}"
              ${isMax || this.meta.coins < cost ? 'disabled' : ''}>
              ${isMax ? 'Nivel Máximo' : `Mejorar +${t.effectPerLevel}${t.unit} (◈ ${cost})`}
            </button>
          </div>
        </div>
      `;
    }

    container.innerHTML = html;

    container.querySelectorAll<HTMLButtonElement>('[data-upgrade-talent]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.upgradeTalent as TalentId;
        const lvl = this.meta.talentLevels[id] ?? 0;
        const cost = getTalentCost(id, lvl);
        if (this.meta.coins < cost) return;
        audio.unlock();
        audio.playPickup(true);
        hapticLightTap();
        this.meta.coins -= cost;
        this.meta.talentLevels[id] = lvl + 1;
        this.callbacks.onMetaChanged(this.meta);
        this.render();
      });
    });
  }
}
