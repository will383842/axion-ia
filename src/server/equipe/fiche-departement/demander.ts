// Fiche locale par département (LOCAL-2, 2.3) : demander la recherche d'une fiche.
// Une tâche sur la file `equipe-textes`, identifiant `fiche-departement-<code>` (sans deux-points). Ne lève jamais :
// l'appelant (la contresignature, le filet quotidien) ne doit jamais en dépendre. Aucune donnée de personne.

import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { equipeTextesQueue } from "@/server/queue/queues";

import { codeValide } from "./schema";

export type ResultatDemandeFiche =
  { ok: true } | { ok: false; motif: "eteint" | "code_invalide" | "file_indisponible" | "erreur" };

export interface DependancesDemandeFiche {
  queue?: Pick<NonNullable<typeof equipeTextesQueue>, "add"> | null;
  actif?: () => Promise<boolean>;
}

/** Nom d'identifiant de tâche (BullMQ refuse les deux-points). */
export function idTacheFiche(code: string): string {
  return `fiche-departement-${code.toLowerCase()}`;
}

export async function demanderFicheDepartement(
  code: string,
  deps: DependancesDemandeFiche = {},
): Promise<ResultatDemandeFiche> {
  try {
    if (!codeValide(code)) return { ok: false, motif: "code_invalide" };
    const actif = deps.actif ?? (() => interrupteurEquipeActif(CLES_EQUIPE.fichesDepartement));
    if (!(await actif())) return { ok: false, motif: "eteint" };
    const queue = deps.queue === undefined ? equipeTextesQueue : deps.queue;
    if (!queue) return { ok: false, motif: "file_indisponible" };
    // `removeOnComplete` et `removeOnFail` à `true` : un ancien job gardé sous le même identifiant
    // bloquerait tout nouvel essai (BullMQ ignore un `add` dont l'identifiant existe déjà).
    await queue.add(
      "fiche_departement",
      { tache: "fiche_departement", codeDepartement: code },
      { jobId: idTacheFiche(code), removeOnComplete: true, removeOnFail: true },
    );
    return { ok: true };
  } catch {
    console.warn(`[fiche-departement] demande ${code} : erreur`);
    return { ok: false, motif: "erreur" };
  }
}

/**
 * Contresignature : le département de la personne se lit sur sa page (créée juste avant), jamais ailleurs.
 * Sans page, sans département ou en cas de panne : rien, et le filet quotidien rattrape.
 */
export async function demanderFicheDeLApporteur(
  apporteurId: string,
  deps: DependancesDemandeFiche = {},
): Promise<ResultatDemandeFiche> {
  try {
    const m = await prisma.teamMember.findFirst({
      where: { apporteurReseauId: apporteurId },
      select: { departmentCode: true },
    });
    if (!m?.departmentCode) return { ok: false, motif: "code_invalide" };
    return await demanderFicheDepartement(m.departmentCode, deps);
  } catch {
    return { ok: false, motif: "erreur" };
  }
}
