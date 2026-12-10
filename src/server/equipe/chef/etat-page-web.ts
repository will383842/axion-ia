/**
 * « Ma page web » : l'état de la page d'un dossier d'apporteur, en cinq valeurs. NOM ET CHEMIN STABLES : le design
 * V10 importe `lireEtatPageWeb` et `EtatPageWeb`.
 *
 * Lecture seule, sans `server-only` (lue par l'application et par le worker). Aucun texte de la page, aucun nom.
 *
 *  - `a_remplir`        : pas de fiche, ou fiche encore à l'état de brouillon / d'aperçu ;
 *  - `agents_preparent` : l'équipe d'agents IA prépare la page (fiche `en_preparation`) ;
 *  - `validation_axion` : la page est prête, Axion-IA.com la voit et la valide (fiche `a_valider`) ;
 *  - `en_ligne`         : publiée par le clic « Valider et publier » ;
 *  - `retiree`          : retirée.
 */
import { prisma } from "@/lib/prisma";

export type EtatPageWeb =
  "a_remplir" | "agents_preparent" | "validation_axion" | "en_ligne" | "retiree";

/** Statut de fiche en cours de préparation par les agents (chaîne libre en base : aucune migration). */
export const STATUT_EN_PREPARATION = "en_preparation";

/** Pur : l'état d'une fiche d'après son statut. `null` : pas de fiche. */
export function etatPageWebDe(
  fiche: { status: string; withdrawnAt?: Date | null } | null,
): EtatPageWeb {
  if (!fiche) return "a_remplir";
  if (fiche.status === "retire" || (fiche.withdrawnAt && fiche.status !== "publie")) {
    return "retiree";
  }
  if (fiche.status === "publie") return "en_ligne";
  if (fiche.status === "a_valider") return "validation_axion";
  if (fiche.status === STATUT_EN_PREPARATION) return "agents_preparent";
  return "a_remplir";
}

/** Priorité quand un dossier a plusieurs fiches : la plus avancée gagne. */
const RANG: Record<EtatPageWeb, number> = {
  en_ligne: 4,
  validation_axion: 3,
  agents_preparent: 2,
  retiree: 1,
  a_remplir: 0,
};

export async function lireEtatPageWeb(
  dossierId: string,
  db: Pick<typeof prisma, "teamMember"> = prisma,
): Promise<EtatPageWeb> {
  const fiches = await db.teamMember.findMany({
    where: { apporteurReseauId: dossierId, erasureRequestedAt: null },
    select: { status: true, withdrawnAt: true },
    take: 10,
  });
  let meilleur: EtatPageWeb = "a_remplir";
  for (const f of fiches) {
    const e = etatPageWebDe(f);
    if (RANG[e] > RANG[meilleur]) meilleur = e;
  }
  return meilleur;
}
