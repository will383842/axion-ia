/**
 * Lecture du bloc « Appel » de la fiche d'une demande : le journal des appels (sans le texte noté, qui reste chiffré)
 * et les faits qui disent quels gestes sont possibles. Lecture seule. Une panne de lecture lève : la page dit
 * « n'a pas pu être lu », jamais un journal partiel.
 */
import { REGIME_APPEL_V4 } from "@/features/apporteurs-reseau/option-appel";
import { prisma } from "@/lib/prisma";

export interface LigneJournal {
  id: string;
  auteur: string;
  nature: string;
  moyen: string;
  suite: string | null;
  /** Date « Rappeler le » et raison de « Rien » : reprises par le formulaire de correction. */
  suiteAt: Date | null;
  motifSansSuite: string | null;
  faitAt: Date;
  controle: string;
  controleAt: Date | null;
  /** Remplacée par une correction : on ne l'examine plus. */
  remplacee: boolean;
}

export interface BlocAppel {
  demandeId: string;
  lignes: LigneJournal[];
  /** Dernière ligne du journal (la même règle que les écritures) ; vide = aucune. */
  derniereLigneId: string;
  peutReprendre: boolean;
  peutAjouterSiret: boolean;
  peutExclure: boolean;
  /** Ligne dont l'examen est ouvert, avec sa date d'ouverture. */
  examenOuvert: { ligneId: string; ouvertAt: Date } | null;
}

export async function lireBlocAppel(
  demandeId: string,
  db: typeof prisma = prisma,
): Promise<BlocAppel | null> {
  const d = await db.teamMemberDemande.findUnique({
    where: { id: demandeId },
    select: {
      regime: true,
      siret: true,
      presentationId: true,
      appelEtat: true,
      appelContactId: true,
      repriseAt: true,
      rappelPersonneAt: true,
      campagneExclueAt: true,
      campagneExclueMotif: true,
    },
  });
  if (!d) return null;
  const brutes = await db.teamMemberDemandeAppel.findMany({
    where: { demandeId },
    orderBy: [{ declareAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      auteur: true,
      nature: true,
      moyen: true,
      suite: true,
      suiteAt: true,
      motifSansSuite: true,
      faitAt: true,
      controle: true,
      controleAt: true,
      remplaceId: true,
    },
    take: 200,
  });
  const remplacees = new Set(brutes.map((l) => l.remplaceId).filter((x): x is string => !!x));
  const lignes = brutes.map<LigneJournal>((l) => ({
    id: l.id,
    auteur: l.auteur,
    nature: l.nature,
    moyen: l.moyen,
    suite: l.suite,
    suiteAt: l.suiteAt,
    motifSansSuite: l.motifSansSuite,
    faitAt: l.faitAt,
    controle: l.controle,
    controleAt: l.controleAt,
    remplacee: remplacees.has(l.id),
  }));
  const enExamen = lignes.find((l) => l.controle === "doute" && l.controleAt !== null);
  const efface = d.campagneExclueMotif === "effacement";
  return {
    demandeId,
    lignes,
    derniereLigneId: lignes.at(-1)?.id ?? "",
    peutReprendre:
      !efface &&
      d.regime === REGIME_APPEL_V4 &&
      d.repriseAt === null &&
      d.appelContactId === null &&
      d.rappelPersonneAt === null,
    peutAjouterSiret:
      !efface &&
      d.siret === null &&
      d.presentationId === null &&
      (d.appelEtat === null || !["option", "essai"].includes(d.appelEtat)),
    peutExclure: !efface && d.campagneExclueAt === null,
    examenOuvert: enExamen?.controleAt
      ? { ligneId: enExamen.id, ouvertAt: enExamen.controleAt }
      : null,
  };
}
