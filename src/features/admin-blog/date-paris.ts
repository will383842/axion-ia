/**
 * Dates du formulaire d'article : toujours en heure de Paris.
 *
 * Le champ « datetime-local » n'a pas de fuseau. Avant, il était affiché en UTC
 * (`toISOString().slice(0, 16)`) puis relu dans l'heure du serveur : une heure
 * saisie à Paris était décalée de 1 h (hiver) ou 2 h (été) à l'enregistrement.
 * Ces deux fonctions fixent le fuseau aux deux bouts, affichage et lecture.
 *
 * Module pur : aucune dépendance, utilisable côté serveur et côté navigateur.
 */

const FUSEAU = "Europe/Paris";
const FORMAT_SAISIE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

const formateur = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSEAU,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function partiesParis(d: Date): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of formateur.formatToParts(d)) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return out;
}

/** Décalage de Paris par rapport à UTC, en millisecondes, à l'instant `d`. */
function decalageParisMs(d: Date): number {
  const p = partiesParis(d);
  const enUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  return enUtc - Math.floor(d.getTime() / 1000) * 1000;
}

/** Date → valeur du champ « datetime-local » (AAAA-MM-JJTHH:mm), heure de Paris. */
export function versSaisieParis(d: Date): string {
  if (Number.isNaN(d.getTime())) return "";
  const p = partiesParis(d);
  const deux = (n: number) => String(n).padStart(2, "0");
  return `${String(p.year).padStart(4, "0")}-${deux(p.month!)}-${deux(p.day!)}T${deux(p.hour!)}:${deux(p.minute!)}`;
}

/**
 * Valeur du champ « datetime-local » (heure de Paris) → instant réel.
 * Rend `null` si la saisie n'est pas une date valide (ex. 31 février).
 */
export function depuisSaisieParis(saisie: string): Date | null {
  const m = FORMAT_SAISIE.exec(saisie.trim());
  if (!m) return null;
  const [annee, mois, jour, heure, minute, seconde] = m.slice(1).map((v) => Number(v ?? 0)) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const murale = Date.UTC(annee, mois - 1, jour, heure, minute, seconde);
  const controle = new Date(murale);
  if (
    controle.getUTCFullYear() !== annee ||
    controle.getUTCMonth() !== mois - 1 ||
    controle.getUTCDate() !== jour ||
    controle.getUTCHours() !== heure ||
    controle.getUTCMinutes() !== minute
  ) {
    return null;
  }
  // Deux passes : le décalage se lit à l'instant visé, pas à l'heure « murale ».
  let instant = murale - decalageParisMs(new Date(murale));
  instant = murale - decalageParisMs(new Date(instant));
  const d = new Date(instant);
  return Number.isNaN(d.getTime()) ? null : d;
}
