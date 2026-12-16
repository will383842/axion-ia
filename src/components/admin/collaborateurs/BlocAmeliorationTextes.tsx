// Bloc « Amélioration automatique des textes » (RED-2). Composant serveur : l'état de
// l'interrupteur est en lecture seule (aucun bouton d'allumage) ; seuls les plafonds se règlent.

import { enregistrerPlafondsAction } from "@/server/actions/equipe/plafonds";
import { CLES_EQUIPE } from "@/server/equipe/interrupteurs";
import { coutDuMois, lirePlafonds } from "@/server/equipe/textes/plafonds";
import { EtatInterrupteursEquipe } from "./EtatInterrupteursEquipe";

const FORMAT = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export const formaterDollars = (x: number): string => FORMAT.format(x) + " $";

export async function BlocAmeliorationTextes({
  retour,
  superAdmin,
  maintenant = new Date(),
}: {
  retour: string;
  superAdmin: boolean;
  maintenant?: Date;
}) {
  let donnees: { total: number; pageMoisUsd: number; moisUsd: number } | null = null;
  try {
    const [plafonds, total] = await Promise.all([lirePlafonds(), coutDuMois(null, maintenant)]);
    donnees = { total, ...plafonds };
  } catch {
    donnees = null; // table absente : dit plus bas.
  }

  return (
    <section aria-label="Amélioration automatique des textes" className="mb-8 space-y-2">
      <h2 className="text-lg font-semibold">Amélioration automatique des textes</h2>
      <EtatInterrupteursEquipe cles={[CLES_EQUIPE.redactionAuto]} />
      {donnees === null ? (
        <p>Indisponible (migration en attente).</p>
      ) : (
        <>
          <p>
            {`Dépensé ce mois-ci, toutes pages : ${formaterDollars(donnees.total)} sur ${formaterDollars(donnees.moisUsd)}`}
          </p>
          <p>{`Plafond par page et par mois : ${formaterDollars(donnees.pageMoisUsd)}`}</p>
          {superAdmin ? (
            <form action={enregistrerPlafondsAction} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="retour" value={retour} />
              <label>
                Par page et par mois ($)
                <input
                  type="number"
                  name="pageMoisUsd"
                  step="0.1"
                  min="0.1"
                  max="10"
                  defaultValue={donnees.pageMoisUsd}
                />
              </label>
              <label>
                Toutes pages, par mois ($)
                <input
                  type="number"
                  name="moisUsd"
                  step="0.1"
                  min="0.1"
                  max="1000"
                  defaultValue={donnees.moisUsd}
                />
              </label>
              <button type="submit">Enregistrer les plafonds</button>
            </form>
          ) : null}
        </>
      )}
    </section>
  );
}

/** Mots de l'état d'une tâche d'amélioration (mêmes mots que l'écran de la fiche). */
export function libelleEtatAmelioration(etat: string | null): string {
  switch (etat) {
    case "en_attente":
    case "en_cours":
      return "Mise en forme en cours…";
    case "terminee":
      return "Textes améliorés";
    case "terminee_partielle":
      return "Textes améliorés en partie";
    case "repli":
      return "Amélioration à refaire";
    case "eteinte":
      return "Amélioration éteinte";
    default:
      return "Aucune amélioration";
  }
}

/** Dernier état et coût du mois, par fiche : deux requêtes groupées, jamais une par ligne. */
export async function lireAmeliorationsDesFiches(
  ids: string[],
  maintenant: Date = new Date(),
): Promise<Record<string, { etat: string | null; coutMois: number }>> {
  const sortie: Record<string, { etat: string | null; coutMois: number }> = {};
  for (const id of ids) sortie[id] = { etat: null, coutMois: 0 };
  if (ids.length === 0) return sortie;
  try {
    const { prisma } = await import("@/lib/prisma");
    const { debutDuMoisParis } = await import("@/server/equipe/textes/plafonds");
    const lignes = await prisma.teamPageAmelioration.findMany({
      where: { memberId: { in: ids } },
      orderBy: { creeLe: "desc" },
      select: { memberId: true, nature: true, etat: true, coutUsd: true, creeLe: true },
    });
    const debut = debutDuMoisParis(maintenant);
    for (const l of lignes) {
      const s = sortie[l.memberId]!;
      // L'analyse locale (lot 8) n'est pas l'état de la rédaction : son coût compte, son état non.
      if (s.etat === null && l.nature !== "analyse_locale") s.etat = l.etat;
      if (l.creeLe >= debut) s.coutMois += Number(l.coutUsd);
    }
  } catch {
    // Table absente (migration en attente) : aucune ligne.
  }
  return sortie;
}
