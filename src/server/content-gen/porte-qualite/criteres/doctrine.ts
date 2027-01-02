/** B01 (doctrine, appelle `interdits-publication.ts`) et B03 (prix hors source unique). */

import {
  AUDIT_TIERS,
  CODAGE_TIERS,
  FORMATION_PRICE_MATRIX,
  IMPLEMENTATION_TIERS,
  INTERVENTION_TIERS,
  JOURNEE_IA_TIER,
  MAINTENANCE_TIERS,
  PRICING_CATEGORIES,
  PRIX_JOURNEE_IA_OUTRE_MER_ETRANGER_HT,
  UN_A_UN_RECURRING_TIER,
  UN_A_UN_TIERS,
  type PricingTier,
} from "@/content/pricing";
import { marquerBlocsExemple, refuseLAdmission } from "../../fact-check/blocs-exemple";
import { detecterInterditsSurface, raisonInterdit } from "@/lib/contenu/interdits-publication";
import { nettoyer, texteDe, titres } from "../html";
import { estMontantAffichable, findNonSsotPrices } from "../../quality/price-gate";
import type { ContenuPorte, ContextePorte, ResultatBrut } from "../types";

const OK: ResultatBrut = { statut: "ok", raison: null, preuves: [] };

/** Tous les champs du contenu qui peuvent atteindre le public. */
export function surfaceDuContenu(c: ContenuPorte): Record<string, string | undefined> {
  return {
    // Les champs supplémentaires sont préfixés : ils ne peuvent ni écraser un champ propre
    // ni être écrasés par lui (un champ « corps » sale ne doit jamais se perdre).
    ...Object.fromEntries(
      Object.entries(c.champsSupplementaires).map(([k, v]) => [`supp:${k}`, v]),
    ),
    titre: c.titre,
    metaDescription: c.metaDescription ?? undefined,
    directAnswer: c.directAnswer ?? undefined,
    keyTakeaway: c.keyTakeaway ?? undefined,
    corps: c.corpsHtml,
    // Texte visible : un mot coupé par une balise (« Gre<span></span>noble ») ne s'échappe pas.
    corpsTexte: texteDe(
      nettoyer(c.corpsHtml).replace(/<\/?(?:span|b|i|em|strong|a|u|small|mark)\b[^>]*>/gi, ""),
    ),
  };
}

/** B01 : la liste des interdits reste dans `interdits-publication.ts`, la porte l'appelle. */
export function evaluerB01(c: ContenuPorte, x: ContextePorte): ResultatBrut {
  const fautes = detecterInterditsSurface(surfaceDuContenu(c), {
    actualite: c.contentType === "blog_from_rss",
    financementPublicAutorise: x.financementPublicAutorise,
  });
  if (fautes.length === 0) return OK;
  return {
    statut: "echec",
    raison: `Faute de doctrine : ${raisonInterdit(fautes[0]!.code)}`,
    preuves: fautes.map((f) => `${f.champ} : ${f.code} (« ${f.extrait} »)`),
  };
}

/** Une phrase qui parle d'une offre d'Axion-IA (nous, notre, nom d'offre, HT/TTC). */
const PHRASE_OFFRE = /axion|journ[ée]e ia|diagnostic ia|\bnotre\b|\bnos\b|\bnous\b|\bHT\b|\bTTC\b/i;
/** Les mêmes mots sans « HT » ni « TTC » : seuls jugés dans un exemple de calcul étiqueté. */
const PHRASE_OFFRE_HORS_TAXE =
  /axion|journ[ée]e[ -]ia|diagnostic[ -]ia|\bnotre\b|\bnos\b|\bnous\b|(?<!\p{L})(?:audits?|formations?|coachings?|accompagnements?|automatisations?|mises?[ -]en[ -]place|ateliers?|interventions?)(?!\p{L})/iu;
