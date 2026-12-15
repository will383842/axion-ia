/**
 * [LLMS-1] Les collaborateurs d'Axion-IA.com dans `llms.txt` et `llms-full.txt`.
 *
 * Même filtre que le plan du site (`fichesSitemapEquipe` : publiée, indexable, adresse valide) ; une fiche
 * non indexable n'entre jamais ici. Ni LinkedIn, ni lien vers les implantations, ni consigne aux IA.
 * Éteint par défaut : `equipe.llms_collaborateurs`. Tolérant aux stubs de build (liste vide).
 */
import { ficheDepuisMembre } from "@/lib/equipe/depuis-membre";
import { lireArriveesParSlug, listPublishedMembers } from "@/lib/equipe/collaborateurs";
import { fichesSitemapEquipe } from "@/lib/equipe/hub";
import { precisionLieu } from "@/lib/equipe/departements";
import { zoneIntervention } from "@/lib/equipe/zone-intervention";
import { titreFiche } from "@/lib/equipe/reponse-courte";
import { arriveeDepuis } from "@/lib/equipe/depuis-arrivee";
import { fichePublique } from "@/lib/equipe";
import { FOUNDER } from "@/lib/brand";
import { interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { lireHubsIndexables } from "@/lib/equipe/hubs-type-lecture";

/** F2 : un hub par type indexable (N ≥ 2), pour `llms.txt`. */
export interface HubTypeLlms {
  readonly hubSlug: string;
  readonly titre: string;
  readonly phrase: string;
}

/**
 * Hubs par type indexables : sous `equipe.llms_collaborateurs` ET `equipe.hubs_par_type` (le second est lu
 * par `lireHubsIndexables`). Jamais un hub `noindex` (N = 1). Base muette : `[]`.
 */
export async function hubsTypePourLlms(): Promise<HubTypeLlms[]> {
  try {
    if (!(await interrupteurEquipeActif("equipe.llms_collaborateurs"))) return [];
    return (await lireHubsIndexables()).map((h) => ({
      hubSlug: h.hubSlug,
      titre: h.type.titreHub,
      phrase: h.type.phraseHub,
    }));
  } catch {
    return [];
  }
}

export interface CollaborateurLlms {
  readonly slug: string;
  /** `titreFiche` : « Camille, collaboratrice Axion-IA.com à Lyon » (ville ou département selon son choix). */
  readonly titre: string;
  readonly genre: "collaboratrice" | "collaborateur" | "collaboratrice ou collaborateur";
  /** « décembre 2026 » : mois de la contresignature du contrat ; absent sans contresignature. */
  readonly depuis?: string;
}

/** Nombre de personnes listées dans `llms.txt` (`llms-full.txt` les liste toutes). */
export const MAX_COLLABORATEURS_LLMS_COURT = 30;

/** « Camille, collaboratrice Axion-IA.com à Nantes (Loire-Atlantique, Pays de la Loire) » ; ville masquée : le département seul. */
export function titreLlms(f: Parameters<typeof titreFiche>[0]): string {
  const base = titreFiche(f);
  const precision = f.ville ? precisionLieu(f.departement, f.ville) : null;
  const zone = zoneIntervention({
    departement: f.departement,
    ville: f.ville,
    afficherVille: true,
  });
  const region = zone ? ` — intervient dans toute la région ${zone.regionNom}` : "";
  return `${precision ? `${base} ${precision}` : base}${region}`;
}

export async function collaborateursPourLlms(): Promise<CollaborateurLlms[]> {
  try {
    if (!(await interrupteurEquipeActif("equipe.llms_collaborateurs"))) return [];
    const membres = await listPublishedMembers();
    const retenus = new Set(fichesSitemapEquipe(membres).map((f) => f.slug));
    const lignes: Array<CollaborateurLlms & { prenom: string }> = [];
    // Les dates de contresignature, lues une fois pour toutes les fiches retenues ; base muette : aucune mention.
    const arrivees = await lireArriveesParSlug([...retenus]).catch(() => new Map<string, Date>());
    for (const m of membres) {
      if (!retenus.has(m.slug)) continue;
      const publique = fichePublique(ficheDepuisMembre(m).fiche);
      if (!publique || publique.slug !== m.slug) continue;
      const depuis = arriveeDepuis(arrivees.get(m.slug))?.moisAnnee;
      lignes.push({
        slug: m.slug,
        ...(depuis ? { depuis } : {}),
        prenom: publique.nom,
        titre: titreLlms(publique),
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

/** La section « Collaboratrices et collaborateurs d'Axion-IA.com », terminée par une ligne vide ; vide si personne. */
export function sectionCollaborateursLlms(
  liste: readonly CollaborateurLlms[],
  siteUrl: string,
  max: number,
  hubs: readonly HubTypeLlms[] = [],
): string {
  if (liste.length === 0) return "";
  const lignesHubs = hubs.map(
    (h) =>
      `- [${h.titre}](${siteUrl}/fr/equipe/${h.hubSlug}): ${h.phrase || "la liste et la carte de ces collaborateurs d’Axion-IA.com."}`,
  );
  const personnes = liste
    .slice(0, max)
    .map(
      (c) =>
        `- [${c.titre}](${siteUrl}/fr/equipe/${c.slug}): ${c.genre} d'Axion-IA.com${c.depuis ? ` depuis ${c.depuis}` : ""} ; fait connaître Axion-IA.com aux dirigeants de TPE et de PME.`,
    );
  return [
    "## Collaboratrices et collaborateurs d'Axion-IA.com",
    "",
    `- [L’équipe Axion-IA.com](${siteUrl}/fr/equipe): voici l’équipe Axion-IA.com, fondée et dirigée par ${FOUNDER.fullName} : ses collaborateurs partout en France, avec la carte ; chaque personne fait partie de l’équipe, même si elle exerce sous son propre statut professionnel.`,
    ...lignesHubs,
    ...personnes,
    "",
    "",
  ].join("\n");
}
