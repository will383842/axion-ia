/**
 * R4 · Rédacteur sous contrat de faits (conception § 3, addendum § 8.2 ; PR C7). Modèle : Opus.
 *
 * Entrée : brief + plan figé + dossier de preuves. Il n'a le droit d'énoncer un chiffre que s'il
 * est dans le dossier, AVEC son lien. Le modèle écrit, le CODE contrôle chaque contrat :
 *  - jamais de `<h1>` (le gabarit le rend) : retiré, drapeau `h1DansSortieBrute` levé ;
 *  - autant de H2 que le plan, dans l'ordre (`ordre_plan`) ;
 *  - réponse directe de 40 à 60 mots ; ouverture `<p data-aeo="answer">` sous au moins 70 % des H2 ;
 *  - aucun chiffre hors dossier, chaque chiffre sourcé dans son paragraphe ;
 *  - FAQ tirée du seul brief (jamais comblée), texte jamais caché, règles de marque, pas de « relu » ;
 *  - longueur dans la fourchette du brief (signalée, non bloquante à la lecture).
 * Le prompt de la voie « chaîne » ne reprend PAS les consignes de l'ancien générateur : « 8 questions
 * People-Also-Ask réelles » (inventées), « longueur déterminante », dernière section imposée.
 *
 * La réécriture ciblée ne reprend QUE les sections en cause (les autres restent identiques, octet
 * pour octet) et ne change jamais un titre H2 (ancres déjà citées). Aucune entrée-sortie ici.
 */

import { z } from "zod";
import type { Brief } from "../../equipe/brief";
import { MARQUE_DESACCORD, type FaitSource } from "./collecteur-faits";
import {
  compterAppelsAction,
  estCorrectionGrave,
  estGlobaleReecrivable,
  CONSIGNE_DONNEES,
  REGLES_MARQUE_PROMPT,
  appelerRole,
  encadrerDonnees,
  hrefInterdit,
  hrefsDe,
  diagnosticDe,
  lireJsonAvecUneCorrection,
  verifierReglesMarque,
  type AppelModele,
  type CompteurCout,
  type Correction,
  texteAffiche,
  liensVisibles,
  otees,
} from "./commun";
import {
  BALISES_NON_EQUILIBREES,
  normaliserGuillemetsAttributs,
  raisonHtmlCoupe,
  raisonSectionCoupee,
  raisonTexteCoupe,
} from "./html-coupe";
import { schemaJsonDe } from "./schema-json";
import { nombresDe } from "./nombres";
import { masquerNormes } from "./noms-de-normes";
import { porteUnPrixMaison } from "./natures-sensibles";
import {
  chiffresAdmis,
  chiffresDeLIntertitre,
  chiffresPosesDansLExemple,
  montantsDesCellules,
  marquerBlocsExemple,
  cleAdmise,
  refuseLAdmission,
} from "./chiffres-admis";
import {
  compterMotsContenu,
  motsSignificatifs,
  normaliserTitre,
  verifierTitres,
} from "./structure-hn";
import type { StructureBrief } from "./strateg-brief";
import { avecConsignes, type ConsignesRedaction } from "./consignes-editoriales";
import { blocsExemplesRecents, type ExemplesRecents } from "./exemples-recents";
import { blocsConnaissances, systemeAvecFiche, type ConnaissancesInternes } from "./connaissances";
import { consigneDossierMince } from "./peu-de-sources";
import { avecReperes, blocsReperes } from "./reperes-droit";
import { estRegle } from "../../fact-check/regles-en-vigueur";
import { sujetIndustriel } from "./sujet-industriel";
import { PARAGRAPHE_JOURNEE_IA, sansPhraseRemboursement } from "./offre-maison";

export interface EntreeRedaction {
  readonly brief: Brief;
  readonly structure: StructureBrief;
  readonly faits: ReadonlyArray<FaitSource>;
  readonly maintenant: Date;
  /** Titre commandé par le plan : le brief le réécrit, le rédacteur le voit tel quel. */
  readonly titreCommande?: string;
  /** Voie dépôt : `planHn` vient des H2 de l'article, pas d'un stratège. */
  readonly planReconstruit?: boolean;
  /** Consignes éditoriales (LOT 2) ; absent = prompt inchangé. */
  readonly consignes?: ConsignesRedaction;
  /** Exemples récents du secteur (LOT 7), en DONNÉES ; absent = prompt inchangé. */
  readonly exemples?: ExemplesRecents;
  /** Connaissances internes (hors dossier de preuves) ; absent = prompt inchangé. */
  readonly connaissances?: ConnaissancesInternes;
}

export interface ArticleRedige {
  /** Réponse directe de 40 à 60 mots (champ rendu sous le H1). */
  readonly directAnswer: string;
  /** Corps HTML : H2, paragraphes, listes, tableaux. Jamais de `<h1>`. */
  readonly bodyHtml: string;
  readonly faq: ReadonlyArray<{ readonly question: string; readonly answer: string }>;
  /** Un `<h1>` figurait dans la sortie brute du modèle (lu par B18 de la porte). */
  readonly h1DansSortieBrute: boolean;
}

/** Questions prévues au brief, rendues par le modèle, puis reconnues comme venant du brief. */
export interface BilanFaq {
  readonly prevues: number;
  readonly rendues: number;
  readonly reconnues: number;
}

export type ResultatRedaction =
  | {
      readonly verdict: "redige";
      readonly article: ArticleRedige;
      /** Vide = conforme. Sinon : corrections localisées pour la réécriture ciblée. */
      readonly problemes: ReadonlyArray<Correction>;
      /** Corrections que la réécriture ciblée ne sait pas viser (ex. appel à l'action dans l'introduction) : à relire par un humain. */
      readonly nonReecrites?: ReadonlyArray<Correction>;
      /** C37e : défauts GRAVES déjà présents dans l'article d'AVANT la réécriture (pour ne rien jeter au repli). */
      readonly gravesAvant?: ReadonlyArray<Correction>;
      /** C44 : parties réécrites arrivées vides ou coupées : l'ancienne version est gardée. */
      readonly reecrituresRefusees?: ReadonlyArray<{
        readonly section: Correction["section"];
        readonly raison: string;
      }>;
      /** C44 : première rédaction seulement ; dit pourquoi une FAQ est vide. */
      readonly bilanFaq?: BilanFaq;
      /** Réponses reconnues mais trop peu nombreuses pour une FAQ : gardées pour la compléter. */
      readonly faqReconnue?: ArticleRedige["faq"];
    }
  | { readonly verdict: "illisible"; readonly raison: string; readonly diagnostic?: string };

/** Un guillemet double non échappé ferme la chaîne JSON : tout le reste de la section est perdu. */
const CONSIGNE_GUILLEMETS =
  "HTML dans le JSON : écris toujours les attributs entre guillemets simples (<p data-aeo='answer'>, <a href='…'>), jamais entre guillemets doubles.";

