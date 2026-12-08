import './styles/main.css';
import type { RunResult, SaveData, TournamentConfig } from './data/types';
import { ChaseEngine } from './engine/ChaseEngine';
import { audio } from './engine/audio';
import { initNativeViewport } from './engine/native';
import { getDailyVehicleId, getTodayDateKey } from './engine/prng';
import { loadSaveData, persistSaveData } from './storage/saveSystem';
import { ChaseHUD } from './ui/ChaseHUD';
import { MainMenu } from './ui/MainMenu';

class GameController {
  private save!: SaveData;
  private menu: MainMenu | null = null;
  private hud: ChaseHUD | null = null;
  private engine: ChaseEngine | null = null;
  private paused = false;
  private tournament: TournamentConfig | null = null;

  constructor(private root: HTMLElement) {}

  public async init(): Promise<void> {
    await initNativeViewport();
    this.save = await loadSaveData();
    audio.setMuted(this.save.muted);
    this.showLobby();
  }

  private showLobby(podiumResults?: TournamentConfig['results']): void {
    this.teardownRun();
    this.menu = new MainMenu(this.root, this.save, {
      onStartFreeRun: () => this.launchFreeRun(),
      onStartDailyRun: () => this.launchDailyRun(),
      onStartTournament: (players) => this.launchTournament(players),
      onSaveChanged: (updated) => {
        this.save = updated;
        void persistSaveData(this.save);
      },
    });
    if (podiumResults && podiumResults.length > 0) {
      this.menu.showTournamentPodium(podiumResults);
    }
  }

  private launchFreeRun(): void {
    this.tournament = null;
    this.startRun({
      mode: 'free',
      playerName: this.save.nickname,
      vehicleId: this.save.selectedVehicle,
      gadgetId: this.save.selectedGadget,
      upgrades: this.save.upgrades[this.save.selectedVehicle],
      tuning: this.save.tuning[this.save.selectedVehicle],
      seed: `free-${Date.now()}-${Math.random()}`,
    });
  }

  private launchDailyRun(): void {
    this.tournament = null;
    const today = getTodayDateKey();
    const dailyCarId = getDailyVehicleId(today);
    this.startRun({
      mode: 'daily',
      playerName: this.save.nickname,
      vehicleId: dailyCarId,
      gadgetId: this.save.selectedGadget,
      upgrades: { speed: 1, armor: 1, drift: 1, nitro: 1 },
      tuning: this.save.tuning[dailyCarId],
      seed: `daily-${today}`,
    });
  }

  private launchTournament(players: string[]): void {
    this.tournament = {
      players,
      currentIndex: 0,
      seed: `tourney-${Date.now()}`,
      vehicleId: this.save.selectedVehicle,
      gadgetId: this.save.selectedGadget,
      results: [],
    };
    this.showTournamentHandoff();
  }

  private showTournamentHandoff(): void {
    if (!this.tournament) return;
    this.menu?.destroy();
    this.menu = null;
    this.teardownRun();

    const currentName = this.tournament.players[this.tournament.currentIndex];
    const roundNum = this.tournament.currentIndex + 1;
    const total = this.tournament.players.length;

    this.root.innerHTML = `
      <div class="app-shell">
        <div class="modal-backdrop" style="background:transparent;">
          <div class="modal-card">
            <div class="stroke" style="font-size:20px; font-weight:900; text-align:center; color:#facc15;">
              TORNEO · RONDA ${roundNum}/${total}
            </div>
            <div style="text-align:center; font-size:15px; font-weight:800;">
              Pasa el móvil a:<br/>
              <span style="font-size:24px; font-weight:900; color:#1d4ed8;">${currentName}</span>
            </div>
            <button class="btn-3d gold btn-play-huge" id="btn-handoff-go">¡EMPEZAR TURNO!</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-handoff-go')?.addEventListener('click', () => {
      audio.unlock();
      audio.playUiTap();
      if (!this.tournament) return;
      const t = this.tournament;
      this.startRun({
        mode: 'tournament',
        playerName: currentName,
        vehicleId: t.vehicleId,
        gadgetId: t.gadgetId,
        upgrades: this.save.upgrades[t.vehicleId],
        tuning: this.save.tuning[t.vehicleId],
        seed: t.seed,
      });
    });
  }

  private startRun(config: Parameters<ChaseEngine['start']>[0]): void {
    this.menu?.destroy();
    this.menu = null;
    this.paused = false;

    this.hud = new ChaseHUD(this.root, this.save.muted, {
      onTriggerGadget: () => this.engine?.activateGadget(),
      onTogglePause: () => {
        if (!this.engine || !this.hud) return;
        this.paused = !this.paused;
        this.engine.setPaused(this.paused);
        if (this.paused) this.hud.showPauseModal();
        else this.hud.clearModal();
      },
      onToggleMute: () => {
        this.save.muted = !this.save.muted;
        audio.setMuted(this.save.muted);
        void persistSaveData(this.save);
        return this.save.muted;
      },
      onExitToLobby: () => {
        this.tournament = null;
        this.showLobby();
      },
    });

    this.engine = new ChaseEngine(this.hud.canvas, {
      onHudUpdate: (snapshot) => this.hud?.update(snapshot),
      onRunEnd: (result) => this.handleRunEnd(result),
    });
    this.engine.start(config);
  }

  private handleRunEnd(result: RunResult): void {
    if (result.mode === 'tournament' && this.tournament) {
      this.tournament.results.push({
        playerName: result.playerName,
        lootBanked: result.finalLoot,
        escaped: result.escaped,
        starsReached: result.starsReached,
        policeWrecked: result.policeWrecked,
      });

      const hasNext = this.tournament.currentIndex + 1 < this.tournament.players.length;
      const doneLabel = hasNext ? 'Siguiente Jugador' : 'Ver Podio del Torneo';

      this.hud?.showWantedCard(
        result,
        this.save.plate,
        () => {
          if (!this.tournament) return;
          if (hasNext) {
            this.tournament.currentIndex++;
            this.showTournamentHandoff();
          } else {
            const results = [...this.tournament.results];
            this.tournament = null;
            this.showLobby(results);
          }
        },
        doneLabel
      );
      return;
    }

    // Free & Daily mode save progression
    this.save.bankCash += result.finalLoot;
    if (result.finalLoot > this.save.bestLoot) this.save.bestLoot = result.finalLoot;
    if (result.starsReached > this.save.bestStars) this.save.bestStars = result.starsReached;
    if (result.escaped) this.save.totalEscapes++;
    else this.save.totalWrecks++;

    if (result.mode === 'daily') {
      const today = getTodayDateKey();
      const prev = this.save.dailyRecord?.dateKey === today ? this.save.dailyRecord : null;
      this.save.dailyRecord = {
        dateKey: today,
        bestLoot: Math.max(prev?.bestLoot ?? 0, result.finalLoot),
        bestStars: Math.max(prev?.bestStars ?? 0, result.starsReached),
        escaped: Boolean(prev?.escaped || result.escaped),
        attempts: (prev?.attempts ?? 0) + 1,
      };
    }

    void persistSaveData(this.save);
    this.hud?.showWantedCard(result, this.save.plate, () => this.showLobby());
  }

  private teardownRun(): void {
    if (this.engine) {
      this.engine.destroy();
      this.engine = null;
    }
    this.hud = null;
  }
}

const app = document.getElementById('app');
if (app) {
  const controller = new GameController(app);
  void controller.init();
}
