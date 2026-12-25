/**
 * Pack SEO/GEO « Journée IA » du 25/11/2026 (remplace celui du 10/11) — tri et mapping vers la base de connaissance.
 *
 * Module PUR (ni Prisma ni Next). Décision motivée : docs/knowledge/INTEGRATION-PACK-JOURNEE-IA.md.
 *
 *  - les 53 fiches questions/réponses (`faq_knowledge`) deviennent des BROUILLONS internes
 *    (type `faq`, statut `draft`, audience `team`, confidentialité `internal`), jamais publiés ;
 *  - les 623 expressions (`search_query`), 20 intentions de page, 18 sources et 10 décisions
 *    restent un référentiel éditorial HORS RAG : jamais servis comme des faits ;
 *  - toute fiche passe la porte de doctrine de la base (`verifierDoctrineTraduction`) PLUS
 *    les décisions du pack : un seul prix (Journée IA 1 490 € HT), pas de remise, pas de
 *    gain garanti, pas de Grenoble, « Williams » et jamais « Will ».
 *
 * Doctrine du site au 25/11/2026 (`journee-ia-commun.ts`, CGV art. 47.7 et 47.10), seule
 * exception à « aucun montant autre que 1 490 € HT » et à « aucun remboursement » (la fiche
 * interne GEO-075 est la seule autorisée à citer le prix outre-mer / étranger, 1 690 € HT,
 * avec « outre-mer » et « article 47.5 » dans la même phrase) :
 *  - le remboursement : si les GAINS IDENTIFIÉS n'atteignent pas 10 000 € HT par an (règle unique,
 *    `REGLE_REMBOURSEMENT`), journée remboursée sur demande écrite ; aucun autre montant (4 470 € est rejeté) ; jamais une promesse de gain obtenu.
 *    D03 révisée le 26/11/2026 : UNE fiche « garantie » conforme au texte encadré ci-dessous est
 *    autorisée pour le chatbot (`chatbotAutorise`) ; « sans discussion », « 5 fois » et tout montant restent rejetés ;
 *  - le seuil de déduction : un devis d'au moins 5 000 € HT signé sous 60 jours.
 * Le lieu se dit « dans vos locaux, partout en France » et rien de plus : frais, distances,
 * hébergement, repas et régions relèvent des CGV, jamais d'une fiche.
 */

import { grenobleSeule } from "@/lib/grenoble-siege";
import { REGLE_REMBOURSEMENT } from "@/content/journee-ia-commun";

import { verifierDoctrineTraduction } from "./banned-words";

/** Ligne brute du JSONL : champs libres, seul `id` et `type` sont garantis. */
export interface LignePack {
  readonly id: string;
  readonly type: string;
  readonly [cle: string]: unknown;
}

export interface EntreeKnowledgeDraft {
  /** D03 révisée : vrai pour la seule fiche garantie au texte encadré (la fiche reste un brouillon `team`). */
  readonly chatbotAutorise: boolean;
  readonly entry: {
    readonly type: "faq";
    readonly domain: "editorial";
    readonly audience: "team";
    readonly confidentiality: "internal";
    readonly status: "draft";
    readonly pipelineStage: "draft";
    readonly slug: string;
    readonly publishedAt: null;
    readonly briefMarkdown: string;
  };
  readonly translation: {
    readonly locale: "fr";
    readonly title: string;
    readonly slug: string;
    readonly body: string;
    readonly bodyText: string;
    readonly excerpt: string | null;
  };
}

export interface Rejet {
  readonly id: string;
  readonly raisons: readonly string[];
}

export interface ControleFiche {
  readonly ok: boolean;
  readonly raisons: readonly string[];
}

export interface Contradiction {
  readonly id: string;
  readonly description: string;
  readonly traitement: string;
}

export interface RapportPack {
  readonly total: number;
  readonly parType: Record<string, number>;
  readonly aImporter: readonly EntreeKnowledgeDraft[];
  readonly rejets: readonly Rejet[];
  /** Lignes volontairement non importées dans le RAG, par type. */
  readonly horsRag: Record<string, number>;
  readonly contradictions: readonly Contradiction[];
  /** Paires de fiches très proches (relecture humaine, pas un rejet). */
  readonly quasiDoublons: ReadonlyArray<readonly [string, string, number]>;
}

export const PREFIXE_SLUG = "pack-journee-ia-";

/** Seul prix affiché : Journée IA 1 490 € HT (espaces, NBSP, espace fine, décimales ,00 tolérés). */
const PRIX_AUTORISE = /^1[\s\u00a0\u202f]?490(?:[.,]00)?$/;
const MONTANT =
  /(\d(?:[\d\u00a0\u202f]| (?=\d{3}\b)|[.,](?=\d))*)\s?(?:€|euros?|eur\b)|€\s?(\d(?:[\d\u00a0\u202f]| (?=\d{3}\b)|[.,](?=\d))*)/gi;
