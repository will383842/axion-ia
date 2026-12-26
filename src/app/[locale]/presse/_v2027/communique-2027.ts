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

/** « En bref » : un communiqué en PDF ne montre pas son texte sur la page, la phrase le dit. */
export function enBref(dateLisible: string, enPdf = false): string {
  const suite = enPdf
    ? "Le texte complet est dans le PDF à télécharger ; le contact presse est sur cette page."
    : "Le texte complet est sur cette page, avec le contact presse.";
  return `${PHRASE_ENTITE} Ce communiqué, daté du ${dateLisible}, est publié dans la salle de presse d’Axion-IA.com. ${suite}`;
}

export const FICHE = { date: "Date", type: "Type", contact: "Contact presse" } as const;
export const BOUTON_CONTACT = "Contacter la presse";
export const LIEN_LIRE = "Lire le communiqué";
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
  avant:
    "Visuels réutilisables sous licence CC BY 4.0, hors logos et images réservées, crédit « © Axion-IA.com ». Les images faites par IA n’annoncent aucune licence. ",
  lien: { href: "/galerie", texte: "Voir la banque d’images" },
} as const;

export const PDF = {
  titre: "Le texte complet est dans le PDF.",
  detail: "Ouvrez-le pour le lire, ou gardez-le pour votre article.",
  bouton: "Télécharger le PDF",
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

/** Description : le chapô, coupé à la dernière phrase entière avant 150 caractères, sinon au dernier mot entier. */
export const DESCRIPTION_MAX = 150;
/** Sous cette longueur, une première phrase seule dit trop peu. */
const DESCRIPTION_MIN = 70;
export function descriptionMeta(dek: string): string {
  if (dek.length <= DESCRIPTION_MAX) return dek;
  const fenetre = dek.slice(0, DESCRIPTION_MAX);
  const fin = Math.max(
    fenetre.lastIndexOf(". "),
    fenetre.lastIndexOf("! "),
    fenetre.lastIndexOf("? "),
    fenetre.endsWith(".") ? fenetre.length - 1 : -1,
  );
  if (fin + 1 >= DESCRIPTION_MIN) return fenetre.slice(0, fin + 1).trim();
  const espace = fenetre.lastIndexOf(" ");
  return fenetre.slice(0, espace > 0 ? espace : DESCRIPTION_MAX).replace(/[\s,;:–—-]+$/, "");
}

/** Communiqués retirés (décision du 16/12) : règle et slugs vivent dans un module pur, partagé avec `proxy.ts`. */
export { SLUGS_RETIRES, communiqueRetire } from "@/lib/presse/communiques-retires";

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
