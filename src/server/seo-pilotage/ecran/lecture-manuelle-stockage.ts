/**
 * Lecture mensuelle (lot 20) : stockage de la fiche et conversion du formulaire. SANS migration :
 * une clé Redis durable (aucune expiration), comme les autres instantanés du pilotage.
 * Une erreur Redis REMONTE à l'appelant (jamais transformée en « fiche absente »).
 */
import {
  CLE_FICHE_MENSUELLE,
  clesActives,
  jourDeParis,
  QUESTIONS_COPILOT,
  validerDepotFiche,
  type FicheMensuelle,
  type ResultatDepot,
} from "./lecture-manuelle";

export { CLE_FICHE_MENSUELLE };

export interface RedisFiche {
  get(cle: string): Promise<string | null>;
  set(cle: string, valeur: string): Promise<unknown>;
}

const champ = (f: FormData, nom: string): string => {
  const v = f.get(nom);
  return typeof v === "string" ? v : "";
};

/** Formulaire natif → objet brut, que `validerDepotFiche` valide ensuite en entier. */
export function brutDepuisFormulaire(f: FormData): unknown {
  const lignes: Record<string, { statut: string; note: string }> = {};
  for (const cle of clesActives()) {
    lignes[cle] = { statut: champ(f, `statut_${cle}`), note: champ(f, `note_${cle}`) };
  }
  return {
    lueLe: champ(f, "lueLe"),
    lignes,
    copilot: QUESTIONS_COPILOT.map((question, i) => ({
      question,
      reponse: champ(f, `copilot_${i}`),
    })),
  };
}

/** Valide puis écrit. Rien n'est écrit si la validation échoue. */
export async function deposerFiche(
  redis: RedisFiche,
  brut: unknown,
  maintenant: Date = new Date(),
): Promise<ResultatDepot> {
  const r = validerDepotFiche(brut);
  if (r.ok && r.fiche.lueLe > jourDeParis(maintenant)) {
    return { ok: false, erreurs: ["Date de lecture dans le futur (heure de Paris)."] };
  }
  if (r.ok) await redis.set(CLE_FICHE_MENSUELLE, JSON.stringify(r.fiche));
  return r;
}

/** `null` = aucune fiche valable (donc « non lu »). Lève si Redis est illisible. */
export async function lireFiche(redis: Pick<RedisFiche, "get">): Promise<FicheMensuelle | null> {
  const brut = await redis.get(CLE_FICHE_MENSUELLE);
  if (brut === null) return null;
  let json: unknown;
  try {
    json = JSON.parse(brut);
  } catch {
    return null;
  }
  const r = validerDepotFiche(json, { relecture: true });
  return r.ok ? r.fiche : null;
}
