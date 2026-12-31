/**
 * Jour, année et échéance des pièces comptables (facture, avoir, honoraires).
 *
 * Les conteneurs tournent en UTC : entre 0 h et 1 h (hiver) ou 2 h (été) à Paris,
 * une pièce prenait la date de la veille, et l'année précédente le 1er janvier.
 *
 * Règle : une pièce émise AVANT `BASCULE` garde la lecture UTC (date, numéro et
 * PDF déjà remis, inchangés) ; à partir de `BASCULE`, lecture à l'heure de Paris.
 * C'est l'instant d'ÉMISSION qui choisit, y compris pour son échéance.
 */

/**
 * ⚠️⚠️ À FIXER AU MOMENT DE LA FUSION ⚠️⚠️
 *
 * Un midi (heure de Paris) POSTÉRIEUR à la mise en ligne, site ET worker. Valeur
 * posée : 31/12/2026 à midi. Si la mise en ligne n'est pas finie avant, repousser
 * au midi suivant. Une fois des pièces émises après elle, ne plus jamais la changer.
 */
export const BASCULE = new Date("2026-12-31T11:00:00.000Z");

const PARIS = "Europe/Paris";

function fuseau(emission: Date): "UTC" | typeof PARIS {
  return emission.getTime() < BASCULE.getTime() ? "UTC" : PARIS;
}

const horloge = new Intl.DateTimeFormat("en-US", {
  timeZone: PARIS,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** Écart de Paris sur UTC à cet instant, en millisecondes (1 h ou 2 h). */
function ecartParis(instant: Date): number {
  const p: Record<string, number> = {};
  for (const { type, value } of horloge.formatToParts(instant)) p[type] = Number(value);
  const lu = Date.UTC(p.year!, p.month! - 1, p.day, p.hour, p.minute, p.second);
  return lu - Math.floor(instant.getTime() / 1000) * 1000;
}

/** `AAAA-MM-JJ` d'un instant, lu dans le fuseau de la pièce émise à `emission`. */
export function jourPiece(instant: Date, emission: Date = instant): string {
  const decalage = fuseau(emission) === PARIS ? ecartParis(instant) : 0;
  return new Date(instant.getTime() + decalage).toISOString().slice(0, 10);
}

/** `JJ/MM/AAAA`, tel qu'imprimé sur la pièce. */
export function dateFrPiece(instant: Date, emission: Date = instant): string {
  return jourPiece(instant, emission).split("-").reverse().join("/");
}

/** Année de la série de numéros et de l'exercice. */
export function anneePiece(emission: Date): number {
  return Number(jourPiece(emission).slice(0, 4));
}

/**
 * `emission` + `jours` jours du calendrier de la pièce, à la même heure : un
 * changement d'heure dans l'intervalle ne fait pas perdre un jour.
 */
export function ajouterJoursPiece(emission: Date, jours: number): Date {
  const brut = new Date(emission.getTime() + jours * 86_400_000);
  if (fuseau(emission) !== PARIS) return brut;
  return new Date(brut.getTime() + ecartParis(emission) - ecartParis(brut));
}

/**
 * Dernier instant du jour de PARIS où tombe `instant` : terme d'un « inclus » écrit
 * à l'heure de Paris. Avant comme après `BASCULE` : ce n'est pas une date de pièce.
 */
export function finJourParis(instant: Date): Date {
  const jour = new Date(instant.getTime() + ecartParis(instant)).toISOString().slice(0, 10);
  const utc = new Date(`${jour}T23:59:59.999Z`);
  return new Date(utc.getTime() - ecartParis(utc));
}

/** Premier instant de l'exercice `annee` : bornes des exports comptables. */
export function debutAnneePiece(annee: number): Date {
  const utc = new Date(Date.UTC(annee, 0, 1));
  return fuseau(utc) === PARIS ? new Date(utc.getTime() - ecartParis(utc)) : utc;
}
