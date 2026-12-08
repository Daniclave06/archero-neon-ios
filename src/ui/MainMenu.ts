import { getTalentCost, TALENT_LIST } from '../data/talents';
import type { ActiveRunState, MetaProgress, TalentId, WeaponId } from '../data/types';
import {
  getWeaponDamage,
  getWeaponFireRate,
  getWeaponUpgradeCost,
  WEAPON_LIST,
  WEAPONS,
} from '../data/weapons';
import { getWorldById, WORLDS } from '../data/worlds';
import { audio } from '../engine/audio';
import { hapticLightTap } from '../engine/native';
import { drawPlayerCharacter } from '../render/characterRenderer';
import { COIN_SVG, getWeaponSvg } from './skillIcons';

export type MenuTab = 'armory' | 'play' | 'talents';

export interface MenuCallbacks {
  onStartRun: () => void;
  onResumeRun: () => void;
  onDiscardRun: () => void;
  onMetaChanged: (meta: MetaProgress) => void;
}

export class MainMenu {
  private activeTab: MenuTab = 'play';
  private previewWorldId: number;
  private meta: MetaProgress;
  private activeRun: ActiveRunState | null;
  private lobbyRafId: number | null = null;

  constructor(
    private root: HTMLElement,
    meta: MetaProgress,
    activeRun: ActiveRunState | null,
    private callbacks: MenuCallbacks
  ) {
    this.meta = meta;
    this.activeRun = activeRun;
    this.previewWorldId = meta.selectedWorld;
    this.render();
  }

  public destroy(): void {
    this.stopLobbyAnimation();
  }

  private stopLobbyAnimation(): void {
    if (this.lobbyRafId !== null) {
      cancelAnimationFrame(this.lobbyRafId);
      this.lobbyRafId = null;
    }
  }

  private render(): void {
    this.stopLobbyAnimation();

    const totalTalents = Object.values(this.meta.talentLevels).reduce((a, b) => a + b, 0);

    this.root.innerHTML = `
      <div class="app-shell">
        <header class="lobby-topbar">
          <div class="level-badge-pill">
            <span class="level-badge-dot">${this.meta.selectedWorld}</span>
            <span class="game-stroke">MUNDO ${this.meta.selectedWorld} · ${totalTalents}✦</span>
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <div class="coin-pill">${COIN_SVG} <span class="game-stroke">${this.meta.coins}</span></div>
            <button class="chunky-icon-btn" id="btn-menu-mute" aria-label="Silenciar">
              ${this.meta.muted ? '🔇' : '🔊'}
            </button>
          </div>
        </header>

        <div id="tab-viewport" style="flex:1; display:flex; flex-direction:column; min-height:0;"></div>

        <nav class="bottom-nav">
          <button class="nav-tab ${this.activeTab === 'armory' ? 'active' : ''}" data-tab="armory">
            <span class="nav-icon">⚔</span>
            <span>Armería</span>
          </button>
          <button class="nav-tab ${this.activeTab === 'play' ? 'active' : ''}" data-tab="play">
            <span class="nav-icon">▶</span>
            <span>Jugar</span>
          </button>
          <button class="nav-tab ${this.activeTab === 'talents' ? 'active' : ''}" data-tab="talents">
            <span class="nav-icon">✦</span>
            <span>Talentos</span>
          </button>
        </nav>
      </div>
    `;

    const viewport = this.root.querySelector<HTMLElement>('#tab-viewport')!;
    if (this.activeTab === 'play') {
      this.renderLobbyTab(viewport);
    } else if (this.activeTab === 'armory') {
      this.renderArmoryTab(viewport);
    } else {
      this.renderTalentsTab(viewport);
    }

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
  }

