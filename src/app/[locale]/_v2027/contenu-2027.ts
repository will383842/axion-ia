/**
 * Contenu de l'accueil v2027 (maquette `14-accueil/v4`, 16/12/2026). Textes SEO et FAQ à UN seul endroit :
 * la FAQ visible et le FAQPage du JSON-LD lisent la MÊME liste (`FAQ`). Prix, seuil de remboursement et délai du
 * rapport ne sont jamais retapés : jetons résolus depuis `pricing.ts` et `journee-ia-commun.ts`.
 */
import { formatAmount } from "@/content/pricing";
import {
  NUMERO_DECLARATION_ACTIVITE,
  SEUIL_REMBOURSEMENT_EUR,
  remplacerJetons,
} from "@/content/journee-ia-commun";

/**
 * Résout les jetons `{{PRIX}}`, `{{SEUIL}}` (« 10 000 € »). `pricing.ts` pose déjà l'espace fine insécable des
 * milliers ; ici, l'espace avant « € » devient insécable : un montant ne se coupe jamais en fin de ligne.
 */
export function resoudre(texte: string): string {
  return remplacerJetons(
    texte
      .replaceAll("{{SEUIL}}", formatAmount(SEUIL_REMBOURSEMENT_EUR, "fr", { compact: true }))
      .replaceAll("{{NUMERO_OF}}", NUMERO_DECLARATION_ACTIVITE),
  ).replaceAll(" \u20ac", "\u00a0\u20ac");
}

/** Partie propre du title (le gabarit n'ajoute rien : `title.absolute`). */
export const TITRE = "IA en entreprise\u202f: plus de rentabilit\u00e9 \u00b7 Axion-IA.com";
/** Nom de la page (WebPage.name, og:title) : le title sans la marque. */
export const NOM_PAGE = "Plus de rentabilit\u00e9, moins de charges";
export const DESCRIPTION_META =
  "Plus de rentabilit\u00e9, moins de charges\u202f: audit, formations, automatisations et mise en place. Notre offre phare, la Journ\u00e9e IA\u202f: {{PRIX}}.";
export const OG_EYEBROW = "La Journ\u00e9e IA, dans vos locaux";
export const OG_IMAGE_ALT = `${NOM_PAGE} \u00b7 ${OG_EYEBROW}`;

/**
 * Dernière phrase du H1, après « Plus de rentabilité, moins de charges. ». Lue par `Corps.tsx` seulement : `llms.txt` prend
 * la même phrase dans `_accueil/contenu.ts` (`SLOGAN_LLMS`), les deux sont donc à changer ensemble.
 */
export const ACCROCHE_H1 = "Mettez l’IA au travail dans votre entreprise.";

/** Bloc « derniers articles » (liens internes vers le blog, depuis la page la plus visitée). */
export const BLOG_ACCUEIL = {
  titre: "Derniers articles du blog",
  tous: "Tous les articles du blog",
} as const;

/** Les cinq offres de l'ItemList (JSON-LD), dans l'ordre des cartes de `Corps.tsx`. Le Bras droit IA n'y figure pas : c'est un outil, pas une prestation. */
export const PRESTATIONS = [
  { nom: "La Journ\u00e9e IA", href: "/journee-ia" },
  { nom: "Audit IA approfondi", href: "/audit" },
  { nom: "Formations IA pour vos \u00e9quipes", href: "/formations" },
  { nom: "Automatisations", href: "/implementation/par-fonction" },
  { nom: "Mise en place de l\u2019IA", href: "/implementation" },
] as const;

/**
 * Questions de la FAQ. Un lien dans une r\u00e9ponse s'\u00e9crit `[texte](/fr/chemin)` : le texte seul va au JSON-LD
 * (`texteBrut`), le lien au rendu.
 */
