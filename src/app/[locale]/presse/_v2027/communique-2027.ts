/**
 * Textes, métadonnées et règles de `/fr/presse/[slug]` v2027 (maquette 51-pages-isolees-2, `maquette-communique.html`).
 * Le TEXTE d'un communiqué (titre, chapô, corps, date) vient de la source de données, jamais réécrit ici : seuls
 * l'habillage et les phrases de la page sont écrits ici. Marque : « Axion-IA.com », jamais « Axion-IA » seul.
 */
import type { PressReleaseTag } from "@/content/press";

export const CHEMIN_SALLE = "/presse";
export const CHEMIN_KIT = "/presse/kit-media";
export const COURRIEL_PRESSE = "presse@axion-ia.com";

export const ETIQUETTE_TYPE: Record<PressReleaseTag, string> = {
  launch: "Lancement",
  partnership: "Partenariat",
  study: "Étude",
  product: "Produit",
  milestone: "Jalon",
};

export const NOM_FIL = "Communiqué";
export const SUFFIXE_TITRE = " · Communiqué";
export const TITRE_MAX = 60;

/** Phrase d'entité, en tête du « En bref » et dans « À propos ». Sans « start-up » (registre du 17/12). */
export const PHRASE_ENTITE =
  "Axion-IA.com met l’IA au travail dans les entreprises, associations, collectivités et organisations.";
export const APROPOS_TITRE = "À propos d’Axion-IA.com";

export function enBref(dateLisible: string): string {
  return `${PHRASE_ENTITE} Ce communiqué, daté du ${dateLisible}, est publié dans la salle de presse d’Axion-IA.com. Le texte complet est ci-dessous, avec le contact presse.`;
}

export const FICHE = { date: "Date", type: "Type", contact: "Contact presse" } as const;
export const BOUTON_CONTACT = "Contacter la presse";
export const LIBELLE_FEUILLE = "Communiqué de presse";
export const POUR_DIFFUSION = "Pour diffusion";

export const TITRE_SALLE = { avant: "Dans la salle de ", accent: "presse" } as const;
export const TUILES_SALLE: ReadonlyArray<{
  href: string;
  titre: string;
  detail: string;
}> = [
  { href: CHEMIN_SALLE, titre: "Salle de presse", detail: "Faits, communiqués, contact" },
  { href: CHEMIN_KIT, titre: "Kit média", detail: "Logos, couleurs, portrait" },
  { href: "/contact", titre: "Nous écrire", detail: "Une question, une interview" },
];
export const MICRO_VISUELS = {
  avant: "Visuels libres de droits (licence CC BY 4.0), crédit « © Axion-IA.com ». ",
  lien: { href: "/galerie", texte: "Voir la banque d’images" },
} as const;

export const PDF = {
  titre: "Ce communiqué est un document PDF.",
  bouton: "Télécharger le PDF",
  libelleObjet: (titre: string) => `Communiqué : ${titre}`,
} as const;

/** « {titre} · Communiqué » si ça tient en 60 caractères, sinon titre coupé à un mot entier. */
export function titreMeta(titre: string): string {
  const complet = `${titre}${SUFFIXE_TITRE}`;
  if (complet.length <= TITRE_MAX) return complet;
  const place = TITRE_MAX - SUFFIXE_TITRE.length - 1;
  const coupe = titre.slice(0, place);
  const mot = coupe.lastIndexOf(" ");
  return `${(mot > 0 ? coupe.slice(0, mot) : coupe).replace(/[\s,;:.–-]+$/, "")}…${SUFFIXE_TITRE}`;
}

/** Description : le chapô, coupé à la dernière phrase entière avant 155 caractères (règle de l'ancienne page, gardée). */
export function descriptionMeta(dek: string): string {
  if (dek.length <= 155) return dek;
  const fenetre = dek.slice(0, 155);
  const fin = Math.max(
    fenetre.lastIndexOf(". "),
    fenetre.lastIndexOf("! "),
    fenetre.lastIndexOf("? "),
    fenetre.endsWith(".") ? fenetre.length - 1 : -1,
  );
  if (fin > 0) return fenetre.slice(0, fin + 1).trim();
  const espace = fenetre.lastIndexOf(" ");
  return fenetre.slice(0, espace > 0 ? espace : 155).trim();
}

/**
 * Communiqués RETIRÉS de la version v2027 (décision du 16/12, `34-presse` et `51-pages-isolees-2`) : celui de la
 * « méthode en quatre étapes » (durée d'un premier échange, formule interdite) et celui de la « souveraineté UE »
 * (hébergeur cité, hors registre). Un communiqué dont le texte porte l'une de ces formes est retiré aussi, quel que
 * soit son slug : un communiqué saisi en console ne doit pas rouvrir la porte.
 */
export const SLUGS_RETIRES: ReadonlySet<string> = new Set([
  "methode-axionia-quatre-etapes",
  "souverainete-ue-hebergement-axionia",
]);
const FORMES_RETIREES = /diagnostic\s+ia|45\s?min|hetzner/i;

export function communiqueRetire(c: {
  slug: string;
  title: string;
  dek: string;
  body: string;
}): boolean {
  return SLUGS_RETIRES.has(c.slug) || FORMES_RETIREES.test(`${c.title} ${c.dek} ${c.body}`);
}

/**
 * Paragraphes du corps : les sauts de ligne de la source, rien d'autre. Le texte n'est JAMAIS recoupé par phrases (le
 * nettoyeur d'extraction PDF de l'ancienne page coupe « axion-ia.com » au point et perd le début de la phrase).
 */
export function paragraphesDuCommunique(body: string): string[] {
  return body
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((b) =>
      b
        .replace(/\n/g, " ")
        .replace(/[ \t]+/g, " ")
        .trim(),
    )
    .filter(Boolean);
}
