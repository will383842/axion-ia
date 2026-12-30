// Phrases en doute d'un article à relire, et leur motif en français simple. Lecture pure et
// tolérante de `outputJsonRaw` (anciens jobs sans ces champs, valeurs mal formées) : jamais
// d'exception, jamais de HTML (le texte est rendu tel quel par React, donc échappé).

import type { CodeInterdit } from "@/lib/contenu/interdits-publication";
import { LIBELLES_CRITERES } from "@/server/content-gen/porte-qualite/libelles";
import { faitsContredits } from "@/server/content-gen/approbation-forcee";
import { formuleRefuseeEstBloquante } from "@/server/content-gen/brand/formules-refusees";
import { controlerSurfacePublication } from "@/server/content-gen/quality/barrieres-publication";
import { financementPublicAutoriseAujourdhui } from "@/server/content-gen/quality/doctrine-check";
import {
  montantsDExempleAVerifier,
  pointsNonForcables,
} from "@/server/content-gen/quality/refus-non-forcables";

export interface PointEnDoute {
  /** Phrase visée ; `null` quand le contrôle n'en désigne pas. */
  readonly phrase: string | null;
  readonly motif: string;
}

/** Un libellé par interdit de publication : un code neuf sans libellé ne compile pas. */
const LIBELLES_INTERDITS: Readonly<Record<CodeInterdit, string>> = {
  "mention-ia": "Mention indiquant que le texte est écrit par une IA",
  "depuis-2023": "Date de création de l'entreprise annoncée",
  "siren-espace": "Numéro d'entreprise écrit dans le texte",
  qualiopi: "Mention de Qualiopi",
  cpf: "Mention du CPF",
  "financement-100": "Promesse de financement à 100 %",
  "financement-public": "Mention d'un financement public",
  "numero-legal": "Numéro administratif écrit dans le texte",
  partenariat: "Partenariat ou certification qui n'existe pas",
  "temoignage-axion": "Témoignage présenté comme réel",
  "citation-temoin": "Citation d'un témoin inventé",
  "stat-axion": "Chiffre présenté comme un résultat d'Axion-IA.com",
  "ancrage-local": "Présence locale affirmée",
  "promesse-garantie": "Promesse de résultat",
  "faites-le-vous-meme": "Conseil de le faire sans aide",
  "etiquette-tpe-pme": "Étiquette réductrice sur les TPE et PME",
  "slogan-recopie": "Slogan recopié",
  "reservation-paiement": "Réservation ou paiement en ligne annoncé",
  "tva-non-facturee": "TVA annoncée comme non facturée",
  "texte-admin": "Consigne interne restée dans le texte",
  "frais-deplacement": "Annonce sur les frais de déplacement",
  "prix-barre": "Prix barré ou remise affichée",
  "frais-venue": "Annonce sur les frais de venue",
  "multiple-garantie": "Multiple de gain garanti",
  "seuil-garantie-euros": "Seuil de garantie chiffré en euros",
  "preuve-sociale-vague": "Preuve sociale vague, sans source",
  "faux-client": "Client inventé",
  "promesse-conformite": "Promesse de conformité",
  "fausse-equipe-locale": "Équipe locale qui n'existe pas",
  "superlatif-marche": "Superlatif sur le marché",
  "ancienne-offre": "Ancienne offre citée",
  "suppression-postes": "Suppression de postes annoncée",
};

/** Codes de la chaîne éditoriale et de la doctrine, en français simple. */
const LIBELLES_CODES: Readonly<Record<string, string>> = {
  ...LIBELLES_INTERDITS,
  affirmation_a_nuancer: "Affirmation à nuancer",
  arret_chaine: "La rédaction s'est arrêtée avant la fin",
  fait_non_source: "Un fait ou un chiffre n'a pas de source",
  phrase_non_examinee: "Phrase non vérifiée",
  chiffre_hors_dossier: "Chiffre absent du dossier de sources",
  chiffre_sans_source: "Chiffre sans source",
  phrase_retiree: "Phrase retirée par la relecture automatique",
  phrase_interne_retiree: "Phrase de coulisses retirée automatiquement",
  marque_non_normalisee: "Nom de la marque mal écrit",
  regle_de_marque: "Règle de la marque non respectée",
  lien_non_autorise: "Lien non autorisé",
  lien_non_testable: "Lien impossible à tester",
  lien_mort: "Lien mort",
  faq_question_inventee: "Question de la FAQ inventée",
  faq_reponse_longueur: "Longueur d'une réponse de la FAQ",
  reponse_directe_longueur: "Longueur de la réponse directe",
  texte_cache: "Texte caché",
  conseil_faire_seul: "Conseil de le faire sans aide",
  longueur_hors_fourchette: "Longueur de l'article",
  "financement-interdit": "Financement interdit dans le texte",
  "CPF-non-autorise": "Mention du CPF",
  "partenariat-fabriqué": "Partenariat ou certification qui n'existe pas",
  "SIREN/SIRET/RCS": "Numéro d'entreprise écrit dans le texte",
  "AxionIA / Axion IA": "Nom de la marque mal écrit",
  "stat-fabriquée-Axion-IA": "Chiffre présenté comme un résultat d'Axion-IA.com",
  "ancien-slogan": "Ancien slogan",
  axionia_centric_ratio: "Le texte parle trop peu d'Axion-IA.com",
};

