/**
 * Ramène des identifiants de fiches clients à la fiche qui SURVIT aux fusions.
 *
 * Une fusion ne déplace ni les sessions ni les inscriptions : elles gardent l'identifiant de la
 * fiche absorbée. Comparer deux `clientId` bruts prend alors deux fiches d'une même entreprise pour
 * deux entreprises. Les fusions défaites ne comptent pas.
 *
 * ⚠️ Pourquoi pas `ficheVivante` (questionnaire) ni `ficheApresFusions` (e-mails à la main) : la
 * première s'arrête en silence sur une chaîne incohérente, la seconde n'est pas exportée ; et toutes
 * deux lisent fiche par fiche, hors transaction. Ici, une chaîne incohérente est un REFUS motivé :
 * une pièce ne doit ni taire ni ajouter un salarié faute d'avoir su à quelle entreprise il est.
 */

import { prisma } from "@/lib/prisma";
import type { PrismaClient } from "../../../../prisma/generated/client";
import type { RefusInscriptions } from "@/server/qualiopi/inscriptions/inscriptions-du-client";

type BaseFusions = Pick<PrismaClient, "clientFusion">;

/** Longueur maximale d'une chaîne de fusions : au-delà, on ne désigne personne. */
const CHAINE_MAX = 20;

export type FichesSurvivantes =
  { readonly ok: true; readonly de: (clientId: string) => string } | RefusInscriptions;

const CHAINE_INCOHERENTE: RefusInscriptions = {
  ok: false,
  motif:
    "Les fusions des fiches clients de cette session se contredisent : impossible de savoir quelle " +
    "entreprise reste. Vérifiez les fusions sur les fiches clients (annulez celle qui est en " +
    "trop), puis relancez.",
  motifJournal: "chaîne de fusions de fiches clients incohérente",
};

export async function chargerFichesSurvivantes(
  ids: ReadonlyArray<string | null>,
  db: BaseFusions = prisma,
): Promise<FichesSurvivantes> {
  const demandes = [...new Set(ids.filter((id): id is string => id !== null))];
  const versAbsorbante = new Map<string, string>();
  const lues = new Set(demandes);
  let front = demandes;
  for (let tour = 0; front.length > 0; tour += 1) {
    if (tour >= CHAINE_MAX) return CHAINE_INCOHERENTE;
    const fusions = await db.clientFusion.findMany({
      where: { absorbeId: { in: front }, defaiteLe: null },
      select: { absorbeId: true, absorbantId: true },
    });
    front = [];
    for (const { absorbeId, absorbantId } of fusions) {
      // Deux fusions vivantes d'une même fiche vers deux fiches : laquelle croire ?
      const deja = versAbsorbante.get(absorbeId);
      if (deja !== undefined && deja !== absorbantId) return CHAINE_INCOHERENTE;
      versAbsorbante.set(absorbeId, absorbantId);
      if (!lues.has(absorbantId)) {
        lues.add(absorbantId);
        front.push(absorbantId);
      }
    }
  }

  const survivantes = new Map<string, string>();
  for (const id of demandes) {
    const vues = new Set<string>();
    let courante = id;
    while (versAbsorbante.has(courante)) {
      if (vues.has(courante)) return CHAINE_INCOHERENTE;
      vues.add(courante);
      courante = versAbsorbante.get(courante)!;
    }
    survivantes.set(id, courante);
  }
  return { ok: true, de: (id) => survivantes.get(id) ?? id };
}

/**
 * La session et ses inscriptions, identifiants ramenés aux fiches survivantes. À n'utiliser que
 * pour COMPARER : ce qui s'écrit en base garde l'identifiant d'origine. Intra : rendue telle
 * quelle, sans aucune lecture.
 */
export async function avecFichesSurvivantes<
  S extends {
    readonly interEntreprises: boolean;
    readonly clientId: string | null;
    readonly enrollments: ReadonlyArray<{ readonly clientId: string | null }>;
  },
>(
  session: S,
  db: BaseFusions = prisma,
): Promise<{ readonly ok: true; readonly session: S } | RefusInscriptions> {
  if (!session.interEntreprises) return { ok: true, session };
  const fiches = await chargerFichesSurvivantes(
    [session.clientId, ...session.enrollments.map((e) => e.clientId)],
    db,
  );
  if (!fiches.ok) return fiches;
  const de = (id: string | null): string | null => (id === null ? null : fiches.de(id));
  return {
    ok: true,
    session: {
      ...session,
      clientId: de(session.clientId),
      enrollments: session.enrollments.map((e) => ({ ...e, clientId: de(e.clientId) })),
    },
  };
}
