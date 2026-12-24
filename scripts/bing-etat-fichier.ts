// État des envois à l'API Bing (cache `bing-etat-*` des workflows) et compte rendu du passage.
// Partagé par `indexnow-ping.ts` (mise en ligne) et `daily-indexnow-resubmit.ts` (quotidien).
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  lireEtatBing,
  ligneRapportBing,
  passerBing,
  type EtatBing,
  type PassageBing,
  type RapportBing,
} from "../src/lib/seo/bing-pages-modifiees";
import {
  isBingSubmitReady,
  lireQuotaBing,
  submitUrlsToBingDetaille,
} from "../src/lib/seo/bing-wmt-submit";

const fichier = (): string => process.env["BING_ETAT_FICHIER"] ?? ".bing-etat/etat.json";

export function chargerEtatBing(): EtatBing | null {
  try {
    return existsSync(fichier()) ? lireEtatBing(readFileSync(fichier(), "utf8")) : null;
  } catch {
    return null;
  }
}

/** Ajoute au fichier d'une variable GitHub (`GITHUB_OUTPUT`, `GITHUB_STEP_SUMMARY`) ; sans effet ailleurs. */
function ajouter(variable: string, texte: string): void {
  const cible = process.env[variable];
  if (process.env["GITHUB_ACTIONS"] !== "true" || !cible) return;
  try {
    appendFileSync(cible, texte);
  } catch {
    // Confort : son échec ne doit rien casser.
  }
}

/** Écrit l'état s'il a changé, et le dit au workflow (`etat_bing=modifie`), qui le sauvegarde alors. */
function enregistrer(avant: EtatBing | null, apres: EtatBing, etiquette: string): void {
  const texte = JSON.stringify(apres);
  if (avant && JSON.stringify(avant) === texte) return;
  try {
    mkdirSync(path.dirname(fichier()), { recursive: true });
    writeFileSync(fichier(), texte);
    ajouter("GITHUB_OUTPUT", "etat_bing=modifie\n");
  } catch (err) {
    console.warn(
      `[${etiquette}] état Bing non enregistré :`,
      err instanceof Error ? err.message : err,
    );
  }
}

/** Un passage complet vers l'API Bing directe : envoi, état, journal. */
export async function passageBing(
  o: Omit<PassageBing, "lireQuota" | "soumettre">,
  etiquette: string,
): Promise<RapportBing> {
  const pret = isBingSubmitReady();
  const { etat, rapport } = await passerBing({
    ...o,
    lireQuota: pret ? lireQuotaBing : null,
    soumettre: pret ? (urls) => submitUrlsToBingDetaille(urls, etiquette) : null,
  });
  enregistrer(o.etat, etat, etiquette);
  const ligne = ligneRapportBing(rapport);
  console.log(`[${etiquette}] API Bing directe — ${ligne}`);
  ajouter("GITHUB_STEP_SUMMARY", `### API Bing directe\n\n- ${ligne}\n`);
  return rapport;
}