const A_VERIFIER = "Point à vérifier";
const MAX_POINTS = 30;
const MAX_TEXTE = 400;

const obj = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const liste = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(obj) : []);
const texte = (v: unknown): string => {
  if (typeof v !== "string") return "";
  const t = v.replace(/\s+/g, " ").trim();
  return t.length > MAX_TEXTE ? `${t.slice(0, MAX_TEXTE)}…` : t;
};

/** Un identifiant interne (sans espace, avec `_`, `:`, `/` ou `-`) n'est pas une phrase à montrer. */
const estCodeBrut = (t: string): boolean => !/\s/.test(t) && /[_:/-]/.test(t);

function libelleCode(code: string): string | undefined {
  if (code.startsWith("prix-non-SSOT")) return "Prix hors de la grille des tarifs";
  if (code.startsWith("formule-refusee:")) {
    return `Formule refusée « ${code.slice("formule-refusee:".length)} »`;
  }
  return LIBELLES_CODES[code] ?? LIBELLES_CRITERES[code];
}

/** « code : explication » → libellé français ; code inconnu → « Point à vérifier » et le texte fourni. */
function motifLisible(brut: string, fourni: string): string {
  const m = /^([A-Za-z][\w/-]*)\s*:\s*(.*)$/.exec(brut);
  const code = m ? m[1]! : estCodeBrut(brut) ? brut : "";
  const suite = m ? m[2]! : code ? "" : brut;
  const titre = (code && libelleCode(code)) || (code || !suite ? A_VERIFIER : "");
  const details = [suite, fourni].filter((t) => t && !estCodeBrut(t));
  return [titre, ...new Set(details)].filter(Boolean).join(" : ") || A_VERIFIER;
}

function nomSection(section: unknown): string {
  if (typeof section === "number" && Number.isInteger(section)) return `section ${section + 1}`;
  if (section === "directAnswer") return "réponse directe";
  if (section === "faq") return "FAQ";
  return "";
}

function corrections(sortie: Record<string, unknown>): PointEnDoute[] {
  const chaine = obj(sortie.chaine);
  return [...liste(chaine.corrections), ...liste(chaine.correctionsARelire)].map((c) => {
    const ou = nomSection(c.section);
    const motif = motifLisible(texte(c.probleme), texte(c.motif) || texte(c.attendu));
    return {
      phrase: texte(obj(c.verification).affirmation) || texte(c.phrase) || null,
      motif: ou ? `${motif} (${ou})` : motif,
    };
  });
}

const STATUTS_SANS_DOUTE: ReadonlySet<string> = new Set(["verifiee", "confirmee", "ok"]);

function barrieres(sortie: Record<string, unknown>): PointEnDoute[] {
  return liste(sortie.barrieresRelecture).flatMap((b): PointEnDoute[] => {
    const d = obj(b.detail);
    const libelle = texte(b.libelle);
    const motif = libelle && !estCodeBrut(libelle) ? libelle : A_VERIFIER;
    const phrases = [
      ...liste(d.constats)
        .filter((c) => !STATUTS_SANS_DOUTE.has(texte(c.statut)))
        .map((c) => texte(c.phrase) || texte(c.affirmation)),
      ...liste(d.citations).map((c) => texte(c.extraitArticle)),
    ].filter(Boolean);
    return phrases.length > 0
      ? phrases.map((phrase) => ({ phrase, motif }))
      : [{ phrase: null, motif }];
  });
}

function fautesDures(sortie: Record<string, unknown>): PointEnDoute[] {
  return liste(sortie.doctrineHardFaults).map((f) => {
    const raison = texte(f.reason);
    const extrait = /« (.+) »/.exec(raison)?.[1] ?? null;
    return { phrase: extrait, motif: libelleCode(texte(f.pattern)) ?? motifLisible("", raison) };
  });
}

/** `adresse` : celle qui sera publiée (`adresseFinale`). */
export function pointsEnDoute(
  contentType: string,
  sortie: unknown,
  adresse?: string | null,
): PointEnDoute[] {
  if (typeof sortie !== "object" || sortie === null || Array.isArray(sortie)) return [];
  const s = sortie as Record<string, unknown>;
  const points: PointEnDoute[] = [
    ...pointsNonForcables(contentType, s, adresse).map(({ phrase, motif }) => ({
      phrase,
      motif: `À corriger avant d'approuver. ${motif}`,
    })),
    ...montantsDExempleAVerifier(contentType, s),
    ...corrections(s),
    ...barrieres(s),
    ...fautesDures(s),
  ];
  if (obj(s.chaine).relectureObligatoire === true) {
    points.push({ phrase: null, motif: "La rédaction demande qu'une personne relise cet article" });
  }
  return [...new Map(points.map((p) => [`${p.motif}|${p.phrase}`, p])).values()].slice(
    0,
    MAX_POINTS,
  );
}