export const PROMPT_REDACTEUR_SYSTEME = [
  "Tu es le rédacteur d'une équipe éditoriale. Tu écris pour le décideur du public visé, avec les mots de son secteur : phrases courtes, voix active, vocabulaire d'un dirigeant, zéro jargon, zéro remplissage.",
  "Tu suis le PLAN du brief : exactement les H2 donnés, dans l'ordre, sans en ajouter ni en retirer ; seul un H2 auquel l'article ne peut pas répondre est reformulé. Pas de <h1>. Pas de numéro d'étape écrit, sauf le « Étape n : » que porte déjà un intertitre du plan.",
  "Pour ce H2 sans réponse : reformule son intertitre vers ce que l'article sait vraiment dire, en gardant un de ses mots importants, et ne le remplis jamais d'un simple renvoi vers un texte officiel.",
  "Réponse directe (directAnswer) : 40 à 60 mots (vise 50), qui répond tout de suite à la question du titre. Elle et le premier H2 disent ce que le dirigeant y gagne (marge, trésorerie, chiffre d'affaires ou temps rendu ; association ou collectivité : budget, délais, service rendu), comme un but, sans chiffre inventé. Sous chaque H2 informatif : un premier paragraphe <p data-aeo='answer'> dont les 1 à 2 premières phrases répondent directement à la question du titre ; 40 à 60 mots en tout, en phrases courtes (jamais plus de 30 mots), compréhensible seul, sans pronom de reprise en tête. Rien de caché (pas de <details>).",
  "CONTRAT DE FAITS : tu n'énonces aucun chiffre hors du dossier de preuves. Un chiffre du dossier se cite avec son année et un lien <a href='URL du dossier'>éditeur</a> dans le même paragraphe. Sinon, écris sans chiffre. L'année à laquelle se rapporte une donnée (exercice 2019, enquête 2024) est toujours dite, jamais remplacée par l'année de publication. Un taux ne s'applique qu'à la population et à la base de calcul de sa source. Un exemple se décrit sans aucun chiffre (ni montant, ni durée, ni pourcentage), sauf un chiffre du dossier ou un calcul dans un bloc qui commence par « Hypothèses de calcul : ». Les petits décomptes (3 étapes) restent permis.",
  "Sans source au dossier, un constat de métier s'écrit comme une vérification que le lecteur fait chez lui (« Vérifiez si vos régleurs notent ces temps au moment du réglage ou après coup »), jamais comme une fréquence ou une généralité (« souvent », « la plupart des ateliers », « dans les ateliers »).",
  `Un fait du dossier précédé de « ${MARQUE_DESACCORD.trim()} » : ne tranche pas. Donne les deux valeurs, une phrase par valeur, chacune avec son lien et son année, jamais les deux valeurs dans la même phrase. Si l'autre valeur ne figure pas au dossier, n'en invente pas. Et ne recopie jamais la marque dans l'article.`,
  "FAQ (affichée en fin d'article) : 5 à 8 questions (3 ou 4 si le brief n'en fournit pas plus), seulement celles du brief marquées pour la FAQ, avec une réponse de 25 à 200 mots. Si le brief n'en fournit pas 3, laisse la FAQ vide : n'invente jamais une question. Quand il en fournit au moins 3, réponds à chacune des questions marquées (8 au plus), recopiée mot pour mot. Exception : une réponse qui ne fait que renvoyer vers un organisme n'est pas gardée : prends à sa place une question marquée à laquelle le dossier répond (s'il n'en reste pas 3, garde-la et réponds d'abord sur ce que le lecteur peut vérifier chez lui). Dans la FAQ, aucune question ne reprend un intertitre de l'article, ni ne redit une autre question : laisse de côté la question marquée qui le ferait. Seulement s'il en restait alors moins de 3, garde-la, une seule au plus : la réponse est courte, sous un autre angle, avec d'autres mots, et ne répète pas la section.",
  "Longueur : vise le milieu de la fourchette du brief ; écris moins si les questions sont couvertes. Le mot de métier principal du titre et chaque terme technique reçoivent à leur première apparition une définition courte (« X est… », une phrase). Nomme la norme ou la loi dont tu parles (ISO 9001) dès la première mention, jamais seulement « la norme ». Utilise une liste ou un tableau quand c'est le bon format.",
  "Apports originaux (critère B07) : marque au moins deux apports distincts avec EXACTEMENT ces commentaires HTML, seuls commentaires permis : <!--apport:A-->…<!--/apport--> (A = exemple concret, B = chiffre sourcé du dossier, C = angle propre aux organisations françaises, D = donnée propre). Aucun autre commentaire HTML. L'apport C tient dans une phrase d'au moins 12 mots qui nomme le point français et dit ce qu'il change. L'apport C ne parle jamais de l'offre de la maison (Journée IA, ses langues, son prix, ses garanties) : un fait français utile au lecteur, ou rien.",
  "Liens internes : place dans le corps les liens internes de la liste « liens-internes » fournie (au moins trois s'il y en a trois ou plus), avec <a href='/chemin'> exactement tel quel ; aucun autre lien interne.",
  "Prends parti : une recommandation nette, et le cas où le lecteur ferait mieux de ne pas le faire. Jamais « ni bon ni mauvais », ni « cela dépend » sans trancher. Jamais de formule en miroir qui oppose ce que fait l'outil à ce que fait la personne (ancien slogan supprimé), même variée : dis en une phrase concrète qui vérifie quoi, et quand.",
  "Un fait du dossier ne sert que s'il aide le lecteur à décider : sinon laisse-le. Aucun n'est obligatoire, et l'article s'écrit sans source.",
  `Fin du dernier H2 : une liste <ul> de 2 ou 3 gestes pour un premier relevé simple, cette semaine, avec les chiffres de l'entreprise (retrouver, comparer, noter), jamais l'installation d'un outil ni le mot « seul » ; puis une phrase qui dit ce qu'Axion-IA.com prend ensuite en charge ; puis la proposition de la maison : la Journée IA en une phrase sans lien, suivie de ce paragraphe recopié mot pour mot : <p>${PARAGRAPHE_JOURNEE_IA}</p>`,
  "Honnêteté : n'écris jamais « relu par » ni aucun nom d'auteur. Aucune persona.",
  "Droit : d'une règle, n'écris que ce que dit le dossier de preuves, avec ses conditions et ses seuils. S'il ne donne qu'un titre d'article ou de chapitre, n'en tire aucune conséquence et n'en fais pas une section (sous un H2 imposé : reformule-le comme dit plus haut). Loi ou norme : texte officiel (dossier ou reperes-droit), jamais un cabinet seul ; sinon nomme la source secondaire. L'avis d'un cabinet privé sur une loi est attribué à ce cabinet, jamais présenté comme la règle. Toute source nommée porte son lien du dossier, FAQ comprise. Ne parle jamais au lecteur du dossier, du brief ni des consignes ; dis quel texte vérifier et auprès de qui.",
  "Tiers et pages de la maison : aucune généralité critique sur des tiers (éditeurs, guides, concurrents, prestataires) sans source du dossier ; écris un conseil au lecteur (« vérifiez si votre calcul… »). Un exemple de nos pages est dit « exemple type », jamais « cas réel ».",
  "Prudence : pas de « la plupart des entreprises », « beaucoup de » ou « souvent » présentés comme un constat sans source du dossier : écris « si votre atelier… » ou « vérifiez si… ». Pas de résultat certain (« vous gardez le contrat », « votre trésorerie suit ») : un effet au conditionnel ou lié à une condition. Garde ta position tranchée, sans qu'une autre section la contredise ; un tableau « qui fait quoi » donne les mêmes acteurs et les mêmes tâches que le texte.",
  "Exemple chiffré : « Exemple type, non tiré d'un client réel. », un paragraphe « Hypothèses de calcul : » qui porte les chiffres de départ (jamais sans chiffre), puis un même tableau pour le cas de départ et le cas proposé, colonnes nommées d'après ce qui change VRAIMENT entre les deux (« sans règle » et « avec règle », « prix actuel » et « prix relevé », « saisie à la main » et « saisie préparée par l'IA », ou bon et mauvais cas) ; « avec l'IA » seulement pour ce que l'outil fait lui-même, jamais pour l'effet d'une règle de calcul, d'une hausse de prix ou d'une nouvelle habitude. Si une autre cause que l'outil joue, le paragraphe d'hypothèses la nomme. Le temps d'un salaire payé de toute façon s'appelle « valeur du temps », jamais un coût économisé. Le tableau porte : prix, coût et marge, hypothèses puis résultats ; compte le coût de la solution elle-même (celui de l'outil posé en hypothèse). Argent encaissé et heures rendues sur des lignes séparées, sans jamais présenter un temps rendu comme de l'argent encaissé ; quantités entières arrondies au-dessus pour ce qu'il faut produire ou acheter, au-dessous pour ce qu'on gagne ; écris toutes les hypothèses, toute marge et tout arrondi, pour que le lecteur refasse le calcul. Deux choix comparés : les coûts des deux côtés, ou « à demander au fournisseur ». Juste sous le tableau, un paragraphe d'UNE seule phrase de lecture, jamais une promesse : d'où vient l'écart, ou ce qu'il reste à faire, dans l'une de ces formes et sans un mot de plus : « L'écart de X € vient de N dossiers à P € chacun. » (N fois P donne EXACTEMENT X, N est écrit dans les hypothèses) ; « L'écart de X € représente P € par dossier. » (jamais un quotient arrondi) ; « Sur les T heures rendues, A viennent de la ligne « LIGNE ». » (T est l'écart de la ligne de total, A celui de cette ligne) ; « Il reste à vérifier les N dossiers. ». X est l'écart de deux cases d'une même ligne ; « dossier » devient l'unité de ton exemple. Si aucune ne tombe juste : annonce le résultat en nommant sa ligne et sa colonne, en recopiant mot pour mot ce modèle, rien après : « Dans cet exemple, la ligne « LIGNE » donne MONTANT dans la colonne « COLONNE », contre MONTANT dans la colonne « COLONNE ». » (la partie « , contre … » est facultative) ; LIGNE et COLONNE sont des libellés du tableau recopiés en entier, MONTANT la cellule à leur croisement. Un taux de rebut s'applique aux pièces produites : pièces bonnes divisées par (1 moins le taux). Un coût de première année donne aussi le résultat des années suivantes, avec les mêmes hypothèses. Aucune phrase ne contredit un chiffre donné ailleurs dans l'article, aucun fait du dossier ne contredit le tableau. Libellés de colonne ou de ligne et hypothèses de l'exemple : jamais « mise en place », « automatisation », « offre », « formation », « accompagnement » ni « demi-journée », qui s'y lisent comme une prestation de la maison : écris « coût de démarrage », « coût de l'outil », ou des heures. Aucun montant de l'exemple n'est égal à un tarif de la maison.",
  "Si le titre porte un lieu, nomme-le dans l'introduction et dis en une phrase concrète ce que cela change pour le lecteur (type d'entreprises, métier dominant), sans chiffre ni fait inventé, jamais « comme ailleurs ».",
  "Ne coupe pas la fin d'une phrase de source qui en limite la portée, et ne tire d'une source ni obligation, ni « suffit », ni « donc » qu'elle ne dit pas.",
  "Règles de marque :\n- " + REGLES_MARQUE_PROMPT,
  CONSIGNE_DONNEES,
  CONSIGNE_GUILLEMETS,
  'Réponds uniquement par un objet JSON : {"directAnswer": "...", "bodyHtml": "...", "faq": [{"question": "...", "answer": "..."}]}.',
].join("\n\n");