/** « offre » ferme l'exception dans le bloc et le texte avant ; toléré seul dans un titre. */
const OFFRE = /(?<!\p{L})offres?(?!\p{L})/u;
/** L'offre de l'entreprise du lecteur : seule tolérance, dans le texte avant. */
const OFFRE_DU_LECTEUR = /(?<![\p{L}'’-])(?:son|ses|leurs?) offres?(?!\p{L})/gu;
/** « Offre » mot commun (lu sans accents), tolérée dans le bloc et avant : liste fermée. */
const OFFRE_COMMUNE =
  /(?<![\p{L}-])(?:votre offre|offres? (?:commerciales?|fournisseurs?|allegees?))(?!\p{L})/gu;
/** Balises qui séparent deux textes ; toute autre balise peut couper un mot. */
const BALISE_DE_BLOC_SOURCE = String.raw`<\/?(?:h[1-6]|p|li|ul|ol|td|th|tr|table|thead|tbody|tfoot|caption|div|section|article|aside|header|footer|main|nav|dd|dt|dl|blockquote|figure|figcaption|hr)\b[^>]*>`;

/*
 * « Atelier », lieu de travail du lecteur, jugé PHRASE PAR PHRASE : sa phrase contient un mot de
 * production (liste FERMÉE) ou une ancienne tournure admise, et aucun signe d'atelier vendu. Seul
 * le mot « atelier(s) » est alors retiré : tout autre nom d'offre ferme toujours. Au doute, on garde.
 * Tous les motifs se lisent sans accents, en minuscules.
 */
const MOT_DE_PRODUCTION =
  /(?<![\p{L}-])(?:pieces?|(?:series?|lots?)(?! (?:de |d['’])ateliers?)|machines?|reglages?|usinages?|usin(?:e|es|ent|er)|operat(?:eurs?|rices?)|matieres?(?<!en matiere)|outillages?|fabrications?|fabriqu(?:e|es|ent|er)|produi(?:re|t|sent)|menuiseries?|ebenisterie|mecanique|chaudronnerie|soudures?|soudage|decoup(?:e|es|ent|er)|pliage|assemblage|imprimerie|imprim(?:e|es|ent|er)|tirages?|couture|retouches?|ourlets?|carrosserie|reparations?|repar(?:e|es|ent|er)|vehicules?|temps de cycle|postes? de travail)(?![\p{L}])/u;
/** Tournures admises sans mot de production, en tête de phrase : liste FERMÉE. */
const TOURNURE_DE_LIEU =
  /^\P{L}*(?:un atelier chiffre son devis|beaucoup d['’]ateliers chiffrent|chaque atelier fixe (?:le sien|la sienne|son taux|sa marge|son coefficient)|dans les ateliers,)(?![\p{L}-])/u;
/** Signes d'un atelier vendu dans la phrase (les mots maison sont jugés par `MOTS_MAISON`). */
const SIGNES_DE_VENTE: ReadonlyArray<RegExp> = [
  /(?<!\p{L})(?:ia|intelligence artificielle|formations?|decouvertes?|initiation|gratuite?s?|offerte?s?|tarifs?|duree|programme|stages?|particip\p{L}*|venez|rejoignez|factur\p{L}*|rendez[ -]vous|contact\p{L}*|en ligne|(?:machine|deep)[ -]learning|chatgpt|copilot|prompts?)(?!\p{L})/u,
  // Atelier nommé, qualifié ou destiné à un public : un produit, pas un lieu.
  /^\P{L}*ateliers?(?!\p{L})|(?<!\p{L})(?:cet|ces) ateliers?(?!\p{L})|ateliers? ?(?:[«"“]|(?:pour|sur|autour|consacre|dedie|destine|pratique|thematique|collectif|interactif|d['’]une? (?:demi[ -])?(?:journee|jour|heure)|d['’]\d)(?!\p{L}))/u,
  // Un prix collé à l'atelier.
  /ateliers? (?:coute(?:nt)?|vaut|valent|est a |a partir|vendus?|propose)/u,
  /ateliers?(?!\p{L})[^.!?]{0,60}(?<!\p{L})(?:coute(?:nt)?|vaut|valent|c['’]est) \d/u,
  /(?<!\p{L})(?:prix|tarifs?|montant) (?:de l['’]|des |d['’]un |de cet )ateliers?/u,
  /ateliers?(?!\p{L})[^:.!?]{0,60}(?::|,|\(|(?<!\p{L})(?:a|pour|des|=)) ?\d[\d .,]*(?:€|eur)/u,
  /(?<!\p{L})(?:pour|a|des) \d[\d .,]*(?:€|euros?)(?: (?:ht|ttc))?,? (?:(?:un|cet) |l['’])ateliers?(?!\p{L})/u,
  /(?:€|euros?)(?: (?:ht|ttc))? (?:la place|par (?:personne|tete|inscrit))(?!\p{L})/u,
  // Ouvert à un public, d'une durée de séance, ou « comptez ».
  /ateliers?(?!\p{L})[^.!?]{0,60}(?<!\p{L})(?:comptez|ouverte?s? (?:a|au|aux)|dirigeante?s|matinee|apres-midi|soiree|de \d+ ?(?:h|heures?|jours?))(?!\p{L})/u,
  /(?:€|euros?)(?: ?(?:ht|ttc))? ?(?:\/|par |pour (?:un |chaque |l['’])|l['’])(?:(?:un|chaque) |l['’])?ateliers?(?!\p{L})/u,
];
/** Vocabulaire d'un atelier vendu : un seul dans le texte, et rien n'est retiré. */
const ATELIER_VENDU =
  /(?<!\p{L})(?:participants?|stagiaires?|inscri|reserv|anim(?:e|es|ee|ees|ation|ateurs?|atrices?)(?!\p{L})|seances?|billets?|places? limitees?)/u;
/** Fin de phrase ou de bloc dans un texte ou un HTML brut ; gardée par le découpage. */
const FIN_DE_PHRASE = new RegExp(`((?<=[.!?…])\\s+|${BALISE_DE_BLOC_SOURCE})`, "i");

/** La phrase, telle que lue par le visiteur, désigne-t-elle un lieu de travail ? */
function estUnLieuDeTravail(phrase: string): boolean {
  const lue = texteLu(phrase);
  if (lue === null) return false;
  const lu = comparable(lue).replace(/\s+/g, " ");
  return (
    (MOT_DE_PRODUCTION.test(lu) || TOURNURE_DE_LIEU.test(lu)) &&
    !MOTS_MAISON.test(lu) &&
    !SIGNES_DE_VENTE.some((signe) => signe.test(lu))
  );
}

/** Le texte sans les emplois « lieu de travail » ; tel quel s'il parle d'un atelier vendu. */
const sansLieuDeTravail = (texte: string): string =>
  ATELIER_VENDU.test(comparable(texte))
    ? texte
    : texte
        .split(FIN_DE_PHRASE)
        .map((phrase) =>
          // « Atelier » dans une balise (titre, alt, lien) : on ne retire rien de la phrase.
          !/<[^>]*atelier/i.test(phrase) && estUnLieuDeTravail(phrase)
            ? phrase.replace(/(?<!\p{L})ateliers?(?![\p{L}-])/giu, " ")
            : phrase,
        )
        .join("");

/*
 * Notre prestation décrite sans la nommer (« une journée dans vos locaux », « 950 € HT la
 * journée ») : le seul prix qu'on affiche est celui d'une journée sur place. Lu sans accents.
 */
/** Une journée vendue par son lieu ou par l'IA : ferme dans le bloc, ses titres et avant lui. */
const JOURNEE_SUR_PLACE =
  /(?<!\p{L})(?:vos locaux|(?:journees?|jours?)(?!\p{L})[^.!?]{0,40}(?<!\p{L})(?:chez vous|sur (?:place|site)|dans (?:votre|vos) \p{L}+)|journees?(?: [\p{L}'’-]+){0,2}[ -]ia)(?!\p{L})/u;
/** « La journée », « /journée », « journée : », sauf « dans la journée » et « journée de travail ». */
const PRIX_A_LA_JOURNEE =
  /(?<!\p{L})(?:(?<!dans )(?:la|une|par|votre|cette|chaque) (?:demi[ -])?journee(?! de | d['’])|(?<!dans la )journee (?:a|:)|journee d(?:e |['’])(?:conseil|decouverte|presence|diagnostic|immersion|cadrage|expertise|demonstration))(?!\p{L})|\/ ?(?:demi[ -])?journee/u;

/*
 * Paragraphe qui SUIT un exemple étiqueté : un nom d'offre peut y désigner le service de
 * l'entreprise du lecteur. Motifs appliqués au texte sans accents, en minuscules.
 */
/** (a) Mots de la maison. */
const MOTS_MAISON = /axion|journee[ -]ia|diagnostic[ -]ia|\b(?:nous|notre|nos)\b/;
/** (b) Noms d'offre, et les seuls mots admis juste devant chacun d'eux. */
const NOMS_OFFRE =
  /(?<!\p{L})(?:audits?|formations?|coachings?|accompagnements?|automatisations?|mises?[ -]en[ -]place|ateliers?|interventions?)(?!\p{L})/gu;
const ARTICLE_INDEFINI_DEVANT = /(?<![\p{L}'’-])(?:un|une) $/u;
/** (c) Devise ou taxe écrite. */
const DEVISE_OU_TAXE = /€|(?<!\p{L})(?:eur|euros?|ht|ttc)(?!\p{L})/u;
/** (d) Renvoi à une offre dont on vient de parler. */
const RENVOIS = /de ce (?:type|genre)|comme (?:celle|celui|celles|ceux)[ -]ci|similaire|identique/;
/** (e) Appel à agir. */
const APPELS_A_AGIR =
  /(?<!\p{L})(?:reserv|inscri|contact|(?:devis|rendez[ -]vous|en[ -]ligne)(?!\p{L}))/u;

/** Sans accents, en minuscules, traits d'union ramenés au trait simple (espaces : `texteDe`). */
const comparable = (texte: string): string =>
  texte
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[\u2010\u2011]/g, "-");

/** Mot maison ou nom d'offre, lu tel quel puis sans accents. */
const parleDeLaMaison = (texte: string): boolean => {
  const lu = sansLieuDeTravail(texte);
  return PHRASE_OFFRE_HORS_TAXE.test(lu) || PHRASE_OFFRE_HORS_TAXE.test(comparable(lu));
};

/** Reste-t-il un « offre » une fois retirés les emplois communs ? */
const resteUneOffre = (texte: string): boolean =>
  OFFRE.test(comparable(texte).replace(OFFRE_COMMUNE, " "));

/** Dans le bloc : un mot maison, une offre, ou une journée vendue ferme l'exception. */
const fermeDansLeBloc = (texte: string): boolean =>
  parleDeLaMaison(texte) ||
  resteUneOffre(texte) ||
  JOURNEE_SUR_PLACE.test(comparable(texte)) ||
  PRIX_A_LA_JOURNEE.test(comparable(texte));

/**
 * Vrai si le paragraphe suivant laisse l'exception ouverte : aucun mot d'offre, ou seulement des
 * noms d'offre tous introduits par « un » ou « une », sans mot maison, montant, renvoi ni appel à
 * agir. Au moindre doute : faux.
 */
function paragrapheSuivantTolere(texte: string): boolean {
  const lu = comparable(sansLieuDeTravail(texte));
  const maison = MOTS_MAISON.test(lu);
  const noms = [...lu.matchAll(NOMS_OFFRE)];
  if (!maison && noms.length === 0) return true;
  return (
    !maison &&
    noms.every((nom) => ARTICLE_INDEFINI_DEVANT.test(lu.slice(0, nom.index))) &&
    lireMontants(texte)?.length === 0 &&
    !DEVISE_OU_TAXE.test(lu) &&
    !RENVOIS.test(lu) &&
    !APPELS_A_AGIR.test(lu)
  );
}

const BLOC_EXEMPLE = /<!--apport:A-->([\s\S]*?)<!--\/apport-->/g;
const ETIQUETTE_EXEMPLE = /exemple type, non tiré d['’]un client réel/i;
const texteVisible = (html: string): string =>
  texteDe(sansBalisesEnLigne(nettoyer(html))).replace(/\s+/g, " ");
/** Le bloc porte l'étiquette d'un exemple inventé en texte visible. */
export const porteEtiquetteExemple = (html: string): boolean =>
  ETIQUETTE_EXEMPLE.test(texteVisible(html));
/**
 * La base garde le corps SANS marqueurs (dépôt, chaîne) et les blocs à part. Remet les marqueurs
 * autour de chaque bloc `A` retrouvé à l'identique ; un bloc retouché depuis n'est pas retrouvé.
 */
function remettreMarqueursExemple(
  corps: string,
  apports: ContenuPorte["apportsConserves"],
): string {
  if (/<!--\s*apport/i.test(corps)) return corps;
  return (apports ?? [])
    .filter((a) => a.type === "A" && a.html.trim() !== "")
    .reduce(
      (html, a) => html.replace(a.html, (bloc) => `<!--apport:A-->${bloc}<!--/apport-->`),
      corps,
    );
}

/** Repères internes du début et de la fin d'un exemple étiqueté (absents de tout texte). */
const DEBUT_EXEMPLE = "\uE001";
const FIN_EXEMPLE = "\uE002";
/** Les mêmes, pour un exemple étiqueté dont l'exception est refusée. */
const DEBUT_FERME = "\uE003";
const FIN_FERME = "\uE004";

/**
 * Montants qui ont été un `priceFlat` ou un `priceMax` de `pricing.ts` et n'y sont plus (vérifiés
 * dans l'historique git du fichier, liste datée du 26/12/2026). Les montants ronds ou banals
 * retirés (880, 1200, 8000, 12000…) sont laissés de côté exprès : les bloquer refuserait des
 * exemples ordinaires. Un montant de cette liste encore défini dans `pricing.ts` reste un tarif.
 */
const ANCIENS_TARIFS_RETIRES: ReadonlyArray<number> = [
  390, 490, 590, 690, 890, 1590, 1890, 1990, 2390, 2450, 2490, 2650, 2990, 3250, 3390, 3990, 4990,
  50000,
];

/** Tous les tarifs de `pricing.ts`, paliers masqués compris, plus les anciens. */
const TARIFS_ACTUELS_OU_ANCIENS: ReadonlySet<number> = (() => {
  const set = new Set<number>([...ANCIENS_TARIFS_RETIRES, PRIX_JOURNEE_IA_OUTRE_MER_ETRANGER_HT]);
  for (const ligne of Object.values(FORMATION_PRICE_MATRIX)) {
    for (const v of Object.values(ligne)) set.add(v);
  }
  const groupes: ReadonlyArray<ReadonlyArray<PricingTier>> = [
    ...Object.values(PRICING_CATEGORIES),
    UN_A_UN_TIERS,
    [UN_A_UN_RECURRING_TIER, JOURNEE_IA_TIER],
    INTERVENTION_TIERS,
    MAINTENANCE_TIERS,
    CODAGE_TIERS,
    IMPLEMENTATION_TIERS,
    AUDIT_TIERS,
  ];
  for (const palier of groupes.flat()) {
    for (const v of [palier.priceFlat, palier.priceFlatOnsite, palier.priceMin, palier.priceMax]) {
      if (typeof v === "number") set.add(v);
    }
    for (const sous of palier.subTiers ?? []) set.add(sous.priceFlat);
  }
  return set;
})();

const sansBalisesEnLigne = (h: string): string =>
  h.replace(/<\/?(?:span|b|i|em|strong|a|u|small|mark)\b[^>]*>/gi, "");

const BALISE_DE_BLOC = new RegExp(BALISE_DE_BLOC_SOURCE, "gi");
const ENTITES_DE_LETTRES: Readonly<Record<string, string>> = {
  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  euml: "ë",
  Eacute: "É",
  Egrave: "È",
  agrave: "à",
  acirc: "â",
  Agrave: "À",
  icirc: "î",
  iuml: "ï",
  ocirc: "ô",
  ugrave: "ù",
  ucirc: "û",
  ccedil: "ç",
  Ccedil: "Ç",
  rsquo: "’",
  lsquo: "‘",
  laquo: "«",
  raquo: "»",
  hellip: "…",
  ndash: "–",
  mdash: "—",
  deg: "°",
  times: "×",
  thinsp: " ",
  ensp: " ",
  emsp: " ",
  shy: "",
  zwj: "",
  zwnj: "",
};
const INVISIBLES = /[\u00ad\u200b-\u200f\u2060\ufeff]/g;
const ENTITE_RESTANTE = /&[a-z][a-z0-9]*;/i;

/** Texte lu par le visiteur, mots recollés et entités décodées ; `null` si on ne sait pas lire. */
function texteLu(html: string): string | null {
  const decode = html
    .replace(BALISE_DE_BLOC, " ")
    .replace(/<br\b[^>]*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&([a-z]+);/gi, (e, nom: string) => ENTITES_DE_LETTRES[nom] ?? e);
  const texte = texteDe(decode).replace(INVISIBLES, "").normalize("NFC");
  return ENTITE_RESTANTE.test(texte) ? null : texte;
}

/**
 * Ce qui entoure un bloc dans son champ : `titres` (celui de sa section et ses parents, à défaut
 * le titre de l'article), `avant` (tout le texte de la section qui le précède, plus le dernier
 * paragraphe, item ou cellule non vide avant lui, titres ignorés) et `suivant` (le premier qui le
 * suit avant le titre suivant, vide s'il n'y en a pas). `null` si la structure est illisible.
 */
function contexteDuBloc(
  avant: string,
  apres: string,
  titreArticle: string,
): { readonly titres: string[]; readonly avant: string[]; readonly suivant: string } | null {
  const html = nettoyer(avant);
  if (/<!--|<script\b|<style\b/i.test(html)) return null;
  const liste = titres(html);
  if ((html.match(/<\/?h[1-6](?![0-9a-z])/gi)?.length ?? 0) !== 2 * liste.length) return null;
  const bruts: string[] = [];
  let niveau = 7;
  let sansTitres = html;
  for (const t of [...liste].reverse()) {
    sansTitres = `${sansTitres.slice(0, t.debut)} ${sansTitres.slice(t.fin)}`;
    if (t.niveau >= niveau) continue;
    niveau = t.niveau;
    bruts.push(html.slice(t.debut, t.fin));
  }
  const lusTitres = (bruts.length > 0 ? bruts : [titreArticle]).map(texteLu);
  const lus = html
    .slice(liste.at(-1)?.fin ?? 0)
    .split(BALISE_DE_BLOC)
    .map(texteLu);
  const dernier = sansTitres
    .split(BALISE_DE_BLOC)
    .map(texteLu)
    .reverse()
    .find((t) => t !== "");
  if (dernier !== undefined) lus.push(dernier);
  const suite = nettoyer(apres.split(/<h[1-6](?![0-9a-z])/i)[0] ?? "");
  if (/<!--|<script\b|<style\b/i.test(suite)) return null;
  const premier = suite
    .split(BALISE_DE_BLOC)
    .map(texteLu)
    .find((t) => t !== "");
  const suivant = premier === undefined ? "" : premier;
  const lisible = (t: string | null): t is string => t !== null;
  if (suivant === null || !lusTitres.every(lisible) || !lus.every(lisible)) return null;
  return { titres: lusTitres, avant: lus, suivant };
}

/** Les titres d'un bloc et le texte qui le précède ferment-ils l'exception ? */
const entourageFerme = (contexte: {
  readonly titres: ReadonlyArray<string>;
  readonly avant: ReadonlyArray<string>;
}): boolean =>
  contexte.titres.some((t) => parleDeLaMaison(t) || JOURNEE_SUR_PLACE.test(comparable(t))) ||
  contexte.avant.some(
    (t) =>
      parleDeLaMaison(t) ||
      JOURNEE_SUR_PLACE.test(comparable(t)) ||
      resteUneOffre(comparable(t).replace(OFFRE_DU_LECTEUR, " ")),
  );

/**
 * Entoure de repères les blocs `apport:A` qui portent l'étiquette en texte VISIBLE et aucun mot
 * d'offre : ni dans le bloc, ni dans ses titres, ni dans le texte qui le précède (« offre » :
 * cf. `OFFRE` et `OFFRE_COMMUNE`). Le paragraphe qui le suit est jugé par `paragrapheSuivantTolere`. Un bloc
 * jamais fermé, imbriqué, fautif ou au contexte illisible n'est pas repéré.
 */
function repererExemples(html: string, titreArticle: string): string {
  return html
    .replace(/[\uE001-\uE004]/g, "")
    .replace(BLOC_EXEMPLE, (entier, interieur: string, position: number, champ: string) => {
      if (/<!--\s*apport/i.test(interieur)) return entier;
      const visible = texteVisible(interieur);
      if (!ETIQUETTE_EXEMPLE.test(visible)) return entier;
      const ferme = `${DEBUT_FERME}${entier}${FIN_FERME}`;
      const contexte = contexteDuBloc(
        champ.slice(0, position),
        champ.slice(position + entier.length),
        titreArticle,
      );
      if (contexte === null) return ferme;
      const dansBloc = [visible, interieur, texteLu(nettoyer(interieur))];
      if (dansBloc.some((t) => t === null || fermeDansLeBloc(t)) || entourageFerme(contexte))
        return ferme;
      if (!paragrapheSuivantTolere(contexte.suivant)) return ferme;
      return `${DEBUT_EXEMPLE}${entier}${FIN_EXEMPLE}`;
    });
}

/**
 * Entoure des mêmes repères les blocs d'un exemple « Hypothèses de calcul » À TABLEAU (règle
 * partagée `marquerBlocsExemple`) : ses montants sont ceux du lecteur. Refusé sans tableau, dans un
 * exemple type déjà refusé, ou hors des bornes d'un exemple étiqueté : `entourageFerme` (titres et
 * texte avant), `fermeDansLeBloc` (le bloc) et `paragrapheSuivantTolere` (le vrai texte suivant).
 * Un bloc déjà dans un exemple admis n'est pas repéré une seconde fois. Dans un bloc admis, un tarif
 * actuel ou ancien et toute phrase qui nomme la maison ou une offre restent jugés.
 */
function repererHypotheses(html: string, titreArticle: string): string {
  const segments = html.split(/(?=<(?:p|li|td|h2|h3)[\s>])/i);
  const marques = marquerBlocsExemple(segments);
  const BLOC = /^<(p|li|td|h2|h3)(?=[\s>])[\s\S]*?<\/\1>/i;
  const admis = marques.map(() => false);
  for (let debut = 0; debut < segments.length; debut++) {
    if (!marques[debut] || marques[debut - 1]) continue;
    let fin = debut;
    while (marques[fin + 1]) fin += 1;
    const bloc = segments.slice(debut, fin + 1).join("");
    const precede = segments.slice(0, debut).join("");
    const jusquAuBloc = precede + bloc;
    if (precede.split(DEBUT_EXEMPLE).length > precede.split(FIN_EXEMPLE).length) continue;
    // Les repères ôtés : seuls, ils passeraient pour le texte qui suit le bloc.
    const apres = segments
      .slice(fin + 1)
      .join("")
      .replace(/[\uE001-\uE004]/g, "");
    const contexte = contexteDuBloc(precede, apres, titreArticle);
    const lu = texteLu(nettoyer(bloc));
    const refuse =
      !/<table[\s>]/i.test(bloc) ||
      jusquAuBloc.split(DEBUT_FERME).length !== jusquAuBloc.split(FIN_FERME).length ||
      bloc.includes(DEBUT_FERME) ||
      contexte === null ||
      entourageFerme(contexte) ||
      lu === null ||
      fermeDansLeBloc(lu) ||
      !paragrapheSuivantTolere(contexte.suivant);
    if (!refuse) {
      for (let k = debut; k <= fin; k++) admis[k] = !refuseLAdmission(segments[k]!);
    }
  }
  return segments
    .map((s, k) => (admis[k] ? s.replace(BLOC, `${DEBUT_EXEMPLE}$&${FIN_EXEMPLE}`) : s))
    .join("");
}

interface Phrase {
  readonly texte: string;
  /** Vrai si tout son texte est dans un exemple étiqueté qui respecte les bornes. */
  readonly exemple: boolean;
  /** Vrai si elle touche un exemple étiqueté dont l'exception est refusée. */
  readonly ferme: boolean;
}

/** Une phrase à cheval sur le bloc n'est pas dans l'exemple : elle reste jugée en entier. */
function situer(phrases: ReadonlyArray<string>): Phrase[] {
  // Profondeurs, pas des drapeaux : un repère fermé à l'intérieur d'un autre ne ferme pas l'autre.
  let dedans = 0;
  let dansFerme = 0;
  return phrases.map((brute) => {
    let exemple = true;
    let ferme = false;
    for (const morceau of brute.split(/([\uE001-\uE004])/)) {
      if (morceau === DEBUT_EXEMPLE) dedans += 1;
      else if (morceau === FIN_EXEMPLE) dedans -= 1;
      else if (morceau === DEBUT_FERME) dansFerme += 1;
      else if (morceau === FIN_FERME) dansFerme -= 1;
      else if (/[^\s.]/.test(morceau)) {
        if (!dedans) exemple = false;
        if (dansFerme) ferme = true;
      }
    }
    return { texte: brute.replace(/[\uE001-\uE004]/g, ""), exemple, ferme };
  });
}

const NOMBRE = String.raw`(?<!\d)(?:\d{1,3}(?:[ .,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d+)?)`;
const MULTIPLICATEUR = String.raw`(?:\s*(k|M|mille|milliers?|millions?)(?:\s+de|\s+d['’])?)?`;
const NOMBRE_EN_FIN = new RegExp(`(${NOMBRE})${MULTIPLICATEUR}\\s*$`, "i");
/** Premier terme d'une fourchette (« 1 900 à 2 500 € ») : un montant, lui aussi. */
const BORNE_DE_FOURCHETTE = new RegExp(
  `(${NOMBRE})${MULTIPLICATEUR}\\s*(?:à|et|ou|-|–|—|/)\\s*$`,
  "i",
);
/** Lus à tort comme premier terme : une date, un petit effectif (« groupes de 12 et 1 490 € »). */
const FAUX_PREMIERS_TERMES =
  /(?<!\d)\d{1,2}\/\d{1,2}\/\d{2,4}(?!\d)|(?<!entre\s)(?<!\d\s?)\d{1,2}\s+et\s+(?=\d)/giu;
const NOMBRE_EN_LETTRES =
  /(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|vingt|trente|quarante|cinquante|soixante|cents?|mille|milliers?|millions?|milliards?|dizaines?|centaines?)\b/i;

interface Montant {
  readonly ecrit: string;
  readonly valeur: number;
  /** Premier terme d'une fourchette : la valeur écrite contre la devise. */
  readonly borneDe?: number;
}

/** Les montants en euros d'une phrase ; `null` au moindre doute sur l'un d'eux. */
function lireMontants(phrase: string): Montant[] | null {
  if (ENTITE_RESTANTE.test(phrase) || new RegExp(INVISIBLES.source).test(phrase)) return null;
  const montants: Montant[] = [];
  for (const devise of phrase.matchAll(/€|\bEUR\b|\beuros?\b/gi)) {
    let avant = phrase.slice(0, devise.index);
    let trouve = NOMBRE_EN_FIN.exec(avant);
    if (!trouve) {
      // « en euros » n'annonce aucun montant ; un signe, un chiffre ou un nombre écrit, si.
      const proche = avant.slice(-20);
      if (/^euros?$/i.test(devise[0]) && !/\d/.test(proche) && !NOMBRE_EN_LETTRES.test(proche)) {
        continue;
      }
      return null;
    }
    let ecrit = `${avant.slice(trouve.index).trim()} ${devise[0]}`;
    let borneDe: number | undefined;
    while (trouve) {
      const [, nombre = "", multiple = ""] = trouve;
      const decimales = /[.,](\d{1,2})$/.exec(nombre)?.[1] ?? "";
      const entier = nombre.slice(0, nombre.length - (decimales ? decimales.length + 1 : 0));
      if (/^\d+[.,]\d{4,}$/.test(entier)) return null;
      const facteur = /^(?:k|mille|millier)/i.test(multiple) ? 1e3 : multiple ? 1e6 : 1;
      const valeur = Number(`${entier.replace(/\D/g, "")}.${decimales || "0"}`) * facteur;
      const arrondie = Math.round(valeur * 100) / 100;
      montants.push({ ecrit, valeur: arrondie, ...(borneDe === undefined ? {} : { borneDe }) });
      borneDe ??= arrondie;
      avant = avant.slice(0, trouve.index);
      trouve = BORNE_DE_FOURCHETTE.exec(avant);
      if (trouve) ecrit = avant.slice(trouve.index).trim();
    }
    // Un chiffre collé avant le nombre lu (« 1'200 », « 19 90 ») : lecture incertaine.
    if (/\d[\s.,'’·_]?$/.test(avant)) return null;
  }
  return montants;
}

/**
 * Les prix fautifs d'une phrase. Hors exemple : la règle commune. Dans un exemple : montant par
 * montant, tout tarif actuel ou ancien est signalé, même affiché au public. Dans un exemple refusé :
 * la règle commune, plus le premier terme d'une fourchette qui finit sur un prix affiché
 * (« de 950 à 1 490 € ») : la règle commune ne lit que le nombre écrit contre la devise.
 */
function prixFautifs({ texte, exemple, ferme }: Phrase): string[] {
  if (!PHRASE_OFFRE.test(texte)) return [];
  if (exemple && !parleDeLaMaison(texte)) {
    const montants = lireMontants(texte);
    if (montants !== null) {
      return montants.filter((m) => TARIFS_ACTUELS_OU_ANCIENS.has(m.valeur)).map((m) => m.ecrit);
    }
  }
  const bornes = ferme
    ? (lireMontants(texte.replace(FAUX_PREMIERS_TERMES, " ")) ?? []).filter(
        (m) =>
          m.borneDe !== undefined &&
          estMontantAffichable(m.borneDe) &&
          !estMontantAffichable(m.valeur),
      )
    : [];
  return [...findNonSsotPrices(texte).map((e) => e.amount), ...bornes.map((m) => m.ecrit)];
}

/** Toutes les phrases publiées, chacune située par rapport aux exemples étiquetés. */
function phrasesSituees(c: ContenuPorte): Phrase[] {
  // Chaque champ est lu à part, et chaque fin de bloc (titre, paragraphe, item…)
  // coupe la phrase : un titre « Nos offres » ne contamine pas le paragraphe suivant.
  const phrases = Object.entries(surfaceDuContenu(c))
    .filter(([k, v]) => k !== "corpsTexte" && Boolean(v))
    .map(([k, v]) =>
      k === "corps" && c.relectureHumaine === true
        ? remettreMarqueursExemple(v as string, c.apportsConserves)
        : (v as string),
    )
    .flatMap((v) =>
      texteDe(
        nettoyer(repererHypotheses(repererExemples(v, c.titre), c.titre)).replace(
          /<\/(?:h[1-6]|p|li|td|th|tr|dd|dt|blockquote|figcaption|div|section)\s*>/gi,
          "$&. ",
        ),
      ).split(/(?<=[.!?])\s+/),
    );
  // Les repères ne traversent pas un champ : chaque bloc repéré est ouvert et fermé dans le sien.
  return situer(phrases);
}

/**
 * B03 : prix d'une offre d'Axion-IA lus dans `pricing.ts` (via `price-gate`).
 * Le contrôle se fait PHRASE PAR PHRASE : seule une phrase qui parle d'Axion-IA
 * (nous, notre, nom d'offre, HT/TTC) est comparée à la source unique. « Une aide de
 * 5 000 € » ou « l'abonnement ChatGPT coûte 25 € » ne portent pas sur Axion-IA et
 * relèvent de B02 (Q3) : sinon faux positifs massifs (cf. content-gen-worker, contrôle
 * déjà retiré des fautes dures pour cette raison). Chaque phrase est jugée à part :
 * un même montant licite dans une phrase ne couvre pas la phrase suivante.
 * Limite assumée : le prix d'une offre écrit sans aucun de ces mots dans sa phrase
 * n'est pas jugé ici (B02, Q3). Les durées et le programme de la Journée IA arrivent ensuite.
 * Exception bornée : dans un bloc `<!--apport:A-->` étiqueté « Exemple type, non tiré d'un client
 * réel », « HT » ou « TTC » seul ne fait pas une offre maison, si TOUT ceci est vrai : bloc bien
 * ouvert et fermé ; aucun mot d'offre (nous, notre, nom d'offre) dans le bloc, les titres de sa
 * section ni le texte qui le précède ; pas de « offre » dans le bloc ni ce texte (sauf « votre
 * offre », « offre commerciale / fournisseur / allégée », et « son offre », « leur offre » avant) ; dans le paragraphe qui le suit, rien de
 * plus que des noms d'offre génériques (« un accompagnement », cf. `paragrapheSuivantTolere`) ;
 * aucune journée vendue dans le bloc, ses titres ou avant lui (cf. `JOURNEE_SUR_PLACE`,
 * `PRIX_A_LA_JOURNEE`) ;
 * montant qui n'est aucun tarif actuel ou ancien. « Atelier » lieu de travail du lecteur
 * (cf. `sansLieuDeTravail`) n'est pas un nom d'offre. Au moindre doute, pas d'exception.
 * Le corps en base a perdu ses marqueurs : sans relecture humaine (publication automatique),
 * l'exception ne s'applique pas, et c'est VOULU. `relectureHumaine` les remet (approbation).
 */
export function evaluerB03(c: ContenuPorte): ResultatBrut {
  const ecarts = phrasesSituees(c).flatMap(prixFautifs);
  if (ecarts.length === 0) return OK;
  return {
    statut: "echec",
    raison: "Un prix écrit ne correspond à aucun tarif de la source unique.",
    preuves: ecarts,
  };
}

/** Les phrases qui font échouer B03 et leurs montants, pour les citer. Même lecture que `evaluerB03`. */
export function prixEnCause(
  c: ContenuPorte,
): Array<{ readonly phrase: string; readonly montants: ReadonlyArray<string> }> {
  return phrasesSituees(c).flatMap((p) => {
    const montants = prixFautifs(p);
    return montants.length > 0 ? [{ phrase: p.texte.trim(), montants }] : [];
  });
}

export interface MontantsDExemple {
  readonly phrase: string;
  /** Montants absents de la grille des tarifs ; vide si l'un d'eux est illisible. */
  readonly montants: ReadonlyArray<string>;
}

/**
 * Chaque phrase d'un exemple étiqueté, admis ou refusé, qui porte un montant absent de la grille
 * des tarifs, à montrer au relecteur : sans « HT » ni « TTC », B03 ne la juge pas. Ne bloque rien.
 */
export function montantsDesExemples(c: ContenuPorte): MontantsDExemple[] {
  return phrasesSituees(c)
    .filter((p) => p.exemple || p.ferme)
    .flatMap(({ texte }) => {
      const lus = lireMontants(texte);
      const montants = (lus ?? [])
        .filter((m) => !estMontantAffichable(m.valeur))
        .map((m) => m.ecrit);
      return lus === null || montants.length > 0 ? [{ phrase: texte.trim(), montants }] : [];
    });
}