  private renderLobbyTab(container: HTMLElement): void {
    const world = getWorldById(this.previewWorldId);
    const unlocked = this.meta.unlockedWorlds.includes(world.id);
    const cleared = this.meta.clearedWorlds.includes(world.id);
    const bestRoom = this.meta.bestRoomByWorld[world.id] ?? 0;
    const weapon = WEAPONS[this.meta.selectedWeapon];
    const weaponLvl = this.meta.weaponLevels[weapon.id] ?? 1;

    container.innerHTML = `
      <div class="lobby-body">
        <div class="world-selector-bar">
          <button class="world-arrow-btn" id="btn-world-prev" ${world.id <= 1 ? 'disabled' : ''}>◀</button>
          <div class="world-banner-card">
            <div class="world-banner-title">
              <span class="world-color-chip" style="background:${world.palette.floor}"></span>
              <span>${world.id}. ${world.name}</span>
            </div>
            <div class="world-banner-meta">
              <span>${world.subtitle}</span>
              <span>·</span>
              <span>${cleared ? '✓ Completado' : unlocked ? `Récord ${bestRoom}/10` : `🔒 Completa M${world.id - 1}`}</span>
            </div>
          </div>
          <button class="world-arrow-btn" id="btn-world-next" ${world.id >= WORLDS.length ? 'disabled' : ''}>▶</button>
        </div>

        <div class="pedestal-stage">
          <canvas class="lobby-hero-canvas" id="lobby-hero-canvas"></canvas>
          <div class="equipped-weapon-pill">${weapon.name} · Nv.${weaponLvl}</div>
        </div>

        ${
          this.activeRun
            ? `
            <div class="resume-strip">
              <div class="resume-strip-info">
                Partida guardada: <b>M${this.activeRun.worldId} · Sala ${this.activeRun.roomIndex}/10</b>
              </div>
              <div class="btn-row">
                <button class="btn-3d blue" id="btn-resume-run" style="padding:7px 12px; font-size:12px;">Continuar</button>
                <button class="btn-3d red" id="btn-discard-run" style="padding:7px 10px; font-size:12px;">✕</button>
              </div>
            </div>
          `
            : ''
        }

        <button class="btn-3d gold btn-play-huge" id="btn-start-run" ${!unlocked ? 'disabled' : ''}>
          ${unlocked ? 'JUGAR' : `BLOQUEADO (M${world.id - 1})`}
        </button>
      </div>
    `;

    container.querySelector('#btn-world-prev')?.addEventListener('click', () => {
      if (this.previewWorldId <= 1) return;
      audio.unlock();
      audio.playUiTap();
      hapticLightTap();
      this.previewWorldId--;
      if (this.meta.unlockedWorlds.includes(this.previewWorldId)) {
        this.meta.selectedWorld = this.previewWorldId;
        this.callbacks.onMetaChanged(this.meta);
      }
      this.render();
    });

    container.querySelector('#btn-world-next')?.addEventListener('click', () => {
      if (this.previewWorldId >= WORLDS.length) return;
      audio.unlock();
      audio.playUiTap();
      hapticLightTap();
      this.previewWorldId++;
      if (this.meta.unlockedWorlds.includes(this.previewWorldId)) {
        this.meta.selectedWorld = this.previewWorldId;
        this.callbacks.onMetaChanged(this.meta);
      }
      this.render();
    });

    container.querySelector('#btn-start-run')?.addEventListener('click', () => {
      if (!unlocked) return;
      audio.unlock();
      audio.playUiTap();
      hapticLightTap();
      this.meta.selectedWorld = world.id;
      this.callbacks.onMetaChanged(this.meta);
      this.callbacks.onStartRun();
    });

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

    const canvas = container.querySelector<HTMLCanvasElement>('#lobby-hero-canvas');
    if (canvas) {
      this.startLobbyHeroLoop(canvas, world);
    }
  }

  private startLobbyHeroLoop(canvas: HTMLCanvasElement, world: ReturnType<typeof getWorldById>): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const start = performance.now();
    const drawFrame = (now: number) => {
      if (!canvas.isConnected) return;
      const t = (now - start) / 1000;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 320;
      const h = canvas.clientHeight || 220;

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h * 0.56;

      // 2.5D Stone/World Pedestal
      ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 44, 78, 25, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pedestal front cylinder wall
      ctx.fillStyle = world.palette.pillarFront;
      ctx.strokeStyle = '#1a1c2c';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 34, 70, 22, 0, 0, Math.PI);
      ctx.lineTo(cx - 70, cy + 16);
      ctx.ellipse(cx, cy + 16, 70, 22, 0, Math.PI, 0, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Pedestal top disc
      ctx.fillStyle = world.palette.floor;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 16, 70, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner decorative ring
      ctx.strokeStyle = world.palette.pillarTop;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 16, 52, 15, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Live animated chibi hero standing on pedestal
      const gentleLook = Math.PI * 0.5 + Math.sin(t * 1.4) * 0.42;
      drawPlayerCharacter(ctx, {
        x: cx,
        y: cy - 10,
        aimAngle: gentleLook,
        walkPhase: 0,
        isMoving: false,
        weaponId: this.meta.selectedWeapon,
        recoil: 0,
        muzzleFlash: 0,
        scale: 2.35,
        time: t,
      });

      this.lobbyRafId = requestAnimationFrame(drawFrame);
    };

