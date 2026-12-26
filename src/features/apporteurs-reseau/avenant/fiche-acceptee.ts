/**
 * La fiche des commissions que l'avenant n° 4 dit « jointe » (4 bis.5). Module à part, léger : « Mes documents » et les
 * pièces de l'e-mail le partagent.
 */
import { listerVersions, type LigneVersion } from "../annexes-versions";
import { CLE_R2_FICHE_COMMISSIONS } from "../documents-prives";

/** Même nom que l'annexe (`DOCUMENTS_ANNEXES`), verrouillé par test : la console la retrouve par lui. */
export const NOM_FICHE_JOINTE = "Fiche-des-commissions-Axion-IA.com.pdf";

/**
 * La clé de la fiche EN SERVICE au moment de l'acceptation : chacun garde celle qu'il a acceptée, même si une autre a
 * été déposée depuis. Aucune version tracée : la clé fixe. `null` : des versions existent mais aucune n'était en
 * service à cette date. Lève si le registre est en panne (on ne devine pas).
 */
export async function cleFicheAcceptee(accepteAt: Date): Promise<string | null> {
  let versions: LigneVersion[];
  try {
    versions = await listerVersions("fiche-commissions");
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
    versions = [];
  }
  if (versions.length === 0) return CLE_R2_FICHE_COMMISSIONS;
  const enService = versions.filter(
    (v) => v.deposeAt <= accepteAt && (v.retireeAt === null || v.retireeAt > accepteAt),
  );
  return enService.at(-1)?.cleR2 ?? null;
}