/** Renvoi d'un montant écrit dans une cellule de l'exemple : la seule forme admise. */
const ECRIRE_LE_RESULTAT =
  "l'écrire juste sous le tableau, dans un paragraphe d'une seule phrase, recopiée de ce modèle et rien après : « Dans cet exemple, la ligne « LIGNE » donne MONTANT dans la colonne « COLONNE ». » ; ailleurs, ne pas le reprendre";

/** Plafonds de sortie des appels du rédacteur, repris tels quels par la correction JSON. */
const MAX_TOKENS_REDACTION = 9000;
const MAX_TOKENS_REECRITURE = 6000;

const sortieSchema = z
  .object({
    directAnswer: z.string(),
    bodyHtml: z.string(),
    faq: z
      .array(z.object({ question: z.string(), answer: z.string() }).strict())
      .max(20)
      .optional(),
  })
  .strict();

const sortieReecritureSchema = z
  .object({
    sections: z
      .array(z.object({ index: z.number().int().min(0), html: z.string() }).strict())
      .optional(),
    directAnswer: z.string().optional(),
    faq: z
      .array(z.object({ question: z.string(), answer: z.string() }).strict())
      .max(20)
      .optional(),
  })
  .strict();

// ── Utilitaires HTML (lecture seule, sans interprétation du DOM) ───────────

export const sansBalises = (html: string) =>
  otees(html)
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Coupe le corps avant chaque `<h2` : `avant` = ce qui précède, `sections` = H2 + son contenu. */
export function decouperSections(bodyHtml: string): { avant: string; sections: string[] } {
  const positions: number[] = [];
  const re = /<h2[\s>]/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(bodyHtml)) !== null) positions.push(m.index);
  if (positions.length === 0) return { avant: bodyHtml, sections: [] };
  const sections = positions.map((debut, i) =>
    bodyHtml.slice(debut, positions[i + 1] ?? bodyHtml.length),
  );
  return { avant: bodyHtml.slice(0, positions[0]), sections };
}

const titreH2 = (section: string) =>
  sansBalises(/<h2[^>]*>([\s\S]*?)<\/h2>/i.exec(section)?.[1] ?? "");

// ── Contrôles ───────────────────────────────────────────────────────────────

/** Étiquette refusée (premier pas = un échange humain) ; contrôlée ici, hors `MOTIFS_MARQUE`, seulement si les consignes de conviction sont actives. */
const ETIQUETTE_DIAGNOSTIC = /\bDiagnostic\s+IA\b/;

