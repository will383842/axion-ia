/**
 * Libellés des créneaux de rappel choisis par le client (code fermé `AAAA-MM-JJ_matin|apres_midi|peu_importe`).
 * Module pur : le jour est lu dans le code lui-même, jamais d'horloge.
 */
const CODE = /^(\d{4})-(\d{2})-(\d{2})_(matin|apres_midi)$/;
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"] as const;
const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
] as const;

export interface LibelleCreneau {
  /** « jeudi matin », « jeudi après-midi » ou « peu importe ». */
  court: string;
  /** « jeudi matin (17 décembre) » ; « peu importe » reste tel quel. */
  long: string;
}

export function libelleCreneau(code: string): LibelleCreneau | null {
  if (code === "peu_importe") return { court: "peu importe", long: "peu importe" };
  const m = CODE.exec(code);
  if (!m) return null;
  const [annee, mois, jour] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(annee, mois - 1, jour));
  if (d.getUTCFullYear() !== annee || d.getUTCMonth() !== mois - 1 || d.getUTCDate() !== jour) {
    return null;
  }
  const court = `${JOURS[d.getUTCDay()]} ${m[4] === "matin" ? "matin" : "après-midi"}`;
  return { court, long: `${court} (${jour === 1 ? "1er" : jour} ${MOIS[mois - 1]})` };
}
