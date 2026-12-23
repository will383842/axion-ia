/**
 * Les pages de situation des cas concrets dans les fichiers `/llms.txt` et `/llms-full.txt`.
 *
 * Le fichier court est un index plafonné : il annonce leur NOMBRE sur la ligne du hub. La liste complète est dans la
 * version longue. Réglage ou clé éteints : rien n'est dit nulle part. Clé éteinte : le catalogue
 * n'est même pas chargé.
 */
import { propreLlms } from "@/app/_llms/faits-communs";
import { casConcretsAllumes } from "@/lib/cas-concrets/cle";

export interface SituationLlms {
  titre: string;
  chemin: string;
}

/** Les situations ouvertes au public, dans l'ordre des fichiers. Une panne de lecture n'empêche jamais le fichier de sortir. */
export async function situationsPourLlms(): Promise<SituationLlms[]> {
  if (!casConcretsAllumes()) return [];
  try {
    const [
      { situationsOuvertes, etatSituations },
      { cheminSituation },
      { etatEffectifOuPlancher },
    ] = await Promise.all([
      import("@/lib/cas-concrets/situations-publication"),
      import("@/lib/cas-concrets/situations-seo"),
      import("@/lib/cas-concrets/etat-effectif"),
    ]);
    return situationsOuvertes(etatSituations(await etatEffectifOuPlancher())).map((s) => ({
      titre: s.titre_question,
      chemin: `/fr${cheminSituation(s.slug)}`,
    }));
  } catch (err) {
    console.error("[llms.txt] situations omises :", err);
    return [];
  }
}

/** Fin de la ligne « Cas concrets » du fichier court, ou une chaîne vide. */
export function mentionSituationsLlms(situations: ReadonlyArray<SituationLlms>): string {
  const n = situations.length;
  if (n === 0) return "";
  return n === 1
    ? " Une page part d'une situation de dirigeant."
    : ` ${n} pages partent d'une situation de dirigeant.`;
}

/**
 * Section de la version longue : une ligne par situation. Un titre hors de ce canal (`propreLlms`) est écarté d'ici ;
 * sa page reste servie, liée au hub et au plan du site.
 */
export function sectionSituationsLlms(
  situations: ReadonlyArray<SituationLlms>,
  siteUrl: string,
): string {
  const lignes = situations
    .filter((s) => propreLlms(s.titre))
    .map((s) => `- [${s.titre}](${siteUrl}${s.chemin})`);
  if (lignes.length === 0) return "";
  return `## Partir de votre situation\n\nExemples types, non tirés de clients réels : chaque page part d'une situation de dirigeant et mène aux tâches que l'IA prépare.\n\n${lignes.join("\n")}\n\n`;
}
