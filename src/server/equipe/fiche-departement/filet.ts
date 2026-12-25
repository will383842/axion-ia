// Fiche locale par département (LOCAL-2, 2.5) : filet du passage quotidien.
// Départements distincts lus en base (membres publiés et pages génériques visibles) : aucun code en dur.
// On retire ceux dont la fiche est publiée, archivée, épuisée ou en attente de son prochain essai, puis on en
// demande 5 au plus par passage. Interrupteur éteint = 0.

import { STATUTS_PARCOURS_PROVISOIRE } from "@/features/apporteurs-reseau/page-provisoire-regles";
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { demanderFicheDepartement } from "./demander";
import { codeValide } from "./schema";
import { lireEtatFiche, type EtatFiche } from "./stockage";
import { raisonDeNePasChercher } from "./traiter-regles";

export const DEPARTEMENTS_PAR_PASSAGE = 5;

export interface DependancesFilet {
  actif?: () => Promise<boolean>;
  codesConcernes?: () => Promise<string[]>;
  lireEtat?: (code: string) => Promise<EtatFiche | null>;
  demander?: (code: string) => Promise<{ ok: boolean }>;
  maintenant?: () => Date;
}

export async function codesConcernesParDefaut(): Promise<string[]> {
  const lignes = await prisma.teamMember.findMany({
    where: {
      category: "apporteur",
      departmentCode: { not: null },
      OR: [
        { status: "published" },
        { provisoireEnLigneAt: { not: null }, status: { in: [...STATUTS_PARCOURS_PROVISOIRE] } },
      ],
    },
    select: { departmentCode: true },
    distinct: ["departmentCode"],
    take: 500,
  });
  return lignes
    .map((l) => l.departmentCode as string)
    .filter((c) => codeValide(c))
    .sort();
}

/** Rend le nombre de départements demandés. Ne lève pas pour une panne de lecture : 0. */
export async function demanderFichesManquantes(deps: DependancesFilet = {}): Promise<number> {
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  try {
    const actif = deps.actif ?? (() => interrupteurEquipeActif(CLES_EQUIPE.fichesDepartement));
    if (!(await actif())) return 0;
    const codes = await (deps.codesConcernes ?? codesConcernesParDefaut)();
    const lireEtat = deps.lireEtat ?? lireEtatFiche;
    const demander = deps.demander ?? ((c: string) => demanderFicheDepartement(c));
    let demandes = 0;
    for (const code of codes) {
      if (demandes >= DEPARTEMENTS_PAR_PASSAGE) break;
      if (raisonDeNePasChercher(await lireEtat(code), maintenant)) continue;
      if ((await demander(code)).ok) demandes += 1;
    }
    return demandes;
  } catch {
    return 0;
  }
}
