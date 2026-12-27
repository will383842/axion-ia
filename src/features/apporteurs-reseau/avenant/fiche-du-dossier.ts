/**
 * QUELLE fiche des commissions montrer à CE dossier : celle qu'il a signée, jamais celle déposée depuis.
 *
 *   · avenant n° 4 enregistré : la fiche figée dans sa preuve ;
 *   · sinon, contrat signé : la version en service le jour de la signature ; une signature plus ancienne que la
 *     première version enregistrée lit cette première version ;
 *   · pas encore signé, ou rouvert (« à compléter » : il va signer de nouveau), ou aucune version enregistrée : la
 *     fiche en service.
 *
 * `proposee` (page de l'avenant n° 4) : la fiche jointe à l'avenant en cours, figée dans la preuve s'il est accepté.
 * `null` : rien de sûr à montrer (la route rend son 404 neutre). Ne lève jamais.
 */
import type { ApporteurReseauStatut } from "../../../../prisma/generated/client";
import { prisma } from "@/lib/prisma";

import { listerVersions, type LigneVersion } from "../annexes-versions";
import { CLE_R2_FICHE_COMMISSIONS } from "../documents-prives";
import { signalerErreurReseau } from "../signaler";
import { etatDeLaPage } from "../signature-regles";
import { cleFicheDeLaPreuve, ficheEnService } from "./fiche-acceptee";

const tableAbsente = (err: unknown): boolean =>
  !!err && typeof err === "object" && (err as { code?: unknown }).code === "P2021";

/** La version en service à l'instant `a` (versions triées de la plus ancienne à la plus récente). */
export function versionEnService(versions: readonly LigneVersion[], a: Date): LigneVersion | null {
  const enService = versions.filter(
    (v) => v.deposeAt <= a && (v.retireeAt === null || v.retireeAt > a),
  );
  return enService.at(-1) ?? versions[0] ?? null;
}

async function avenantsQuatre(apporteurId: string) {
  try {
    return await prisma.apporteurAvenant.findMany({
      where: {
        apporteurId,
        versionCible: "2.13",
        statut: { in: ["propose", "accepte", "enregistre"] },
      },
      select: { statut: true, preuve: true },
    });
  } catch (err) {
    if (tableAbsente(err)) return [];
    throw err;
  }
}

export async function cleFicheDuDossier(
  dossier: { id: string; statut: ApporteurReseauStatut; signeParApporteurAt: Date | null },
  { proposee }: { proposee: boolean },
): Promise<string | null> {
  // Un dossier rouvert garde la date de sa première signature en base : elle ne compte plus.
  const signature =
    etatDeLaPage(dossier.statut) === "modifiable" ? null : dossier.signeParApporteurAt;
  try {
    const avenants = await avenantsQuatre(dossier.id);
    if (proposee) {
      const enCours = avenants.find((a) => a.statut === "accepte" || a.statut === "propose");
      if (enCours?.statut === "accepte") return cleFicheDeLaPreuve(enCours.preuve);
      if (enCours) return (await ficheEnService())?.cle ?? null;
    }
    const enregistre = avenants.find((a) => a.statut === "enregistre");
    // Preuve sans fiche : la règle de la signature s'applique, comme pour un dossier sans avenant n° 4.
    const figee = enregistre ? cleFicheDeLaPreuve(enregistre.preuve) : null;
    if (figee) return figee;

    let versions: LigneVersion[] = [];
    try {
      versions = await listerVersions("fiche-commissions");
    } catch (err) {
      if (!tableAbsente(err)) throw err;
    }
    const version = signature
      ? versionEnService(versions, signature)
      : (versions.filter((v) => v.retireeAt === null).at(-1) ?? null);
    return version?.cleR2 ?? CLE_R2_FICHE_COMMISSIONS;
  } catch (err) {
    signalerErreurReseau("fiche des commissions : choix de la version du dossier", err);
    // Base en panne. Signé : ne rien montrer plutôt que la fiche d'un autre jour. Pas encore signé : la clé fixe,
    // comme avant.
    return signature ? null : CLE_R2_FICHE_COMMISSIONS;
  }
}
