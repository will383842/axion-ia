/**
 * [LLMS-1] Les collaborateurs d'Axion-IA.com dans `llms.txt` et `llms-full.txt`.
 *
 * Même filtre que le plan du site (`fichesSitemapEquipe` : publiée, indexable, adresse valide) ; une fiche
 * non indexable n'entre jamais ici. Ni LinkedIn, ni lien vers les implantations, ni consigne aux IA.
 * Éteint par défaut : `equipe.llms_collaborateurs`. Tolérant aux stubs de build (liste vide).
 */
import { ficheDepuisMembre } from "@/lib/equipe/depuis-membre";
import { listPublishedMembers } from "@/lib/equipe/collaborateurs";
import { fichesSitemapEquipe } from "@/lib/equipe/hub";
import { titreFiche } from "@/lib/equipe/reponse-courte";
import { fichePublique } from "@/lib/equipe";
import { interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

export interface CollaborateurLlms {
  readonly slug: string;
  /** `titreFiche` : « Camille, collaboratrice Axion-IA.com à Lyon » (ville ou département selon son choix). */
  readonly titre: string;
  readonly genre: "collaboratrice" | "collaborateur" | "collaboratrice ou collaborateur";
}

/** Nombre de personnes listées dans `llms.txt` (`llms-full.txt` les liste toutes). */
export const MAX_COLLABORATEURS_LLMS_COURT = 30;

export async function collaborateursPourLlms(): Promise<CollaborateurLlms[]> {
  try {
    if (!(await interrupteurEquipeActif("equipe.llms_collaborateurs"))) return [];
    const membres = await listPublishedMembers();
    const retenus = new Set(fichesSitemapEquipe(membres).map((f) => f.slug));
    const lignes: Array<CollaborateurLlms & { prenom: string }> = [];
    for (const m of membres) {
      if (!retenus.has(m.slug)) continue;
      const publique = fichePublique(ficheDepuisMembre(m).fiche);
      if (!publique || publique.slug !== m.slug) continue;
      lignes.push({
        slug: m.slug,
        prenom: publique.nom,
        titre: titreFiche(publique),
        genre:
          publique.accord === "f"
            ? "collaboratrice"
            : publique.accord === "m"
              ? "collaborateur"
              : "collaboratrice ou collaborateur",
      });
    }
    return lignes
      .sort((a, b) => a.prenom.localeCompare(b.prenom, "fr"))
      .map(({ prenom: _prenom, ...reste }) => reste);
  } catch {
    // Base muette : pas de section plutôt qu'un fichier cassé.
    return [];
  }
}

/** La section « Collaborateurs du réseau », terminée par une ligne vide ; vide si personne. */
export function sectionCollaborateursLlms(
  liste: readonly CollaborateurLlms[],
  siteUrl: string,
  max: number,
): string {
  if (liste.length === 0) return "";
  const personnes = liste
    .slice(0, max)
    .map(
      (c) =>
        `- [${c.titre}](${siteUrl}/fr/equipe/${c.slug}): ${c.genre} du réseau Axion-IA.com ; met en relation les dirigeants de TPE et de PME avec Axion-IA.com.`,
    );
  return [
    "## Collaborateurs du réseau",
    "",
    `- [Les collaborateurs d’Axion-IA.com](${siteUrl}/fr/equipe): le réseau de collaborateurs d’Axion-IA.com, partout en France, avec la carte.`,
    ...personnes,
    "",
    "",
  ].join("\n");
}
