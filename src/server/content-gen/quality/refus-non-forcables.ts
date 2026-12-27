/**
 * Points qu'AUCUNE approbation ne franchit (ni normale, ni groupée, ni « Approuver quand même ») :
 * un prix Axion hors grille (B03), une promesse de financement (OPCO, CPF, Qualiopi), une
 * certification de la maison et un texte caché (B15). Il faut corriger le texte, puis approuver.
 *
 * Un seul contrôle propre à ce module, le prix de la maison écrit sans « HT » (`prixDeLaMaison`),
 * comparé à la grille de `price-gate`. Pour le reste, ce module appelle `evaluerB03`, `evaluerB15` et
 * `controlerSurfacePublication` sur le texte ACTUEL, puis retrouve la phrase à citer.
 * Un contrôle qui ne peut pas être fait n'est jamais compté comme réussi.
 */

import { detecterInterdits, type CodeInterdit } from "@/lib/contenu/interdits-publication";
import {
  evaluerB03,
  montantsDesExemples,
  surfaceDuContenu,
} from "@/server/content-gen/porte-qualite/criteres/doctrine";
import { evaluerB15 } from "@/server/content-gen/porte-qualite/criteres/texte-cache";
import { nettoyer, texteDe, titres } from "@/server/content-gen/porte-qualite/html";
import { contenuDepuisSortie } from "@/server/content-gen/porte-qualite/observation";
import { controlerSurfacePublication } from "@/server/content-gen/quality/barrieres-publication";
import { financementPublicAutoriseAujourdhui } from "@/server/content-gen/quality/doctrine-check";
import { findNonSsotPrices } from "@/server/content-gen/quality/price-gate";

export type NatureRefus = "prix" | "financement" | "certification" | "texte_cache" | "incalculable";

export interface PointNonForcable {
  readonly nature: NatureRefus;
  /** Phrase à corriger (texte brut, jamais du HTML) ; `null` si elle ne peut pas être isolée. */
  readonly phrase: string | null;
  readonly motif: string;
}

const CODES_FINANCEMENT: ReadonlySet<string> = new Set<CodeInterdit>([
  "qualiopi",
  "cpf",
  "financement-100",
  "financement-public",
  "numero-legal",
]);

const MOTIF_PRIX = "Prix d'une offre Axion-IA.com qui n'est pas dans la grille des tarifs";
const MOTIF_FINANCEMENT = "Promesse ou mention de financement interdite (OPCO, CPF, Qualiopi)";
const MOTIF_ADRESSE =
  "Mention de financement interdite (OPCO, CPF, Qualiopi) dans l'adresse de la page, endroit « Adresse de la page (slug) »";
const MOTIF_CERTIFICATION = "Certification, label ou agrément qu'Axion-IA.com n'a pas";
const MOTIF_CACHE = "Texte caché au lecteur, ou consigne adressée aux intelligences artificielles";
const MOTIF_ILLISIBLE =
  "Les contrôles de prix, de financement et de texte caché ne peuvent pas être faits : le corps de l'article est illisible";

const MAX_PHRASE = 300;

const court = (t: string): string => (t.length > MAX_PHRASE ? `${t.slice(0, MAX_PHRASE)}…` : t);
const sansEspaces = (t: string): string => t.replace(/\s+/g, " ").trim();

export const sansAccents = (t: string): string =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘]/g, "'");

/** La maison nommée : Axion, ou une de ses offres à nom propre. */
const NOM_MAISON = /axion|journees?[ -]ia|diagnostics?[ -]ia/;
const PRONOM_MAISON = /\b(?:nous|notre|nos)\b/;
/** Sujet qui renvoie à la phrase précédente (« Il coûte », « Comptez »). */
const SUJET_RENVOI = /\b(?:il|elle|ils|elles|comptez|prevoyez|tablez|budgetez|envisagez)\b/;
/** Ce qui, avec « nos / notre », fait d'un intertitre celui des prix de la maison. */
const MOT_OFFRE =
  /\b(?:offres?|tarifs?|prix|forfaits?|formules?|prestations?|services?|devis|audits?|formations?|accompagnements?|interventions?|ateliers?)\b/;

