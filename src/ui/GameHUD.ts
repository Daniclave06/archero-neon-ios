import type { RogueliteSkillConfig, RogueliteSkillId } from '../data/types';
import { getWorldById } from '../data/worlds';
import type { HudSnapshot, RunSummary } from '../engine/GameEngine';
import { audio } from '../engine/audio';

export interface HudCallbacks {
  onTogglePause: () => void;
  onToggleMute: () => boolean;
  onPickSkill: (skillId: RogueliteSkillId) => void;
  onSaveAndExit: () => void;
  onAbandonRun: () => void;
  onSummaryClose: () => void;
}

export class GameHUD {
  public readonly canvas: HTMLCanvasElement;
  private modalRoot: HTMLElement;

  private lblRoom: HTMLElement;
  private lblCoins: HTMLElement;
  private lblHp: HTMLElement;
  private barHp: HTMLElement;
  private lblLvl: HTMLElement;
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
            <div class="hud-row">
              <div class="hud-pill" id="hud-room">M1 · SALA 1/10</div>
              <div class="hud-pill" style="color:#facc15">◈ <span id="hud-coins">0</span></div>
              <div class="hud-controls">
                <button class="icon-btn" id="hud-mute" aria-label="Silenciar">${initialMuted ? '🔇' : '🔊'}</button>
                <button class="icon-btn" id="hud-pause" aria-label="Pausa">❚❚</button>
              </div>
            </div>

            <div class="hud-bars">
              <div class="bar-wrap">
                <div class="bar-label">
                  <span>VIDA</span>
                  <span id="hud-hp-txt">100/100</span>
                </div>
                <div class="bar-track"><div class="bar-fill hp" id="hud-hp-bar" style="width:100%"></div></div>
              </div>
              <div class="bar-wrap">
                <div class="bar-label">
                  <span id="hud-lvl-txt">NV 1</span>
                  <span>XP</span>
                </div>
                <div class="bar-track"><div class="bar-fill xp" id="hud-xp-bar" style="width:0%"></div></div>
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
    this.lblHp = this.root.querySelector('#hud-hp-txt')!;
    this.barHp = this.root.querySelector('#hud-hp-bar')!;
    this.lblLvl = this.root.querySelector('#hud-lvl-txt')!;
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
    this.lblRoom.textContent = `M${hud.worldId} · SALA ${hud.roomIndex}/10${waveSuffix}`;
    this.lblCoins.textContent = `${hud.runCoins}`;

    this.lblHp.textContent = `${hud.hp}/${hud.maxHp}`;
    const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
    this.barHp.style.width = `${hpPct}%`;

    this.lblLvl.textContent = `NV ${hud.level}`;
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
          <div class="modal-title">¡Subida de Nivel!</div>
          <div class="modal-sub">Elige 1 mejora acumulable para esta partida</div>
          ${choices
            .map(
              (c) => `
              <button class="skill-choice" data-skill-id="${c.id}">
                <div class="skill-icon" style="color:${c.color}; border:1px solid ${c.color}">${c.icon}</div>
                <div>
                  <div class="card-title" style="font-size:14px">${c.name}</div>
                  <div class="card-sub">${c.description}</div>
                </div>
              </button>
            `
            )
            .join('')}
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
          <div class="modal-title">Juego en Pausa</div>
          <div class="modal-sub">Tu progreso de sala se guarda automáticamente</div>
          <button class="btn btn-primary" id="pause-resume">Continuar</button>
          <button class="btn btn-secondary" id="pause-mute">${muted ? 'Activar Sonido' : 'Silenciar Sonido'}</button>
          <button class="btn btn-secondary" id="pause-exit">Guardar y Salir al Menú</button>
          <button class="btn btn-danger" id="pause-abandon">Abandonar Partida</button>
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
    const title = summary.victory ? '¡Victoria!' : 'Fin de la Partida';
    const sub = summary.victory
      ? `Has completado ${world.name} (10/10)`
      : `Caíste en ${world.name} · Sala ${summary.roomReached}/10`;

    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-title" style="color:${summary.victory ? '#4ade80' : '#fb7185'}">${title}</div>
          <div class="modal-sub">${sub}</div>
          <div class="summary-stats">
            <div class="stat-box">
              <div class="stat-box-val" style="color:#facc15">+${summary.coinsEarned}</div>
              <div class="stat-box-lbl">Monedas</div>
            </div>
            <div class="stat-box">
              <div class="stat-box-val">${summary.roomReached}/10</div>
              <div class="stat-box-lbl">Sala Alcanzada</div>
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
          <button class="btn btn-primary" id="summary-menu">Volver al Menú</button>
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
