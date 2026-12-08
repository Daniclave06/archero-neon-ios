import type { RogueliteSkillConfig, RogueliteSkillId, SkillRarity } from '../data/types';
import { getWorldById } from '../data/worlds';
import type { HudSnapshot, RunSummary } from '../engine/GameEngine';
import { audio } from '../engine/audio';
import { COIN_SVG, getSkillSvg } from './skillIcons';

export interface HudCallbacks {
  onTogglePause: () => void;
  onToggleMute: () => boolean;
  onPickSkill: (skillId: RogueliteSkillId) => void;
  onSaveAndExit: () => void;
  onAbandonRun: () => void;
  onSummaryClose: () => void;
}

const RARITY_LABELS: Record<SkillRarity, string> = {
  common: 'Común',
  rare: 'Raro',
  epic: 'Épico',
  legendary: 'Legendario',
};

export class GameHUD {
  public readonly canvas: HTMLCanvasElement;
  private modalRoot: HTMLElement;

  private lblRoom: HTMLElement;
  private lblCoins: HTMLElement;
  private lblLvlCircle: HTMLElement;
  private barXp: HTMLElement;
  private bossWrap: HTMLElement;
  private lblBossName: HTMLElement;
  private lblBossHp: HTMLElement;
  private barBoss: HTMLElement;
  private btnMute: HTMLButtonElement;

  constructor(
    private root: HTMLElement,
    initialMuted: boolean,
    private callbacks: HudCallbacks
  ) {
    this.root.innerHTML = `
      <div class="app-shell">
        <div class="game-screen">
          <canvas class="game-canvas" id="game-canvas"></canvas>

          <div class="hud-top">
            <div class="xp-top-row">
              <div class="lvl-circle" id="hud-lvl-circle">1</div>
              <div class="xp-track-thin"><div class="xp-fill-thin" id="hud-xp-bar" style="width:0%"></div></div>
            </div>

            <div class="hud-meta-row">
              <div class="room-pill-cartoon" id="hud-room">1-1</div>
              <div class="hud-right-group">
                <div class="coin-pill" style="padding:2px 9px 2px 4px; font-size:12px;">
                  ${COIN_SVG} <span class="game-stroke" id="hud-coins">0</span>
                </div>
                <button class="hud-pause-btn" id="hud-mute" aria-label="Silenciar">${initialMuted ? '🔇' : '🔊'}</button>
                <button class="hud-pause-btn" id="hud-pause" aria-label="Pausa">❚❚</button>
              </div>
            </div>

            <div class="boss-bar-wrap" id="hud-boss-wrap" style="display:none">
              <div class="boss-bar-title">
                <span id="hud-boss-name">JEFE</span>
                <span id="hud-boss-hp">0 / 0</span>
              </div>
              <div class="boss-bar-track"><div class="boss-bar-fill" id="hud-boss-bar" style="width:100%"></div></div>
            </div>
          </div>

          <div id="hud-modal-root"></div>
        </div>
      </div>
    `;

    this.canvas = this.root.querySelector<HTMLCanvasElement>('#game-canvas')!;
    this.modalRoot = this.root.querySelector<HTMLElement>('#hud-modal-root')!;
    this.lblRoom = this.root.querySelector('#hud-room')!;
    this.lblCoins = this.root.querySelector('#hud-coins')!;
    this.lblLvlCircle = this.root.querySelector('#hud-lvl-circle')!;
    this.barXp = this.root.querySelector('#hud-xp-bar')!;
    this.bossWrap = this.root.querySelector('#hud-boss-wrap')!;
    this.lblBossName = this.root.querySelector('#hud-boss-name')!;
    this.lblBossHp = this.root.querySelector('#hud-boss-hp')!;
    this.barBoss = this.root.querySelector('#hud-boss-bar')!;
    this.btnMute = this.root.querySelector<HTMLButtonElement>('#hud-mute')!;

    this.btnMute.addEventListener('click', () => {
      const muted = this.callbacks.onToggleMute();
      this.btnMute.textContent = muted ? '🔇' : '🔊';
    });

    this.root.querySelector('#hud-pause')?.addEventListener('click', () => {
      audio.playUiTap();
      this.callbacks.onTogglePause();
    });
  }