/**
 * La phrase nomme-t-elle la maison ? Au moindre doute, oui : un prix que B03 met en échec ne part
 * pas. « HT » ou « TTC » seuls ne suffisent pas.
 */
function nommeLaMaison(phrase: string): boolean {
  const t = sansAccents(phrase);
  return NOM_MAISON.test(t) || PRONOM_MAISON.test(t);
}

function intertitreDeLaMaison(titre: string): boolean {
  const t = sansAccents(titre);
  return NOM_MAISON.test(t) || (PRONOM_MAISON.test(t) && MOT_OFFRE.test(t));
}

interface PhraseSituee {
  readonly phrase: string;
  readonly maison: boolean;
}

/** Chaque phrase d'un texte, jugée avec la précédente quand son sujet y renvoie. */
function situer(phrases: ReadonlyArray<string>, sousIntertitre: boolean): PhraseSituee[] {
  return phrases.map((phrase, i) => {
    let j = i;
    while (!nommeLaMaison(phrases[j]!) && j > 0 && SUJET_RENVOI.test(sansAccents(phrases[j]!))) {
      j--;
    }
    return { phrase, maison: sousIntertitre || nommeLaMaison(phrases[j]!) };
  });
}

interface Section {
  readonly html: string;
  /** Sous un intertitre de la maison (« Notre offre »). */
  readonly maison: boolean;
  /** Sous un intertitre de la maison qui annonce des prix (« Nos tarifs »). */
  readonly prix: boolean;
}

/** Le corps, découpé par intertitres : un prix sous « Nos tarifs » est un prix de la maison. */
function sectionsDe(corpsHtml: string): Section[] {
  const html = nettoyer(corpsHtml).replace(
    /<\/?(?:span|b|i|em|strong|a|u|small|mark)\b[^>]*>/gi,
    "",
  );
  const pile: { niveau: number; maison: boolean; prix: boolean }[] = [];
  const sections: Section[] = [];
  const ajouter = (morceau: string): void => {
    sections.push({
      html: morceau,
      maison: pile.some((t) => t.maison),
      prix: pile.some((t) => t.prix),
    });
  };
  let fin = 0;
  for (const t of titres(html)) {
    ajouter(html.slice(fin, t.debut));
    while (pile.length > 0 && pile[pile.length - 1]!.niveau >= t.niveau) pile.pop();
    const maison = intertitreDeLaMaison(t.texte);
    pile.push({
      niveau: t.niveau,
      maison,
      prix: maison && /\b(?:tarifs?|prix)\b/.test(sansAccents(t.texte)),
    });
    ajouter(html.slice(t.debut, t.fin));
    fin = t.fin;
  }
  ajouter(html.slice(fin));
  return sections;
}

function corpsSitue(sections: ReadonlyArray<Section>): PhraseSituee[] {
  const lues = sections.flatMap((s) => phrasesDe(s.html).map((phrase) => ({ phrase, ...s })));
  const situees = situer(
    lues.map((l) => l.phrase),
    false,
  );
  return situees.map((s, i) => (lues[i]!.maison ? { ...s, maison: true } : s));
}

/*
 * Prix de la maison, SANS passer par B03 (qui ignore une phrase sans Axion, nous, HT ou TTC).
 * Un montant hors grille n'est retenu que s'il est PRÉSENTÉ comme un prix ET rattaché à la maison.
 * Tous les motifs lisent un texte sans accents, en minuscules (`sansAccents`).
 */

const OFFRE = String.raw`(?:offres?|forfaits?|formules?|prestations?|services?|devis|audits?|formations?|accompagnements?|interventions?|ateliers?|journees?|missions?|coachings?|seances?|diagnostics?|automatisations?|mises? en place|programmes?)`;
const PRIX = String.raw`(?:prix|tarifs?|couts?)`;
const CITE_OFFRE = new RegExp(String.raw`\b${OFFRE}\b`);
/** « nos clients », « notre avis » : la maison parle, mais pas de son offre. */
const NOTRE_AUTRE =
  /\b(?:notre|nos)\s+(?:clients?|clientes?|lecteurs?|voisins?|concurrents?|fournisseurs?|partenaires?|avis|conseils?|exemples?|enquetes?|etudes?|releves?|analyses?|comparatifs?|tableaux?|secteurs?|pays|regions?|marches?)\b/g;
