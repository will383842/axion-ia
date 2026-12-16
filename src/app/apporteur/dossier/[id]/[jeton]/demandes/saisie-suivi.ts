// relecture de la PR 3825, parcours 5 : un refus du formulaire de suivi recharge la page (formulaire natif, sans JavaScript).
// Sans ce cookie court, la note tapée au pouce était perdue. Il ne vit que 2 minutes, n'est lisible que par le
// serveur (httpOnly) et seulement sous le chemin de la rubrique ; il ne porte que ce que la personne vient de taper.

/** Nom du cookie qui rend la saisie après un refus. */
export const COOKIE_SAISIE_SUIVI = "axion_suivi_saisie";
/** Durée de vie (secondes) : le temps d'un rechargement. */
export const DUREE_SAISIE_SUIVI_S = 120;
/** Marge au-delà de 280 : une note refusée « trop longue » est rendue telle quelle (dans la limite du cookie). */
const NOTE_MAX_GARDEE = 320;

export interface SaisieSuiviGardee {
  demandeId: string;
  geste: string | null;
  choix: string | null;
  note: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE = /^[a-z][a-z_]{0,39}$/;

export function encoderSaisieSuivi(s: SaisieSuiviGardee): string {
  return JSON.stringify({
    d: s.demandeId,
    g: s.geste,
    c: s.choix,
    n: s.note === null ? null : [...s.note].slice(0, NOTE_MAX_GARDEE).join(""),
  });
}

/** Relit le cookie pour UNE demande ; tout ce qui n'a pas la forme attendue est ignoré. */
export function lireSaisieSuivi(
  brut: string | null | undefined,
  demandeId: string,
): SaisieSuiviGardee | null {
  if (!brut) return null;
  try {
    const v = JSON.parse(brut) as Record<string, unknown>;
    if (typeof v.d !== "string" || !UUID.test(v.d) || v.d !== demandeId) return null;
    const code = (x: unknown): string | null => (typeof x === "string" && CODE.test(x) ? x : null);
    return {
      demandeId: v.d,
      geste: code(v.g),
      choix: code(v.c),
      note: typeof v.n === "string" ? [...v.n].slice(0, NOTE_MAX_GARDEE).join("") : null,
    };
  } catch {
    return null;
  }
}
