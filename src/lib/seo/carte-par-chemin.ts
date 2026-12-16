/**
 * Carte d'aperçu par défaut d'une page : le rôle et le titre sont résolus CÔTÉ SERVEUR depuis le
 * chemin de la page (sans locale), jamais lus dans l'URL. L'URL `/api/og/carte/page/<chemin>?v=…`
 * est donc déterministe : aucune clé secrète au build (les pages pré-rendues la portent telle
 * quelle), aucune signature, et aucun moyen de faire écrire un texte libre sous le logo.
 *
 * Les titres viennent du site : nom de la ville de `getVilleCore(slug).nameFr` (jamais fabriqué
 * depuis le slug : « Saint-Étienne », pas « Saint etienne »), titre générique de la rubrique sinon.
 * Aucun prix, aucun mot « réseau ». Module serveur : appelé par la route, pas par `seo.ts`.
 */
import { getVilleCore } from "@/content/villes/core";
import type { Rubrique } from "@/lib/images/charte";
import type { DonneesEntree, Role } from "@/lib/images/regles";

interface Regle {
  prefixes: readonly string[];
  role: Role;
  rubrique: Rubrique;
  /** Titre de la rubrique (rôles à titre libre). */
  titre?: string;
  /** Un mot du titre, coloré et souligné. */
  accent?: string;
}

/** Premier préfixe (segment entier) qui correspond gagne ; `"/"` seul vaut l'accueil. */
export const REGLES_PAR_CHEMIN: readonly Regle[] = [
  { prefixes: ["/"], role: "marque", rubrique: "audit" },
  {
    prefixes: ["/audit", "/cartographie"],
    role: "service",
    rubrique: "metiers",
    titre: "L'audit IA de votre entreprise",
    accent: "audit",
  },
  {
    prefixes: ["/interventions", "/implementation"],
    role: "service",
    rubrique: "metiers",
    titre: "L'IA mise en place dans votre entreprise",
    accent: "entreprise",
  },
  {
    prefixes: ["/formations", "/certification-qualiopi", "/un-a-un"],
    role: "service",
    rubrique: "metiers",
    titre: "Formations IA pour vos équipes",
    accent: "équipes",
  },
  {
    prefixes: ["/sites-web-augmentes", "/journee-ia"],
    role: "service",
    rubrique: "metiers",
    titre: "Un accompagnement IA complet",
    accent: "complet",
  },
  {
    prefixes: [
      "/blog",
      "/actualites",
      "/connaissances",
      "/guides",
      "/guide-ia",
      "/faq",
      "/centre-aide",
      "/glossaire",
      "/comparaisons",
      "/ressources",
      "/cas-concrets",
      "/observatoire-ia",
      "/podcast",
    ],
    role: "article",
    rubrique: "ressources",
    titre: "L'IA expliquée aux dirigeants",
    accent: "dirigeants",
  },
  { prefixes: ["/implantations"], role: "ville", rubrique: "generale" },
  {
    prefixes: ["/tarifs", "/prix-audit-ia", "/demande-devis", "/roi", "/simulateur"],
    role: "offre",
    rubrique: "generale",
    titre: "Les offres d'accompagnement IA",
    accent: "offres",
  },
  { prefixes: ["/equipe"], role: "hub-equipe", rubrique: "formation" },
  { prefixes: ["/carrieres"], role: "rejoindre", rubrique: "formation" },
];

const dansPrefixe = (chemin: string, prefixe: string): boolean =>
  prefixe === "/" ? chemin === "/" : chemin === prefixe || chemin.startsWith(`${prefixe}/`);

export interface CarteResolue {
  role: Role;
  donnees: DonneesEntree<Role>;
  /** Faux si le chemin n'est connu d'aucune règle : carte « marque » neutre, sans cache immuable. */
  reconnu: boolean;
}

const NEUTRE: CarteResolue = { role: "marque", donnees: {}, reconnu: false };

/** Segments sûrs seulement : lettres minuscules, chiffres, tirets (pas de `..`, pas d'encodage). */
const SEGMENT = /^[a-z0-9][a-z0-9-]{0,80}$/;

/** Rôle, données et titre de la carte d'une page, depuis son chemin sans locale. */
export function carteDuChemin(segments: readonly string[]): CarteResolue {
  if (segments.length > 6 || !segments.every((s) => SEGMENT.test(s))) return NEUTRE;
  const chemin = `/${segments.join("/")}`;
  const regle = REGLES_PAR_CHEMIN.find((r) => r.prefixes.some((p) => dansPrefixe(chemin, p)));
  if (!regle) return NEUTRE;
  const { role, rubrique } = regle;
  if (role === "marque") return { role, donnees: {}, reconnu: true };
  if (role === "hub-equipe" || role === "rejoindre") {
    return { role, donnees: { rubrique }, reconnu: true };
  }
  if (role === "ville") {
    // /implantations/<région>/<ville> : le nom vient des données du site, jamais du slug.
    const ville = segments.length === 3 ? getVilleCore(segments[2]!)?.nameFr : undefined;
    if (!ville) {
      return {
        role: "service",
        donnees: { titre: "Votre contact IA partout en France", accent: "France", rubrique },
        reconnu: true,
      };
    }
    return { role, donnees: { ville, rubrique }, reconnu: true };
  }
  return {
    role,
    donnees: { titre: regle.titre, accent: regle.accent, rubrique } as DonneesEntree<Role>,
    reconnu: true,
  };
}
