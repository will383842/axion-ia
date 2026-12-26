/**
 * Les pages de cas concrets dans les fichiers `/llms.txt` et `/llms-full.txt`.
 *
 * Même règle que les pages de situation : le fichier court annonce leur NOMBRE sur la ligne du hub, la liste complète
 * est dans la version longue. Clé éteinte : rien n'est dit et le catalogue n'est même pas chargé. Seuls les cas
 * ouverts au public ET enrichis (titre en question) sont listés.
 */
import { propreLlms } from "@/app/_llms/faits-communs";
import { casConcretsAllumes } from "@/lib/cas-concrets/cle";

export interface CasLlms {
  titre: string;
  chemin: string;
}

/** Les cas ouverts au public, dans l'ordre des vagues. Une panne de lecture n'empêche jamais le fichier de sortir. */
export async function casPourLlms(): Promise<CasLlms[]> {
  if (!casConcretsAllumes()) return [];
  try {
    const [{ casPublies }, { enrichiParId }, { cheminCas }, { etatEffectifOuPlancher }] =
      await Promise.all([
        import("@/lib/cas-concrets/publication"),
        import("@/lib/cas-concrets/chargeur-enrichis"),
        import("@/lib/cas-concrets/seo"),
        import("@/lib/cas-concrets/etat-effectif"),
      ]);
    return casPublies(await etatEffectifOuPlancher()).flatMap((c) => {
      const titre = enrichiParId(c.id)?.titre_question;
      return titre ? [{ titre, chemin: `/fr${cheminCas(c.slug)}` }] : [];
    });
  } catch (err) {
    console.error("[llms.txt] cas concrets omis :", err);
    return [];
  }
}

/** Fin de la ligne « Cas concrets » du fichier court, ou une chaîne vide. */
export function mentionCasLlms(cas: ReadonlyArray<CasLlms>): string {
  const n = cas.length;
  if (n === 0) return "";
  return n === 1
    ? " Une page répond à une question précise."
    : ` ${n} pages répondent chacune à une question précise.`;
}

/**
 * Section de la version longue : une ligne par cas. Un cas dont le titre ou l'adresse est hors de ce canal
 * (`propreLlms`) est écarté d'ici ; sa page reste servie, liée au hub et au plan du site.
 */
export function sectionCasLlms(cas: ReadonlyArray<CasLlms>, siteUrl: string): string {
  const lignes = cas
    .filter((c) => propreLlms(`${c.titre} ${c.chemin}`))
    .map((c) => `- [${c.titre}](${siteUrl}${c.chemin})`);
  if (lignes.length === 0) return "";
  return `## Cas concrets : une question, une réponse\n\nExemples types, non tirés de clients réels : chaque page répond à une question précise sur une tâche que l'IA prépare.\n\n${lignes.join("\n")}\n\n`;
}