    this.lobbyRafId = requestAnimationFrame(drawFrame);
  }

  private renderArmoryTab(container: HTMLElement): void {
    let html = `<main class="menu-scroll"><div class="section-header-pill">Armería de Combate</div>`;

    for (const w of WEAPON_LIST) {
      const unlocked = this.meta.unlockedWeapons.includes(w.id);
      const equipped = this.meta.selectedWeapon === w.id;
      const lvl = this.meta.weaponLevels[w.id] ?? 1;
      const dmg = getWeaponDamage(w.id, lvl);
      const rate = getWeaponFireRate(w.id, lvl);
      const upgCost = getWeaponUpgradeCost(w.id, lvl);
      const isMax = lvl >= w.maxLevel;

      html += `
        <div class="cartoon-card ${equipped ? 'equipped' : ''}">
          <div class="card-top-row">
            <div class="card-icon-box" style="background:${w.color}22">${getWeaponSvg(w.id)}</div>
            <div style="flex:1">
              <div class="card-title-dark">${w.name} ${unlocked ? `· Nv.${lvl}` : ''}</div>
              <div class="card-desc-dark">${w.description}</div>
            </div>
          </div>
          <div class="stat-chips">
            <span class="stat-chip">⚔ Daño: ${dmg}${w.pellets > 1 ? `×${w.pellets}` : ''}</span>
            <span class="stat-chip">» ${rate}/s</span>
            ${w.critChanceBonus > 0 ? `<span class="stat-chip highlight">◎ Crit +${Math.round(w.critChanceBonus * 100)}%</span>` : ''}
            ${w.boomerang ? `<span class="stat-chip highlight">⤾ Ida y vuelta</span>` : ''}
            ${w.pierce > 0 && !w.boomerang ? `<span class="stat-chip highlight">↣ Perforante</span>` : ''}
          </div>
          <div class="btn-row">
            ${
              !unlocked
                ? `<button class="btn-3d gold" style="flex:1" data-unlock-weapon="${w.id}" ${
                    this.meta.coins < w.unlockCost ? 'disabled' : ''
                  }>Desbloquear (${w.unlockCost})</button>`
                : `
                  <button class="btn-3d ${equipped ? 'slate' : 'blue'}" style="flex:1"
                    data-equip-weapon="${w.id}" ${equipped ? 'disabled' : ''}>
                    ${equipped ? '✓ Equipada' : 'Equipar'}
                  </button>
                  <button class="btn-3d green" style="flex:1" data-upgrade-weapon="${w.id}"
                    ${isMax || this.meta.coins < upgCost ? 'disabled' : ''}>
                    ${isMax ? 'Nivel Máx' : `Mejorar (${upgCost})`}
                  </button>
                `
            }
          </div>
        </div>
      `;
    }

    html += `</main>`;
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
    let html = `<main class="menu-scroll"><div class="section-header-pill">Talentos Permanentes</div>`;

    for (const t of TALENT_LIST) {
      const lvl = this.meta.talentLevels[t.id] ?? 0;
      const cost = getTalentCost(t.id, lvl);
      const isMax = lvl >= t.maxLevel;
      const totalBonus = Number((lvl * t.effectPerLevel).toFixed(1));

      html += `
        <div class="cartoon-card">
          <div class="card-top-row">
            <div class="card-icon-box" style="background:${t.color}28; color:${t.color}">${t.icon}</div>
            <div style="flex:1">
              <div class="card-title-dark">${t.name} · Nv.${lvl}/${t.maxLevel}</div>
              <div class="card-desc-dark">${t.description}</div>
            </div>
          </div>
          <div class="stat-chips">
            <span class="stat-chip highlight">Bono actual: +${totalBonus} ${t.unit}</span>
          </div>
          <div class="btn-row">
            <button class="btn-3d blue" style="flex:1" data-upgrade-talent="${t.id}"
              ${isMax || this.meta.coins < cost ? 'disabled' : ''}>
              ${isMax ? 'Nivel Máximo' : `Mejorar +${t.effectPerLevel}${t.unit} (${cost})`}
            </button>
          </div>
        </div>
      `;
    }

    html += `</main>`;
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