/** Notes de la fiche sans les étiquettes internes entre crochets (« [C44] », « [auto-pub] »). */
export function notesLisibles(notes: string | null | undefined): string {
  return typeof notes === "string" ? notes.replace(/^\s*\[[^\]\n]*\]\s*/gm, "").trim() : "";
}

/** Note sous laquelle un article neuf est en ligne mais absent de Google (`indexabilite-article`). */
const NOTE_INDEXATION = 70;

/** Ce que seule la base sait dire ; chaque champ est facultatif. */
export interface ContexteDesProblemes {
  readonly note?: number | null | undefined;
  readonly seuil?: number | undefined;
  /** Message du fait démenti après vérification, ou `null`. */
  readonly dementi?: string | null | undefined;
  /** Message de la porte qualité quand elle retient, ou `null`. */
  readonly porte?: string | null | undefined;
  /** L'adresse de la page est déjà occupée. */
  readonly adresseDejaPrise?: string | null | undefined;
}

/**
 * « Publier quand même » : TOUS les problèmes connus, en mots simples, les plus graves d'abord.
 * Prix, financement, certification, texte caché, faits contredits, interdits de la marque, porte
 * qualité, note, puis les phrases en doute.
 */
export function problemesAvantPublication(
  contentType: string,
  sortie: unknown,
  adresse?: string | null,
  contexte: ContexteDesProblemes = {},
): PointEnDoute[] {
  const s = obj(sortie) as Record<string, unknown>;
  const points: PointEnDoute[] = [];
  const nonForcables = pointsNonForcables(contentType, s, adresse);
  for (const p of nonForcables) points.push({ phrase: p.phrase, motif: p.motif });
  points.push(...montantsDExempleAVerifier(contentType, s));
  for (const fait of faitsContredits(s)) {
    points.push({ phrase: fait, motif: "Affirmation contredite par la vérification des faits" });
  }
  if (contexte.dementi) points.push({ phrase: null, motif: contexte.dementi });
  const dejaDit = nonForcables.some((p) => p.nature === "financement");
  const fautes = controlerSurfacePublication(s, {
    actualite: contentType === "blog_from_rss",
    financementPublicAutorise: financementPublicAutoriseAujourdhui(),
  }).filter((v) => !(v.code.startsWith("formule-refusee:") && !formuleRefuseeEstBloquante(v.code)));
  for (const v of fautes) {
    if (dejaDit && /financement|cpf|qualiopi/i.test(v.code)) continue;
    points.push({
      phrase: v.extrait || null,
      // Code inconnu : une phrase de la liste des formules refusées en base, sinon un code interne.
      motif: `Interdit de publication : ${
        libelleCode(v.code) ??
        (estCodeBrut(v.code) ? "règle de la marque non respectée" : `formule « ${v.code} »`)
      }`,
    });
  }
  if (contexte.porte) points.push({ phrase: null, motif: contexte.porte });
  const note = contexte.note;
  if (typeof note === "number" && contexte.seuil !== undefined && note < contexte.seuil) {
    points.push({
      phrase: null,
      motif: `Note qualité ${note}/100, sous le seuil de ${contexte.seuil}/100`,
    });
  }
  // Une actualité n'est pas soumise à la barrière de note (`indexabilite-article`).
  if (
    contentType !== "blog_from_rss" &&
    note !== undefined &&
    (note === null || note < NOTE_INDEXATION)
  ) {
    points.push({
      phrase: null,
      motif: `Note absente ou sous ${NOTE_INDEXATION}/100 : la page sera en ligne mais Google ne la montrera pas`,
    });
  }
  if (contexte.adresseDejaPrise) {
    points.push({
      phrase: contexte.adresseDejaPrise,
      motif: "Une page a déjà cette adresse : l'article sera publié à une adresse numérotée",
    });
  }
  points.push(...corrections(s), ...barrieres(s), ...fautesDures(s));
  if (obj(s["chaine"])["relectureObligatoire"] === true) {
    points.push({ phrase: null, motif: "La rédaction demande qu'une personne relise cet article" });
  }
  return [...new Map(points.map((p) => [`${p.motif}|${p.phrase}`, p])).values()].slice(0, 50);
}

/** Une ligne par problème, pour les messages et la trace. */
export function enPhrases(points: ReadonlyArray<PointEnDoute>): string[] {
  return points.map((p) => (p.phrase ? `${p.motif} : « ${p.phrase} »` : p.motif));
}
