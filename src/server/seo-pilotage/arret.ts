/**
 * Arrêt propre des tâches longues du pilotage SEO (défaut 537).
 *
 * Une mise en ligne ou une pose de réglages arrête le worker, puis tue le processus. Une tâche tuée
 * est rejouée depuis son dernier état écrit et échoue au 4e démarrage. Deux façons de s'arrêter à temps :
 * - la tâche garde son avance (curseur, lignes écrites) : elle lit `arretDemande` et s'arrête seule ;
 * - elle n'écrit qu'à la fin : ses pauses viennent de `pauseQuiSarrete`, qui lève `ArretTache`.
 * Dans les deux cas le worker pose la suite pour son successeur (`seo-pilotage-worker.ts`).
 */
export class ArretTache extends Error {
  constructor() {
    super("arrêt du worker demandé");
    this.name = "ArretTache";
  }
}

/** Les `catch` « une panne ici ne fait pas échouer le reste » doivent laisser passer l'arrêt. */
export function relancerSiArret(e: unknown): void {
  if (e instanceof ArretTache) throw e;
}

/** Une attente longue (recontrôle à 2 min) est coupée en tranches : l'arrêt est vu en une seconde. */
export const TRANCHE_MS = 1_000;

export function pauseQuiSarrete(
  arretDemande: (() => boolean) | undefined,
): (ms: number) => Promise<void> {
  const verifier = (): void => {
    if (arretDemande?.()) throw new ArretTache();
  };
  return async (ms) => {
    verifier();
    for (let reste = ms; reste > 0; reste -= TRANCHE_MS) {
      await new Promise<void>((r) => setTimeout(r, Math.min(reste, TRANCHE_MS)));
      verifier();
    }
  };
}
