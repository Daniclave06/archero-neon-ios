import { GADGET_LIST, GADGETS } from '../data/gadgets';
import type {
  GadgetId,
  RimStyle,
  SaveData,
  SpoilerStyle,
  TournamentPlayerResult,
  UpgradeKey,
  VehicleId,
} from '../data/types';
import {
  getUpgradeCost,
  getVehicleComputedStats,
  PAINT_COLORS,
  RIM_STYLES,
  SPOILER_STYLES,
  UPGRADE_LABELS,
  VEHICLE_LIST,
  VEHICLES,
} from '../data/vehicles';
import { audio } from '../engine/audio';
import { hapticTap } from '../engine/native';
import { getDailyVehicleId, getTodayDateKey } from '../engine/prng';
import { drawPlayerVehicle } from '../render/vehicleRenderer';

export type LobbyTab = 'garage' | 'play' | 'social';

export interface MenuCallbacks {
  onStartFreeRun: () => void;
  onStartDailyRun: () => void;
  onStartTournament: (playerNames: string[]) => void;
  onSaveChanged: (save: SaveData) => void;
}

export class MainMenu {
  private activeTab: LobbyTab = 'play';
  private save: SaveData;
  private turntableRaf: number | null = null;
  private modalRoot: HTMLElement | null = null;

  constructor(
    private root: HTMLElement,
    save: SaveData,
    private callbacks: MenuCallbacks
  ) {
    this.save = save;
    this.render();
  }

  public destroy(): void {
    this.stopTurntable();
  }

  private stopTurntable(): void {
    if (this.turntableRaf !== null) {
      cancelAnimationFrame(this.turntableRaf);
      this.turntableRaf = null;
    }
  }

