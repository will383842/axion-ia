/**
 * C44 : réparation MÉCANIQUE d'un article au plafond de réécritures (module pur, aucun appel de modèle).
 *
 * Elle ne fait que RETIRER : la phrase entière qui porte un chiffre signalé (`chiffre_hors_dossier`,
 * `chiffre_sans_source`), ou la balise d'un lien signalé (`lien_non_autorise`), texte gardé seulement si
 * la phrase ne porte ni chiffre, ni attribution, ni renvoi (sinon la phrase part). Après une phrase
 * retirée, la suivante du même bloc part aussi si elle la reprend (« Ce chiffre », « Cela »…) ou en
 * dépend (« Condition : »), une seule, sans effet en chaîne ; si ce second retrait fait renoncer,
 * seule la phrase fautive part ; si une phrase suivante reste alors orpheline, elle est notée à relire
 * (`PROBLEME_REPRISE_ORPHELINE`). Aucun fait, chiffre, source ou lien n'est ajouté ou modifié. Les autres défauts de fond
 * bloquent toujours.
 *
 * Elle travaille DÉFAUT PAR DÉFAUT (C44 assoupli) : un retrait impossible (phrase introuvable, ambiguë,
 * dans un intertitre, un tableau ou un bloc d'exemple, ou qui laisserait un titre ou un bloc vide, une
 * liste amputée de son annonce, un chiffre sans sa source) est GARDÉ et signalé (`gardes`), les autres
 * sont faits. Plus de `PART_MAX_MOTS_RETIRES` des mots : les retraits suivants sont signalés, pas faits.
 * Un lien mort : seule la balise part, la phrase reste et est signalée.
 *
 * Deux entrées, mêmes garde-fous : `reparerDefautsDeFond` (défauts vus par le code dans le texte du
 * rédacteur) et `reparerDefautsDuVerificateur` (affirmations et liens morts cités par le vérificateur de
 * faits). La borne de mots est CUMULÉE entre les deux, sur le texte d'avant la première.
 */

import { MOTIFS_AUTORITE, motifsAutorite } from "../fact-check/autorites-sans-source";
import {
  CONSEIL_DE_VERIFICATION,
  domaineDeRegle,
  estMotifDeRegle,
} from "../fact-check/regles-en-vigueur";
import { extraireApports } from "../porte-qualite/apports";
import { baliseEquilibree } from "../quality/faits-avant-publication";
import { decouperEnPhrases } from "./roles/abreviations";
import {
  estCorrectionGrave,
  hrefsDe,
  type Correction,
  texteAffiche,
  liensVisibles,
} from "./roles/commun";
import { LONGUEUR_MIN_AFFIRMATION, correspond } from "./roles/correspondance-phrases";
import { nombresDe } from "./roles/nombres";
import {
  analyserArticle,
  creerControleChiffres,
  creerControleLiens,
  texteDeLArticle,
  decouperSections,
  sansBalises,
  segmenter,
  type ArticleRedige,
  type EntreeRedaction,
} from "./roles/redacteur";
import { chiffresPosesDansLExemple, marquerBlocsExemple } from "./roles/chiffres-admis";
import { compterMotsContenu, normaliserTitre } from "./roles/structure-hn";

export const PART_MAX_MOTS_RETIRES = 0.2;
/** Minimum de la porte (G2, `SEUILS_GEO.faqMin`) ; gabarit FAQ : `QUESTIONS_FAQ_MIN`. Verrouillés par test. */
export const FAQ_MIN_APRES_RETRAIT = 5;
export const FAQ_MIN_APRES_RETRAIT_GABARIT_FAQ = 6;

export const CODES_REPARABLES: ReadonlySet<string> = new Set([
  "chiffre_hors_dossier",
  "chiffre_sans_source",
  "lien_non_autorise",
]);

/** Phrase gardée qui reprend une phrase retirée : à relire, ce n'est pas une affirmation refusée. */
export const PROBLEME_REPRISE_ORPHELINE = "reprise_orpheline";

export interface Retrait {
  readonly section: Correction["section"];
  readonly motif: string;
  /** `phrase` : texte de la phrase (ou de la question) retirée ; `lien` : adresse de la balise enlevée. */
  readonly nature: "phrase" | "lien";
  readonly texte: string;
}

/** Mots retirés par les réparations déjà faites, rapportés au texte d'avant la PREMIÈRE. */
export interface CumulRetraits {
  readonly motsReference: number;
  readonly motsRetires: number;
}

/** Ce qui n'a PAS été retiré (ou le lien retiré d'une phrase gardée) : à relire par une personne. */
export interface Garde {
  readonly section: Correction["section"];
  readonly probleme: string;
  readonly phrase?: string;
  readonly motif: string;
}

export type ResultatReparationFond =
  | {
      readonly ok: true;
      readonly gardes: ReadonlyArray<Garde>;
      readonly article: ArticleRedige;
      readonly retraits: ReadonlyArray<Retrait>;
      /** Résultat de la même analyse sur l'article réparé (des défauts gardés peuvent y figurer). */
      readonly problemes: ReadonlyArray<Correction>;
      /** À passer à la réparation suivante : la borne de mots porte sur la somme. */
      readonly cumul: CumulRetraits;
    }
  | { readonly ok: false; readonly raison: string; readonly gardes: ReadonlyArray<Garde> };

class Renoncer extends Error {}

