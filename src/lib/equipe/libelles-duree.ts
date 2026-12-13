/**
 * Format unique des durées de la file de rappel, toujours en temps ouvré :
 * « 45 min », « 2 h 10 », au-delà de 10 h ouvrées « {j} j ouvrés » (une journée ouvrée = 10 h).
 */
const MINUTES_PAR_JOUR_OUVRE = 600;

export function libelleDureeOuvree(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return "0 min";
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  if (m <= MINUTES_PAR_JOUR_OUVRE) {
    return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
  }
  return `${Math.ceil(m / MINUTES_PAR_JOUR_OUVRE)} j ouvrés`;
}
