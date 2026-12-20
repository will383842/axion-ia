/**
 * Textes du Guide IA entreprise v2027 (maquette `26-aiact-guide-simulateur/maquette-guide-ia.html`, 16/12/2026).
 *
 * Les FAITS du guide (titre, nombre de pages, aperçus, 13 outils, sommaire réel, sources, FAQ) sont LUS dans
 * `content/guide-ia-page.ts` et `content/guide-ia.ts` : la page nouvelle et l'ancienne ne peuvent pas diverger sur ce que
 * contient le PDF. Seuls les textes propres à la maquette sont écrits ici. Aucun prix, aucune durée, aucun résultat.
 */
import { GUIDE_IA_PAGES } from "@/content/guide-ia";
import { PREMIER_CONTACT } from "@/content/offre";
import {
  APERCU_DIMENSIONS,
  COUVERTURE_GUIDE,
  NOM_GUIDE,
  textesPageGuide,
} from "@/content/guide-ia-page";
import { dateRoute } from "@/lib/seo/fraicheur";

const T = textesPageGuide("fr");

/** Apostrophe typographique, comme le reste du texte de la maquette (la source du guide écrit une apostrophe droite). */
const typo = (s: string): string => s.replace(/'/g, "’");

export const CLE_PAGE = "guide-ia" as const;
export const CHEMIN = "/guide-ia";
export const ANCRE_FORMULAIRE = "recevoir";

/** Titre et description : ceux de la page actuelle (conservés, FICHE-SEO), jamais retapés. */
export const TITRE_META = T.meta.title;
export const DESCRIPTION_META = T.meta.description;

/** Date de dernière révision de la route (même source que le sitemap) : affichée ET dans le JSON-LD. */
export const DATE_MAJ_ISO = dateRoute(CHEMIN);

export const NOM = NOM_GUIDE.fr;
export const PAGES = GUIDE_IA_PAGES;
export { APERCU_DIMENSIONS, COUVERTURE_GUIDE };
export const ALT_COUVERTURE = typo(T.hero.altCouverture);

/**
 * H1 de la maquette du 19/12 : « Guide IA entreprise : où l'IA vous fait gagner » (le titre « · 40 pages » de la source
 * partagée `guide-ia-page.ts` reste celui de l'ancienne page ; il n'est pas modifié ici).
 */
export const H1 = { avant: "Guide IA entreprise : où l’IA ", accent: "vous fait gagner" } as const;

export const SOUS_TITRE = `${PAGES} pages gratuites pour décider avant d’investir.`;

export const EN_BREF =
  `Axion-IA.com publie le ${NOM}, un PDF gratuit de ${PAGES} pages (septembre 2026) pour décider avant de déployer l’IA : ` +
  `usages, coûts réels, données, AI Act, retour sur investissement et ${T.outils.liste.length} outils à recopier.`;

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: NOM, href: CHEMIN },
] as const;

/** Quatre pages sur 40 : légendes courtes de la maquette ; page, fichier et texte alternatif lus dans la source. */
const LEGENDES: Record<number, string> = {
  5: "L’essentiel en une page",
  15: "Les usages par fonction",
  27: "La gouvernance selon votre taille",
  38: "La check-list « Prêt à déployer »",
};
export const APERCUS = T.apercu.pages.map((p) => ({
  page: p.page,
  src: p.src,
  alt: typo(p.alt),
  legende: LEGENDES[p.page] ?? p.titre,
}));

/** Les 13 outils : 4 visibles d’emblée, 9 repliés. Titres et pages = ceux du PDF. */
export const OUTILS = T.outils.liste.map(([titre, page]) => ({ titre: typo(titre), page }));
export const OUTILS_VISIBLES = OUTILS.slice(0, 4);
export const OUTILS_AUTRES = OUTILS.slice(4);

/** Sommaire réel (p. 3 du PDF) : quatre parties visibles, les autres repliées. */
export const CHAPITRES = T.sommaire.chapitres.map((c) => ({
  ...c,
  titre: typo(c.titre),
  parties: c.parties.map(([partie, page]) => [typo(partie), page] as const),
}));
export const CHAPITRES_VISIBLES = CHAPITRES.slice(0, 4);
export const CHAPITRES_AUTRES = CHAPITRES.slice(4);

/**
 * Quatre parcours selon la taille, LUS dans la source (`pourQui.cartes`, p. 5 du guide) : seules les durées de lecture
 * sont écartées. La TPE (moins de 10 salariés) n'a pas de carte : sa phrase est celle de la source, sans durée.
 */
const SANS_DUREE_TPE = `Mêmes pages, en plus court : ${T.pourQui.tpe.replace(/^[^;]*;\s*/, "")}`;
export const PROFILS = [
  {
    nom: "TPE",
    effectif: "moins de 10 salariés",
    lundi: typo(SANS_DUREE_TPE),
  },
  ...T.pourQui.cartes.map((c) => ({ nom: c.taille, effectif: c.effectif, lundi: typo(c.lundi) })),
] as const;

/**
 * Quatre gages : titres et phrases de la maquette du 19/12 (la source partagée garde les siens pour l'ancienne page).
 * Pas de « garanti » : « ni résultats annoncés ». La date de mise à jour du guide reste celle de la source.
 */
export const GAGES = [
  {
    titre: "Sourcé",
    texte:
      "Chaque chiffre renvoie à sa source publique : Insee, études publiées, textes officiels européens.",
  },
  {
    titre: "Daté",
    texte: "Informations à jour au 23 septembre 2026. Le guide est revu tous les six mois.",
  },
  {
    titre: "Honnête",
    texte:
      "Des informations générales, pas un conseil juridique. Les exemples de calcul sont illustratifs : ni références clients, ni résultats annoncés.",
  },
  {
    titre: "Libre",
    texte: "Reproduction et diffusion autorisées, en tout ou partie, en citant la source.",
  },
] as const;

export const FICHE = T.croire.fiche.map(([cle, valeur]) => [typo(cle), typo(valeur)] as const);
export const SOURCES = T.croire.sources.map((s) => ({ ...s, libelle: typo(s.libelle) }));

export const FAQ_VISIBLES = T.faq.items.map((x) => ({ q: typo(x.question), r: typo(x.answer) }));
export const FAQ_D_EMBLEE = 3;

export const SUITE = {
  titre: { avant: "De la lecture à ", accent: "l’action" },
  score: {
    titre: "Le Score IA",
    texte:
      "Un questionnaire gratuit, sans inscription, pour situer votre maturité et repérer vos premiers usages.",
    lien: "Faire le questionnaire",
    href: "/diagnostic",
  },
  appel: {
    titre: "En parler",
    /** Le premier contact est LU dans `offre.ts` (jamais retapé, jamais de durée). */
    texte: `${PREMIER_CONTACT.charAt(0).toUpperCase()}${PREMIER_CONTACT.slice(1)}, sur votre situation, vos priorités ou vos premiers essais en cours.`,
  },
  liens: [
    { href: "/roi", libelle: "Le simulateur de gains" },
    { href: "/faq/ai-act-2026", libelle: "AI Act : ce qui concerne votre entreprise" },
  ],
} as const;

export const BARRE = T.barre;