/** « HT » doit suivre immédiatement le prix (espace, NBSP ou espace fine). */
const HT_APRES = /^\s*HT(?![\p{L}\d])/iu;
const MONTANT_K = /\d\s?k\s?€/i;
const NOMBRE_SANS_DEVISE_HT = /\d[\d\s\u00a0\u202f.,]*\s?HT(?![\p{L}\d])/iu;
const REDUCTION =
  /(?<![\p{L}])(?:réduction|reduction|rabais|offert|offerte|offerts|offertes)(?![\p{L}])/iu;
const TOUR_FRANCE_IA = /tour\s+(?:de\s+)?france\s+ia/i;

/** Montant de la doctrine du site, admis seulement dans la phrase de la déduction. */
const MONTANT_SEUIL_DEDUCTION = /^5[\s\u00a0\u202f]?000(?:[.,]00)?$/;
/** Le seuil de la règle unique de remboursement : 10 000 (jamais un multiple du prix). */
const SEUIL_REMBOURSEMENT_RE = /(?<![\d])10[\s\u00a0\u202f.]?000(?![\d])/;
/**
 * Prix outre-mer / étranger (décision du 13/12/2026) : admis seulement dans une phrase qui le
 * rattache aux CGV, article 47.5 (fiche interne GEO-075), jamais ailleurs.
 */
const MONTANT_OUTRE_MER = /^1[\s\u00a0\u202f]?690(?:[.,]00)?$/;
const MONTANT_SEUIL_REMBOURSEMENT = /^10[\s\u00a0\u202f]?000(?:[.,]00)?$/;
const SEUIL_EUROS_RE = /10[\s\u00a0\u202f.]?000(?:[.,]00)?\s?(?:€|euros?|eur)(?![\p{L}\d])/giu;
const GAINS_IDENTIFIES = /gains?\s+identifi[ée]s?/i;
const REMBOURSEMENT_GARANTI = /garanti[^.]*rembours/i;
/** Le remboursement est un seuil fixe : tout « N fois » / « Nx » dans une phrase de prix, de remboursement ou de gains est rejeté. */
const MULTIPLE_RE =
  /(?<![\p{L}\d])([0-9]+|deux|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|vingt)\s?(?:fois|x)(?![\p{L}\d])/giu;
const CONTEXTE_MULTIPLE =
  /(?<![\p{L}])(?:prix|garantie|tarif|rembours\p{L}*|investissement|gains?)(?![\p{L}])/iu;