const FAQ_BRUTE: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "Par où commencer avec l’IA dans une entreprise\u202f?",
    r: "Pour commencer avec l’IA, partez de vos tâches, pas d’un outil. Axion-IA.com prend la vue d’ensemble de votre organisation, retient vos priorités et les chiffre en heures et en euros. Premier pas\u202f: un échange, en visio ou par téléphone, gratuit et sans engagement.",
  },
  {
    q: "Que fait Axion-IA.com, au-delà de la Journée IA\u202f?",
    r: "Axion-IA.com propose la Journée IA, son offre phare, l’audit IA approfondi (sur devis, après un échange), des formations IA, des automatisations et la mise en place de l’IA. Hors Journée IA ({{PRIX}}), chaque prestation se chiffre sur devis écrit, après un premier échange gratuit.",
  },
  {
    q: "Quelle offre pour commencer avec Axion-IA.com\u202f?",
    r: "Le premier pas est un échange gratuit, en visio ou par téléphone. Ensuite vous choisissez\u202f: la Journée IA, notre offre phare, ou directement un audit, une formation ou une automatisation. La Journée IA\u202f: un audit de vos tâches le matin, dans vos locaux, puis la formation de vos équipes l’après-midi, jusqu’à 15\u00a0personnes. Vous recevez ensuite un rapport chiffré, en heures et en euros. Elle coûte {{PRIX}}\u202f: au moins {{SEUIL}} HT de gains identifiés par an, sinon la journée est remboursée intégralement, sous conditions ([CGV, art. 47.10](/fr/conditions-generales#article-47)).",
  },
  {
    q: "Quelles tâches l’IA peut-elle prendre en charge\u202f?",
    r: "L’IA peut prendre en charge beaucoup de tâches répétitives, dans chaque service, de la direction au terrain\u202f: par exemple les dossiers de subventions. L’IA part de vos documents et de vos habitudes, et vous relisez avant chaque envoi. Lors d’un premier échange, gratuit et sans engagement, nous voyons avec vous par quelle tâche commencer et si cela vaut la peine.",
  },
  {
    q: "Nous avons déjà ChatGPT\u202f: qu’est-ce que ça change\u202f?",
    r: "Axion-IA.com relie l’IA à vos logiciels et à vos tâches réelles, là où ChatGPT seul attend qu’on pense à s’en servir. L’IA prépare le travail pour vous chaque jour. Vous relisez et vous validez. Rien ne part sans votre accord.",
  },
  {
    q: "Formez-vous aussi nos équipes à l’IA\u202f?",
    r: "Oui. Nous formons vos équipes à bien utiliser l’IA. La Journée IA comprend la formation de vos équipes l’après-midi, jusqu’à 15\u00a0personnes, avec une attestation par personne. Des formations IA en entreprise existent aussi, sur devis écrit, après un échange.",
  },
  {
    q: "Qui est derrière Axion-IA.com\u202f?",
    r: "Axion-IA.com est une entreprise française fondée par Williams Jullin. Elle audite les organisations, forme leurs équipes à l’IA et met en place des outils sur mesure. Organisme de formation enregistré sous le numéro {{NUMERO_OF}}\u202f; cet enregistrement ne vaut pas agrément de l’État.",
  },
  {
    q: "Où intervient Axion-IA.com\u202f?",
    r: "Axion-IA.com intervient partout en France\u202f: nos collaborateurs viennent dans vos locaux et travaillent avec vos outils habituels. Entreprise, association, collectivité ou administration, la Journée IA se tient dans votre structure, avec vos équipes. Le premier échange, gratuit et sans engagement, se fait en visio ou par téléphone. Les régions couvertes sont listées sur [la page Où nous intervenons](/fr/implantations).",
  },
];

export const FAQ: ReadonlyArray<{ q: string; r: string }> = FAQ_BRUTE.map((x) => ({
  q: resoudre(x.q),
  r: resoudre(x.r),
}));

/** R\u00e9ponse sans la syntaxe des liens : ce que lit le FAQPage. */
export function texteBrut(r: string): string {
  return r.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
}
