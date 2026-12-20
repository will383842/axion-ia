/**
 * Rapporteur Vitest : durée TOTALE par fichier de test (préparation + chargement de l'environnement +
 * collecte + mise en place + exécution), écrite dans le fichier désigné par `SORTIE_DUREES`, au format lu
 * par `scripts/ci/couverture-morceaux.mjs repartir`. Le rapporteur `json` intégré ne rend que la durée des
 * assertions : mesuré, c'est ~1/3 du temps réel d'un fichier (le reste est import/transformation/jsdom).
 */
import { writeFileSync } from "node:fs";

export default class RapporteurDurees {
  onFinished(files = []) {
    const sortie = process.env.SORTIE_DUREES;
    if (!sortie) throw new Error("SORTIE_DUREES manquant");
    const ms = (x) => (Number.isFinite(x) ? x : 0);
    const durees = files.map((f) => ({
      name: f.filepath,
      secondes:
        (ms(f.result?.duration) +
          ms(f.collectDuration) +
          ms(f.setupDuration) +
          ms(f.prepareDuration) +
          ms(f.environmentLoad)) /
        1000,
    }));
    writeFileSync(sortie, JSON.stringify(durees));
  }
}
