import { GADGETS } from '../data/gadgets';
import type { RunResult } from '../data/types';
import { getEventLabel, type ChaseHudSnapshot } from '../engine/ChaseEngine';
import { audio } from '../engine/audio';
import { renderWantedModal } from './WantedCard';

export interface ChaseHudCallbacks {
  onTriggerGadget: () => void;
  onTogglePause: () => void;
  onToggleMute: () => boolean;
  onExitToLobby: () => void;
}

export class ChaseHUD {
  public readonly canvas: HTMLCanvasElement;
  private modalRoot: HTMLElement;

  private lblStars: HTMLElement;
  private lblLoot: HTMLElement;
  private barHp: HTMLElement;
  private radioBox: HTMLElement;
  private contractBox: HTMLElement;
  private eventBox: HTMLElement;
  private alertBox: HTMLElement;
  private btnGadget: HTMLButtonElement;
  private btnMute: HTMLButtonElement;

  constructor(
    private root: HTMLElement,
    initialMuted: boolean,
    private callbacks: ChaseHudCallbacks
  ) {
    this.root.innerHTML = `
      <div class="app-shell">
        <div class="game-screen">
          <canvas class="game-canvas" id="chase-canvas"></canvas>

          <div class="hud-overlay">
            <div class="hud-top-stack">
              <div class="hud-row">
                <div class="stars-pill" id="hud-stars">★☆☆☆☆</div>
                <div class="loot-pill" id="hud-loot">$0 <span class="mult-badge">x1</span></div>
                <div style="display:flex; gap:6px; pointer-events:auto;">
                  <button class="icon-btn-3d" id="hud-mute" style="width:34px; height:34px; font-size:14px;">${initialMuted ? '🔇' : '🔊'}</button>
                  <button class="icon-btn-3d" id="hud-pause" style="width:34px; height:34px; font-size:12px;">❚❚</button>
                </div>
              </div>

              <div class="hp-bar-wrap"><div class="hp-bar-fill" id="hud-hp" style="width:100%"></div></div>

              <div class="radio-banner" id="hud-radio" style="display:none"></div>

              <div class="contract-row">
                <div class="contract-pill" id="hud-contract">Objetivo: ...</div>
                <div class="event-pill" id="hud-event" style="display:none"></div>
              </div>
            </div>

            <div class="hud-bottom-stack">
              <div class="alert-bar" id="hud-alert" style="display:none"></div>
              <button class="gadget-touch-btn" id="hud-gadget">NITRO LISTO</button>
              <div class="steer-hint">◀ TOCA IZQUIERDA · DERECHA ▶</div>
            </div>
          </div>

          <div id="chase-modal-root"></div>
        </div>
      </div>
    `;

    this.canvas = this.root.querySelector<HTMLCanvasElement>('#chase-canvas')!;
    this.modalRoot = this.root.querySelector<HTMLElement>('#chase-modal-root')!;
    this.lblStars = this.root.querySelector('#hud-stars')!;
    this.lblLoot = this.root.querySelector('#hud-loot')!;
    this.barHp = this.root.querySelector('#hud-hp')!;
    this.radioBox = this.root.querySelector('#hud-radio')!;
    this.contractBox = this.root.querySelector('#hud-contract')!;
    this.eventBox = this.root.querySelector('#hud-event')!;
    this.alertBox = this.root.querySelector('#hud-alert')!;
    this.btnGadget = this.root.querySelector<HTMLButtonElement>('#hud-gadget')!;
    this.btnMute = this.root.querySelector<HTMLButtonElement>('#hud-mute')!;

    this.btnGadget.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.callbacks.onTriggerGadget();
    });

    this.btnMute.addEventListener('click', () => {
      const m = this.callbacks.onToggleMute();
      this.btnMute.textContent = m ? '🔇' : '🔊';
    });

    this.root.querySelector('#hud-pause')?.addEventListener('click', () => {
      audio.playUiTap();
      this.callbacks.onTogglePause();
    });
  }

  public update(hud: ChaseHudSnapshot): void {
    this.lblStars.textContent = '★'.repeat(hud.stars) + '☆'.repeat(5 - hud.stars);
    this.lblLoot.innerHTML = `$${hud.rawLoot} <span class="mult-badge">x${hud.multiplier}</span>`;
    const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
    this.barHp.style.width = `${hpPct}%`;

    if (hud.radioTimer > 0 && hud.radioText) {
      this.radioBox.style.display = 'block';
      this.radioBox.textContent = `📻 ${hud.radioText}`;
    } else {
      this.radioBox.style.display = 'none';
    }

    const c = hud.contract;
    const prog = c.id === 'drift_3s' ? `${c.progress.toFixed(1)}/${c.target}s` : `${c.progress}/${c.target}`;
    this.contractBox.textContent = `📋 ${c.label} (${prog}) +$${c.reward}`;

    if (hud.activeEvent) {
      this.eventBox.style.display = 'block';
      this.eventBox.textContent = `⚡ ${getEventLabel(hud.activeEvent)} ${hud.eventTimeLeft}s`;
    } else {
      this.eventBox.style.display = 'none';
    }

    if (hud.arrestProgress > 0.05) {
      this.alertBox.style.display = 'block';
      this.alertBox.style.borderColor = '#ef4444';
      this.alertBox.style.color = '#fca5a5';
      this.alertBox.textContent = `🚨 ¡ARRESTO EN ${(3 - hud.arrestProgress * 3).toFixed(1)}s! ¡ACELERA!`;
    } else if (hud.extractActive) {
      this.alertBox.style.display = 'block';
      this.alertBox.style.borderColor = '#22c55e';
      this.alertBox.style.color = '#86efac';
      this.alertBox.textContent =
        hud.extractProgress > 0
          ? `🏠 EXTRAYENDO... ${(3 - hud.extractProgress * 3).toFixed(1)}s`
          : `🏠 PISO FRANCO ABIERTO (${hud.extractTimeLeft}s)`;
    } else {
      this.alertBox.style.display = 'none';
    }

    const gadget = GADGETS[hud.gadgetId];
    if (hud.gadgetCooldownRatio <= 0) {
      this.btnGadget.disabled = false;
      this.btnGadget.textContent = `${gadget.name.toUpperCase()} ¡LISTO!`;
    } else {
      this.btnGadget.disabled = true;
      const pct = Math.round((1 - hud.gadgetCooldownRatio) * 100);
      this.btnGadget.textContent = `${gadget.name} (${pct}%)`;
    }
  }

  public showPauseModal(): void {
    const muted = audio.isMuted();
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="stroke" style="font-size:22px; font-weight:900; text-align:center; color:#facc15;">PAUSA</div>
          <button class="btn-3d green" id="pause-resume">Seguir Huyendo</button>
          <button class="btn-3d slate" id="pause-mute">${muted ? 'Activar Sonido' : 'Silenciar'}</button>
          <button class="btn-3d red" id="pause-exit">Salir al Lobby</button>
        </div>
      </div>
    `;

    this.modalRoot.querySelector('#pause-resume')?.addEventListener('click', () => {
      audio.playUiTap();
      this.modalRoot.innerHTML = '';
      this.callbacks.onTogglePause();
    });
    this.modalRoot.querySelector('#pause-mute')?.addEventListener('click', () => {
      const m = this.callbacks.onToggleMute();
      this.btnMute.textContent = m ? '🔇' : '🔊';
      this.showPauseModal();
    });
    this.modalRoot.querySelector('#pause-exit')?.addEventListener('click', () => {
      audio.playUiTap();
      this.modalRoot.innerHTML = '';
      this.callbacks.onExitToLobby();
    });
  }

  public clearModal(): void {
    this.modalRoot.innerHTML = '';
  }

  public showWantedCard(
    result: RunResult,
    plate: string,
    onDone: () => void,
    doneLabel?: string
  ): void {
    renderWantedModal(this.modalRoot, result, plate, onDone, doneLabel);
  }
}