  public showTournamentPodium(results: TournamentPlayerResult[]): void {
    if (!this.modalRoot) return;
    const sorted = [...results].sort((a, b) => b.lootBanked - a.lootBanked);
    const medals = ['🥇', '🥈', '🥉', '4️⃣'];

    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="stroke" style="font-size:22px; font-weight:900; text-align:center; color:#facc15;">
            🏆 PODIO DEL TORNEO
          </div>
          <div style="font-size:12px; font-weight:800; color:#475569; text-align:center;">
            Ganador: <b>${sorted[0]?.playerName ?? '-'}</b> con $${sorted[0]?.lootBanked ?? 0}
          </div>
          ${sorted
            .map(
              (r, i) => `
              <div class="upgrade-row" style="background:${i === 0 ? '#fef3c7' : '#e2e8f0'}">
                <div>
                  <div style="font-size:14px; font-weight:900;">${medals[i] ?? ''} ${r.playerName}</div>
                  <div style="font-size:11px; font-weight:700; color:#475569;">
                    ${'★'.repeat(r.starsReached)} · ${r.policeWrecked} patrullas · ${r.escaped ? 'Escapó' : 'Cazado'}
                  </div>
                </div>
                <div style="font-size:16px; font-weight:900; color:#15803d;">$${r.lootBanked}</div>
              </div>
            `
            )
            .join('')}
          <button class="btn-3d gold" id="btn-podium-close">Cerrar Podio</button>
        </div>
      </div>
    `;

    this.modalRoot.querySelector('#btn-podium-close')?.addEventListener('click', () => {
      audio.playUiTap();
      if (this.modalRoot) this.modalRoot.innerHTML = '';
    });
  }

  private render(): void {
    this.stopTurntable();

    this.root.innerHTML = `
      <div class="app-shell">
        <header class="topbar">
          <button class="nick-pill" id="btn-edit-nick">👤 ${this.save.nickname}</button>
          <div style="display:flex; align-items:center; gap:8px;">
            <div class="cash-pill">$${this.save.bankCash}</div>
            <button class="icon-btn-3d" id="btn-mute" aria-label="Silenciar">
              ${this.save.muted ? '🔇' : '🔊'}
            </button>
          </div>
        </header>

        <div id="menu-viewport" style="flex:1; display:flex; flex-direction:column; min-height:0;"></div>

        <nav class="bottom-nav">
          <button class="nav-tab ${this.activeTab === 'garage' ? 'active' : ''}" data-tab="garage">
            <span>🔧</span>
            <span>Garaje</span>
          </button>
          <button class="nav-tab ${this.activeTab === 'play' ? 'active' : ''}" data-tab="play">
            <span>🚓</span>
            <span>Jugar</span>
          </button>
          <button class="nav-tab ${this.activeTab === 'social' ? 'active' : ''}" data-tab="social">
            <span>🏆</span>
            <span>Retos</span>
          </button>
        </nav>

        <div id="menu-modal-root"></div>
      </div>
    `;

    this.modalRoot = this.root.querySelector<HTMLElement>('#menu-modal-root');
    const viewport = this.root.querySelector<HTMLElement>('#menu-viewport')!;

    if (this.activeTab === 'play') this.renderPlayLobby(viewport);
    else if (this.activeTab === 'garage') this.renderGarage(viewport);
    else this.renderSocialTab(viewport);

    this.root.querySelector('#btn-mute')?.addEventListener('click', () => {
      audio.unlock();
      this.save.muted = !this.save.muted;
      audio.setMuted(this.save.muted);
      if (!this.save.muted) audio.playUiTap();
      this.callbacks.onSaveChanged(this.save);
      this.render();
    });

    this.root.querySelector('#btn-edit-nick')?.addEventListener('click', () => {
      audio.unlock();
      audio.playUiTap();
      this.openNicknameModal();
    });

    this.root.querySelectorAll<HTMLButtonElement>('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.unlock();
        audio.playUiTap();
        hapticTap();
        this.activeTab = btn.dataset.tab as LobbyTab;
        this.render();
      });
    });
  }

  private renderPlayLobby(container: HTMLElement): void {
    const car = VEHICLES[this.save.selectedVehicle];
    const gadget = GADGETS[this.save.selectedGadget];
    const today = getTodayDateKey();
    const dailyRec = this.save.dailyRecord?.dateKey === today ? this.save.dailyRecord : null;

    container.innerHTML = `
      <div class="lobby-body">
        <div class="lobby-title-block">
          <div class="game-logo-text stroke">FUGA EXTREMA</div>
          <div class="game-sub-text">Récord: $${this.save.bestLoot} · Máx ${this.save.bestStars}★ · ${this.save.totalEscapes} Fugas</div>
        </div>

        <div class="turntable-wrap">
          <canvas class="turntable-canvas" id="turntable-canvas"></canvas>
          <div class="car-plate-tag">${car.name} · [${this.save.plate}] · ${gadget.name}</div>
        </div>

        <div class="mode-grid-2">
          <button class="mode-card-btn" id="btn-quick-daily">
            <div class="mode-card-title">📅 Reto Diario</div>
            <div class="mode-card-sub">${dailyRec ? `Hoy: $${dailyRec.bestLoot}` : `${today} · Mismo coche`}</div>
          </button>
          <button class="mode-card-btn" id="btn-quick-tourney">
            <div class="mode-card-title">👥 Torneo 2-4</div>
            <div class="mode-card-sub">Pasa el móvil y gana</div>
          </button>
        </div>

        <button class="btn-3d gold btn-play-huge" id="btn-play-free">¡A HUIR!</button>
        <div class="studio-sign">DVS Systems</div>
      </div>
    `;

    container.querySelector('#btn-play-free')?.addEventListener('click', () => {
      audio.unlock();
      audio.playUiTap();
      hapticTap();
      this.callbacks.onStartFreeRun();
    });

    container.querySelector('#btn-quick-daily')?.addEventListener('click', () => {
      audio.unlock();
      audio.playUiTap();
      hapticTap();
      this.callbacks.onStartDailyRun();
    });

    container.querySelector('#btn-quick-tourney')?.addEventListener('click', () => {
      audio.unlock();
      audio.playUiTap();
      this.openTournamentModal();
    });

    const canvas = container.querySelector<HTMLCanvasElement>('#turntable-canvas');
    if (canvas) this.startTurntableLoop(canvas);
  }

  private startTurntableLoop(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const start = performance.now();

    const frame = (now: number) => {
      if (!canvas.isConnected) return;
      const t = (now - start) / 1000;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 320;
      const h = canvas.clientHeight || 200;

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h * 0.5;

      // Cartoon asphalt roundabout pedestal
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#1a1c2c';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 16, 108, 42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.ellipse(cx, cy + 16, 86, 30, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Live rotating customized player car
      drawPlayerVehicle(ctx, {
        x: cx,
        y: cy + 4,
        angle: t * 0.85,
        vehicleId: this.save.selectedVehicle,
        tuning: this.save.tuning[this.save.selectedVehicle],
        steerInput: Math.sin(t * 2) * 0.4,
        airFactor: 0,
        nitroActive: this.save.selectedGadget === 'nitro' && Math.sin(t * 2.5) > 0.65,
        time: t,
        scale: 2.15,
      });

      this.turntableRaf = requestAnimationFrame(frame);
    };
    this.turntableRaf = requestAnimationFrame(frame);
  }

  private renderGarage(container: HTMLElement): void {
    const selId = this.save.selectedVehicle;
    const selCar = VEHICLES[selId];
    const selUpgrades = this.save.upgrades[selId];
    const selTuning = this.save.tuning[selId];
    const stats = getVehicleComputedStats(selId, selUpgrades);

    let html = `<main class="menu-scroll">`;

    // Vehicle selector cards
    for (const v of VEHICLE_LIST) {
      const unlocked = this.save.unlockedVehicles.includes(v.id);
      const selected = selId === v.id;
      html += `
        <div class="cartoon-card ${selected ? 'selected' : ''}">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
            <div>
              <div class="card-title">${v.name}</div>
              <div class="card-desc">${v.subtitle} · ${v.description}</div>
            </div>
          </div>
          <div class="chips-row">
            <span class="chip">Vel ${v.baseSpeed}</span>
            <span class="chip">HP ${v.baseHp}</span>
            ${v.isMoto ? `<span class="chip" style="background:#fef3c7;">Cabe en callejones</span>` : ''}
            ${v.canSmashBarricades ? `<span class="chip" style="background:#dcfce7;">Rompe barricadas</span>` : ''}
          </div>
          <div style="display:flex; gap:8px;">
            ${
              !unlocked
                ? `<button class="btn-3d gold" style="flex:1" data-buy-car="${v.id}" ${
                    this.save.bankCash < v.unlockCost ? 'disabled' : ''
                  }>Comprar ($${v.unlockCost})</button>`
                : `<button class="btn-3d ${selected ? 'slate' : 'blue'}" style="flex:1" data-select-car="${v.id}" ${
                    selected ? 'disabled' : ''
                  }>${selected ? '✓ Seleccionado' : 'Seleccionar'}</button>`
            }
          </div>
        </div>
      `;
    }

    // Upgrades for selected car
    html += `
      <div class="cartoon-card">
        <div class="card-title">Mejoras · ${selCar.name}</div>
        <div class="card-desc">Vel Máx: ${stats.maxSpeed} · Blindaje: ${stats.maxHp} HP</div>
        ${(['speed', 'armor', 'drift', 'nitro'] as UpgradeKey[])
          .map((key) => {
            const lvl = selUpgrades[key] ?? 0;
            const info = UPGRADE_LABELS[key];
            const cost = getUpgradeCost(lvl);
            const maxed = lvl >= info.max;
            return `
              <div class="upgrade-row">
                <div>
                  <div style="font-size:13px; font-weight:900;">${info.name} (Nv.${lvl}/${info.max})</div>
                  <div style="font-size:11px; font-weight:700; color:#475569;">${info.unit}</div>
                </div>
                <button class="btn-3d green" style="padding:7px 12px; font-size:12px;" data-upgrade="${key}" ${
                  maxed || this.save.bankCash < cost ? 'disabled' : ''
                }>${maxed ? 'MÁX' : `$${cost}`}</button>
              </div>
            `;
          })
          .join('')}
      </div>
    `;

    // Visual Tuning (Paint, Rims, Spoiler, Plate)
    html += `
      <div class="cartoon-card">
        <div class="card-title">Tuning Visual</div>
        <div class="card-desc">Pintura</div>
        <div class="swatch-row">
          ${PAINT_COLORS.map(
            (c) => `
              <button class="swatch-btn ${selTuning.paint === c.id ? 'active' : ''}"
                style="background:${c.id}" data-paint="${c.id}" aria-label="${c.name}"></button>
            `
          ).join('')}
        </div>

        <div class="card-desc" style="margin-top:4px;">Llantas</div>
        <div class="chips-row">
          ${RIM_STYLES.map(
            (r) => `
              <button class="btn-3d ${selTuning.rims === r.id ? 'gold' : 'slate'}" style="padding:6px 10px; font-size:11px;"
                data-rim="${r.id}">${r.name}</button>
            `
          ).join('')}
        </div>

        <div class="card-desc" style="margin-top:4px;">Alerón</div>
        <div class="chips-row">
          ${SPOILER_STYLES.map(
            (sp) => `
              <button class="btn-3d ${selTuning.spoiler === sp.id ? 'gold' : 'slate'}" style="padding:6px 10px; font-size:11px;"
                data-spoiler="${sp.id}">${sp.name}</button>
            `
          ).join('')}
        </div>
      </div>
    `;

    // Gadgets
    html += `<div class="cartoon-card"><div class="card-title">Gadgets Equipables</div>`;
    for (const g of GADGET_LIST) {
      const unlocked = this.save.unlockedGadgets.includes(g.id);
      const equipped = this.save.selectedGadget === g.id;
      html += `
        <div class="upgrade-row">
          <div style="flex:1">
            <div style="font-size:13px; font-weight:900;">${g.name}</div>
            <div style="font-size:11px; font-weight:700; color:#475569;">${g.description}</div>
          </div>
          ${
            !unlocked
              ? `<button class="btn-3d gold" style="padding:7px 10px; font-size:12px;" data-buy-gadget="${g.id}" ${
                  this.save.bankCash < g.unlockCost ? 'disabled' : ''
                }>$${g.unlockCost}</button>`
              : `<button class="btn-3d ${equipped ? 'slate' : 'blue'}" style="padding:7px 10px; font-size:12px;" data-equip-gadget="${g.id}" ${
                  equipped ? 'disabled' : ''
                }>${equipped ? 'En uso' : 'Equipar'}</button>`
          }
        </div>
      `;
    }
    html += `</div></main>`;

    container.innerHTML = html;

    // Bind Garage Actions
    container.querySelectorAll<HTMLButtonElement>('[data-buy-car]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.buyCar as VehicleId;
        const v = VEHICLES[id];
        if (this.save.bankCash < v.unlockCost) return;
        audio.playLoot();
        this.save.bankCash -= v.unlockCost;
        this.save.unlockedVehicles.push(id);
        this.save.selectedVehicle = id;
        this.callbacks.onSaveChanged(this.save);
        this.render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-select-car]').forEach((b) => {
      b.addEventListener('click', () => {
        audio.playUiTap();
        this.save.selectedVehicle = b.dataset.selectCar as VehicleId;
        this.callbacks.onSaveChanged(this.save);
        this.render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-upgrade]').forEach((b) => {
      b.addEventListener('click', () => {
        const key = b.dataset.upgrade as UpgradeKey;
        const lvl = this.save.upgrades[selId][key] ?? 0;
        const cost = getUpgradeCost(lvl);
        if (this.save.bankCash < cost) return;
        audio.playLoot();
        this.save.bankCash -= cost;
        this.save.upgrades[selId][key] = lvl + 1;
        this.callbacks.onSaveChanged(this.save);
        this.render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-paint]').forEach((b) => {
      b.addEventListener('click', () => {
        audio.playUiTap();
        this.save.tuning[selId].paint = b.dataset.paint!;
        this.callbacks.onSaveChanged(this.save);
        this.render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-rim]').forEach((b) => {
      b.addEventListener('click', () => {
        audio.playUiTap();
        this.save.tuning[selId].rims = b.dataset.rim as RimStyle;
        this.callbacks.onSaveChanged(this.save);
        this.render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-spoiler]').forEach((b) => {
      b.addEventListener('click', () => {
        audio.playUiTap();
        this.save.tuning[selId].spoiler = b.dataset.spoiler as SpoilerStyle;
        this.callbacks.onSaveChanged(this.save);
        this.render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-buy-gadget]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.buyGadget as GadgetId;
        const g = GADGETS[id];
        if (this.save.bankCash < g.unlockCost) return;
        audio.playLoot();
        this.save.bankCash -= g.unlockCost;
        this.save.unlockedGadgets.push(id);
        this.save.selectedGadget = id;
        this.callbacks.onSaveChanged(this.save);
        this.render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-equip-gadget]').forEach((b) => {
      b.addEventListener('click', () => {
        audio.playUiTap();
        this.save.selectedGadget = b.dataset.equipGadget as GadgetId;
        this.callbacks.onSaveChanged(this.save);
        this.render();
      });
    });
  }

  private renderSocialTab(container: HTMLElement): void {
    const today = getTodayDateKey();
    const dailyCar = VEHICLES[getDailyVehicleId(today)];
    const rec = this.save.dailyRecord?.dateKey === today ? this.save.dailyRecord : null;

    container.innerHTML = `
      <main class="menu-scroll">
        <div class="cartoon-card">
          <div class="card-title">📅 Reto Diario (${today})</div>
          <div class="card-desc">
            Semilla fija mundial: todos juegan exactamente la misma ciudad, clima, contratos y coche:
            <b>${dailyCar.name}</b>.
          </div>
          <div class="chips-row">
            <span class="chip">Récord hoy: ${rec ? `$${rec.bestLoot}` : 'Sin jugar'}</span>
            <span class="chip">Estrellas: ${rec ? `${rec.bestStars}★` : '-'}</span>
            <span class="chip">Intentos: ${rec ? rec.attempts : 0}</span>
          </div>
          <button class="btn-3d gold" id="btn-social-daily">Jugar Reto Diario</button>
        </div>

        <div class="cartoon-card">
          <div class="card-title">👥 Modo Torneo (Pasar el móvil)</div>
          <div class="card-desc">
            Configura de 2 a 4 amigos. Cada uno juega una ronda en las mismas condiciones y al final
            se corona al campeón en el Podio.
          </div>
          <button class="btn-3d blue" id="btn-social-tourney">Crear Torneo (2-4 Jugadores)</button>
        </div>

        <div class="cartoon-card">
          <div class="card-title">📊 Historial de ${this.save.nickname} [${this.save.plate}]</div>
          <div class="chips-row">
            <span class="chip">Mejor Botín: $${this.save.bestLoot}</span>
            <span class="chip">Máx Búsqueda: ${this.save.bestStars}★</span>
            <span class="chip">Fugas: ${this.save.totalEscapes}</span>
            <span class="chip">Arrestos/Rotos: ${this.save.totalWrecks}</span>
          </div>
          <button class="btn-3d slate" id="btn-social-nick">Cambiar Apodo / Matrícula</button>
        </div>
      </main>
    `;

    container.querySelector('#btn-social-daily')?.addEventListener('click', () => {
      audio.playUiTap();
      this.callbacks.onStartDailyRun();
    });

    container.querySelector('#btn-social-tourney')?.addEventListener('click', () => {
      audio.playUiTap();
      this.openTournamentModal();
    });

    container.querySelector('#btn-social-nick')?.addEventListener('click', () => {
      audio.playUiTap();
      this.openNicknameModal();
    });
  }

  private openNicknameModal(): void {
    if (!this.modalRoot) return;
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="card-title">Identidad Policial</div>
          <label style="font-size:12px; font-weight:800;">Tu Apodo (aparece en Radio y Se Busca)</label>
          <input class="text-input" id="inp-nick" maxlength="14" value="${this.save.nickname}" />
          <label style="font-size:12px; font-weight:800;">Matrícula del Coche</label>
          <input class="text-input" id="inp-plate" maxlength="8" value="${this.save.plate}" />
          <div style="display:flex; gap:8px;">
            <button class="btn-3d slate" style="flex:1" id="btn-nick-cancel">Cancelar</button>
            <button class="btn-3d green" style="flex:1" id="btn-nick-save">Guardar</button>
          </div>
        </div>
      </div>
    `;

    this.modalRoot.querySelector('#btn-nick-cancel')?.addEventListener('click', () => {
      if (this.modalRoot) this.modalRoot.innerHTML = '';
    });

    this.modalRoot.querySelector('#btn-nick-save')?.addEventListener('click', () => {
      const nick = this.modalRoot?.querySelector<HTMLInputElement>('#inp-nick')?.value.trim() || 'BANDIDO';
      const plate = this.modalRoot?.querySelector<HTMLInputElement>('#inp-plate')?.value.trim() || 'DVS-01';
      this.save.nickname = nick.toUpperCase();
      this.save.plate = plate.toUpperCase();
      this.callbacks.onSaveChanged(this.save);
      if (this.modalRoot) this.modalRoot.innerHTML = '';
      this.render();
    });
  }