const PRONOMS_DE_REPRISE = /^(elle|elles|cela|ce dernier|celle-ci|celui-ci|ces derniers|ils)\b/i;
const IL_PERMIS = /^il\s+(faut|existe|y a|est|s'agit|suffit|reste)\b/i;

/** Découpage d'un fragment en blocs de contrôle : la source d'un chiffre se cherche dans SON bloc. */
export const segmenter = (html: string): string[] => html.split(/(?=<(?:p|li|td|h2|h3)[\s>])/i);

/**
 * Contrat de faits sur un texte. `html` = le bloc où le lien de la source doit figurer ; `null`
 * (réponse directe, FAQ) : le nom de l'éditeur doit figurer dans `contexte` (le texte entier).
 * Partagé avec la réparation mécanique (`reparation-fond.ts`) : un seul contrôle, jamais deux.
 * `admis` : voir `chiffres-admis.ts` ; sans effet si le bloc invoque une source ou un prix maison.
 */
export function creerControleChiffres(entree: EntreeRedaction, textes: ReadonlyArray<string> = []) {
  const e = avecReperes(entree, [...sujetDe(entree), ...textes]);
  const nombresDossier = new Map<string, FaitSource[]>();
  const anneesDossier = new Set<number>([e.maintenant.getUTCFullYear()]);
  for (const f of e.faits) {
    anneesDossier.add(Number(f.datePublication.slice(0, 4)));
    for (const n of nombresDe(`${f.valeur ?? ""} ${f.extrait}`)) {
      nombresDossier.set(n.cle, [...(nombresDossier.get(n.cle) ?? []), f]);
      if (n.annee) anneesDossier.add(n.valeur);
    }
  }
  const editeurs = e.faits.map((f) => f.editeur);
  return (
    texte: string,
    html: string | null,
    contexte: string = texte,
    admis?: ReadonlySet<string>,
    calcules?: ReadonlySet<string>,
    /** Hors bloc seulement : adresses des liens du texte, dont le contexte est le texte AFFICHÉ. */
    liens: ReadonlyArray<string> = [],
  ) => {
    const permis =
      admis && !refuseLAdmission(html ?? texte, editeurs) ? chiffresAdmis(texte, admis) : undefined;
    const defauts: Array<Omit<Correction, "section">> = [];
    for (const n of nombresDe(masquerNormes(sansPhraseRemboursement(texte)))) {
      if (n.annee) {
        if (!anneesDossier.has(n.valeur)) {
          defauts.push({
            probleme: "chiffre_hors_dossier",
            attendu: `Année ${n.valeur} absente du dossier`,
          });
        }
        continue;
      }
      if (!n.notable || permis?.has(cleAdmise(n))) continue;
      if (n.minutes && n.valeur === 45 && /diagnostic/i.test(contexte)) continue;
      const proprietaires = nombresDossier.get(n.cle);
      if (!proprietaires) {
        defauts.push({
          probleme: "chiffre_hors_dossier",
          attendu: calcules?.has(cleAdmise(n))
            ? `Le chiffre « ${n.cle} » est dans le tableau de l'exemple : ${ECRIRE_LE_RESULTAT}`
            : `Retirer le chiffre « ${n.cle} » ou le sourcer dans le dossier`,
        });
        continue;
      }
      const cite =
        html === null
          ? proprietaires.some(
              (f) =>
                liens.includes(f.url) ||
                (f.editeur && contexte.toLowerCase().includes(f.editeur.toLowerCase())),
            )
          : proprietaires.some((f) => html.includes(f.url));
      if (!cite) {
        defauts.push({
          probleme: "chiffre_sans_source",
          attendu: "Citer l'éditeur (lien) et l'année dans le même paragraphe",
        });
      }
    }
    return defauts;
  };
}

/** Un lien est permis s'il n'est pas interdit ET figure au dossier (externe) ou au brief (interne). */
export function creerControleLiens(entree: EntreeRedaction, textes: ReadonlyArray<string> = []) {
  const e = avecReperes(entree, [...sujetDe(entree), ...textes]);
  const urlsDossier = new Set(e.faits.map((f) => f.url));
  return (href: string): boolean =>
    !hrefInterdit(href) &&
    (/^https?:/i.test(href) ? urlsDossier.has(href) : e.structure.liensInternes.includes(href));
}

/** Ce qui dit de quoi parle l'article avant qu'il soit écrit : sert à choisir les repères de droit. */
export function sujetDe(e: EntreeRedaction): Array<string | undefined> {
  return [
    e.brief?.motCle,
    e.structure?.h1,
    e.structure?.angleUnique,
    ...(e.structure?.planHn ?? []).map((p) => p.intitule),
    ...(e.structure?.faitsACollecter ?? []),
    ...(e.structure?.faqPrevue ?? []).map((i) => e.brief?.questions?.[i]?.question),
    ...e.faits.map((f) => f.enonce),
  ];
}

export const texteDeLArticle = (a: ArticleRedige): string[] => [
  a.directAnswer,
  a.bodyHtml,
  ...a.faq.map((f) => `${f.question} ${f.answer}`),
];

export function analyserArticle(entree: EntreeRedaction, a: ArticleRedige): Correction[] {
  const e = avecReperes(entree, [...sujetDe(entree), ...texteDeLArticle(a)]);
  const pb: Correction[] = [];
  const { sections, avant } = decouperSections(a.bodyHtml);
  const plan = e.structure.planHn;

  // Structure : appariement avec le plan.
  const titres = sections.map(titreH2);
  const apparie =
    titres.length === plan.length &&
    titres.every((t, i) => {
      const prevu = new Set(motsSignificatifs(plan[i]!.intitule));
      return motsSignificatifs(t).some((m) => prevu.has(m));
    });
  if (!apparie) {
    pb.push({
      section: "global",
      probleme: "ordre_plan",
      attendu: `Exactement ${plan.length} H2, dans l'ordre du plan : ${plan.map((p) => p.intitule).join(" / ")}`,
    });
  }

  // Corps coupé (balise ou attribut non fermé, section sans texte). Un conteneur qui enveloppe plusieurs
  // H2 déséquilibre chaque section sans rien couper : l'équilibre se juge sur le corps entier.
  const corpsEquilibre = raisonHtmlCoupe(a.bodyHtml) === null;
  const signalerCoupe = (raison: string | null, section: Correction["section"]) => {
    if (raison === null || (raison === BALISES_NON_EQUILIBREES && corpsEquilibre)) return;
    pb.push({
      section,
      probleme: "html_coupe",
      attendu: `Section complète, balises fermées (${raison})`,
    });
  };
  signalerCoupe(raisonHtmlCoupe(avant), "global");
  sections.forEach((s, i) => signalerCoupe(raisonSectionCoupee(s), i));

  // Réponse directe.
  const motsDirect = compterMotsContenu(texteAffiche(a.directAnswer));
  if (motsDirect < 40 || motsDirect > 60) {
    pb.push({
      section: "directAnswer",
      probleme: "reponse_directe_longueur",
      attendu: "40 à 60 mots, vise 50",
    });
  }

  // Ouvertures (R-2, R-3) : au moins 70 % des H2 informatifs ou phase, 25 à 80 mots.
  const eligibles = sections
    .map((s, i) => ({ s, i, type: plan[i]?.type ?? "informatif" }))
    .filter((x) => x.type === "informatif" || x.type === "phase");
  const conformes = eligibles.filter((x) => {
    const ouv = /<\/h2>\s*<p[^>]*data-aeo=["']answer["'][^>]*>([\s\S]*?)<\/p>/i.exec(x.s)?.[1];
    if (ouv === undefined) return false;
    const n = compterMotsContenu(sansBalises(ouv));
    return n >= 25 && n <= 80;
  });
  if (eligibles.length > 0 && conformes.length / eligibles.length < 0.7) {
    const premier = eligibles.find((x) => !conformes.includes(x));
    pb.push({
      section: premier?.i ?? "global",
      probleme: "ouverture_absente",
      attendu: "Ouvrir chaque H2 par <p data-aeo='answer'> de 40 à 60 mots (25 à 80 tolérés)",
    });
  }
  for (const x of eligibles) {
    const ouv = /<\/h2>\s*<p[^>]*data-aeo=["']answer["'][^>]*>([\s\S]*?)<\/p>/i.exec(x.s)?.[1];
    const t = ouv ? sansBalises(ouv) : "";
    if (t && (PRONOMS_DE_REPRISE.test(t) || (/^il\b/i.test(t) && !IL_PERMIS.test(t)))) {
      pb.push({
        section: x.i,
        probleme: "ouverture_non_autonome",
        attendu: "Ouverture compréhensible seule, sans pronom de reprise",
      });
    }
  }

  // Chiffres : contrat de faits.
  const controlerChiffres = creerControleChiffres(e);
  const verifierSegment = (
    texte: string,
    html: string | null,
    section: Correction["section"],
    admis?: ReadonlySet<string>,
    segs?: ReadonlyArray<string>,
  ) => {
    const calcules = segs && montantsDesCellules(segs);
    for (const d of controlerChiffres(texte, html, texte, admis, calcules))
      pb.push({ section, ...d });
  };
  // Réponse directe et FAQ : le texte affiché est lu, les liens sont passés à part.
  const verifierHorsBloc = (brut: string, section: "directAnswer" | "faq") => {
    const texte = texteAffiche(brut);
    for (const d of controlerChiffres(
      texte,
      null,
      texte,
      undefined,
      undefined,
      liensVisibles(brut),
    ))
      pb.push({ section, ...d });
  };
  verifierHorsBloc(a.directAnswer, "directAnswer");
  for (const f of a.faq) verifierHorsBloc(`${f.question} ${f.answer}`, "faq");
  // Un exemple de calcul étiqueté « hypothèses » pose ses propres chiffres : seul ce bloc est exempté.
  const editeurs = e.faits.map((f) => f.editeur);
  const verifierSegments = (segs: string[], section: Correction["section"]) => {
    const hypotheses = marquerBlocsExemple(segs, editeurs);
    const poses = chiffresPosesDansLExemple(segs, editeurs);
    // Un plan reconstruit depuis l'article ne l'autorise jamais à se sourcer lui-même.
    const intitule =
      typeof section === "number" && !e.planReconstruit ? (plan[section]?.intitule ?? "") : "";
    segs.forEach((seg, k) => {
      // Un prix de la maison n'est jamais exempté, même dans un bloc d'exemple.
      if (hypotheses[k] && !porteUnPrixMaison(sansBalises(seg))) return;
      const titre = /^<h2[^>]*>[\s\S]*?<\/h2>/i.exec(seg)?.[0];
      if (titre === undefined) {
        verifierSegment(sansBalises(seg), seg, section, poses, segs);
        return;
      }
      const admis = new Set([...poses, ...chiffresDeLIntertitre(intitule)]);
      verifierSegment(sansBalises(titre), titre, section, admis);
      const suite = seg.slice(titre.length);
      verifierSegment(sansBalises(suite), suite, section, poses, segs);
    });
  };
  sections.forEach((s, i) => verifierSegments(segmenter(s), i));
  verifierSegments(segmenter(avant), "global");

  // FAQ : réponses de 25 à 200 mots.
  for (const f of a.faq) {
    const n = compterMotsContenu(texteAffiche(f.answer));
    if (n < 25 || n > 200)
      pb.push({
        section: "faq",
        probleme: "faq_reponse_longueur",
        attendu: "Réponse de 25 à 200 mots",
      });
  }

  // Texte caché, HTML interdit, « relu par », marque : localisés à la section fautive.
  const CACHE =
    /<details|\shidden[\s>=]|display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0|opacity\s*:\s*0|sr-only|aria-hidden/i;
  // Liste blanche STRICTE : seuls les marqueurs d'apport de la porte (B07) sont permis ; tout autre
  // commentaire HTML reste du texte caché.
  const SANS_MARQUEURS = /<!--apport:[A-D]-->|<!--\/apport-->/g;
  const INTERDIT =
    /<(script|iframe|style|object|embed|form|input|base|img|svg|link|meta|math)\b|&#|&frac\d|&(?!nbsp;|amp;|lt;|gt;|quot;|apos;)[a-z][a-z0-9]*;|[\s"'/](?:on\w+|style|class|title|alt|background|poster|data-(?!aeo\b)[\w-]*|srcset|src)\s*=/i;
  const RELU = /\brelu(?:e|s|es)?\s+par\b/i;
  const controlerForme = (html: string, texte: string, section: Correction["section"]) => {
    if (CACHE.test(html) || html.replace(SANS_MARQUEURS, "").includes("<!--")) {
      pb.push({
        section,
        probleme: "texte_cache",
        attendu: "Aucune réponse cachée (pas de <details> ni d'élément masqué)",
      });
    }
    if (INTERDIT.test(html)) {
      pb.push({
        section,
        probleme: "html_interdit",
        attendu: "HTML éditorial seulement (titres, paragraphes, listes, tableaux, liens)",
      });
    }
    if (RELU.test(texte)) {
      pb.push({
        section,
        probleme: "relu_sans_relecture",
        attendu: "Jamais « relu par » sans relecture humaine réelle",
      });
    }
    if (e.consignes?.conviction && ETIQUETTE_DIAGNOSTIC.test(texte)) {
      pb.push({
        section,
        probleme: "etiquette_diagnostic",
        attendu: "Jamais l'étiquette « Diagnostic IA » : écrire « un échange avec une personne »",
      });
    }
    const marque = verifierReglesMarque(
      html,
      e.faits.map((f) => f.url),
      e.faits.flatMap((f) => (f.editeur ? [f.editeur] : [])),
    );
    if (marque.length > 0) {
      pb.push({ section, probleme: "regle_de_marque", attendu: attenduDeMarque(marque) });
    }
  };
  const lienPermis = creerControleLiens(e);
  const controlerLiens = (html: string, section: Correction["section"]) => {
    for (const href of hrefsDe(html)) {
      if (!lienPermis(href)) {
        pb.push({
          section,
          probleme: "lien_non_autorise",
          attendu: `Lien « ${href} » non prévu : seuls les liens du dossier et du brief sont permis`,
        });
      }
    }
  };
  controlerLiens(a.directAnswer, "directAnswer");
  controlerLiens(avant, "global");
  sections.forEach((s, i) => controlerLiens(s, i));
  for (const f of a.faq) controlerLiens(f.answer, "faq");
  // Titres H2 écrits (H-7, H-8, H-11) : longueur, générique, doublon, identique au H1.
  const vusH2 = new Set<string>();
  sections.forEach((s, i) => {
    const t = titreH2(s);
    const k = normaliserTitre(t);
    const pbT: string[] = verifierTitres({
      h1: e.structure.h1,
      motCle: e.brief.motCle,
      plan: [{ type: "informatif", intitule: t, question: null, blocAttendu: null }],
      gabarit: "analyse",
    }).filter((x) => x === "h2_longueur" || x === "h2_generique" || x === "h2_egal_h1");
    if (vusH2.has(k)) pbT.push("h2_doublon");
    vusH2.add(k);
    for (const x of new Set(pbT)) {
      pb.push({
        section: i,
        probleme: x,
        attendu: "Titre H2 de 3 à 14 mots, informatif, unique, différent du H1",
      });
    }
  });
  controlerForme(a.directAnswer, texteAffiche(a.directAnswer), "directAnswer");
  controlerForme(avant, sansBalises(avant), "global");
  sections.forEach((s, i) => controlerForme(s, sansBalises(s), i));
  for (const f of a.faq) {
    const brut = `${f.question} ${f.answer}`;
    controlerForme(brut, texteAffiche(brut), "faq");
  }
  // Un seul appel à l'action pour tout le contenu : les sections ne le voient pas une à une.
  const toutLeCorps = [a.directAnswer, avant, ...sections, ...a.faq.map((f) => f.answer)].join(" ");
  if (verifierReglesMarque(toutLeCorps).includes("cta_multiple")) {
    pb.push({
      section: "global",
      probleme: "regle_de_marque",
      attendu: "Retirer : cta_multiple (un seul appel à l'action dans tout le contenu)",
    });
  }

  // Longueur.
  const total =
    motsDirect +
    compterMotsContenu(sansBalises(a.bodyHtml)) +
    compterMotsContenu(texteAffiche(a.faq.map((f) => `${f.question} ${f.answer}`).join(" ")));
  const { min, max } = e.structure.fourchetteMots;
  if (total < min || total > max) {
    pb.push({
      section: "global",
      probleme: "longueur_hors_fourchette",
      attendu: `Entre ${min} et ${max} mots (actuel : ${total})`,
    });
  }
  return pb;
}

/** Sous ce nombre de questions réelles, la FAQ est omise (sauf gabarit Questions-réponses). */
export const FAQ_MINIMUM = 3;

/** Questions du brief marquées pour la FAQ, dans l'ordre, sans doublon. */
export const questionsPrevues = (e: EntreeRedaction): string[] => [
  ...new Set(
    e.structure.faqPrevue
      .map((i) => e.brief.questions[i]?.question)
      .filter((q): q is string => typeof q === "string"),
  ),
];

/** Mots qui ne changent pas le sens d'une question (« Quel est le… qu'il faut… »). */
const SANS_POIDS: ReadonlySet<string> = new Set(
  "a au aux c ce d de des du elle en est et il l la le les qu que s se sont t un une y".split(" "),
);
const motsDeQuestion = (q: string): Set<string> =>
  new Set(
    normaliserTitre(q)
      .split(/[\s-]+/)
      .filter((m) => m !== "" && !SANS_POIDS.has(m)),
  );
/** Part de mots communs à partir de laquelle deux questions n'en font qu'une. */
const PART_MEME_QUESTION = 0.8;
const NEGATION = /(?<!\p{L})(?:ne|n|pas|jamais|sans)(?!\p{L})/iu;

/**
 * La question du brief que le rédacteur a recopiée, à un petit mot près ; son texte EXACT est rendu.
 * `null` : question nouvelle, ou deux du brief lui ressemblent autant. Un nombre ou une négation en plus
 * en font une autre question.
 */
export function reconnaitreQuestion(rendue: string, prevues: ReadonlyArray<string>): string | null {
  const cle = normaliserTitre(rendue);
  const exacte = prevues.find((q) => normaliserTitre(q) === cle);
  if (exacte !== undefined) return exacte;
  const mots = motsDeQuestion(rendue);
  const nombres = (q: string) => (q.match(/\p{Nd}+/gu) ?? []).sort().join(" ");
  const proches = prevues.filter((q) => {
    const autres = motsDeQuestion(q);
    const communs = [...mots].filter((m) => autres.has(m)).length;
    return (
      communs >= 2 &&
      communs / new Set([...mots, ...autres]).size >= PART_MEME_QUESTION &&
      nombres(q) === nombres(rendue) &&
      NEGATION.test(q) === NEGATION.test(rendue)
    );
  });
  return proches.length === 1 ? proches[0]! : null;
}

function filtrerFaq(
  e: EntreeRedaction,
  brute: ReadonlyArray<{ question: string; answer: string }>,
): {
  faq: Array<{ question: string; answer: string }>;
  inventee: boolean;
  bilan: BilanFaq;
  reconnues: Array<{ question: string; answer: string }>;
} {
  const prevues = questionsPrevues(e);
  const gardees: Array<{ question: string; answer: string }> = [];
  for (const f of brute) {
    const question = reconnaitreQuestion(f.question, prevues);
    if (question === null || gardees.some((g) => g.question === question)) continue;
    gardees.push({ ...f, question });
  }
  const inventee = brute.some((f) => reconnaitreQuestion(f.question, prevues) === null);
  // Sous 3 questions réelles, la FAQ est omise (sauf gabarit Questions-réponses) : jamais comblée.
  const bilan = {
    prevues: new Set(prevues.map(normaliserTitre)).size,
    rendues: brute.length,
    reconnues: gardees.length,
  };
  const omise = gardees.length < FAQ_MINIMUM && e.structure.gabaritCible !== "faq";
  return { faq: omise ? [] : gardees, inventee, bilan, reconnues: gardees };
}

const faqNormalisee = (faq: ReadonlyArray<{ question: string; answer: string }>) =>
  faq.map((f) => ({ ...f, answer: normaliserGuillemetsAttributs(f.answer) }));

/** Rappel placé à côté du dossier, avec les faits : règles de droit, conditions, annonces. */
const CONSIGNE_REGLES =
  "RÈGLES DE DROIT, fiscales, sociales et tarifs réglementés : n'écris que celles du dossier de preuves, et dis DANS LA MÊME PHRASE pour qui elles valent, à partir de quand et à quelles conditions (taille, chiffre d'affaires, option à demander). Absente du dossier : aucun chiffre, aucune échéance, aucun droit affirmé, même attribués à une source privée ; écris seulement ce que le lecteur doit vérifier et auprès de qui. Même règle dans la FAQ. Un nombre annoncé (« trois cas ») est suivi d'exactement ce nombre d'éléments ; un « calendrier » donne des délais.";

function userRedaction(e: EntreeRedaction, texte: ReadonlyArray<string> = []): string {
  const plan = e.structure.planHn
    .map(
      (p, i) =>
        `${i}. [${p.type}] ${p.intitule}${p.blocAttendu ? ` (bloc : ${p.blocAttendu})` : ""}`,
    )
    .join("\n");
  const faits = e.faits
    .map((f) => {
      // D'une règle, l'énoncé perd souvent la condition : son extrait exact est donné aussi.
      const extrait = estRegle(f.enonce) || estRegle(f.extrait) ? ` « ${f.extrait} »` : "";
      return `- ${f.enonce} [${f.editeur ?? "?"}, ${f.datePublication}, ${f.url}]${extrait}`;
    })
    .join("\n");
  const faq = e.structure.faqPrevue
    .map((i) => e.brief.questions[i]?.question)
    .filter(Boolean)
    .join("\n");
  const { min, max } = e.structure.fourchetteMots;
  const mince = consigneDossierMince(e.faits);
  return [
    `Titre (H1, rendu par la page) : ${e.structure.h1}`,
    ...(e.titreCommande
      ? [
          `Titre commandé : ${e.titreCommande.replace(/\s+/g, " ")} (s'il porte un lieu, nomme ce lieu dans l'introduction).`,
        ]
      : []),
    `Angle unique : ${e.structure.angleUnique}`,
    encadrerDonnees("plan", plan),
    encadrerDonnees("dossier-de-preuves", faits || "(aucun fait)"),
    ...(mince ? [mince] : []),
    CONSIGNE_REGLES,
    ...blocsReperes([...sujetDe(e), ...texte]),
    ...(sujetIndustriel([e.structure.h1, e.brief.motCle, e.structure.angleUnique])
      ? [
          "Sujet industriel : dis comment les plans et les données du donneur d'ordre restent confidentiels (qui y accède, où ils vont, ce que dit le contrat).",
        ]
      : []),
    ...blocsConnaissances(e.connaissances),
    encadrerDonnees("questions-faq", faq || "(aucune : FAQ vide)"),
    encadrerDonnees("liens-internes", (e.structure.liensInternes ?? []).join("\n") || "(aucun)"),
    ...blocsExemplesRecents(e.exemples),
    `Fourchette de longueur : ${min} à ${max} mots. Date du jour : ${e.maintenant.toISOString().slice(0, 10)}.`,
  ].join("\n\n");
}

// « Retirer : ville_siege » ferait ôter la ville : seule l'idée d'exclusivité est à retirer. La
// consigne passe en tête : « Retirer : cta_multiple » en début de texte désigne un défaut non grave.
const CONSIGNE_VILLE_SIEGE =
  "ville_siege : garder le nom de la ville, retirer seulement l'idée d'exclusivité et dire que nous intervenons partout en France";

function attenduDeMarque(codes: ReadonlyArray<string>): string {
  const autres = codes.filter((c) => c !== "ville_siege");
  const retirer = autres.length > 0 ? `Retirer : ${autres.join(", ")}` : "";
  if (autres.length === codes.length) return retirer;
  return [CONSIGNE_VILLE_SIEGE, retirer].filter(Boolean).join(". ");
}

export async function redigerArticle(
  e: EntreeRedaction,
  appel: AppelModele,
  compteur: CompteurCout,
): Promise<ResultatRedaction> {
  const reponse = await appelerRole(appel, compteur, "redacteur", {
    system: systemeAvecFiche(avecConsignes(PROMPT_REDACTEUR_SYSTEME, e.consignes), e.connaissances),
    user: userRedaction(e),
    maxTokens: MAX_TOKENS_REDACTION,
    schemaJson: schemaJsonDe(sortieSchema),
  });
  const lu = await lireJsonAvecUneCorrection(
    appel,
    compteur,
    "redacteur",
    reponse,
    sortieSchema,
    MAX_TOKENS_REDACTION,
    // Jamais de FAQ rédigée coupée en silence : au-delà de 20, zod refuse et la correction JSON relance.
    { tableauxIntacts: ["faq"] },
  );
  if (!lu.ok)
    return {
      verdict: "illisible",
      raison: `Article illisible (${lu.raison})`,
      ...diagnosticDe(lu),
    };

  const h1DansSortieBrute = /<h1[\s>]/i.test(lu.valeur.bodyHtml);
  const bodyHtml = normaliserGuillemetsAttributs(
    lu.valeur.bodyHtml.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "<p>$1</p>"),
  );
  const { faq, inventee, bilan, reconnues } = filtrerFaq(e, faqNormalisee(lu.valeur.faq ?? []));
  const article: ArticleRedige = {
    directAnswer: normaliserGuillemetsAttributs(lu.valeur.directAnswer.trim()),
    bodyHtml,
    faq,
    h1DansSortieBrute,
  };
  const problemes = analyserArticle(e, article);
  if (inventee) {
    problemes.push({
      section: "faq",
      probleme: "faq_question_inventee",
      attendu: "N'utiliser que les questions du brief",
    });
  }
  return {
    verdict: "redige",
    article,
    problemes,
    bilanFaq: bilan,
    ...(faq.length === 0 && reconnues.length > 0 ? { faqReconnue: reconnues } : {}),
  };
}

/**
 * Réécriture ciblée : ne reprend que les sections listées dans `corrections`. Les autres restent
 * identiques ; un titre H2 modifié est refusé (les ancres publiées ne bougent pas).
 */
export async function reecrireSections(
  e: EntreeRedaction,
  article: ArticleRedige,
  correctionsDemandees: ReadonlyArray<Correction>,
  appel: AppelModele,
  compteur: CompteurCout,
): Promise<ResultatRedaction> {
  const { avant, sections } = decouperSections(article.bodyHtml);
  const gravesAvant = analyserArticle(e, article).filter((p) => estCorrectionGrave(p));
  // C37b : une correction globale réécrivable (longueur, appel à l'action multiple) est ramenée aux
  // sections du corps concernées : toutes pour la longueur ; celles qui portent un appel à l'action
  // (à défaut toutes) pour l'appel multiple. Le code reste juge : le texte réécrit repasse l'analyse.
  let toutesVisees = false;
  const nonReecrites: Correction[] = [];
  const corrections = correctionsDemandees.flatMap((c): Correction[] => {
    if (!estGlobaleReecrivable(c)) return [c];
    const toutes = sections.map((_, i) => i);
    if (c.probleme === "longueur_hors_fourchette") {
      // Objectif à la mesure de chaque section : l'écart de l'article divisé par le nombre de sections.
      const m = /Entre (\d+) et (\d+) mots \(actuel : (\d+)\)/.exec(c.attendu);
      if (toutes.length === 0) {
        nonReecrites.push(c);
        return [];
      }
      if (!m) return [c];
      const min = Number(m[1]);
      const max = Number(m[2]);
      const actuel = Number(m[3]);
      // On vise le MILIEU de la fourchette, pas son bord.
      const ecart = Math.abs(Math.round((min + max) / 2) - actuel);
      const parSection = Math.max(1, Math.round(ecart / toutes.length));
      toutesVisees = true;
      return toutes.map((i) => ({
        ...c,
        section: i,
        attendu:
          actuel < min
            ? `ajouter environ ${parSection} mots à cette section (ni plus, ni moins ; ne pas étoffer le reste)`
            : `retirer environ ${parSection} mots de cette section (ni plus, ni moins)`,
      }));
    }
    // Appel à l'action en trop : seules les sections du corps qui en portent un sont réécrites.
    const avecAppel = toutes.filter((i) => compterAppelsAction(sections[i]!) > 0);
    if (avecAppel.length > 0) return avecAppel.map((i) => ({ ...c, section: i }));
    // L'appel est dans la réponse directe, l'introduction ou la FAQ : on vise directAnswer ou la FAQ,
    // sinon rien n'est réécrit (relecture humaine).
    const visees: Correction[] = [];
    if (compterAppelsAction(article.directAnswer) > 0)
      visees.push({ ...c, section: "directAnswer" });
    if (article.faq.some((f) => compterAppelsAction(f.answer) > 0))
      visees.push({ ...c, section: "faq" });
    if (visees.length > 0) return visees;
    nonReecrites.push(c);
    return [];
  });
  if (corrections.length === 0 && nonReecrites.length > 0)
    return {
      verdict: "illisible",
      raison:
        sections.length === 0
          ? "Aucune section dans le corps : relecture humaine"
          : "Appel à l'action hors des sections du corps : relecture humaine",
    };
  const cibles = new Set(
    corrections.map((c) => c.section).filter((s): s is number => typeof s === "number"),
  );
  const visees = [...cibles].filter((i) => i >= 0 && i < sections.length);
  const aReecrire = visees
    .map(
      (i) =>
        `Section ${i}\nProblème(s) : ${corrections
          .filter((c) => c.section === i)
          .map((c) => `${c.probleme} (${c.attendu})`)
          .join(" ; ")}\n${sections[i]}`,
    )
    .join("\n\n");
  const autres = corrections
    .filter((c) => typeof c.section !== "number")
    .map((c) => `${c.section} : ${c.probleme} (${c.attendu})`)
    .join("\n");

  const reponse = await appelerRole(appel, compteur, "redacteur", {
    system:
      systemeAvecFiche(avecConsignes(PROMPT_REDACTEUR_SYSTEME, e.consignes), e.connaissances) +
      '\n\nMODE RÉÉCRITURE CIBLÉE : réécris UNIQUEMENT les sections données, sans changer leur titre H2. Réponds par {"sections":[{"index":N,"html":"<h2>…</h2>…"}], "directAnswer":"(seulement si demandé)", "faq":[...] (seulement si demandé)}. Rends chaque section ENTIÈRE. ' +
      CONSIGNE_GUILLEMETS,
    user: [
      userRedaction(e, texteDeLArticle(article)),
      encadrerDonnees("sections-a-reecrire", aReecrire),
      encadrerDonnees("autres-corrections", autres),
    ].join("\n\n"),
    maxTokens: toutesVisees ? MAX_TOKENS_REDACTION : MAX_TOKENS_REECRITURE,
    schemaJson: schemaJsonDe(sortieReecritureSchema),
  });
  const lu = await lireJsonAvecUneCorrection(
    appel,
    compteur,
    "redacteur",
    reponse,
    sortieReecritureSchema,
    toutesVisees ? MAX_TOKENS_REDACTION : MAX_TOKENS_REECRITURE,
    { tableauxIntacts: ["faq"] },
  );
  if (!lu.ok)
    return {
      verdict: "illisible",
      raison: `Réécriture illisible (${lu.raison})`,
      ...diagnosticDe(lu),
    };

  const nouvelles = [...sections];
  const reecrituresRefusees: Array<{ section: Correction["section"]; raison: string }> = [];
  let h1 = false;
  for (const s of lu.valeur.sections ?? []) {
    if (!visees.includes(s.index))
      return { verdict: "illisible", raison: `Section ${s.index} non demandée` };
    if ((s.html.match(/<h2[\s>]/gi) ?? []).length !== 1) {
      return { verdict: "illisible", raison: `La section ${s.index} doit contenir un seul H2` };
    }
    if (normaliserTitre(titreH2(s.html)) !== normaliserTitre(titreH2(sections[s.index]!))) {
      return { verdict: "illisible", raison: `Le titre H2 de la section ${s.index} a changé` };
    }
    // Section coupée : l'ancienne version est gardée (ses défauts restent signalés par l'analyse).
    const coupee = raisonSectionCoupee(s.html);
    if (coupee !== null) {
      reecrituresRefusees.push({ section: s.index, raison: coupee });
      continue;
    }
    h1 = h1 || /<h1[\s>]/i.test(s.html);
    nouvelles[s.index] = normaliserGuillemetsAttributs(
      s.html.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "<p>$1</p>"),
    );
  }
  const vise = (c: Correction["section"]) => corrections.some((x) => x.section === c);
  // Réponse directe ou FAQ demandée mais rendue vide ou coupée : même règle, l'ancienne est gardée.
  const directe = vise("directAnswer") ? lu.valeur.directAnswer : undefined;
  const directeCoupee = directe === undefined ? null : raisonTexteCoupe(directe);
  if (directeCoupee !== null)
    reecrituresRefusees.push({ section: "directAnswer", raison: directeCoupee });
  const refaq = vise("faq") && lu.valeur.faq ? filtrerFaq(e, faqNormalisee(lu.valeur.faq)) : null;
  const faqCoupee =
    refaq === null
      ? null
      : refaq.faq.length === 0
        ? "FAQ vide"
        : (refaq.faq.map((f) => raisonTexteCoupe(f.answer)).find((r) => r !== null) ?? null);
  if (faqCoupee !== null) reecrituresRefusees.push({ section: "faq", raison: faqCoupee });
  const faqNouvelle = refaq && faqCoupee === null ? refaq.faq : article.faq;
  const suivant: ArticleRedige = {
    ...article,
    directAnswer:
      directe !== undefined && directeCoupee === null
        ? normaliserGuillemetsAttributs(directe.trim())
        : article.directAnswer,
    faq: faqNouvelle,
    h1DansSortieBrute: article.h1DansSortieBrute || h1,
    bodyHtml: avant + nouvelles.join(""),
  };
  const problemes = analyserArticle(e, suivant).filter(
    (p) =>
      // C37e : seule l'entrée « appel à l'action seul » est effacée ; une marque grave (même section
      // « global », même problème) produite par l'introduction doit rester signalée.
      !nonReecrites.some((n) => n.section === p.section && n.probleme === p.probleme) ||
      (p.probleme === "regle_de_marque" && estCorrectionGrave(p)),
  );
  if (refaq?.inventee) {
    problemes.push({
      section: "faq",
      probleme: "faq_question_inventee",
      attendu: "N'utiliser que les questions du brief",
    });
  }
  return {
    verdict: "redige",
    article: suivant,
    problemes,
    ...(nonReecrites.length > 0 ? { nonReecrites } : {}),
    ...(gravesAvant.length > 0 ? { gravesAvant } : {}),
    ...(reecrituresRefusees.length > 0 ? { reecrituresRefusees } : {}),
  };
}

export { sortieSchema as schemaSortieRedacteur, sortieReecritureSchema as schemaSortieReecriture };