const OFFRE_MAISON = new RegExp(
  String.raw`\b(?:notre|nos)\s+(?:[\w-]+\s+)?(?:${OFFRE}|${PRIX})\b|\b${OFFRE}(?:\s+[\w'-]+){0,3}\s+(?:d'|de |chez |par )?axion|\bjournees?[ -]ia\b|\b(?:nous|axion-?ia(?:\.com)?)\s+(?:vous\s+)?(?:factur|demand)(?:ons|e)\b`,
);
const MAISON_PROPOSE =
  /(?:\bnous\s+|axion-?ia(?:\.com)?\s+)(?:vous\s+)?(?:propos|offr|vend|realis|assur|anim)(?:ons|e)\b/;
const MARQUE_TIERS =
  /\b(?:copilot|chatgpt|gpt|openai|gemini|claude|anthropic|mistral|microsoft|google|perplexity|midjourney|notion|zapier|n8n|hubspot|salesforce|odoo|pennylane|deepl|canva|slack|amazon|aws|azure|apple|meta)\b/;
const TIERS =
  /\b(?:fournisseurs?|editeurs?|prestataires?|concurrents?|concurrences?|confreres?|cabinets?|consultants?|agences?|logiciels?|outils?|abonnements?|licences?|marches?|vendeurs?|revendeurs?|exemples?|imagin(?:ons|ez)|suppos(?:ons|ez))\b|\bnous\s+(?:avons\s+)?(?:utilis|recommand|conseill|test|compar|relev|constat|observ|analys|achet|pay)/;
/** Le montant suit ou annonce autre chose qu'un prix : gain, chiffre d'affaires, salaire, aide… */
const PAS_UN_PRIX =
  /economi|\bgagn|\bgains?\b|recuper|\brapport(?:e|ent|er|ait)\b|reduit|reduire|reduction|\bbaiss|diminu|\bpert|\bperd|chiffres? d'affaires|\bca\b|\bmarges?\b|benefice|salaire|\bsmic\b|remuner|\baides?\b|subvention|credit d'impot|amende|sanction|\bseuils?\b|plafond|\brevendu|\bachete/g;
const APRES_PAS_UN_PRIX =
  /^\s*(?:(?:de|d'|en)\s*)?(?:[\w-]+\s+)?(?:economi|gains?\b|benefice|marges?\b|chiffres? d'affaires|ca\b|factures?\b|aides?\b|subvention|amende|salaire|pertes?\b|revenus?\b|ventes?\b)/;
/** Complément qui fait d'un prix celui d'autre chose : « le coût d'une erreur ». */
const COMPLEMENT_ETRANGER = String.raw`(?:\s+(?!est\b|sont\b)[\w-]+)?\s+(?:d'|de\s+|du\s+|des\s+)(?!\d|base\b|depart\b|l'ordre\b|(?:(?:l'|la\s+|cet\s+|cette\s+|ce\s+|une?\s+|notre\s+|nos\s+|chaque\s+)?(?:[\w-]+\s+)?${OFFRE}\b)|axion)`;
const NOM_DE_PRIX = new RegExp(
  String.raw`(?<!\b(?:vos|votre|leurs|ses|mes|mon)\s)\b${PRIX}\b(?!${COMPLEMENT_ETRANGER})`,
  "g",
);
const NOM_DE_PRIX_AFFIRME = new RegExp(
  String.raw`${NOM_DE_PRIX.source}[^.]*?(?::|=|\b(?:est|sont|sera|reste|fixe|s'eleve|demarre|commence)\b)`,
  "g",
);
const VERBE_DE_PRIX =
  /(?<!\bnous )\bcout(?:e|ent|era|eront|erait)\b|\bcomptez\b|\b(?:nous|on|est|sont|axion-?ia(?:\.com)?)\s+(?:vous\s+)?factur(?:ons|e|ee|es|ees)\b|\ba partir de\s*$/g;
/** « Notre audit : 3 500 € », « Nous demandons 3 500 € » : le montant suit l'offre elle-même. */
const OFFRE_PUIS_MONTANT = new RegExp(
  String.raw`(?:\b(?:notre|nos)\s+(?:[\w-]+\s+)?${OFFRE}(?:\s+[\w-]+){0,3}\s*(?::|=|\best a|\ba|\bpour)|\bnous (?:vous )?demandons)\s*$`,
);
/** Sujet étranger devant « coûte » : « une panne coûte ». */
const AUTRE_SUJET_COUTE =
  /\b(?:une?|chaque|les?|la|des|l'|cette|cet|ce)\s*[\w-]+(?:\s+[\w'-]+){0,3}\s+cout(?:e|ent|era|eront|erait)\b/;