const SANS_DISCUSSION =
  /sans\s+(?:\p{L}+\s+){0,3}(?:discussions?|discuter|n[ée]gociations?|n[ée]gocier|questions?|conditions?|justif\p{L}*|d[ée]bat|contestation|formalit[ée]s?|exception)(?![\p{L}])|simple\s+demande|quoi qu[’']il arrive|aucune question|sur simple (?:mail|appel|e-?mail)|demande\s+[ée]crite\s+ou|par un simple appel/iu;
const DEMANDE_ECRITE = /sur\s+demande\s+[ée]crite/i;
const QUATRE_MILLE = /(?<!\d)4[\s\u00a0\u202f.,]?470(?!\d)/;
function autreMultiple(texte: string): boolean {
  for (const m of texte.matchAll(MULTIPLE_RE)) {
    const apres = texte.slice((m.index ?? 0) + m[0].length);
    const phrase = phraseA(texte, m.index ?? 0);
    // « N fois » en fin de phrase (« remboursé 5 fois. ») : seulement dans un contexte de prix ou de garantie.
    if (/^\s*(?:[,;:.)]|$)/.test(apres) && CONTEXTE_MULTIPLE.test(phrase)) return true;
    // « N fois le prix / la garantie / l'investissement / les gains… »
    if (
      /^\s*(?:(?:le|la|ce|son|leur|votre|notre|les|vos)\s+|l[’'])?(?:prix|garantie|tarif|co[uû]t|investissement|gains?)(?![\p{L}])/iu.test(
        apres,
      )
    )
      return true;
    // « N fois plus / supérieur(e)s / moins / inférieur(e)s » : toute la phrase compte.
    if (
      /^\s*(?:plus|moins|sup[ée]rieur|inf[ée]rieur)/iu.test(apres) &&
      /(?<![\p{L}])(?:prix|garantie|tarif|rembours\p{L}*|investissement)(?![\p{L}])/iu.test(phrase)
    )
      return true;
    // « Nx » : toute la phrase compte.
    if (/x$/i.test(m[0]) && CONTEXTE_MULTIPLE.test(phrase)) return true;
  }
  return false;
}
/** Lieu : seule formule admise « dans vos locaux, partout en France ». */
const DEPLACEMENT_ET_ANNEXES =
  /d[ée]placement|d[ée]fraie|indemnit[ée]s?|\bis[èe]re\b|(?:se|nous|vous)\s+d[ée]pla[cç]|h[ée]bergement|\brepas\b|\bkm\b|kilom[èe]tre|auvergne|\bfrais\b|\brayon\b|\btrajets?\b|\bvenue\b|rh[ôo]ne[- ]alpes|\bsuppl[ée]ments?(?![\p{L}])|p[ée]age|(?:p[ée]age|carburant)[^.]*\bessence\b|\bessence\b[^.]*(?:p[ée]age|carburant|trajet)|\bcarburant\b|surco[ûu]t|pr[èe]s de chez vous|(?:intervention|pr[ée]sence|[ée]quipe|agence)s?\s+locale?s?\b|\ben sus\b|\bforfait\b|transport de l[’']intervenant|(?:venue|zone|distance|r[ée]gion|trajet)[^.]*sur devis|sur devis[^.]*(?:venue|zone|distance|r[ée]gion|trajet)/iu;
/**
 * Présence locale : « agence / bureaux / basé à Lyon », « nous sommes situés à / dans Lyon ».
 * Le mot-clé se lit sans tenir compte de la casse (« NOUS SOMMES SITUÉS À LYON »), mais le lieu doit
 * commencer par une majuscule pour ne pas attraper « agence de communication » ni « dans vos locaux ».
 */
const PRESENCE_LOCALE_RE =
  /\b(?:agence|bureaux?|bas[ée]e?s?)\s+(?:à|en|de)\s+(?:(?:le|la|les|l[’'])\s*)?(?=\p{L})/giu;
const PRESENCE_NOUS_RE =
  /\b(?:nous\s+(?:sommes|[eê]tes)|nos\s+(?:locaux|bureaux)\s+sont|(?:notre\s+(?:[ée]quipe|soci[ée]t[ée]|si[èe]ge|entreprise)|axion(?:[- ]ia)?)\s+est)\s+(?:\p{L}+\s+)?(?:bas[ée]e?s?|implant[ée]e?s?|install[ée]e?s?|pr[ée]sent(?:e)?s?|situ[ée]e?s?)\s+(?:au\s+c(?:œ|oe)ur\s+de|à\s+proximit[ée]\s+de|à|en|dans)\s+(?:(?:le|la|les|l[’'])\s*)?(?=\p{L})/giu;
const SIEGE_A_RE =
  /\bsi[èe]ge\s+(?:social\s+)?(?:est\s+)?(?:à|en|dans)\s+(?:(?:le|la|les|l[’'])\s*)?(?=\p{L})/giu;
function presenceLocale(texte: string): boolean {
  for (const re of [PRESENCE_LOCALE_RE, PRESENCE_NOUS_RE, SIEGE_A_RE]) {
    for (const m of texte.matchAll(re)) {
      const apres = texte.slice((m.index ?? 0) + m[0].length);
      // Le SIÈGE, à Grenoble, avec « partout en France » : permis (ni agence ni base locale).
      if (/si[èe]ge/i.test(m[0]) && apres.startsWith("Grenoble") && !grenobleSeule(texte)) continue;
      if (/\p{Lu}/u.test(apres.charAt(0))) return true;
    }
  }
  return false;
}
const REGION_AURA = /\bAURA\b/;

/** Phrase (jusqu'au point) qui contient la position donnée. */
function phraseA(texte: string, pos: number): string {
  const debut = Math.max(texte.lastIndexOf(". ", pos), texte.lastIndexOf("\n", pos)) + 1;
  const fin = texte.indexOf(". ", pos);
  return texte.slice(debut, fin === -1 ? undefined : fin + 1);
}

function texteDeLaFiche(l: LignePack): { titre: string; reponse: string } {
  const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  return { titre: s(l.question), reponse: s(l.answer_draft) };
}

/** Règles propres au pack (décisions de Williams), en plus de la doctrine de la base. */
function reglesDuPack(texte: string): string[] {
  const raisons: string[] = [];
  for (const m of texte.matchAll(MONTANT)) {
    const nombre = (m[1] ?? m[2] ?? "").trim();
    if (!PRIX_AUTORISE.test(nombre)) {
      const phrase = phraseA(texte, m.index ?? 0);
      const deduction =
        MONTANT_SEUIL_DEDUCTION.test(nombre) &&
        /(?:au moins|minimum|au-delà de)[^.]*\bdevis|\bdevis\b[^.]*(?:au moins|minimum)/i.test(
          phrase,
        );
      const remboursement =
        MONTANT_SEUIL_REMBOURSEMENT.test(nombre) &&
        GAINS_IDENTIFIES.test(phrase) &&
        /rembours/i.test(phrase);
      const outreMer =
        MONTANT_OUTRE_MER.test(nombre) &&
        /outre-mer/i.test(phrase) &&
        /article 47\.5/i.test(phrase);
      if (!deduction && !remboursement && !outreMer) {
        raisons.push(`prix non autorisé : « ${m[0]} »`);
        continue;
      }
    }
    const suite = texte.slice((m.index ?? 0) + m[0].length);
    if (!HT_APRES.test(suite)) raisons.push(`prix sans « HT » juste après : « ${m[0]} »`);
  }
  if (autreMultiple(texte) || QUATRE_MILLE.test(texte))
    raisons.push(
      "remboursement : seul le seuil de 10 000 € HT de gains identifiés existe, jamais un multiple du prix",
    );
  if (SANS_DISCUSSION.test(texte))
    raisons.push("« sans discussion » interdit : le remboursement se demande par écrit");
  if (/\bbarr[ée]e?s?(?![\p{L}])/iu.test(texte))
    raisons.push("prix barré interdit : un seul prix affiché");
  if (/\bcumulables?\b/i.test(texte)) raisons.push("déduction : jamais cumulable");
  // Décision du dirigeant (20/12/2026) : aucun délai de remise du rapport n'est annoncé, ni « 10 jours ouvrés » ni autre.
  for (const m of texte.matchAll(/(\d+|[a-zé]+)\s+jours?\s+(ouvr[a-zé]*|calendaires?)/gi))
    raisons.push(`délai du rapport : aucun délai annoncé, pas « ${m[0]} »`);
  if (/\bttc\b/i.test(texte)) raisons.push("« TTC » interdit : seul prix affiché = 1 490 € HT");
  if (MONTANT_K.test(texte)) raisons.push("montant en k€ interdit");
  if (NOMBRE_SANS_DEVISE_HT.test(texte)) raisons.push("nombre sans devise suivi de « HT »");
  if (REDUCTION.test(texte)) raisons.push("réduction, rabais ou « offert » : un seul prix affiché");
  if (TOUR_FRANCE_IA.test(texte)) raisons.push("« Tour France IA » exclu de ce pack");
  if (/\bremises?\b/i.test(texte)) raisons.push("remise : un seul prix affiché, sans remise");
  if (grenobleSeule(texte))
    raisons.push("« Grenoble » (siège) jamais seule zone : écrire aussi « partout en France »");
  if (
    /financ(?:ement|er|é)|finan[cç]able|subvention|prise en charge (?:de la journ[ée]e|de la formation|par votre op|financi)|op[ée]rateur de comp[ée]tences/i.test(
      texte,
    )
  )
    raisons.push("financement : jamais évoqué (OPCO, CPF et assimilés compris)");
  if (/\bwill\b/i.test(texte)) raisons.push("écrire « Williams », jamais « Will »");
  if (
    /aucun gain (n[’']est )?garanti|aucune garantie de (gain|r[ée]sultat)|gains? non garantis?/i.test(
      texte,
    )
  )
    raisons.push("formule « Aucun gain garanti » interdite");
  // Exemption étroite : la parenthèse exacte de la règle de déduction et « micro-forfait » (Bras droit IA).
  const texteLieu = texte
    .replace(/\(hors abonnements, h[ée]bergement et maintenance\)/giu, " ")
    .replace(/micro-forfait de crédits d[’']IA/giu, " ");
  if (DEPLACEMENT_ET_ANNEXES.test(texteLieu) || presenceLocale(texte) || REGION_AURA.test(texte))
    raisons.push(
      "lieu : seule formule admise « dans vos locaux, partout en France » (frais, distance, hébergement, repas, région : CGV)",
    );
  const garantieReelle =
    REMBOURSEMENT_GARANTI.test(texte) &&
    GAINS_IDENTIFIES.test(texte) &&
    SEUIL_REMBOURSEMENT_RE.test(texte);
  const texteSansGarantie = garantieReelle ? texte.replace(REMBOURSEMENT_GARANTI, "") : texte;
  if (
    !(GAINS_IDENTIFIES.test(texte) && SEUIL_REMBOURSEMENT_RE.test(texte)) &&
    /(?:vous\s+(?:[êe]tes|serez)|[êe]tes)\s+rembours|remboursement\s+(?:int[ée]gral|total|automatique)/i.test(
      texteSansGarantie,
    )
  )
    raisons.push(
      "remboursement : seule la règle « moins de 10 000 € HT de gains identifiés » existe",
    );
  if (
    /(gains?|r[ée]sultats?|retour sur investissement|roi)\s+garanti|garantit?\s+(un|des|le|les)\s+(gains?|r[ée]sultats?)|gains?\s+assur[ée]s?|satisfait ou rembours|garanti[^.]*rembours/i.test(
      texteSansGarantie,
    )
  ) {
    raisons.push(
      "promesse de gain ou de remboursement : gains identifiés et estimés, jamais garantis",
    );
  }
  const phrases = texte.split(/(?<=[.!?])\s+|\n/);
  for (const ph of phrases) {
    if (
      /\b(?:acomptes?|arrhes|annul\p{L}*|r[ée]tractation|d[ée]dit|d[ée]sistement|p[ée]nalit\p{L}*|versement)\b|[àa] la commande|report(?:er)?\s+la\s+(?:journ|date)/iu.test(
        ph,
      )
    )
      raisons.push("acompte, annulation et rétractation : relèvent des CGV, jamais d'une fiche");
    if (/voyage|billet|\btrain\b|\bavion\b|[àa] votre charge/i.test(ph))
      raisons.push("frais de voyage ou de transport : relèvent des CGV");
    if (
      /[x×]\s?\d|\b(?:double|triple|quadruple|quintuple|d[ée]cuple)\b|\d\s?%/iu.test(ph) &&
      /(?<![\p{L}])(?:prix|garantie|tarif|rembours\p{L}*|investissement|gains?|rentabilis\p{L}*)(?![\p{L}])/iu.test(
        ph,
      )
    )
      raisons.push(
        "multiple ou pourcentage de remboursement : seul le seuil de 10 000 € HT de gains identifiés existe",
      );
    if (
      /(?<![\p{L}\d])(?:\d+|deux|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|vingt|cent)\s+fois(?![\p{L}])/iu.test(
        ph,
      ) &&
      (/rentabilis\p{L}*/iu.test(ph) ||
        /(?<![\p{L}])gains?(?![\p{L}])[^.]*\sfois\s+(?:plus|sup[ée]rieur)/iu.test(ph))
    )
      raisons.push(
        "remboursement : seul le seuil de 10 000 € HT de gains identifiés existe, jamais un multiple du prix",
      );
    if (
      /rapport/i.test(ph) &&
      !/devis/i.test(ph) &&
      /(?:sous|dans|en|d[ée]lai\s+de|d[ée]lai\s+d[’']environ|apr[èe]s)\s+(?:les\s+|le\s+|un\s+|une\s+)?(?:\d+|[a-zé]+)\s*(?:h\b|heures?|jours?|semaines?|mois)\b|lendemain|quinzaine|huitaine|dans le mois/iu.test(
        ph,
      )
    )
      raisons.push("délai du rapport : aucun délai annoncé");
    if (/mille\s+(?:\p{L}+[\s-]+){0,6}euros?/iu.test(ph))
      raisons.push("montant en euros écrit en lettres interdit");
    if (
      /rembours/i.test(ph) &&
      !DEMANDE_ECRITE.test(ph) &&
      !/\b(?:aucun|aucune|jamais|pas|sans garantir|ne promettons)\b/i.test(ph)
    )
      raisons.push("remboursement : uniquement sur demande écrite, dans la garantie encadrée");
    if (
      /rembours\p{L}*[^.]*garanti|garanti[^.]*rembours/iu.test(ph) &&
      !/rembours/i.test(ph.replace(/garanti/gi, ""))
    )
      raisons.push("remboursement garanti hors garantie encadrée");
    if (/garanti|rembours/i.test(ph)) {
      if (
        /€|\beuros?\b|\beur\b|mille\s+\p{L}*\s*(?:cent|euro)/iu.test(ph.replace(SEUIL_EUROS_RE, ""))
      )
        raisons.push("remboursement : aucun montant en euros hors seuil de 10 000 € HT");
      if (
        /(?:d[ée]lai|sous|dans les|en)\s+(?:\d+|[a-zé]+)\s+(?:jours?|semaines?|mois|heures?)\b|\d+\s?h\b/iu.test(
          ph,
        )
      )
        raisons.push("garantie : aucun délai chiffré");
      const encadree =
        GAINS_IDENTIFIES.test(ph) && SEUIL_REMBOURSEMENT_RE.test(ph) && DEMANDE_ECRITE.test(ph);
      const negation =
        /\b(?:aucun|aucune|jamais|pas|sans garantir|ne promettons|n[’']annon[cç]ons)\b/i.test(ph);
      const autreGarantie =
        /(?:gains?|r[ée]sultats?|chiffre d[’']affaires)[^.]*(?:obtenus?|r[ée]els?|assur[ée]s?|garantis?)|garantis?[^.]*(?:obtenus?|r[ée]sultats?)|rembours\p{L}*\s+(?:int[ée]gral|total|automatique)|non\s+rembours/iu.test(
          encadree ? ph.replace(/rembours\p{L}*\s+int[ée]gralement/giu, "") : ph,
        );
      if (autreGarantie && !(negation && !encadree))
        raisons.push("promesse de gain, de résultat ou de remboursement hors garantie encadrée");
    }
  }
  return raisons;
}

/**
 * D03 révisée (26/11/2026) : une fiche « garantie » est autorisée pour le chatbot si, et seulement si,
 * elle passe toute la porte ET porte le texte encadré : moins de 10 000 € HT de gains identifiés,
 * remboursement intégral sur demande écrite. Le reste (montant, autre multiple, « sans discussion », gain
 * garanti) est déjà rejeté par `reglesDuPack`. Une fiche qui ne parle pas de garantie n'est pas concernée.
 */
/** Phrase de garantie encadrée (D03 révisée) : le chatbot n'est autorisé que sur la réponse qui la porte, rien d'autre. */
export const PHRASE_GARANTIE_CHATBOT = REGLE_REMBOURSEMENT.phrase;
export const REPONSE_GARANTIE_CHATBOT = `Non, nous ne promettons aucune augmentation de chiffre d’affaires et nous n’annonçons jamais un gain à l’avance : l’audit identifie et chiffre, avec ses hypothèses, les gains possibles. En revanche, ${PHRASE_GARANTIE_CHATBOT.charAt(0).toLowerCase()}${PHRASE_GARANTIE_CHATBOT.slice(1)} Le remboursement porte sur les gains identifiés, jamais sur des gains obtenus.`;
const normaliserTexte = (t: string): string =>
  t
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/['‘]/g, "’")
    .replace(/\s+/g, " ")
    .trim();

/**
 * D03 révisée (26/11/2026) : « texte exact ». Le marquage chatbot n'est posé que si la réponse est,
 * à la normalisation des espaces et apostrophes près, IDENTIQUE au texte de référence, ET passe la porte.
 * Toute divergence (un mot ajouté ou retiré) fait perdre le marquage : la fiche reste un brouillon.
 */
export function estGarantieChatbot(l: LignePack): boolean {
  if (!controlerFiche(l).ok) return false;
  return normaliserTexte(texteDeLaFiche(l).reponse) === normaliserTexte(REPONSE_GARANTIE_CHATBOT);
}

export function controlerFiche(l: LignePack): ControleFiche {
  const { titre, reponse } = texteDeLaFiche(l);
  const raisons: string[] = [];
  if (!titre) raisons.push("question vide");
  if (!reponse) raisons.push("réponse vide");
  if (raisons.length === 0) {
    const doctrine = verifierDoctrineTraduction({
      title: titre,
      body: `<p>${echapper(reponse)}</p>`,
      bodyText: reponse,
    });
    if (!doctrine.valid) raisons.push(doctrine.reason ?? "doctrine");
    const libres = [
      l.source,
      l.factual_check,
      l.canonical_url,
      l.page_id,
      l.status,
      l.publication_gate,
    ]
      .filter((v): v is string => typeof v === "string")
      .join("\n");
    raisons.push(...reglesDuPack(`${titre}\n${reponse}\n${libres}`));
  }
  return { ok: raisons.length === 0, raisons };
}

function echapper(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function slugDeLaFiche(id: string): string {
  return `${PREFIXE_SLUG}${id
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")}`;
}

const MARQUE_NON_VERIFIE = "NON VÉRIFIÉ — scénario ou point juridique à confirmer";

function sansAccent(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Scénario non constaté, point à vérifier ou juridique : `factual_check` ne vaut alors rien. */
export function estNonVerifiee(l: LignePack): boolean {
  const t = sansAccent([l.status, l.source].filter((v) => typeof v === "string").join(" "));
  return /non constate|a verifier|juridique|hypothese|analyse editoriale|methodologie axion proposee|illustrative/.test(
    t,
  );
}

export function versEntreeKnowledge(l: LignePack): EntreeKnowledgeDraft {
  const { titre, reponse } = texteDeLaFiche(l);
  const slug = slugDeLaFiche(l.id);
  const s = (v: unknown, def = "non renseigné") => (typeof v === "string" && v ? v : def);
  const nonVerifiee = estNonVerifiee(l);
  const chatbotAutorise = estGarantieChatbot(l);
  const note = [
    ...(nonVerifiee ? [MARQUE_NON_VERIFIE] : []),
    `[pack Journée IA ${s(l.pack, s(l.source_date, "date inconnue"))}] ${l.id}`,
    `Source : ${s(l.source)}`,
    `Date de source : ${s(l.source_date)}`,
    `Nature : ${s(l.status)}`,
    `Garde de publication : ${s(l.publication_gate)}`,
    ...(nonVerifiee ? [] : [`Contrôle factuel à faire : ${s(l.factual_check)}`]),
    `Page cible : ${s(l.page_id)} — ${s(l.canonical_url)}`,
    ...(chatbotAutorise
      ? ["Chatbot : autorisée (D03 révisée le 26/11/2026, garantie au texte encadré)."]
      : []),
    "Brouillon : relecture humaine requise avant toute publication. Jamais publié automatiquement.",
  ].join("\n");
  return {
    chatbotAutorise,
    entry: {
      type: "faq",
      domain: "editorial",
      audience: "team",
      confidentiality: "internal",
      status: "draft",
      pipelineStage: "draft",
      slug,
      publishedAt: null,
      briefMarkdown: note,
    },
    translation: {
      locale: "fr",
      title: titre.slice(0, 255),
      slug,
      body: `<p>${echapper(reponse)}</p>`,
      bodyText: reponse,
      excerpt: null,
    },
  };
}

export function lignesDepuisJsonl(contenu: string): LignePack[] {
  const out: LignePack[] = [];
  contenu.split(/\r?\n/).forEach((brut, i) => {
    if (!brut.trim()) return;
    let v: unknown;
    try {
      v = JSON.parse(brut);
    } catch {
      throw new Error(`JSONL invalide à la ligne ${i + 1}`);
    }
    if (
      !v ||
      typeof v !== "object" ||
      typeof (v as LignePack).id !== "string" ||
      typeof (v as LignePack).type !== "string"
    ) {
      throw new Error(`JSONL invalide à la ligne ${i + 1} : id et type attendus`);
    }
    out.push(v as LignePack);
  });
  return out;
}

function jetons(t: string): string[] {
  return t
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

function empreintes(t: string, n = 3): Set<string> {
  const j = jetons(t);
  const s = new Set<string>();
  for (let i = 0; i + n <= j.length; i++) s.add(j.slice(i, i + n).join(" "));
  return s;
}

/** Similarité de Jaccard sur trigrammes de mots (garde anti-doublon, après Controle_Doublons.py). */
export function similarite(a: string, b: string): number {
  const A = empreintes(a);
  const B = empreintes(b);
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

export const SEUIL_QUASI_DOUBLON = 0.8;

/** Décisions du pack qui contredisent les décisions de Williams : signalées, jamais importées. */
const TRAITEMENT_CONTRADICTION: Record<string, string> = {
  D02: "Écartée : seul prix affiché = Journée IA 1 490 € HT, sans remise ni contrepartie tournage.",
  D03: "Révisée le 26/11/2026, seuil aligné le 11/12/2026 : une seule fiche de remboursement autorisée pour le chatbot, texte encadré (moins de 10 000 € HT de gains identifiés par an, remboursement intégral sur demande écrite, aucun autre montant, jamais « sans discussion » ni un autre multiple) ; aucun gain obtenu n’est jamais garanti.",
};

export function analyserPack(lignes: readonly LignePack[]): RapportPack {
  const parType: Record<string, number> = {};
  for (const l of lignes) parType[l.type] = (parType[l.type] ?? 0) + 1;

  const aImporter: EntreeKnowledgeDraft[] = [];
  const rejets: Rejet[] = [];
  const vus = new Set<string>();
  for (const l of lignes) {
    if (l.type !== "faq_knowledge") continue;
    const slug = slugDeLaFiche(l.id);
    if (vus.has(slug)) {
      rejets.push({ id: l.id, raisons: ["identifiant en double dans le pack"] });
      continue;
    }
    vus.add(slug);
    const c = controlerFiche(l);
    if (c.ok) {
      const e = versEntreeKnowledge(l);
      // D03 révisée : UNE seule fiche garantie autorisée pour le chatbot ; les suivantes restent brouillons non chatbot.
      aImporter.push(
        e.chatbotAutorise && aImporter.some((x) => x.chatbotAutorise)
          ? { ...e, chatbotAutorise: false }
          : e,
      );
    } else rejets.push({ id: l.id, raisons: c.raisons });
  }

  const horsRag: Record<string, number> = {};
  for (const [t, n] of Object.entries(parType)) if (t !== "faq_knowledge") horsRag[t] = n;

  const contradictions: Contradiction[] = lignes
    .filter((l) => l.type === "editorial_decision" && l.id in TRAITEMENT_CONTRADICTION)
    .map((l) => ({
      id: l.id,
      description: typeof l.description === "string" ? l.description : "",
      traitement: TRAITEMENT_CONTRADICTION[l.id] ?? "",
    }));

  const quasiDoublons: Array<readonly [string, string, number]> = [];
  for (let i = 0; i < aImporter.length; i++) {
    for (let j = i + 1; j < aImporter.length; j++) {
      const a = aImporter[i]!;
      const b = aImporter[j]!;
      const s = similarite(a.translation.bodyText, b.translation.bodyText);
      if (s >= SEUIL_QUASI_DOUBLON)
        quasiDoublons.push([a.entry.slug, b.entry.slug, Math.round(s * 100) / 100]);
    }
  }

  return {
    total: lignes.length,
    parType,
    aImporter,
    rejets,
    horsRag,
    contradictions,
    quasiDoublons,
  };
}

/**
 * Sous-ensemble de PrismaClient dont l'import a besoin : lecture par slug, création, et mise à jour
 * d'une fiche existante. Ni `delete`, ni `upsert` : rien n'est jamais supprimé.
 */
export interface ClientImport {
  readonly knowledgeEntry: {
    findUnique(a: {
      where: { slug: string };
      select: { id: true; status: true; deletedAt: true };
    }): Promise<{ id: string; status?: string; deletedAt?: Date | null } | null>;
    create(a: {
      data: EntreeKnowledgeDraft["entry"] & {
        translations: { create: EntreeKnowledgeDraft["translation"][] };
      };
      select: { id: true };
    }): Promise<unknown>;
    update(a: {
      where: { id: string };
      data: MiseAJourFiche;
      select: { id: true };
    }): Promise<unknown>;
  };
}

/** Champs réécrits sur une fiche déjà en base : le pack du 25/11 remplace celui du 10/11. */
export type MiseAJourFiche = Omit<EntreeKnowledgeDraft["entry"], "slug"> & {
  translations: {
    updateMany: {
      where: { locale: "fr" };
      data: Omit<EntreeKnowledgeDraft["translation"], "locale" | "slug"> & { bodyJson: unknown };
    };
  };
};

export interface RapportImport {
  crees: number;
  /** Fiche déjà en base (slug identique) : contenu, titre et métadonnées remplacés, rien supprimé. */
  misAJour: number;
  /** Fiches existantes NON touchées : publiées, archivées, approuvées… ou supprimées (jamais dépubliées par l'import). */
  ignoreesNonBrouillon: string[];
  /** Slugs mis à jour (pour le rapport). */
  slugsMisAJour: string[];
  /** Fiche créée entre-temps par un autre processus (P2002 sur le slug de la fiche) : laissée telle quelle. */
  dejaPresents: number;
  /** P2002 sur (locale, slug) de la traduction : la fiche n'a PAS été créée. */
  conflitsSlugTraduction: string[];
}

/** Vrai si la contrainte violée (meta.target d'un P2002) est celle de la traduction. */
function cibleTraduction(erreur: unknown): boolean {
  const cible = (erreur as { meta?: { target?: unknown } }).meta?.target;
  const texte = Array.isArray(cible) ? cible.join(",") : typeof cible === "string" ? cible : "";
  return /locale|translation/i.test(texte);
}

/** Seules les fiches encore à l'état de brouillon ou de relecture peuvent être remplacées. */
function estRemplacable(d: { status?: string; deletedAt?: Date | null }): boolean {
  return !d.deletedAt && (d.status === undefined || d.status === "draft" || d.status === "review");
}

function donneesDeMiseAJour(f: EntreeKnowledgeDraft, nullJson: unknown): MiseAJourFiche {
  const { slug: _slug, ...entry } = f.entry;
  const { locale: _locale, slug: _slugTraduction, ...traduction } = f.translation;
  return {
    ...entry,
    translations: {
      updateMany: { where: { locale: "fr" }, data: { ...traduction, bodyJson: nullJson } },
    },
  };
}

/** Lecture seule : quelles fiches du pack existent déjà (donc seraient mises à jour). */
export async function planifierImport(
  client: { readonly knowledgeEntry: Pick<ClientImport["knowledgeEntry"], "findUnique"> },
  fiches: readonly EntreeKnowledgeDraft[],
): Promise<{ aCreer: string[]; aMettreAJour: string[]; ignorees: string[] }> {
  const plan = { aCreer: [] as string[], aMettreAJour: [] as string[], ignorees: [] as string[] };
  for (const f of fiches) {
    const deja = await client.knowledgeEntry.findUnique({
      where: { slug: f.entry.slug },
      select: { id: true, status: true, deletedAt: true },
    });
    if (!deja) plan.aCreer.push(f.entry.slug);
    else if (estRemplacable(deja)) plan.aMettreAJour.push(f.entry.slug);
    else plan.ignorees.push(f.entry.slug);
  }
  return plan;
}

/**
 * Crée les fiches absentes et MET À JOUR celles dont le slug existe déjà (le pack du 25/11
 * remplace l'ancien). Ne supprime jamais rien : le client n'expose ni `delete` ni `upsert`.
 * Idempotent : une 2e exécution réécrit les mêmes valeurs. Une fiche publiée, archivée,
 * approuvée ou supprimée n'est jamais touchée (listée dans `ignoreesNonBrouillon`).
 * `nullJson` : valeur qui efface `bodyJson` (Prisma.DbNull), pour que l'éditeur rouvre le nouveau texte.
 */
export async function importerBrouillons(
  client: ClientImport,
  fiches: readonly EntreeKnowledgeDraft[],
  nullJson: unknown = null,
): Promise<RapportImport> {
  const rapport: RapportImport = {
    crees: 0,
    ignoreesNonBrouillon: [],
    misAJour: 0,
    slugsMisAJour: [],
    dejaPresents: 0,
    conflitsSlugTraduction: [],
  };
  for (const f of fiches) {
    const deja = await client.knowledgeEntry.findUnique({
      where: { slug: f.entry.slug },
      select: { id: true, status: true, deletedAt: true },
    });
    if (deja && !estRemplacable(deja)) {
      rapport.ignoreesNonBrouillon.push(f.entry.slug);
      continue;
    }
    if (deja) {
      await client.knowledgeEntry.update({
        where: { id: deja.id },
        data: donneesDeMiseAJour(f, nullJson),
        select: { id: true },
      });
      rapport.misAJour++;
      rapport.slugsMisAJour.push(f.entry.slug);
      continue;
    }
    try {
      await client.knowledgeEntry.create({
        data: { ...f.entry, translations: { create: [f.translation] } },
        select: { id: true },
      });
      rapport.crees++;
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002") throw e;
      if (cibleTraduction(e)) rapport.conflitsSlugTraduction.push(f.entry.slug);
      else rapport.dejaPresents++;
    }
  }
  return rapport;
}

export interface GardeCommit {
  readonly autorise: boolean;
  /** Hôte de la base visée (jamais d'identifiant ni de mot de passe). */
  readonly hote: string | null;
  readonly raison?: string;
}

const HOTES_LOCAUX = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/** Garde-fou production : `--commit` refusé hors base locale ou en production sans `--confirmer-prod`. */
export function evaluerGardeCommit(p: {
  commit: boolean;
  nodeEnv: string | undefined;
  databaseUrl: string | undefined;
  confirmerProd?: boolean;
}): GardeCommit {
  if (!p.commit) return { autorise: false, hote: null, raison: "dry-run : aucune écriture" };
  let hote: string;
  try {
    hote = new URL(p.databaseUrl ?? "").hostname;
  } catch {
    return { autorise: false, hote: null, raison: "DATABASE_URL absente ou illisible" };
  }
  if (!hote) return { autorise: false, hote: null, raison: "DATABASE_URL sans hôte" };
  const local = HOTES_LOCAUX.has(hote.toLowerCase());
  const production = p.nodeEnv === "production";
  if ((production || !local) && !p.confirmerProd) {
    return {
      autorise: false,
      hote,
      raison: `écriture refusée (${production ? "NODE_ENV=production" : "base non locale"}) : relancer avec --confirmer-prod après accord de Williams`,
    };
  }
  return { autorise: true, hote };
}
