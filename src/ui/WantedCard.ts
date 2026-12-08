import type { RunResult } from '../data/types';
import { audio } from '../engine/audio';

export function buildWantedShareText(r: RunResult, plate: string): string {
  const stars = '★'.repeat(r.starsReached) + '☆'.repeat(5 - r.starsReached);
  const status = r.escaped
    ? 'ESCAPÓ CON EL BOTÍN'
    : r.bustReason === 'arrested'
    ? 'ARRESTADO POR LA POLI'
    : 'COCHE DESTROZADO';
  return [
    `🚨 SE BUSCA — ${r.playerName} (${plate})`,
    `🚗 Vehículo: ${r.vehicleName}`,
    `⭐ Nivel de Búsqueda: ${stars}`,
    `💥 Patrullas destrozadas: ${r.policeWrecked}`,
    `💰 Botín asegurado: $${r.finalLoot} (x${r.maxMultiplier} máx)`,
    `📋 Estado: ${status}`,
    `👉 Supera mi récord en Fuga Extrema: https://daniclave06.github.io/archero-neon-ios/`,
  ].join('\n');
}

export function renderWantedModal(
  container: HTMLElement,
  result: RunResult,
  plate: string,
  onDone: () => void,
  doneLabel = 'Volver al Lobby'
): void {
  const stars = '★'.repeat(result.starsReached) + '☆'.repeat(5 - result.starsReached);
  const statusText = result.escaped
    ? '¡FUGA EXITOSA! (100% botín)'
    : result.bustReason === 'arrested'
    ? 'ARRESTADO (-75% botín)'
    : 'DESTROZADO (-75% botín)';
  const statusColor = result.escaped ? '#16a34a' : '#dc2626';

  container.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-card" style="background:transparent; border:none; box-shadow:none; padding:0;">
        <div class="wanted-poster">
          <div class="wanted-header stroke">SE BUSCA</div>
          <div style="text-align:center;">
            <div style="font-size:18px; font-weight:900;">${result.playerName} · [${plate}]</div>
            <div style="font-size:12px; font-weight:800; color:#78350f;">${result.vehicleName} · ${result.durationSec}s</div>
            <div style="font-size:20px; color:#d97706; margin-top:2px;">${stars}</div>
            <div style="font-size:12px; font-weight:900; color:${statusColor}; margin-top:3px;">${statusText}</div>
          </div>

          <div class="wanted-grid">
            <div class="wanted-cell">
              <div class="wanted-val" style="color:#15803d;">+$${result.finalLoot}</div>
              <div class="wanted-lbl">Botín Asegurado</div>
            </div>
            <div class="wanted-cell">
              <div class="wanted-val">${result.policeWrecked}</div>
              <div class="wanted-lbl">Patrullas Rotas</div>
            </div>
            <div class="wanted-cell">
              <div class="wanted-val">x${result.maxMultiplier}</div>
              <div class="wanted-lbl">Combo Máximo</div>
            </div>
            <div class="wanted-cell">
              <div class="wanted-val">${result.contractsDone}</div>
              <div class="wanted-lbl">Contratos</div>
            </div>
          </div>

          <button class="btn-3d blue" id="btn-share-wanted">Compartir / Copiar Ficha</button>
          <button class="btn-3d gold" id="btn-wanted-done">${doneLabel}</button>
        </div>
      </div>
    </div>
  `;

  const shareBtn = container.querySelector<HTMLButtonElement>('#btn-share-wanted')!;
  shareBtn.addEventListener('click', async () => {
    audio.playUiTap();
    const text = buildWantedShareText(result, plate);
    try {
      if (navigator.share) {
        await navigator.share({ title: `SE BUSCA: ${result.playerName}`, text });
        shareBtn.textContent = '¡Compartido!';
        return;
      }
    } catch {
      // Fallback to clipboard
    }
    try {
      await navigator.clipboard.writeText(text);
      shareBtn.textContent = '¡Copiado para WhatsApp!';
    } catch {
      shareBtn.textContent = 'Texto listo';
    }
  });

  container.querySelector('#btn-wanted-done')?.addEventListener('click', () => {
    audio.playUiTap();
    container.innerHTML = '';
    onDone();
  });
}