const RENVOI_DE_PRIX = new RegExp(
  String.raw`\b(?:son|ce|le|ces|les)\s+${PRIX}\b(?!${COMPLEMENT_ETRANGER})|^(?:prix|tarif|cout|a partir de)\b|\b(?:l'|la |cet |cette |ce )${OFFRE}\b`,
);
/** Phrase intermédiaire qui ouvre un autre sujet : « Une imprimante est utile. » */
const NOUVEAU_SUJET = /^(?:une?|des|les?|la|l'|chaque)\s*[\w-]/;
const SUITE_DE_L_OFFRE = new RegExp(
  String.raw`\b(?:${OFFRE}|${PRIX}|rapports?|restitutions?|jours?|heures?|duree|livrables?|echanges?|equipe)\b`,
);

type Rattachement = "maison" | "tiers" | "neutre";

function rattacher(texte: string): Rattachement {
  const t = texte.replace(NOTRE_AUTRE, " ");
  if (OFFRE_MAISON.test(t)) return "maison";
  if (MARQUE_TIERS.test(t)) return "tiers";
  if (MAISON_PROPOSE.test(t)) return "maison";
  if (TIERS.test(t)) return "tiers";
  return NOM_MAISON.test(t) || PRONOM_MAISON.test(t) ? "maison" : "neutre";
}

const derniere = (re: RegExp, t: string): number => [...t.matchAll(re)].at(-1)?.index ?? -1;

/** Le morceau de phrase dit-il que le montant qui le suit est un prix ? `null` : il ne dit rien. */
function annonceUnPrix(morceau: string): boolean | null {
  const autre = derniere(PAS_UN_PRIX, morceau);
  const verbe = derniere(VERBE_DE_PRIX, morceau);
  if (verbe >= 0 && AUTRE_SUJET_COUTE.test(morceau) && !CITE_OFFRE.test(morceau)) return false;
  if (Math.max(verbe, derniere(NOM_DE_PRIX_AFFIRME, morceau)) > autre) return true;
  if (OFFRE_PUIS_MONTANT.test(morceau)) return true;
  if (autre >= 0) return false;
  return derniere(NOM_DE_PRIX, morceau) >= 0 ? true : null;
}

interface MontantHorsGrille {
  /** Texte qui précède, depuis le montant d'avant. */
  readonly avant: string;
  readonly apres: string;
}

function horsGrille(texte: string): MontantHorsGrille[] {
  let fin = 0;
  return findNonSsotPrices(texte).flatMap(({ amount }) => {
    const debut = texte.indexOf(amount, fin);
    if (debut < 0) return [];
    const avant = texte.slice(fin, debut);
    fin = debut + amount.length;
    return [{ avant, apres: texte.slice(fin) }];
  });
}

/** La phrase (sans accents) présente-t-elle un montant hors grille comme un prix de la maison ? */
function affichePrixMaison(t: string, rattachement: Rattachement, sousTarifs: boolean): boolean {
  return horsGrille(t).some(({ avant, apres }) => {
    if (APRES_PAS_UN_PRIX.test(apres)) return false;
    const morceaux = avant.split(/[,;()]|\b(?:mais|alors que|tandis que|quand|lorsque|si)\b/);
    for (const morceau of morceaux.reverse()) {
      const prix = annonceUnPrix(morceau);
      if (prix === false) return false;
      if (prix === null) continue;
      const proche = rattacher(morceau);
      return (proche === "neutre" ? rattachement : proche) === "maison";
    }
    return sousTarifs && rattachement === "maison";
  });
}

/** Rattachement d'une phrase neutre par renvoi à ce qui précède. */
function parRenvoi(textes: ReadonlyArray<string>, i: number): Rattachement {
  const t = textes[i]!;
  const avant = textes[i - 1];
  // « Combien coûte l'audit ? » « 3 500 €. »
  const reponse = avant !== undefined && /\?$/.test(avant) && annonceUnPrix(avant) === true;
  if (!SUJET_RENVOI.test(t) && !RENVOI_DE_PRIX.test(t) && !reponse) return "neutre";
  for (let j = i - 1; j >= Math.max(0, i - 5); j--) {
    const precedente = textes[j]!;
    const r = rattacher(precedente);
    if (r !== "neutre") return r;
    if (NOUVEAU_SUJET.test(precedente) && !SUITE_DE_L_OFFRE.test(precedente)) return "neutre";
  }
  return "neutre";
}

function prixDansPhrases(
  lues: ReadonlyArray<{ phrase: string; maison: boolean; prix: boolean }>,
): string[] {
  const textes = lues.map((l) => sansAccents(l.phrase));
  return lues.flatMap((l, i) => {
    const t = textes[i]!;
    let r = rattacher(t);
    if (r === "neutre") r = l.maison ? "maison" : parRenvoi(textes, i);
    // Réponse nue à une question de prix : le montant n'a pas d'autre annonce que la question.
    const question = i > 0 && /\?$/.test(textes[i - 1]!) && annonceUnPrix(textes[i - 1]!) === true;
    return affichePrixMaison(t, r, l.prix || question) ? [l.phrase] : [];
  });
}

/** Une ligne de tableau se lit comme une seule phrase ; la cellule du prix est citée. */
function prixDansTableau(table: string, section: Section): string[] {
  const lignes = [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<\/tr|<tr\b|<\/table|$)/gi)].map((l) =>
    [...l[1]!.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)(?=<\/t[dh]|<t[dh]\b|$)/gi)].map((c) =>
      sansEspaces(texteDe(c[1]!)),
    ),
  );
  const entetes = (lignes[0] ?? []).map(sansAccents);
  return lignes.flatMap((cellules, rang) => {
    const textes = cellules.map(sansAccents);
    const ligne = rattacher(textes.join(" . "));
    return cellules.filter((_, i) => {
      const t = textes[i]!;
      const entete = rang > 0 ? (entetes[i] ?? "") : "";
      const colonne = rattacher(entete);
      const maison =
        ligne === "maison" ||
        (ligne === "neutre" && (colonne === "maison" || (section.maison && colonne !== "tiers")));
      if (!maison || rattacher(t) === "tiers") return false;
      // Une cellule courte (« Gain annuel ») dit ce que mesure la ligne.
      const titresDeCase = [
        entete,
        ...textes.filter((x, j) => j !== i && x.split(" ").length <= 4),
      ];
      const autreChose = [t, ...titresDeCase].some(
        (x) => derniere(PAS_UN_PRIX, x) >= 0 && annonceUnPrix(x) !== true,
      );
      return !autreChose && horsGrille(t).length > 0;
    });
  });
}