  private openTournamentModal(): void {
    if (!this.modalRoot) return;
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="card-title">Torneo: Pasar el móvil (2-4)</div>
          <div class="card-desc">Deja vacío el 3º o 4º si solo jugáis 2 o 3 amigos.</div>
          <input class="text-input" id="tp-1" maxlength="14" value="${this.save.nickname}" placeholder="Jugador 1" />
          <input class="text-input" id="tp-2" maxlength="14" value="AMIGO 2" placeholder="Jugador 2" />
          <input class="text-input" id="tp-3" maxlength="14" value="" placeholder="Jugador 3 (opcional)" />
          <input class="text-input" id="tp-4" maxlength="14" value="" placeholder="Jugador 4 (opcional)" />
          <div style="display:flex; gap:8px;">
            <button class="btn-3d slate" style="flex:1" id="btn-tp-cancel">Cancelar</button>
            <button class="btn-3d gold" style="flex:1" id="btn-tp-go">¡Empezar!</button>
          </div>
        </div>
      </div>
    `;

    this.modalRoot.querySelector('#btn-tp-cancel')?.addEventListener('click', () => {
      if (this.modalRoot) this.modalRoot.innerHTML = '';
    });

    this.modalRoot.querySelector('#btn-tp-go')?.addEventListener('click', () => {
      const names = ['#tp-1', '#tp-2', '#tp-3', '#tp-4']
        .map((sel) => this.modalRoot?.querySelector<HTMLInputElement>(sel)?.value.trim() ?? '')
        .filter((n) => n.length > 0)
        .map((n) => n.toUpperCase());

      if (names.length < 2) return;
      audio.playUiTap();
      if (this.modalRoot) this.modalRoot.innerHTML = '';
      this.callbacks.onStartTournament(names);
    });
  }
}