  public updateHud(hud: HudSnapshot): void {
    const waveSuffix = hud.waveTotal > 1 ? ` · O${hud.waveCurrent}/${hud.waveTotal}` : '';
    this.lblRoom.textContent = `${hud.worldId}-${hud.roomIndex}${waveSuffix}`;
    this.lblCoins.textContent = `${hud.runCoins}`;
    this.lblLvlCircle.textContent = `${hud.level}`;

    const xpPct = Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100));
    this.barXp.style.width = `${xpPct}%`;

    if (hud.bossName) {
      this.bossWrap.style.display = 'block';
      this.lblBossName.textContent = hud.bossName;
      this.lblBossHp.textContent = `${hud.bossHp} / ${hud.bossMaxHp}`;
      const bossPct = Math.max(0, Math.min(100, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100));
      this.barBoss.style.width = `${bossPct}%`;
    } else {
      this.bossWrap.style.display = 'none';
    }
  }

  public showLevelUpModal(choices: RogueliteSkillConfig[]): void {
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-title game-stroke">¡SUBIDA DE NIVEL!</div>
          <div class="modal-sub">Elige 1 habilidad para esta partida</div>
          <div class="levelup-grid">
            ${choices
              .map(
                (c) => `
                <button class="skill-card-v rarity-${c.rarity}" data-skill-id="${c.id}">
                  <span class="skill-rarity-tag">${RARITY_LABELS[c.rarity]}</span>
                  <div class="skill-icon-circle">${getSkillSvg(c.id)}</div>
                  <div class="skill-card-name">${c.name}</div>
                  <div class="skill-card-desc">${c.description}</div>
                </button>
              `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    this.modalRoot.querySelectorAll<HTMLButtonElement>('[data-skill-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.skillId as RogueliteSkillId;
        audio.playUiTap();
        this.clearModal();
        this.callbacks.onPickSkill(id);
      });
    });
  }

  public showPauseModal(): void {
    const muted = audio.isMuted();
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-title game-stroke">PAUSA</div>
          <div class="modal-sub">Tu progreso se guarda automáticamente</div>
          <button class="btn-3d green" id="pause-resume">Continuar</button>
          <button class="btn-3d slate" id="pause-mute">${muted ? 'Activar Sonido' : 'Silenciar Sonido'}</button>
          <button class="btn-3d blue" id="pause-exit">Guardar y Salir</button>
          <button class="btn-3d red" id="pause-abandon">Abandonar Partida</button>
        </div>
      </div>
    `;

    this.modalRoot.querySelector('#pause-resume')?.addEventListener('click', () => {
      audio.playUiTap();
      this.clearModal();
      this.callbacks.onTogglePause();
    });

    this.modalRoot.querySelector('#pause-mute')?.addEventListener('click', () => {
      const m = this.callbacks.onToggleMute();
      this.btnMute.textContent = m ? '🔇' : '🔊';
      this.showPauseModal();
    });

    this.modalRoot.querySelector('#pause-exit')?.addEventListener('click', () => {
      audio.playUiTap();
      this.clearModal();
      this.callbacks.onSaveAndExit();
    });

    this.modalRoot.querySelector('#pause-abandon')?.addEventListener('click', () => {
      audio.playUiTap();
      this.clearModal();
      this.callbacks.onAbandonRun();
    });
  }

  public showRunEndModal(summary: RunSummary): void {
    const world = getWorldById(summary.worldId);
    const title = summary.victory ? '¡VICTORIA!' : 'FIN DE PARTIDA';
    const sub = summary.victory
      ? `Completaste ${world.name} (10/10)`
      : `Caíste en ${world.name} · Sala ${summary.worldId}-${summary.roomReached}`;

    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-title game-stroke" style="color:${summary.victory ? '#4ade80' : '#f87171'}">${title}</div>
          <div class="modal-sub">${sub}</div>
          <div class="summary-stats">
            <div class="stat-box">
              <div class="stat-box-val" style="color:#ca8a04">+${summary.coinsEarned}</div>
              <div class="stat-box-lbl">Monedas</div>
            </div>
            <div class="stat-box">
              <div class="stat-box-val">${summary.worldId}-${summary.roomReached}</div>
              <div class="stat-box-lbl">Sala</div>
            </div>
            <div class="stat-box">
              <div class="stat-box-val">${summary.kills}</div>
              <div class="stat-box-lbl">Enemigos</div>
            </div>
            <div class="stat-box">
              <div class="stat-box-val">Nv.${summary.levelReached}</div>
              <div class="stat-box-lbl">Nivel Run</div>
            </div>
          </div>
          <button class="btn-3d gold" id="summary-menu">Volver al Lobby</button>
        </div>
      </div>
    `;

    this.modalRoot.querySelector('#summary-menu')?.addEventListener('click', () => {
      audio.playUiTap();
      this.clearModal();
      this.callbacks.onSummaryClose();
    });
  }

  public clearModal(): void {
    this.modalRoot.innerHTML = '';
  }
}
