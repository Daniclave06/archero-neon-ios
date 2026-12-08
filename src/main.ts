import './styles/main.css';
import type { ActiveRunState, MetaProgress } from './data/types';
import { WORLDS } from './data/worlds';
import { GameEngine, type RunSummary } from './engine/GameEngine';
import { audio } from './engine/audio';
import { initNativeViewport } from './engine/native';
import {
  clearActiveRun,
  loadActiveRun,
  loadMetaProgress,
  saveActiveRun,
  saveMetaProgress,
} from './storage/saveSystem';
import { GameHUD } from './ui/GameHUD';
import { MainMenu } from './ui/MainMenu';

class AppController {
  private root: HTMLElement;
  private meta!: MetaProgress;
  private activeRun: ActiveRunState | null = null;
  private menu: MainMenu | null = null;
  private hud: GameHUD | null = null;
  private engine: GameEngine | null = null;
  private paused = false;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  public async init(): Promise<void> {
    await initNativeViewport();
    this.meta = await loadMetaProgress();
    this.activeRun = await loadActiveRun();
    audio.setMuted(this.meta.muted);

    this.showMainMenu();
  }

  private showMainMenu(): void {
    this.teardownGame();
    this.menu = new MainMenu(this.root, this.meta, this.activeRun, {
      onStartRun: () => this.startGameplay(false),
      onResumeRun: () => this.startGameplay(true),
      onDiscardRun: () => {
        this.activeRun = null;
        void clearActiveRun();
      },
      onMetaChanged: (updated) => {
        this.meta = updated;
        void saveMetaProgress(this.meta);
      },
    });
  }

  private startGameplay(resume: boolean): void {
    this.menu?.destroy();
    this.menu = null;
    this.paused = false;

    this.hud = new GameHUD(this.root, this.meta.muted, {
      onTogglePause: () => {
        if (!this.engine || !this.hud) return;
        this.paused = !this.paused;
        this.engine.setPaused(this.paused);
        if (this.paused) {
          this.hud.showPauseModal();
        } else {
          this.hud.clearModal();
        }
      },
      onToggleMute: () => {
        this.meta.muted = !this.meta.muted;
        audio.setMuted(this.meta.muted);
        void saveMetaProgress(this.meta);
        return this.meta.muted;
      },
      onPickSkill: (skillId) => {
        this.paused = false;
        this.engine?.applyRogueliteSkill(skillId);
      },
      onSaveAndExit: () => {
        this.engine?.saveStateNow();
        this.showMainMenu();
      },
      onAbandonRun: () => {
        this.activeRun = null;
        void clearActiveRun();
        this.showMainMenu();
      },
      onSummaryClose: () => {
        this.showMainMenu();
      },
    });

    this.engine = new GameEngine(this.hud.canvas, {
      onHudUpdate: (snapshot) => {
        this.hud?.updateHud(snapshot);
      },
      onLevelUp: (choices) => {
        this.paused = true;
        this.hud?.showLevelUpModal(choices);
      },
      onAutoSave: (state) => {
        this.activeRun = state;
        void saveActiveRun(state);
        // Update best room record live as the player progresses
        const prevBest = this.meta.bestRoomByWorld[state.worldId] ?? 0;
        if (state.roomIndex > prevBest) {
          this.meta.bestRoomByWorld[state.worldId] = state.roomIndex;
          void saveMetaProgress(this.meta);
        }
      },
      onRunEnd: (summary) => this.handleRunEnd(summary),
    });

    if (resume && this.activeRun) {
      this.engine.resumeRun(this.meta, this.activeRun);
    } else {
      this.activeRun = null;
      void clearActiveRun();
      this.engine.startNewRun(this.meta);
    }
  }

  private handleRunEnd(summary: RunSummary): void {
    this.activeRun = null;
    void clearActiveRun();

    this.meta.coins += summary.coinsEarned;
    const prevBest = this.meta.bestRoomByWorld[summary.worldId] ?? 0;
    if (summary.roomReached > prevBest) {
      this.meta.bestRoomByWorld[summary.worldId] = summary.roomReached;
    }

    if (summary.victory) {
      if (!this.meta.clearedWorlds.includes(summary.worldId)) {
        this.meta.clearedWorlds.push(summary.worldId);
      }
      const nextWorldId = summary.worldId + 1;
      if (nextWorldId <= WORLDS.length && !this.meta.unlockedWorlds.includes(nextWorldId)) {
        this.meta.unlockedWorlds.push(nextWorldId);
      }
    }

    void saveMetaProgress(this.meta);
    this.hud?.showRunEndModal(summary);
  }

  private teardownGame(): void {
    if (this.engine) {
      this.engine.destroy();
      this.engine = null;
    }
    this.hud = null;
  }
}

const appRoot = document.getElementById('app');
if (appRoot) {
  const controller = new AppController(appRoot);
  void controller.init();
}