function prixDeLaMaison(sections: ReadonlyArray<Section>, champs: ReadonlyArray<string>): string[] {
  const TABLEAU = /<table\b[\s\S]*?(?:<\/table\s*>|$)/gi;
  const lues = sections.flatMap((s) =>
    phrasesDe(s.html.replace(TABLEAU, " ")).map((phrase) => ({ ...s, phrase })),
  );
  return [
    ...prixDansPhrases(lues),
    ...sections.flatMap((s) =>
      [...s.html.matchAll(TABLEAU)].flatMap((m) => prixDansTableau(m[0], s)),
    ),
    ...champs.flatMap((c) =>
      prixDansPhrases(phrasesDe(c).map((phrase) => ({ phrase, maison: false, prix: false }))),
    ),
  ];
}

/** Le verbe de gain est juste devant le montant : « économisé près de » 3 500 euros. */
const GAIN_DEVANT =
  /\b(?:economis|gagn|recuper)\w*\s+(?:(?:environ|pres de|jusqu'a|plus de|au moins|en moyenne)\s+)?$/;
/**
 * « Notre client a économisé 3 500 euros » : un gain, sans aucun mot de prix, n'est pas un prix.
 * On juge chaque montant, pas la phrase : « Pour 3 500 €, nous vous faisons gagner dix heures »
 * reste un prix.
 */
function gainSansPrix(phrase: string): boolean {
  const t = sansAccents(phrase);
  const montants = horsGrille(t);
  return (
    montants.length > 0 &&
    montants.every(({ avant }) => GAIN_DEVANT.test(avant)) &&
    !/\b(?:ht|ttc|prix|tarifs?|cout\w*|comptez|devis|a partir de|factur(?:e|ons|ee|ees))\b/.test(t)
  );
}

/** « Nous sommes un organisme certifié » : sujet = la maison, jamais un tiers. */
const CERTIFICATION_MAISON =
  /\b(?:axion-?ia(?:\.com)?|nous|notre (?:cabinet|equipe|organisme|entreprise)(?: de formation)?)\s+(?:sommes|est|avons ete|a ete)\s+(?:(?:officiellement|bien|desormais|aussi|egalement)\s+)?(?:(?:un|une)\s+)?(?:(?:organisme|centre|cabinet|entreprise|prestataire|societe)\s+)?(?:(?:de|en)\s+formation\s+)?(?:(?:officiellement|bien|desormais|aussi|egalement)\s+)?(?:certifie|agree|labellise|accredite|homologue)e?s?\b/;

/** « Axion-IA.com, organisme certifié, vous forme. » */
const CERTIFICATION_APPOSEE =
  /\b(?:axion-?ia(?:\.com)?|nous)\s*,\s*(?:(?:un|une)\s+)?(?:(?:organisme|centre|cabinet|entreprise|prestataire|societe)\s+)?(?:(?:de|en)\s+formation\s+)?(?:officiellement\s+)?(?:certifie|agree|labellise|accredite|homologue)e?s?\b/;
/** « Nous avons obtenu la certification ISO 27001. » */
const CERTIFICATION_OBTENUE =
  /\b(?:nous avons|(?:axion-?ia(?:\.com)?|notre (?:cabinet|equipe|organisme|entreprise)(?: de formation)?) a)\s+(?:(?:officiellement|bien|recemment|aussi|egalement)\s+)?(?:obtenu|decroche|recu)\s+(?:(?:la|le|une|un|notre)\s+|l')?(?:certification|agrement|label|accreditation|homologation)\b/;

/** Phrases lisibles d'un champ : une fin de bloc coupe la phrase. */
export function phrasesDe(html: string): string[] {
  return texteDe(
    html.replace(/<\/(?:h[1-6]|p|li|td|th|tr|dd|dt|blockquote|div|section)\s*>/gi, "$&. "),
  )
    .split(/(?<=[.!?])\s+/)
    .map((p) => sansEspaces(p).replace(/^\.\s*|\s+\.$/g, ""))
    .filter((p) => /[\p{L}\p{N}]/u.test(p));
}

/** Passage visé par un masquage : le texte qui suit la balise au style caché ou à l'attribut hidden. */
function passagesCaches(corps: string): string[] {
  const out: string[] = [];
  const re =
    /<[a-z][^>]*(?:\sstyle\s*=\s*(?:"[^"]*(?:display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0|opacity\s*:\s*0|(?<![-\w])color\s*:\s*transparent|text-indent\s*:\s*-|-\d{4,}px)[^"]*"|'[^']*(?:display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0|opacity\s*:\s*0|(?<![-\w])color\s*:\s*transparent|text-indent\s*:\s*-|-\d{4,}px)[^']*')|\shidden(?=[\s=>/]))[^>]*>\s*([^<]+)/gi;
  for (const m of corps.matchAll(re)) out.push(sansEspaces(texteDe(m[1] ?? "")));
  return out.filter(Boolean);
}

/**
 * Montants d'exemple admis à l'approbation humaine, à montrer au relecteur : un prix de la maison
 * déguisé en exemple se voit ainsi avant de valider. Ne refuse jamais rien.
 */
export function montantsDExempleAVerifier(
  contentType: string,
  sortie: unknown,
): ReadonlyArray<{ readonly phrase: string; readonly motif: string }> {
  try {
    const contenu = contenuDepuisSortie(contentType, sortie);
    if (!contenu) return [];
    return montantsDesExemples({ ...contenu, relectureHumaine: true }).map((m) => ({
      phrase: court(m.phrase),
      motif: `Montant d'exemple à vérifier, absent de vos tarifs${
        m.montants.length > 0 ? ` : ${m.montants.join(", ")}` : ""
      }`,
    }));
  } catch {
    return [];
  }
}

/** `adresse` : celle qui sera réellement publiée (`adresseFinale`), jugée en plus de `sortie.slug`. */
export function pointsNonForcables(
  contentType: string,
  sortie: unknown,
  adresse?: string | null,
): PointNonForcable[] {
  const illisible: PointNonForcable[] = [
    { nature: "incalculable", phrase: null, motif: MOTIF_ILLISIBLE },
  ];
  try {
    const contenu = contenuDepuisSortie(contentType, sortie);
    if (!contenu) return illisible;
    const surface = surfaceDuContenu(contenu);
    const champs = Object.values(surface).filter((v): v is string => !!v);
    // Descriptions d'image et infobulles : lues par les contrôles, donc citables telles quelles.
    const attributs = [
      ...contenu.corpsHtml.matchAll(/\s(?:alt|title)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi),
    ].map((m) => texteDe(m[1] ?? m[2] ?? ""));
    const phrases = [...new Set([...champs, ...attributs].flatMap(phrasesDe))];
    const sections = sectionsDe(contenu.corpsHtml);
    const horsCorps = Object.entries(surface).flatMap(([cle, v]) =>
      cle === "corps" || cle === "corpsTexte" || !v ? [] : [v],
    );
    const situees = [
      ...corpsSitue(sections),
      ...horsCorps.flatMap((v) => situer(phrasesDe(v), false)),
    ];
    const points: PointNonForcable[] = [];

    for (const montant of evaluerB03(contenu).preuves ?? []) {
      const cherche = sansEspaces(montant);
      // Seul un prix de la maison se refuse sans forçage ; les autres échecs B03 restent des
      // refus ordinaires de la porte. Montant introuvable : on ne sait pas, on refuse.
      const porteuses = situees.filter((p) => p.phrase.includes(cherche));
      const phrase =
        porteuses.length > 0
          ? porteuses.find((p) => p.maison && !gainSansPrix(p.phrase))?.phrase
          : cherche;
      if (phrase) points.push({ nature: "prix", phrase: court(phrase), motif: MOTIF_PRIX });
    }
    for (const phrase of prixDeLaMaison(sections, horsCorps)) {
      points.push({ nature: "prix", phrase: court(phrase), motif: MOTIF_PRIX });
    }

    const opts = {
      actualite: contentType === "blog_from_rss",
      financementPublicAutorise: financementPublicAutoriseAujourdhui(),
    };
    // Le contrôle de surface lit le corps dans `bodyText` : on lui donne aussi le texte du HTML
    // PUBLIÉ, pour qu'un `bodyText` absent ou en retard ne laisse rien passer.
    const brut = sortie as Record<string, unknown>;
    const fautes = controlerSurfacePublication(
      {
        ...brut,
        bodyText: [
          texteDe(contenu.corpsHtml),
          typeof brut.bodyText === "string" ? brut.bodyText : "",
        ].join(" . "),
      },
      opts,
    );
    for (const faute of fautes) {
      if (!CODES_FINANCEMENT.has(faute.code)) continue;
      // Une faute dans l'adresse de la page cite l'adresse entière, celle qu'on recopie.
      const phrase =
        faute.champ === "slug" && typeof brut.slug === "string"
          ? brut.slug
          : (phrases.find((p) => detecterInterdits(p, opts).some((d) => d.code === faute.code)) ??
            faute.extrait);
      points.push({ nature: "financement", phrase: court(phrase), motif: MOTIF_FINANCEMENT });
    }

    // L'adresse publiée peut venir du mot-clé, pas de `slug` : même contrôle, même refus.
    if (
      adresse &&
      adresse !== brut.slug &&
      controlerSurfacePublication({ slug: adresse }, opts).some((f) =>
        CODES_FINANCEMENT.has(f.code),
      )
    ) {
      points.unshift({ nature: "financement", phrase: adresse, motif: MOTIF_ADRESSE });
    }

    for (const phrase of phrases) {
      const t = sansAccents(phrase);
      const partenariat =
        /\b(?:axion|nous|notre)\b.*\b(?:certifie|agree|labellise|accredite|homologue)/.test(t) &&
        !/\bne\b|\bn'/.test(t) &&
        detecterInterdits(phrase, opts).some((d) => d.code === "partenariat");
      if (
        partenariat ||
        CERTIFICATION_MAISON.test(t) ||
        CERTIFICATION_APPOSEE.test(t) ||
        CERTIFICATION_OBTENUE.test(t)
      ) {
        points.push({
          nature: "certification",
          phrase: court(phrase),
          motif: MOTIF_CERTIFICATION,
        });
      }
    }

    const cache = evaluerB15(contenu);
    if (cache.statut === "echec") {
      const passages = passagesCaches(contenu.corpsHtml);
      const preuves = cache.preuves ?? [];
      // Une consigne aux modèles est citée par SA phrase, pas par un paragraphe masqué voisin.
      const consignes = preuves.flatMap((preuve) => {
        const extrait = /^consigne aux modèles .*?: « ([\s\S]*) »$/.exec(preuve)?.[1];
        if (!extrait) return [];
        const cherche = sansEspaces(extrait);
        return [phrases.find((p) => sansAccents(p).includes(cherche)) ?? cherche];
      });
      const trouves = [...passages, ...consignes];
      const cites = trouves.length > 0 ? trouves : [preuves[0] ?? ""];
      for (const passage of cites) {
        points.push({
          nature: "texte_cache",
          phrase: passage ? court(passage) : null,
          motif: MOTIF_CACHE,
        });
      }
    }

    // Une même phrase n'est citée qu'une fois par motif.
    return [...new Map(points.map((p) => [`${p.nature}|${p.phrase}`, p])).values()];
  } catch {
    return illisible;
  }
}

/** Refus lisible pour la console : cite la phrase et dit quoi faire. `null` = rien à refuser. */
export function messageRefusNonForcable(
  contentType: string,
  sortie: unknown,
  adresse?: string | null,
): string | null {
  const points = pointsNonForcables(contentType, sortie, adresse);
  if (points.length === 0) return null;
  if (points[0]!.nature === "incalculable") {
    return `${MOTIF_ILLISIBLE}. Rien n'est approuvé. Demandez des modifications ou relancez la génération.`;
  }
  const cites = points
    .slice(0, 3)
    .map((p) => (p.phrase ? `${p.motif} : « ${p.phrase} »` : p.motif))
    .join(" ; ");
  const reste = points.length > 3 ? ` (et ${points.length - 3} autre(s))` : "";
  // Une sortie de chaîne ne passe pas par « Demander des modifications » : la sortie est la main.
  const autre =
    typeof sortie === "object" && sortie !== null && "chaine" in sortie
      ? ""
      : " (ou utilisez « Demander des modifications »)";
  const cache = points.some((p) => p.nature === "texte_cache")
    ? " Pour un élément invisible sur la page, cochez « Retirer les éléments cachés »."
    : "";
  return (
    `Interdit de publication dans le texte : même en forçant, ce texte ne part pas. ${cites}${reste}. ` +
    `Rien n'est approuvé. Sur la fiche, retirez ou réécrivez ce passage avec « Corriger un passage »${autre}, puis approuvez de nouveau.${cache}`
  );
}