/** Phrases d'un fragment (HTML gardé). Une abréviation courante ne termine pas une phrase. */
export function phrasesDe(contenu: string): string[] {
  // Une balise FERMANTE peut suivre le point (« fin.</a> Suite ») : la phrase s'arrête là aussi.
  return decouperEnPhrases(
    contenu,
    /(?<=[.!?…](?:<\/[a-z][^<>]*>|<!--\/apport-->)*)\s+(?=(?:<[^>]+>)*[«"(]?\s?[\p{Lu}\p{Nd}])/u,
    { minMaxToujours: true },
  );
}

const ATTRIBUTION =
  /(?<![\p{L}])(?:selon|d['’]après|études?|enquêtes?|sondages?|rapports?|baromètres?|publié\p{L}* par|observe\p{L}*|estime\p{L}*|révèle\p{L}*|indique\p{L}*|souligne\p{L}*|montr\p{L}*|confirm\p{L}*|constat\p{L}*|rappel\p{L}*|recommand\p{L}*|instituts?|observatoires?|cabinets?|chercheu(?:rs?|ses?)|expert(?:e|es|s)?|source)(?![\p{L}])/iu;
/** Renvoi vers une page ou une source : sans le lien, la phrase annoncerait ce qui n'est plus là. */
const RENVOI =
  /(?<![\p{L}\p{N}])(?:voir|voyez|consultez|consulter|lisez|lire|découvrez|cliquez|retrouvez|rendez-vous\s+sur|ici|ci-dessous|ci-dessus|ci-contre|ce\s+lien|cette\s+page|ce\s+guide|cet\s+article|cette\s+étude|ce\s+rapport|notre\s+page|notre\s+guide|notre\s+article|en\s+savoir\s+plus)(?![\p{L}\p{N}])/iu;
/** Début de phrase qui reprend la précédente (testé sur le texte sans balises). */
const REPRISE =
  /^[«"“(\s]*(?:ce\s+chiffre|ces\s+chiffres|cette\s+part|cette\s+proportion|ce\s+taux|ce\s+résultat|cet\s+écart|cette\s+hausse|cette\s+baisse|cela|ceci|c(?:['’]|&apos;)\s*est|(?:ce|cet|cette)(?!\s+(?:semaine|année|fois|mois|jour)(?![\p{L}]))|ces|les\s+deux(?=\s*(?:[^\s\p{L}\p{N}]|$)|\s+(?:\p{L}+ent|ont|sont|vont|font|se|ne|y|en|aussi)(?![\p{L}])|\s+[ns]['’])|tou(?:s|tes)\s+deux|l(?:['’]|&apos;)\s*une?\s+et\s+l(?:['’]|&apos;)\s*autre|ces\s+derni(?:ers|ères)|la\s+première|le\s+premier|celle|celui|celles|ceux|l(?:['’]|&apos;)\s*autre|les\s+autres|la\s+seconde|le\s+second|ce\s+qui|soit|autrement\s+dit|en\s+d(?:['’]|&apos;)\s*autres\s+termes|ainsi|donc|par\s+conséquent|à\s+l(?:['’]|&apos;)\s*inverse|en\s+revanche|mais|ils|elles?|il(?!\s+(?:faut|y\s+a|existe|suffit)(?![\p{L}])))(?![\p{L}\p{N}])/iu;
/** La phrase s'ouvre sur un mot qui renvoie à celle d'avant (« Il… », « Cela… », « Ces… »). */
export const commenceParUneReprise = (texte: string): boolean => REPRISE.test(texte);
/** En tête, au besoin après « Vérifiez », « Pour »… : désigne ce qui vient d'être dit (à relire). */
const DESIGNE_EN_TETE =
  /^[«"“(\s]*(?:(?:\p{L}+ez|pour|sur|avec|dans|avant|après|sous|à|en|de|selon)\s+){0,2}(?:ce|cet|cette)\s+(?:point|règle|durée|obligation|délai|chiffre|texte|article|montant|seuil)(?![\p{L}])(?!(?:\s|&nbsp;)*:)/iu;
/** « Selon la même source », « D'après ce rapport » : reprise d'une attribution. */
const REPRISE_D_ATTRIBUTION =
  /^[«"“(\s]*(?:toujours\s+)?(?:selon|d['’]après)\s+(?:ce|cet|cette|ces|la\s+même|le\s+même|les\s+mêmes)(?![\p{L}])/iu;
/** Une source ou un texte nommés par leur sorte. */
const SOURCE_OU_TEXTE =
  /(?<![\p{L}])(?:sources?|études?|enquêtes?|sondages?|rapports?|baromètres?|publications?|publié\p{L}*\s+par|recommandations?|guides?|textes?|règlements?|règles?|lois?|décrets?|directives?|normes?|articles?|observatoires?|instituts?|organismes?|cabinets?|autorités?|commissions?|selon|d['’]après)(?![\p{L}])/iu;
/** « la même CNIL », « le même organisme » : renvoie à une mention précédente. */
const MEME =
  /(?<![\p{L}])(?:[Ll]a|[Ll]e|[Ll]es|[Cc]ette|[Cc]e|[Cc]es)\s+mêmes?\s+(source|organisme|étude|enquête|rapport|institut|observatoire|texte|guide|autorité|commission|baromètre|publication|document|règlement|recommandation|cabinet|\p{Lu}[\p{L}-]*)(?![\p{L}])/u;
/** « Condition : … » : ne vaut que pour la phrase qui la précède. */
const CONDITION = /^[«"“(\s]*conditions?(?:\s|&nbsp;|&#160;)*:/iu;
/** Sigle d'organisme (INSEE, CNIL, OCDE…). */
const SIGLE = /(?<![\p{L}\p{N}-])(?!TPE|PME|ETI|FAQ|RGPD)\p{Lu}{3,}(?![\p{L}\p{N}-])/u;

/** Dans le doute : attribution (la phrase part, rien n'est gardé à tort). */
function attribueAUnOrganisme(e: EntreeRedaction, texte: string, ancres: string[]): boolean {
  if (motifsAutorite(texte).length > 0 || ATTRIBUTION.test(texte) || SIGLE.test(texte)) return true;
  const bas = texte.toLowerCase();
  if (e.faits.some((f) => f.editeur && bas.includes(f.editeur.toLowerCase()))) return true;
  // Le texte du lien nomme quelqu'un (majuscule hors début de phrase) : un organisme possible.
  return ancres.some((a) => {
    // Une adresse écrite en clair resterait à l'écran sans son lien.
    if (/https?:|www\./i.test(a)) return true;
    const i = texte.indexOf(a);
    return /\p{Lu}/u.test(i === 0 ? a.slice(1) : a);
  });
}

/** La phrase reprend la précédente ET attribue quelque chose à une source, un organisme ou un texte. */
function attribueEnReprenant(e: EntreeRedaction, texte: string): boolean {
  if (!REPRISE.test(texte) && !REPRISE_D_ATTRIBUTION.test(texte)) return false;
  if (SOURCE_OU_TEXTE.test(texte) || SIGLE.test(texte) || motifsAutorite(texte).length > 0)
    return true;
  const bas = texte.toLowerCase();
  return e.faits.some((f) => f.editeur && bas.includes(f.editeur.toLowerCase()));
}

/** Organismes que la liste d'autorités ne porte pas. Liste FERMÉE : « PDF » n'en est pas un. */
const AUTRES_ORGANISMES =
  /(?<![\p{L}\p{N}-])(?:URSSAF|Urssaf|ADEME|Ademe|AFNOR|INRS|ARCEP|APEC|DGE|DGFiP|DGCCRF|DINUM|Eurostat)(?![\p{L}\p{N}-])/u;
const DEMONSTRATIF = /^[«"“(\s]*(?:ce|cet|cette|ces)(?![\p{L}])/iu;

function nommeUnOrganisme(e: EntreeRedaction, texte: string): boolean {
  if (MOTIFS_AUTORITE.some((m) => m.famille === "organisme" && m.re.test(texte))) return true;
  const bas = texte.toLowerCase();
  return (
    AUTRES_ORGANISMES.test(texte) ||
    e.faits.some((f) => f.editeur && bas.includes(f.editeur.toLowerCase()))
  );
}

/** Où l'on en est dans un fragment, d'un paragraphe à l'autre. */
interface Suite {
  /** La dernière phrase lue est retirée. */
  coupee: boolean;
  /** Cette phrase retirée est dans un paragraphe précédent : la reprise doit être explicite. */
  autreBloc: boolean;
  /** Un texte non lu (tableau, hypothèses) sépare la phrase retirée de la suivante. */
  separee: boolean;
  readonly retirees: string[];
  readonly restantes: string[];
}
const nouvelleSuite = (): Suite => ({
  coupee: false,
  autreBloc: false,
  separee: false,
  retirees: [],
  restantes: [],
});

/** « La même X » dont la première mention est partie : la phrase ne renverrait à rien. */
function memeSansAntecedent(suite: Suite, texte: string): boolean {
  const nom = MEME.exec(texte)?.[1];
  if (nom === undefined) return false;
  if (!/^\p{Lu}/u.test(nom)) return suite.coupee;
  const cherche = normaliserTitre(nom);
  const nomme = (t: string) => contient(normaliserTitre(t), cherche);
  return suite.retirees.some(nomme) && !suite.restantes.some(nomme);
}

/** Renvoi au MILIEU d'une phrase : « cette lecture », « ce dernier point », « ces trois éléments ». */
const RENVOI_INTERNE =
  /(?<![\p{L}])(?:cette\s+(lecture)|ce\s+dernier\s+(point)|ces\s+(deux|trois|quatre|cinq|six|[2-9])\s+(?!(?:ans|années?|mois|semaines?|jours?|heures?|minutes?|prochain\p{L}*|dernier\p{L}*|premier\p{L}*)(?![\p{L}]))(\p{L}+))(?![\p{L}\p{N}])/giu;
const PORTEE_DU_RENVOI = 3;
const NOMBRE_DU_RENVOI: Readonly<Record<string, number>> = {
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
};

const nommeLe = (textes: ReadonlyArray<string>, nom: string) => {
  const cherche = normaliserTitre(nom).replace(/[sx]$/u, "");
  return textes.some((t) => new RegExp(`(^| )${cherche}[sx]?( |$)`, "u").test(normaliserTitre(t)));
};
/** « a, b et c » : au moins `n` éléments, le dernier annoncé par « et » ou « ou ». */
const enumere = (textes: ReadonlyArray<string>, n: number) =>
  textes.some((t) => /\s(?:et|ou)\s/u.test(t) && t.split(/,\s|\s(?:et|ou)\s/u).length >= n);

/**
 * La phrase renvoie, en son milieu, à ce que disait la phrase retirée juste avant. Jamais si
 * l'antécédent est encore là : nommé ou énuméré avant elle, ou annoncé par un deux-points.
 */
function renvoiPerdu(suite: Suite, texte: string): boolean {
  const retiree = suite.retirees.at(-1);
  if (!suite.coupee || retiree === undefined) return false;
  let perdu = false;
  for (const m of texte.matchAll(RENVOI_INTERNE)) {
    const nom = m[1] ?? m[2] ?? m[4]!;
    const n = m[3] === undefined ? 0 : (NOMBRE_DU_RENVOI[m[3].toLowerCase()] ?? Number(m[3]));
    // Un démonstratif renvoie près : seules les dernières phrases gardées comptent.
    const presents = [...suite.restantes.slice(-PORTEE_DU_RENVOI), texte.slice(0, m.index)];
    const annonce = /^\s*:/u.test(texte.slice(m.index + m[0].length));
    if (annonce || nommeLe(presents, nom) || (n > 0 && enumere(presents, n))) return false;
    // Perdu seulement si la phrase RETIRÉE le portait : le nom, ou une énumération.
    perdu ||= nommeLe([retiree], nom) || enumere([retiree], n || 2);
  }
  return perdu;
}

/** La phrase, gardée après un retrait, attribuerait à tort ou ne renverrait à rien. */
const orpheline = (e: EntreeRedaction, suite: Suite, texte: string): boolean =>
  (suite.coupee &&
    (suite.autreBloc
      ? REPRISE_D_ATTRIBUTION.test(texte) ||
        (DEMONSTRATIF.test(texte) && nommeUnOrganisme(e, texte))
      : attribueEnReprenant(e, texte))) ||
  memeSansAntecedent(suite, texte) ||
  renvoiPerdu(suite, texte);

/** La phrase désigne, en tête, ce que disait la phrase retirée JUSTE avant : signalée, jamais retirée. */
const designeLaRetiree = (suite: Suite, texte: string): boolean =>
  suite.coupee && !suite.separee && DESIGNE_EN_TETE.test(texte);

const LIEN = /<a(?=[\s>])[^>]*>([\s\S]*?)<\/a>/gi;

interface Contexte {
  readonly e: EntreeRedaction;
  readonly chiffres: ReturnType<typeof creerControleChiffres>;
  readonly lienPermis: (href: string) => boolean;
  readonly motifLien: string;
  /** Vérificateur seulement : motif du retrait si cette phrase est visée, sinon `null`. */
  readonly viser?: (texte: string, section: Correction["section"]) => string | null;
  readonly retraits: Retrait[];
  /** Phrases (clés) dont le retrait est tenté ; absent avec `candidats` : passe de recensement. */
  readonly accepte: ReadonlySet<string>;
  /** Phrases (clés) retirées SEULES : retirer aussi leur reprise ferait renoncer. */
  readonly sansReprise?: ReadonlySet<string>;
  /** Passe de recensement : chaque phrase à retirer est notée ici, et GARDÉE. */
  readonly candidats?: Candidat[];
}

interface Candidat {
  readonly cle: string;
  readonly section: Correction["section"];
  readonly texte: string;
  readonly motif: string;
}

const cleDe = (section: Correction["section"], texte: string) =>
  `${String(section)}|${normaliserTitre(texte)}`;

const MARQUEURS_APPORT = /<!--(?:apport:[A-D]|\/apport)-->/g;

/**
 * Nettoie un fragment de texte suivi (contenu d'un `<p>` ou d'un `<li>`, réponse directe, réponse de
 * FAQ). `html` / `citation` : ce que le contrat de faits attend (voir `creerControleChiffres`).
 */
function nettoyer(
  x: Contexte,
  contenu: string,
  section: Correction["section"],
  html: string | null,
  citation: string,
  /** Le bloc qui suit est une liste : la dernière phrase l'annonce. */
  avantListe = false,
  /** Chiffres de l'exemple de la même section (`chiffres-admis.ts`). */
  admis?: ReadonlySet<string>,
  suite: Suite = nouvelleSuite(),
): string {
  const gardees: string[] = [];
  let change = false;
  // Réponse directe et FAQ (`html` nul) : le texte affiché, comme dans `analyserArticle`.
  const lisible = html === null ? texteAffiche : sansBalises;
  // Contexte du contrôle : le texte du bloc entier.
  const contexte = lisible(html ?? citation);
  const liens = html === null ? liensVisibles(citation) : [];
  let precedenteRetiree = false;
  if (suite.coupee) suite.autreBloc = true;
  const toutes = phrasesDe(contenu);
  for (const [i, phrase] of toutes.entries()) {
    const texte = lisible(phrase);
    const chiffres = x.chiffres(texte, html, contexte, admis, undefined, liens);
    const mauvais = hrefsDe(phrase).filter((h) => !x.lienPermis(h));
    const vise = x.viser?.(texte, section) ?? null;
    const reprise: boolean =
      (precedenteRetiree && (REPRISE.test(texte) || CONDITION.test(texte))) ||
      orpheline(x.e, suite, texte);
    precedenteRetiree = false;
    const garder = () => {
      suite.coupee = false;
      suite.separee = false;
      suite.restantes.push(texte);
    };
    if (vise === null && chiffres.length === 0 && mauvais.length === 0 && !reprise) {
      garder();
      gardees.push(phrase);
      continue;
    }
    if (!reprise) {
      const cle = cleDe(section, texte);
      if (x.candidats !== undefined) {
        x.candidats.push({
          cle,
          section,
          texte,
          motif: vise ?? chiffres[0]?.probleme ?? x.motifLien,
        });
      }
      if (!x.accepte.has(cle)) {
        garder();
        gardees.push(phrase);
        continue;
      }
    }
    if (mauvais.includes("#balise-illisible")) throw new Renoncer("balise de lien illisible");
    change = true;
    if (vise === null && chiffres.length === 0 && !reprise) {
      const ancres: string[] = [];
      const hrefsRetires: string[] = [];
      const sansLien = phrase.replace(LIEN, (balise: string, interieur: string) => {
        const ouvrante = balise.slice(0, balise.indexOf(">") + 1);
        const hrefs = hrefsDe(ouvrante);
        if (hrefs.every((h) => x.lienPermis(h))) return balise;
        ancres.push(sansBalises(interieur));
        hrefsRetires.push(...hrefs);
        return interieur;
      });
      const aChiffre = /\p{Nd}/u.test(texte) || nombresDe(texte).length > 0;
      if (
        !aChiffre &&
        !RENVOI.test(texte) &&
        !attribueAUnOrganisme(x.e, texte, ancres) &&
        hrefsDe(sansLien).every((h) => x.lienPermis(h))
      ) {
        for (const h of hrefsRetires) {
          x.retraits.push({ section, motif: x.motifLien, nature: "lien", texte: h });
        }
        garder();
        gardees.push(sansLien);
        continue;
      }
    }
    if (!baliseEquilibree(phrase) || /<[^>]*$/.test(phrase) || /^[^<]*>/.test(phrase)) {
      throw new Renoncer("une phrase à retirer coupe une balise HTML");
    }
    // Un titre de liste, de tableau ou de suite : la phrase qui l'annonce ne part pas.
    if (/:\s*$/u.test(texte)) throw new Renoncer("la phrase annonce la suite du texte");
    if (avantListe && i === toutes.length - 1) throw new Renoncer("la phrase annonce une liste");
    // Une phrase qui ne porte QUE la source : le chiffre d'à côté resterait sans elle.
    const voisins = [toutes[i - 1], toutes[i + 1]].filter((v): v is string => v !== undefined);
    if (
      !/\p{Nd}/u.test(texte) &&
      (hrefsDe(phrase).length > 0 || ATTRIBUTION.test(texte)) &&
      voisins.some((v) => /\p{Nd}/u.test(lisible(v)) && hrefsDe(v).length === 0)
    ) {
      throw new Renoncer("un chiffre serait séparé de sa source");
    }
    x.retraits.push({
      section,
      motif:
        vise ?? chiffres[0]?.probleme ?? (mauvais.length > 0 ? x.motifLien : "reprise_sans_phrase"),
      nature: "phrase",
      texte,
    });
    // Le marqueur d'un apport reste en place : la fin (ou le début) du bloc ne devient pas orpheline.
    const marqueurs = x.viser ? (phrase.match(MARQUEURS_APPORT) ?? []) : [];
    if (marqueurs.length > 0) gardees.push(marqueurs.join(""));
    // Une reprise qui n'est pas elle-même fautive n'entraîne pas la suivante.
    precedenteRetiree =
      (!reprise || vise !== null || chiffres.length > 0 || mauvais.length > 0) &&
      !x.sansReprise?.has(cleDe(section, texte));
    // Phrase retirée SEULE : la suite n'est pas entraînée, `refuserLesOrphelines` la juge.
    const seule = x.sansReprise?.has(cleDe(section, texte)) === true;
    suite.coupee = !seule;
    suite.autreBloc = false;
    suite.separee = false;
    if (!seule) suite.retirees.push(texte);
  }
  return change ? gardees.join(" ").trim() : contenu;
}

const estVide = (html: string) => !/[\p{L}\p{N}]/u.test(sansBalises(html));

/** Un fragment (introduction ou section) : seuls les `<p>` et `<li>` hors tableau sont touchés. */
function nettoyerFragment(x: Contexte, html: string, section: Correction["section"]): string {
  const segments = segmenter(html);
  const editeurs = x.e.faits.map((f) => f.editeur);
  const hypotheses = marquerBlocsExemple(segments, editeurs);
  const poses = chiffresPosesDansLExemple(segments, editeurs);
  let profondeurTable = 0;
  const suite = nouvelleSuite();
  return segments
    .map((seg, k) => {
      if (/^<h[23](?=[\s>])/i.test(seg)) suite.coupee = false;
      const dansTable = profondeurTable > 0;
      profondeurTable +=
        (seg.match(/<table(?=[\s>])/gi)?.length ?? 0) - (seg.match(/<\/table>/gi)?.length ?? 0);
      const bloc = /^<(p|li)(\s[^>]*)?>([\s\S]*?)<\/\1>/i.exec(seg);
      if (!bloc || hypotheses[k]) {
        if (!estVide(seg)) suite.separee = true;
        return seg;
      }
      const [entier, balise, attrs, contenu] = bloc as unknown as [
        string,
        string,
        string?,
        string?,
      ];
      // La liste ouvre après le bloc, dans le même segment (`segmenter` coupe avant `<li>`).
      const avantListe = /^(?:\s|<!--[\s\S]*?-->)*<(?:ul|ol)[\s>]/i.test(seg.slice(entier.length));
      const propre = nettoyer(x, contenu ?? "", section, seg, "", avantListe, poses, suite);
      if (propre === (contenu ?? "")) return seg;
      if (dansTable) throw new Renoncer("le défaut est dans un tableau");
      if (estVide(propre)) throw new Renoncer("un paragraphe deviendrait vide");
      return `<${balise}${attrs ?? ""}>${propre}</${balise}>${seg.slice(entier.length)}`;
    })
    .join("");
}

function mots(a: ArticleRedige): number {
  return (
    compterMotsContenu(texteAffiche(a.directAnswer)) +
    compterMotsContenu(sansBalises(a.bodyHtml)) +
    compterMotsContenu(texteAffiche(a.faq.map((f) => `${f.question} ${f.answer}`).join(" ")))
  );
}

function nettoyerFaq(x: Contexte, a: ArticleRedige): ArticleRedige["faq"] {
  const sortie: Array<{ question: string; answer: string }> = [];
  let retirees = 0;
  for (const f of a.faq) {
    const tout = `${f.question} ${f.answer}`;
    const fautive =
      x.chiffres(
        texteAffiche(f.question),
        null,
        texteAffiche(tout),
        undefined,
        undefined,
        liensVisibles(tout),
      ).length > 0 ||
      (x.viser?.(f.question, "faq") ?? null) !== null ||
      hrefsDe(f.question).some((h) => !x.lienPermis(h));
    const cleQuestion = cleDe("faq", f.question);
    if (fautive) {
      x.candidats?.push({
        cle: cleQuestion,
        section: "faq",
        texte: texteAffiche(tout),
        motif: "question de FAQ entière",
      });
    }
    const enQuestion = fautive && x.accepte.has(cleQuestion);
    const avant = x.retraits.length;
    const answer = enQuestion ? "" : nettoyer(x, f.answer, "faq", null, tout);
    if (!enQuestion && !estVide(answer)) {
      sortie.push({ question: f.question, answer });
      continue;
    }
    // La question entière part : un seul avis, avec son texte complet.
    x.retraits.splice(avant);
    x.retraits.push({
      section: "faq",
      motif: "question de FAQ entière",
      nature: "phrase",
      texte: texteAffiche(tout),
    });
    retirees += 1;
  }
  const minimum =
    x.e.structure.gabaritCible === "faq"
      ? FAQ_MIN_APRES_RETRAIT_GABARIT_FAQ
      : FAQ_MIN_APRES_RETRAIT;
  // Une FAQ de 3 questions (admise par le rédacteur) est déjà sous ce minimum : en retirer une
  // fautive ne fait pas renoncer à la réparation.
  const courte = a.faq.length <= 3 && x.e.structure.gabaritCible !== "faq";
  if (retirees > 0 && sortie.length < minimum && !courte) {
    throw new Renoncer(`la FAQ tomberait sous ${minimum} questions, ou une réponse serait vide`);
  }
  return sortie;
}

/** Phrases de texte suivi de l'article, groupées par fragment ; `titre` : un intertitre les sépare. */
function fragmentsDe(a: ArticleRedige) {
  type Lue = { texte: string; titre: boolean; debut: boolean; horsLecture?: boolean };
  const lire = (html: string, lisible = sansBalises): Lue[] =>
    phrasesDe(html).map((p, i) => ({ texte: lisible(p), titre: false, debut: i === 0 }));
  const fragment = (html: string): Lue[] =>
    segmenter(html).flatMap((seg) => {
      if (/^<h[23](?=[\s>])/i.test(seg)) return [{ texte: "", titre: true, debut: true }];
      const bloc = /^<(p|li)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/i.exec(seg);
      if (bloc) return lire(bloc[2] ?? "");
      return estVide(seg) ? [] : [{ texte: "", titre: false, debut: true, horsLecture: true }];
    });
  const { avant, sections } = decouperSections(a.bodyHtml);
  return [
    {
      section: "directAnswer" as Correction["section"],
      phrases: lire(a.directAnswer, texteAffiche),
    },
    { section: "global" as Correction["section"], phrases: fragment(avant) },
    ...sections.map((s, i) => ({ section: i as Correction["section"], phrases: fragment(s) })),
    ...a.faq.map((f) => ({
      section: "faq" as Correction["section"],
      phrases: lire(f.answer, texteAffiche),
    })),
  ];
}

/** Reprises qui attribuent, ou « la même X », gardées après le retrait de ce qu'elles reprennent. */
function lesOrphelines(
  e: EntreeRedaction,
  avant: ArticleRedige,
  retraits: ReadonlyArray<Retrait>,
): Array<{ section: Correction["section"]; texte: string; signalee?: true }> {
  const partis = new Set(
    retraits.filter((r) => r.nature === "phrase").map((r) => cleDe(r.section, r.texte)),
  );
  const orphelines: Array<{ section: Correction["section"]; texte: string; signalee?: true }> = [];
  for (const { section, phrases: lues } of fragmentsDe(avant)) {
    const suite = nouvelleSuite();
    for (const { texte, titre, debut, horsLecture } of lues) {
      if (horsLecture) suite.separee = true;
      else if (titre) suite.coupee = false;
      else if (partis.has(cleDe(section, texte))) {
        suite.coupee = true;
        suite.autreBloc = false;
        suite.separee = false;
        suite.retirees.push(texte);
      } else {
        if (debut && suite.coupee) suite.autreBloc = true;
        if (orpheline(e, suite, texte)) orphelines.push({ section, texte });
        else if (designeLaRetiree(suite, texte))
          orphelines.push({ section, texte, signalee: true });
        suite.coupee = false;
        suite.separee = false;
        suite.restantes.push(texte);
      }
    }
  }
  return orphelines;
}

/** Titres suivis d'aucun texte (avant le titre suivant ou la fin du corps). */
function titresVides(html: string): number {
  return [...html.matchAll(/<\/h[2-6]>\s*(?=<h[2-6][\s>]|$)/gi)].length;
}

/** Listes sans aucune puce. */
const listesVides = (html: string): number =>
  [...html.matchAll(/<(ul|ol)(?:\s[^>]*)?>\s*<\/\1>/gi)].length;

const APPORT = "<!--apport:[A-D]-->(?:(?!<!--apport:)[\\s\\S])*?<!--/apport-->";
/** Un bloc apport, avec le paragraphe ou la puce qui ne contient que lui. */
const BLOC_APPORT = new RegExp(`<(p|li)(?:\\s[^>]*)?>\\s*${APPORT}\\s*</\\1>|${APPORT}`, "g");

/**
 * Phrase visée SEULE dans son bloc apport : le bloc entier part (marqueurs compris). La passe de
 * recensement ne fait rien ici : `nettoyer` y note la phrase. `controlerApports` juge ensuite.
 */
function retirerApportsSeuls(x: Contexte, html: string, section: Correction["section"]): string {
  if (x.viser === undefined || x.candidats !== undefined) return html;
  const editeurs = x.e.faits.map((f) => f.editeur);
  const segments = segmenter(html);
  const hypotheses = marquerBlocsExemple(segments, editeurs);
  const sortie = html.replace(BLOC_APPORT, (bloc: string, _balise: unknown, position: number) => {
    const texte = sansBalises(bloc);
    if (phrasesDe(texte).length !== 1 || /<(?:ul|ol|table|h[1-6])[\s>]/i.test(bloc)) return bloc;
    const motif = x.viser!(texte, section);
    if (motif === null || !x.accepte.has(cleDe(section, texte))) return bloc;
    const avant = html.slice(0, position);
    const enTableau =
      (avant.match(/<table(?=[\s>])/gi)?.length ?? 0) > (avant.match(/<\/table>/gi)?.length ?? 0);
    const enExemple = segments.some((s, i) => hypotheses[i] && sansBalises(s).includes(texte));
    if (enTableau || enExemple) return bloc;
    if (/:\s*$/u.test(texte)) throw new Renoncer("la phrase annonce la suite du texte");
    if (/:\s*$/u.test(sansBalises(avant))) throw new Renoncer("le texte qui précède l'annonce");
    x.retraits.push({ section, motif, nature: "phrase", texte });
    return "";
  });
  if (listesVides(sortie) > listesVides(html)) throw new Renoncer("une liste deviendrait vide");
  return sortie;
}

function retirerPhrases(x: Contexte, article: ArticleRedige): ArticleRedige {
  const directAnswer = nettoyer(
    x,
    article.directAnswer,
    "directAnswer",
    null,
    article.directAnswer,
  );
  if (directAnswer !== article.directAnswer && estVide(directAnswer)) {
    throw new Renoncer("la réponse directe deviendrait vide");
  }
  const { avant, sections } = decouperSections(article.bodyHtml);
  const bodyHtml =
    nettoyerFragment(x, retirerApportsSeuls(x, avant, "global"), "global") +
    sections.map((s, i) => nettoyerFragment(x, retirerApportsSeuls(x, s, i), i)).join("");
  return { ...article, directAnswer, bodyHtml, faq: nettoyerFaq(x, article) };
}

type ContexteDeBase = Omit<Contexte, "retraits" | "accepte" | "candidats" | "sansReprise">;

/**
 * Retraits candidat par candidat : chacun n'est gardé que s'il tient les garde-fous AVEC ceux déjà
 * retenus. `controler` : vérifications propres à l'appelant sur l'article réparé (lève `Renoncer`).
 */
function appliquer(
  base: ContexteDeBase,
  article: ArticleRedige,
  cumul: CumulRetraits | undefined,
  liensMorts: ReadonlySet<string>,
  dejaGardes: ReadonlyArray<Garde>,
  controler: (repare: ArticleRedige, retenues: ReadonlySet<string>) => void = () => undefined,
  /** Phrases (clés) qui ne se retirent qu'ensemble : la même règle dans le corps et la FAQ. */
  jumelles: ReadonlyMap<string, string> = new Map(),
): ResultatReparationFond {
  const gardes: Garde[] = [...dejaGardes];
  const candidats: Candidat[] = [];
  retirerPhrases({ ...base, retraits: [], accepte: new Set(), candidats }, article);
  const total = mots(article);
  const motsReference = cumul?.motsReference ?? total;
  const graves = (a: ArticleRedige) => {
    const comptes = new Map<string, number>();
    for (const c of analyserArticle(base.e, a).filter((p) => estCorrectionGrave(p))) {
      const cle = `${String(c.section)}|${c.probleme}|${c.attendu}`;
      comptes.set(cle, (comptes.get(cle) ?? 0) + 1);
    }
    return comptes;
  };
  const gravesAvant = graves(article);
  let sansReprise: ReadonlySet<string> = new Set();
  const tenter = (accepte: ReadonlySet<string>) => {
    const x: Contexte = { ...base, retraits: [], accepte, sansReprise };
    const repare = retirerPhrases(x, article);
    const motsRetires = (cumul?.motsRetires ?? 0) + total - mots(repare);
    if (motsReference === 0 || motsRetires / motsReference > PART_MAX_MOTS_RETIRES) {
      throw new Renoncer(`plus de ${PART_MAX_MOTS_RETIRES * 100} % des mots à retirer`);
    }
    if (titresVides(repare.bodyHtml) > titresVides(article.bodyHtml)) {
      throw new Renoncer("un titre resterait sans texte");
    }
    const nouveaux = [...graves(repare)].filter(([cle, n]) => n > (gravesAvant.get(cle) ?? 0));
    if (nouveaux.length > 0) {
      throw new Renoncer(
        `défaut nouveau après retrait : ${[...new Set(nouveaux.map(([c]) => c.split("|")[1]))].join(", ")}`,
      );
    }
    controler(repare, accepte);
    controlerApports(article, repare);
    const orphelines = lesOrphelines(base.e, article, x.retraits);
    return { repare, retraits: x.retraits, motsRetires, orphelines };
  };

  const retenues = new Set<string>();
  let orphelinesRetenues = 0;
  const essayer = (essai: ReadonlySet<string>): { motif: string | null; orphelines: number } => {
    try {
      const { orphelines } = tenter(essai);
      return { motif: null, orphelines: orphelines.filter((o) => !o.signalee).length };
    } catch (err) {
      if (!(err instanceof Renoncer)) throw err;
      return { motif: err.message, orphelines: 0 };
    }
  };
  for (const c of candidats) {
    if (retenues.has(c.cle)) continue;
    const groupe = jumelles.get(c.cle);
    const ensemble =
      groupe === undefined
        ? [c.cle]
        : candidats.map((x) => x.cle).filter((cle) => jumelles.get(cle) === groupe);
    const essai = new Set([...retenues, ...ensemble]);
    const propre = (r: ReturnType<typeof essayer>) =>
      r.motif === null && r.orphelines <= orphelinesRetenues;
    // D'abord sans nouvelle orpheline (avec la reprise, puis seule) ; à défaut la phrase fautive
    // part quand même : une orpheline est signalée, un fait faux ne reste pas.
    let choisi = essayer(essai);
    if (!propre(choisi)) {
      const avecReprise = sansReprise;
      sansReprise = new Set([...avecReprise, c.cle]);
      const seule = essayer(essai);
      if (propre(seule) || choisi.motif !== null) choisi = seule;
      else sansReprise = avecReprise;
    }
    if (choisi.motif === null) {
      for (const cle of ensemble) retenues.add(cle);
      orphelinesRetenues = choisi.orphelines;
    } else
      gardes.push({ section: c.section, probleme: c.motif, phrase: c.texte, motif: choisi.motif });
  }
  let resultat: ReturnType<typeof tenter> = {
    repare: article,
    retraits: [],
    motsRetires: cumul?.motsRetires ?? 0,
    orphelines: [],
  };
  if (retenues.size > 0) resultat = tenter(retenues);
  for (const o of resultat.orphelines) {
    gardes.push({
      section: o.section,
      probleme: PROBLEME_REPRISE_ORPHELINE,
      phrase: o.texte,
      motif: "phrase à relire : elle reprend une phrase retirée",
    });
  }
  const sansMorts = retirerLiensMorts(resultat.repare, liensMorts);
  const retraits: Retrait[] = [...resultat.retraits];
  for (const l of sansMorts.liens) {
    retraits.push({ section: l.section, motif: "lien_mort", nature: "lien", texte: l.url });
    gardes.push({
      section: l.section,
      probleme: "lien_mort",
      ...(l.phrase !== undefined ? { phrase: l.phrase } : {}),
      motif: `lien mort retiré, phrase gardée : ${l.url}`,
    });
  }
  if (retraits.length === 0) {
    const raisons = [...new Set(gardes.map((g) => g.motif))];
    return {
      ok: false,
      raison: raisons.join(" ; ") || "rien à retirer dans le texte courant",
      gardes,
    };
  }
  return {
    ok: true,
    article: sansMorts.article,
    retraits,
    gardes,
    problemes: analyserArticle(base.e, sansMorts.article),
    cumul: { motsReference, motsRetires: resultat.motsRetires },
  };
}

/**
 * Retire la balise des liens morts (le texte reste) et rend, pour chacun, la phrase qui le portait :
 * une personne la relit, le code n'invente aucune autre source.
 */
export function retirerLiensMorts(
  article: ArticleRedige,
  morts: ReadonlySet<string>,
): {
  article: ArticleRedige;
  liens: Array<{ section: Correction["section"]; url: string; phrase?: string }>;
} {
  const liens: Array<{ section: Correction["section"]; url: string; phrase?: string }> = [];
  if (morts.size === 0) return { article, liens };
  const oter = (html: string, section: Correction["section"]): string => {
    for (const seg of segmenter(html)) {
      for (const p of phrasesDe(seg)) {
        for (const url of hrefsDe(p).filter((h) => morts.has(h))) {
          liens.push({ section, url, phrase: sansBalises(p) });
        }
      }
    }
    return html.replace(LIEN, (balise: string, interieur: string) =>
      hrefsDe(balise.slice(0, balise.indexOf(">") + 1)).some((h) => morts.has(h))
        ? interieur
        : balise,
    );
  };
  const { avant, sections } = decouperSections(article.bodyHtml);
  const directAnswer = oter(article.directAnswer, "directAnswer");
  const bodyHtml = oter(avant, "global") + sections.map((s, i) => oter(s, i)).join("");
  const faq = article.faq.map((f) => ({
    question: oter(f.question, "faq"),
    answer: oter(f.answer, "faq"),
  }));
  return { article: { ...article, directAnswer, bodyHtml, faq }, liens };
}

function renoncerOuLever(err: unknown): ResultatReparationFond {
  if (err instanceof Renoncer) return { ok: false, raison: err.message, gardes: [] };
  throw err;
}

/** Phrases de texte suivi dont un chiffre est refusé par le contrat de faits (même contrôle). */
export function phrasesAuChiffreRefuse(
  e: EntreeRedaction,
  article: ArticleRedige,
): Array<{ section: Correction["section"]; texte: string }> {
  const candidats: Candidat[] = [];
  const x: Contexte = {
    e,
    chiffres: creerControleChiffres(e, texteDeLArticle(article)),
    lienPermis: () => true,
    motifLien: "",
    retraits: [],
    accepte: new Set(),
    candidats,
  };
  try {
    retirerPhrases(x, article);
  } catch (err) {
    if (err instanceof Renoncer) return [];
    throw err;
  }
  return candidats
    .filter((c) => c.motif.startsWith("chiffre_"))
    .map(({ section, texte }) => ({ section, texte }));
}

export function reparerDefautsDeFond(
  e: EntreeRedaction,
  article: ArticleRedige,
  corrections: ReadonlyArray<Correction>,
  cumul?: CumulRetraits,
): ResultatReparationFond {
  const fond = corrections.filter((c) => estCorrectionGrave(c));
  if (fond.length === 0) return { ok: false, raison: "aucun défaut de fond", gardes: [] };
  const autres: Garde[] = fond
    .filter((c) => !CODES_REPARABLES.has(c.probleme))
    .map((c) => ({
      section: c.section,
      probleme: c.probleme,
      motif: `défaut non réparable : ${c.probleme}`,
    }));
  if (autres.length === fond.length) {
    return {
      ok: false,
      raison: `défaut non réparable : ${[...new Set(fond.map((c) => c.probleme))].join(", ")}`,
      gardes: autres,
    };
  }
  const x: ContexteDeBase = {
    e,
    chiffres: creerControleChiffres(e, texteDeLArticle(article)),
    lienPermis: creerControleLiens(e, texteDeLArticle(article)),
    motifLien: "lien_non_autorise",
  };
  try {
    return appliquer(x, article, cumul, new Set(), autres);
  } catch (err) {
    return renoncerOuLever(err);
  }
}

// ── Défauts cités par le vérificateur de faits ──────────────────────────────────────────────────

/** Une phrase de l'article (texte normalisé) ; `retirable` faux : intertitre, tableau, hypothèses. */
interface Unite {
  readonly section: Correction["section"];
  readonly texte: string;
  readonly retirable: boolean;
}

const norme = (html: string) => normaliserTitre(sansBalises(html));

function unitesDe(a: ArticleRedige, editeurs: ReadonlyArray<string | null | undefined>): Unite[] {
  const unites: Unite[] = [];
  const ajouter = (html: string, section: Correction["section"], retirable: boolean) => {
    for (const p of phrasesDe(html)) {
      const texte = norme(p);
      if (texte !== "") unites.push({ section, texte, retirable });
    }
  };
  ajouter(a.directAnswer, "directAnswer", true);
  const { avant, sections } = decouperSections(a.bodyHtml);
  [avant, ...sections].forEach((html, n) => {
    const section = n === 0 ? ("global" as const) : n - 1;
    const segments = segmenter(html);
    const hypotheses = marquerBlocsExemple(segments, editeurs);
    let profondeurTable = 0;
    segments.forEach((seg, k) => {
      const dansTable = profondeurTable > 0;
      profondeurTable +=
        (seg.match(/<table(?=[\s>])/gi)?.length ?? 0) - (seg.match(/<\/table>/gi)?.length ?? 0);
      const bloc = /^<(p|li)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/i.exec(seg);
      if (bloc) ajouter(bloc[2] ?? "", section, !dansTable && hypotheses[k] !== true);
      ajouter(bloc ? seg.slice(bloc[0].length) : seg, section, false);
    });
  });
  for (const f of a.faq) {
    const question = norme(f.question);
    if (question !== "") unites.push({ section: "faq", texte: question, retirable: true });
    ajouter(f.answer, "faq", true);
  }
  return unites;
}

/** Mots entiers seulement : « 5 salariés » n'est pas dans « 15 salariés ». */
const contient = (texte: string, cherche: string) => ` ${texte} `.includes(` ${cherche} `);

/**
 * Texte normalisé à chercher : l'affirmation, sans l'intertitre qui la précède quand le vérificateur
 * les a lus d'une traite (un titre sans ponctuation se colle à la première phrase de la section).
 */
function sansIntertitre(a: string, article: ArticleRedige, section: Correction["section"]): string {
  if (typeof section !== "number") return a;
  const html = decouperSections(article.bodyHtml).sections[section] ?? "";
  for (const m of html.matchAll(/<(h[2-6])(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)) {
    const titre = norme(m[2] ?? "");
    if (titre !== "" && a.startsWith(`${titre} `)) return a.slice(titre.length + 1);
  }
  return a;
}

/**
 * La phrase visée, retrouvée de façon UNIQUE dans sa section (« global » : dans tout l'article).
 * Absente de la section annoncée (le vérificateur se trompe parfois d'un rang) : cherchée dans tout
 * l'article, acceptée seulement si UNE unité correspond. L'unité rendue porte la section réelle.
 */
function localiser(
  article: ArticleRedige,
  unites: ReadonlyArray<Unite>,
  affirmation: string,
  section: Correction["section"],
): { unite: Unite; cherche: string } {
  const lisible = (a: string) => a.length >= LONGUEUR_MIN_AFFIRMATION && a.split(" ").length >= 3;
  const trouver = (a: string) =>
    unites.filter((u) => (section === "global" || u.section === section) && contient(u.texte, a));
  let cherche = normaliserTitre(affirmation);
  if (!lisible(cherche)) throw new Renoncer("affirmation trop courte pour désigner une phrase");
  let trouvees: Unite[] = [];
  const essayer = (texte: string) => {
    for (const a of [texte, sansIntertitre(texte, article, section)]) {
      if (trouvees.length > 0 || !lisible(a)) continue;
      trouvees = trouver(a);
      if (trouvees.length > 0) cherche = a;
    }
  };
  essayer(cherche);
  // Un seul autre essai, sans la parenthèse finale (commentaire ajouté par le vérificateur),
  // retirée AVANT la normalisation, qui effacerait les parenthèses.
  const sansParenthese = affirmation.replace(/\s*\([^()]*\)(?=\s*[.!?…]?\s*$)/, "");
  if (trouvees.length === 0 && sansParenthese !== affirmation) {
    essayer(normaliserTitre(sansParenthese));
  }
  if (trouvees.length === 0) {
    const ailleurs = chercherPartout(article, unites, affirmation, sansParenthese, lisible);
    trouvees = ailleurs.trouvees;
    cherche = ailleurs.cherche ?? cherche;
  }
  if (trouvees.length === 0) {
    throw new Renoncer(`affirmation introuvable dans la section ${String(section)}`);
  }
  if (trouvees.length > 1) {
    throw new Renoncer(`affirmation ambiguë dans la section ${String(section)}`);
  }
  const unite = trouvees[0]!;
  if (!unite.retirable) {
    throw new Renoncer("affirmation dans un intertitre, un tableau ou un bloc d'hypothèses");
  }
  return { unite, cherche };
}

/**
 * La phrase entière que vise une affirmation, si elle est unique et retirable (mêmes règles que la
 * réparation) ; `null` sinon. `cle` : son texte normalisé.
 */
export function situerPhrase(
  e: EntreeRedaction,
  article: ArticleRedige,
  affirmation: string,
  section: Correction["section"],
): { section: Correction["section"]; cle: string } | null {
  try {
    const unites = unitesDe(
      article,
      e.faits.map((f) => f.editeur),
    );
    const { unite } = localiser(article, unites, affirmation, section);
    return { section: unite.section, cle: unite.texte };
  } catch (err) {
    if (err instanceof Renoncer) return null;
    throw err;
  }
}

/** Mêmes textes, sur tout l'article ; l'intertitre retiré ne désigne que sa propre section. */
function chercherPartout(
  article: ArticleRedige,
  unites: ReadonlyArray<Unite>,
  affirmation: string,
  sansParenthese: string,
  lisible: (a: string) => boolean,
): { trouvees: Unite[]; cherche: string | null } {
  const nombreDeSections = decouperSections(article.bodyHtml).sections.length;
  for (const texte of new Set([affirmation, sansParenthese].map(normaliserTitre))) {
    const trouvees = new Set<Unite>();
    let cherche: string | null = null;
    const chercher = (a: string, section: number | null) => {
      if (!lisible(a)) return;
      for (const u of unites) {
        if ((section === null || u.section === section) && contient(u.texte, a)) {
          trouvees.add(u);
          cherche = a;
        }
      }
    };
    chercher(texte, null);
    for (let i = 0; i < nombreDeSections; i++) {
      const sans = sansIntertitre(texte, article, i);
      if (sans !== texte) chercher(sans, i);
    }
    if (trouvees.size > 0) return { trouvees: [...trouvees], cherche };
  }
  return { trouvees: [], cherche: null };
}

/** Types d'apport distincts exigés à la porte (B07, réglage `apportsMin` par défaut). */
const APPORTS_DISTINCTS_MIN = 2;

/**
 * Un bloc `<!--apport:X-->` ne doit jamais se vider : il compte à la porte (B07). Un bloc retiré en
 * entier n'est admis que s'il reste assez d'apports distincts non vides.
 */
function controlerApports(avant: ArticleRedige, apres: ArticleRedige): void {
  const a = extraireApports(avant.bodyHtml);
  const b = extraireApports(apres.bodyHtml);
  const vides = (blocs: typeof a) => blocs.filter((bloc) => estVide(bloc.html)).length;
  const distincts = new Set(b.filter((bloc) => !estVide(bloc.html)).map((bloc) => bloc.type)).size;
  if (vides(b) > vides(a) || (a.length !== b.length && distincts < APPORTS_DISTINCTS_MIN)) {
    throw new Renoncer("un bloc apport deviendrait vide");
  }
}

/** Case d'un tableau qui portait une règle non confirmée. */
const CASE_A_VERIFIER = "À vérifier sur le site officiel";

/**
 * Règle de droit que le retrait n'a pas pu ôter (FAQ au minimum, paragraphe d'une phrase, tableau) :
 * un conseil de vérification sans chiffre prend sa place. Un intertitre reste signalé.
 */
function reglesEnConseils(
  e: EntreeRedaction,
  avant: ArticleRedige,
  corrections: ReadonlyArray<Correction>,
  resultat: ResultatReparationFond,
  cumul: CumulRetraits | undefined,
): ResultatReparationFond {
  const regles = corrections
    .filter((c) => estMotifDeRegle(c.verification?.motif))
    .map((c) => c.verification!.affirmation ?? "")
    .filter((a) => normaliserTitre(a).length >= LONGUEUR_MIN_AFFIRMATION);
  if (regles.length === 0) return resultat;
  const cles = [...new Set(regles.map(normaliserTitre))];
  const retraits: Retrait[] = [];
  const dans = (contenu: string, section: Correction["section"], lisible = sansBalises) => {
    const toutes = phrasesDe(contenu);
    if (!toutes.some((p) => cles.some((k) => contient(norme(p), k)))) return contenu;
    const sortie: string[] = [];
    let remplacee = false;
    for (const p of toutes) {
      const texte = lisible(p);
      const visee = cles.some((k) => contient(norme(p), k));
      if (!visee && !(remplacee && REPRISE.test(texte))) {
        sortie.push(p);
        remplacee = false;
        continue;
      }
      if (!baliseEquilibree(p) || /<[^>]*$/.test(p) || /^[^<]*>/.test(p)) return contenu;
      const conseil = CONSEIL_DE_VERIFICATION[domaineDeRegle(texte) ?? "droit"];
      const marqueurs = (p.match(MARQUEURS_APPORT) ?? []).join("");
      const neuf = visee && !sortie.some((x) => x.includes(conseil)) ? conseil : "";
      if (marqueurs || neuf) sortie.push(`${marqueurs}${neuf}`);
      retraits.push({
        section,
        motif: "règle de droit non confirmée, remplacée par un conseil",
        nature: "phrase",
        texte,
      });
      remplacee = visee;
    }
    return sortie.join(" ").trim();
  };
  const editeurs = e.faits.map((f) => f.editeur);
  const fragment = (html: string, section: Correction["section"]) => {
    const segments = segmenter(html);
    const hypotheses = marquerBlocsExemple(segments, editeurs);
    return segments
      .map((seg, k) => {
        const bloc = /^(<(p|li|td)(?:\s[^>]*)?>)([\s\S]*?)(<\/\2>)/i.exec(seg);
        if (!bloc || hypotheses[k]) return seg;
        const [entier, ouvre, balise, contenu, ferme] = bloc as unknown as string[];
        const neuf = dans(contenu!, section);
        if (neuf === contenu) return seg;
        const texte = balise!.toLowerCase() === "td" ? CASE_A_VERIFIER : neuf;
        return `${ouvre}${texte}${ferme}${seg.slice(entier!.length)}`;
      })
      .join("");
  };
  const base = resultat.ok ? resultat.article : avant;
  const { avant: intro, sections } = decouperSections(base.bodyHtml);
  const article: ArticleRedige = {
    ...base,
    directAnswer: dans(base.directAnswer, "directAnswer", texteAffiche),
    bodyHtml: fragment(intro, "global") + sections.map((s, i) => fragment(s, i)).join(""),
    faq: base.faq.map((f) => ({ ...f, answer: dans(f.answer, "faq", texteAffiche) })),
  };
  if (retraits.length === 0) return resultat;
  const reste = ` ${norme(texteDeLArticle(article).join(" "))} `;
  const gardes = resultat.gardes.filter((g) => {
    const k = normaliserTitre(g.phrase ?? "");
    return !cles.some((cle) => contient(k, cle)) || contient(reste, k);
  });
  return {
    ok: true,
    article,
    gardes,
    retraits: [...(resultat.ok ? resultat.retraits : []), ...retraits],
    problemes: analyserArticle(e, article),
    cumul: resultat.ok ? resultat.cumul : (cumul ?? { motsReference: mots(avant), motsRetires: 0 }),
  };
}

/**
 * Retire les phrases que le vérificateur n'a pas confirmées et la balise des liens morts qu'il a
 * trouvés. Lit seulement les champs structurés `verification`. Défaut par défaut : une cible
 * introuvable, ambiguë ou intouchable est gardée et signalée, les autres sont traitées.
 */
export function reparerDefautsDuVerificateur(
  e: EntreeRedaction,
  article: ArticleRedige,
  corrections: ReadonlyArray<Correction>,
  cumul?: CumulRetraits,
): ResultatReparationFond {
  if (corrections.every((c) => !c.verification?.url && !c.verification?.affirmation)) {
    const motif = "défaut du vérificateur sans cible précise";
    return {
      ok: false,
      raison: motif,
      gardes: corrections.map((c) => ({ section: c.section, probleme: c.probleme, motif })),
    };
  }
  try {
    const editeurs = e.faits.map((f) => f.editeur);
    const unites = unitesDe(article, editeurs);
    const vises = new Map<string, string>();
    const cherches = new Map<string, string>();
    const morts = new Set<string>();
    const gardes: Garde[] = [];
    const jumelles = new Map<string, string>();
    /** Une règle de droit sort de PARTOUT : chaque phrase qui la porte mot pour mot est visée. */
    const viserLaRegle = (c: Correction): boolean => {
      const v = c.verification!;
      const cherche = normaliserTitre(v.affirmation ?? "");
      if (!estMotifDeRegle(v.motif) || cherche.length < LONGUEUR_MIN_AFFIRMATION) return false;
      const portent = unites.filter((u) => u.retirable && contient(u.texte, cherche));
      for (const u of portent) {
        const cle = `${String(u.section)}|${u.texte}`;
        vises.set(cle, `verificateur, ${v.motif}`);
        cherches.set(cle, cherche);
        jumelles.set(cle, cherche);
      }
      return portent.length > 0;
    };
    for (const c of corrections) {
      const v = c.verification;
      if (v?.url) morts.add(v.url);
      else if (v?.affirmation && viserLaRegle(c)) continue;
      else if (v?.affirmation) {
        try {
          const { unite, cherche } = localiser(article, unites, v.affirmation, c.section);
          const cle = `${String(unite.section)}|${unite.texte}`;
          vises.set(cle, `verificateur, ${v.motif}`);
          cherches.set(cle, cherche);
        } catch (err) {
          if (!(err instanceof Renoncer)) throw err;
          gardes.push({
            section: c.section,
            probleme: c.probleme,
            phrase: v.affirmation,
            motif: err.message,
          });
        }
      } else {
        gardes.push({
          section: c.section,
          probleme: c.probleme,
          motif: "défaut du vérificateur sans cible précise",
        });
      }
    }
    const x: ContexteDeBase = {
      e,
      // Les chiffres ont déjà passé le contrat du rédacteur ; l'analyse finale les rejoue.
      chiffres: () => [],
      // Les liens morts sont traités à part (balise seule) : aucune phrase ne part pour un lien.
      lienPermis: (href) => href !== "#balise-illisible",
      motifLien: "lien_mort",
      viser: (texte, section) => vises.get(cleDe(section, texte)) ?? null,
    };
    const controler = (repare: ArticleRedige, retenues: ReadonlySet<string>) => {
      // Rien de ce qui est retiré ne doit survivre ailleurs dans l'article.
      const restantes = unitesDe(repare, editeurs);
      const cibles = [...cherches].filter(([cle]) => retenues.has(cle)).map(([, a]) => a);
      if (cibles.some((a) => restantes.some((u) => contient(u.texte, a) || correspond(u.texte, a))))
        throw new Renoncer("affirmation encore présente ailleurs dans l'article");
    };
    const resultat = appliquer(x, article, cumul, morts, gardes, controler, jumelles);
    return reglesEnConseils(e, article, corrections, resultat, cumul);
  } catch (err) {
    return renoncerOuLever(err);
  }
}
