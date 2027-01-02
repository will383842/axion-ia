/**
 * R5 · Expert métier critique, « le décideur exigeant du public visé » (conception § 3 ; PR C8). Modèle : Opus.
 *
 * Il lit le texte comme un décideur du public visé (dirigeant de TPE ou de PME, responsable d'une association, d'une collectivité ou d'une administration), dans le secteur ciblé, sans indulgence, sur une grille de
 * 6 questions. INDÉPENDANT du rédacteur par instruction et par contexte : il ne reçoit que le
 * texte final et le titre, jamais le brief détaillé ni le raisonnement de R4 (parade au « juge
 * partial »). Le modèle note ; le CODE tranche :
 *  - une note < 3 sur Q1 (apprend-on quelque chose ?) ou Q3 (ordres de grandeur crédibles et
 *    sourcés ?) refuse, même si le modèle écrit « ok » ;
 *  - un « ok » accompagné de corrections n'est pas un « ok » ;
 *  - le conseil de « le faire soi-même » est détecté par le code (la mise en place revient à Axion-IA) ;
 *  - une correction vers une section inexistante devient globale.
 * Q5 (remplissage) et Q6 (que manque-t-il ?) reçoivent les mesures d'équilibre du code (§ 7.4).
 * Aucune entrée-sortie : l'appel au modèle est injecté.
 */

import { z } from "zod";
import { PREMIER_CONTACT } from "@/content/offre";
import type { CodeRefus } from "../codes-refus";
import type { ProfilBesoin } from "./chercheur-besoins";
import {
  CONSIGNE_DONNEES,
  REGLES_MARQUE_PROMPT,
  appelerRole,
  encadrerDonnees,
  diagnosticDe,
  lireJsonAvecUneCorrection,
  listeFermee,
  normaliserSection,
  tronquerProprement,
  type AppelModele,
  type CompteurCout,
  type Correction,
  texteAffiche,
} from "./commun";
import { schemaJsonDe } from "./schema-json";
import { avecConsignes, type ConsignesRedaction } from "./consignes-editoriales";
import { decouperSections } from "./redacteur";
import { mesurerEquilibre } from "./equilibre-sections";
import { blocsReperes } from "./reperes-droit";
import type { Gabarit, TypeSection } from "./structure-hn";

export const NOTE_MIN_REFUS = 3;
export const MAX_CORRECTIONS = 10;

export const CODES_EXPERT = [
  "generique",
  "non_actionnable",
  "fait_non_source",
] as const satisfies ReadonlyArray<CodeRefus>;
export type CodeRefusExpert = (typeof CODES_EXPERT)[number];

export interface EntreeExpert {
  /** Consignes éditoriales (LOT 2) ; absent = prompt inchangé. */
  readonly consignes?: ConsignesRedaction;
  readonly titre: string;
  readonly lecteur: { readonly profil: ProfilBesoin; readonly metier: string };
  /** Secteur du dirigeant à incarner (ex. « services », « BTP »). */
  readonly secteur: string;
  readonly directAnswer: string;
  readonly bodyHtml: string;
  readonly faq: ReadonlyArray<{ readonly question: string; readonly answer: string }>;
  readonly types: ReadonlyArray<TypeSection>;
  readonly gabarit: Gabarit;
}

export interface NotesExpert {
  readonly q1: number;
  readonly q2: number;
  readonly q3: number;
  readonly q4: number;
  readonly q5: number;
  readonly q6: number;
  /** Q7 (conviction, LOT 3) : absente = 3 (anciens contenus, reprises). Jamais seule cause d'abandon : au plafond de réécritures, l'orchestrateur laisse passer (avertissement `q7_basse`). */
  readonly q7?: number;
}

export type ResultatExpert =
  | {
      readonly verdict: "ok" | "reecrire" | "abandonner";
      readonly notes: NotesExpert;
      readonly corrections: ReadonlyArray<Correction>;
      /** Code de raison de refus quand le verdict n'est pas « ok » ; `null` sinon. */
      readonly codeRefus: CodeRefusExpert | null;
      /** Vrai quand q7 basse est la SEULE cause de la demande de réécriture. */
      readonly q7Seule?: boolean;
    }
  | { readonly verdict: "illisible"; readonly raison: string; readonly diagnostic?: string };

/** Libellé du lecteur critique selon le public visé. */
const LIBELLE_LECTEUR: Readonly<Record<ProfilBesoin, string>> = {
  tpe: "dirigeant de TPE",
  pme: "dirigeant de PME",
  // Aucun texte pour les ETI : un besoin ainsi profilé est lu comme une PME.
  eti: "dirigeant de PME",
  grand_groupe: "membre de la direction d'un grand groupe",
  public: "responsable d'une administration ou d'un service de l'État",
};

export const VERDICTS_EXPERT = ["ok", "reecrire", "abandonner"] as const;
export const SECTIONS_SPECIALES = ["directAnswer", "faq", "global"] as const;

const note = z.number().int().min(1).max(5);
const tronque300 = z.preprocess(
  (v) => (typeof v === "string" ? tronquerProprement(v, 300) : v),
  z.string(),
);
/** Plafond de sortie de l'appel du rôle, repris tel quel par son éventuelle correction JSON. */
const MAX_TOKENS_EXPERT = 3000;

const sortieSchema = z
  .object({
    verdict: listeFermee(VERDICTS_EXPERT, {
      approuve: "ok",
      valide: "ok",
      accepte: "ok",
      reecriture: "reecrire",
      "a reecrire": "reecrire",
      corriger: "reecrire",
      "a corriger": "reecrire",
      abandon: "abandonner",
      abandonne: "abandonner",
    }),
    notes: z
      .object({ q1: note, q2: note, q3: note, q4: note, q5: note, q6: note, q7: note.optional() })
      .strict(),
    corrections: z
      .array(
        z
          .object({
            section: z.preprocess(
              (v) => normaliserSection(v, SECTIONS_SPECIALES),
              z.union([
                z.number().int().min(0),
                z.literal("directAnswer"),
                z.literal("faq"),
                z.literal("global"),
              ]),
            ) as z.ZodType<number | (typeof SECTIONS_SPECIALES)[number]>,
            // Forme seulement : un texte de plus de 300 caractères est tronqué proprement, pas refusé.
            probleme: tronque300.pipe(z.string().min(1).max(300)),
            attendu: tronque300.pipe(z.string().min(1).max(300)),
          })
          .strict(),
      )
      .max(MAX_CORRECTIONS),
  })
  .strict();

/** Code de refus par question de la grille (conception § 7.1 : `non_actionnable` est propre à R5). */
const CODE_PAR_QUESTION: Readonly<Record<keyof NotesExpert, CodeRefusExpert>> = {
  q1: "generique",
  q2: "non_actionnable",
  q3: "fait_non_source",
  q4: "generique",
  q5: "generique",
  q6: "non_actionnable",
  q7: "generique",
};

/** Note par défaut de q7 quand le modèle l'omet (ou que la conviction est éteinte). */
export const NOTE_Q7_DEFAUT = 3;

/** Consigne q7, ajoutée au prompt seulement si le guide de conviction est actif. */
export const CONSIGNE_Q7 =
  'q7 le texte prend-il position, avec une conviction assumée et argumentée, plutôt que de rester tiède ou neutre ? (5 = position nette et défendue). Ajoute-la à notes : "q7":n.';

const FAIRE_SEUL =
  /(vous pouvez (?:le |la |les )?(?:faire|mettre en place|déployer|installer)\s+(?:vous[- ]même|seul(?:e)?)|vous pouvez [^.!?]{0,60}\bsans (?:faire appel à |l'aide d'|l'aide de |recourir à )(?:un |une )?(?:prestataire|expert|consultant)|en autonomie complète|faites-le vous[- ]même)/i;

const sansBalises = (h: string) =>
  h
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const SYSTEM_EXPERT = [
  "Tu es un décideur du secteur indiqué, au profil du lecteur indiqué (dirigeant de TPE ou de PME, responsable d'une association, d'une collectivité ou d'une administration), exigeant et sans indulgence. Tu lis un article qu'on te soumet. Tu ne connais pas le raisonnement de son auteur : tu juges le texte seul.",
  "Note de 1 à 5 chaque question : q1 apprends-tu quelque chose que tu ne savais pas ? (une règle seulement nommée, comme la TVA ou le RGPD, sans dire ce qu'elle change, n'apprend rien) q2 sais-tu quoi décider ou quoi demander cette semaine ? (Axion-IA.com s'occupe de la mise en place : un texte qui suggère de la faire seul est mauvais ; des gestes pour regarder ses propres chiffres sont bons) q3 tout ordre de grandeur cité est-il crédible et sourcé ? (jamais un résultat chiffré attribué à Axion-IA.com) q4 un conseiller sensé dirait-il la même chose ? q5 y a-t-il du remplissage ? (5 = aucun) q6 que manque-t-il pour décider ? (5 = rien).",
  "Verdict : ok, reecrire (corrections localisées : section = index du H2 en partant de 0, ou directAnswer, faq, global ; probleme ; attendu) ou abandonner (texte irrécupérable). Une note inférieure à 3 sur q1 ou q3 refuse l'article.",
  "Signale aussi, comme remarques de forme (correction localisée ; elles ne baissent ni q1 ni q3 et ne justifient jamais « abandonner ») : une conséquence tirée d'une règle dont seul le titre est cité, ou sans ses conditions ; « la plupart », « beaucoup de » ou « souvent » en constat sans source ; un résultat certain, ou contredit par une autre section ; un exemple chiffré sans cas de départ et cas proposé dans le même tableau ; une source nommée sans lien ; une réponse de FAQ qui répète un H2 (une question reprise avec une réponse courte sous un autre angle est admise) ; le mot « seul » dans les gestes de la semaine. Signale de même, car aucune généralité critique sur des tiers sans source n'est admise, la phrase à reformuler en conseil ; un exemple de nos pages est dit « exemple type », jamais « cas réel ».",
  "Règles de marque à faire respecter :\n- " + REGLES_MARQUE_PROMPT,
  `Valeurs admises (copie-les exactement) : verdict = ${VERDICTS_EXPERT.join(", ")} ; section = un index de H2 (entier à partir de 0) ou ${SECTIONS_SPECIALES.join(", ")}.`,
  CONSIGNE_DONNEES,
  "Chaque correction : section, probleme (300 caractères au plus), attendu (300 caractères au plus) ; au plus " +
    MAX_CORRECTIONS +
    " corrections ; notes = entiers de 1 à 5.",
  'Réponds uniquement par un objet JSON : {"verdict":"...","notes":{"q1":n,...,"q6":n},"corrections":[...]}. Exemple : {"verdict":"reecrire","notes":{"q1":4,"q2":3,"q3":4,"q4":4,"q5":3,"q6":3},"corrections":[{"section":2,"probleme":"Chiffre sans source.","attendu":"Citer la source ou retirer le chiffre."}]}.',
].join("\n\n");

function userExpert(e: EntreeExpert, mesures: ReadonlyArray<Correction>): string {
  const faq = e.faq.map((f) => `Q : ${f.question}\nR : ${f.answer}`).join("\n\n");
  const m = mesures.length
    ? mesures.map((c) => `- section ${c.section} : ${c.probleme} (${c.attendu})`).join("\n")
    : "(aucune anomalie mesurée)";
  return [
    `Lecteur : ${LIBELLE_LECTEUR[e.lecteur.profil]}, ${e.lecteur.metier}. Secteur : ${e.secteur}.`,
    `Titre : ${e.titre}`,
    encadrerDonnees("reponse-directe", e.directAnswer),
    encadrerDonnees("article", e.bodyHtml),
    encadrerDonnees("faq", faq || "(aucune)"),
    ...blocsReperes([e.titre, e.directAnswer, e.bodyHtml, faq]),
    `Mesures du code (pour q5 et q6) :\n${m}`,
  ].join("\n\n");
}

export async function critiquerArticle(
  e: EntreeExpert,
  appel: AppelModele,
  compteur: CompteurCout,
): Promise<ResultatExpert> {
  const mesures = mesurerEquilibre(e.bodyHtml, e.types, e.gabarit);
  const conviction = e.consignes?.conviction === true;
  const reponse = await appelerRole(appel, compteur, "expert", {
    system: avecConsignes(
      conviction ? `${SYSTEM_EXPERT}\n\n${CONSIGNE_Q7}` : SYSTEM_EXPERT,
      e.consignes,
    ),
    user: userExpert(e, mesures),
    maxTokens: MAX_TOKENS_EXPERT,
    schemaJson: schemaJsonDe(sortieSchema),
  });
  const lu = await lireJsonAvecUneCorrection(
    appel,
    compteur,
    "expert",
    reponse,
    sortieSchema,
    MAX_TOKENS_EXPERT,
    // La correction JSON ne change jamais le verdict de l'expert (ok / réécrire / abandonner).
    { champsIntangibles: ["verdict"], tableauxIntacts: ["corrections"] },
  );
  if (!lu.ok)
    return {
      verdict: "illisible",
      raison: `Critique illisible (${lu.raison})`,
      ...diagnosticDe(lu),
    };

  const { q7: q7Brute, ...notesBase } = lu.valeur.notes;
  // q7 ignorée sans conviction ; absente = 3 (jamais de refus pour une note non demandée).
  const q7 = conviction ? (q7Brute ?? NOTE_Q7_DEFAUT) : NOTE_Q7_DEFAUT;
  const notes: NotesExpert =
    conviction && q7Brute !== undefined ? { ...notesBase, q7: q7Brute } : notesBase;
  const q7Basse = q7 < NOTE_MIN_REFUS;
  const nbSections = (e.bodyHtml.match(/<h2[\s>]/gi) ?? []).length;
  const corrections: Correction[] = lu.valeur.corrections.map((c) =>
    typeof c.section === "number" && c.section >= nbSections
      ? { ...c, section: "global" as const }
      : c,
  );

  // Contrôle déterministe : ne jamais suggérer au lecteur de faire seul ce qu'Axion-IA met en place.
  const texte = `${texteAffiche(e.directAnswer)} ${sansBalises(e.bodyHtml)}`;
  let faibles = (Object.keys(notes) as Array<keyof NotesExpert>).filter(
    (q) => (notes[q] ?? NOTE_Q7_DEFAUT) < NOTE_MIN_REFUS,
  );
  const refusDur = (["q1", "q3"] as const).filter((q) => notes[q] < NOTE_MIN_REFUS);
  if (FAIRE_SEUL.test(texte)) {
    const idx = decouperSections(e.bodyHtml).sections.findIndex((s) =>
      FAIRE_SEUL.test(sansBalises(s)),
    );
    corrections.push({
      section: FAIRE_SEUL.test(texteAffiche(e.directAnswer))
        ? "directAnswer"
        : idx >= 0
          ? idx
          : "global",
      probleme: "conseil_faire_seul",
      attendu: `Ne jamais suggérer de faire seul : Axion-IA.com s'occupe de la mise en place (premier pas : ${PREMIER_CONTACT})`,
    });
  }

  let verdict = lu.valeur.verdict;
  if (verdict === "ok" && (refusDur.length > 0 || corrections.length > 0 || q7Basse))
    verdict = "reecrire";
  // q7 basse seule : on réécrit, on n'abandonne jamais l'article pour elle.
  if (verdict === "abandonner" && q7Basse && faibles.length === 1) verdict = "reecrire";
  if (verdict === "ok") {
    return { verdict: "ok", notes, corrections: [], codeRefus: null };
  }

  const q7Seule = q7Basse && faibles.length === 1 && corrections.length === 0;
  if (corrections.length === 0) {
    const q = refusDur[0] ?? faibles[0] ?? "q1";
    // q7 seule : correction RÉÉCRIVABLE (la section "global" ferait Abandon("autre") côté orchestrateur).
    if (q === "q7") {
      // La conviction se joue sur tout l'article, pas sur 40-60 mots : directAnswer + sections 0 à k.
      const k = Math.min(MAX_CORRECTIONS - 1, nbSections);
      const attendu =
        "Prendre position nettement : une thèse assumée, argumentée, sans neutralité tiède";
      corrections.push({
        section: "directAnswer",
        probleme: "note insuffisante à la question 7",
        attendu,
      });
      for (let i = 0; i < k; i += 1) {
        corrections.push({ section: i, probleme: "note insuffisante à la question 7", attendu });
      }
    } else {
      corrections.push({
        section: "global",
        probleme: `note insuffisante à la question ${q.slice(1)}`,
        attendu:
          "Rendre le texte utile à un dirigeant : apport nouveau, décision claire, chiffres sourcés",
      });
    }
  }
  faibles = faibles.length ? faibles : refusDur;
  const plusFaible =
    faibles.sort((a, b) => (notes[a] ?? NOTE_Q7_DEFAUT) - (notes[b] ?? NOTE_Q7_DEFAUT))[0] ?? "q1";
  const codeRefus = CODE_PAR_QUESTION[plusFaible];
  return {
    verdict,
    notes,
    corrections: corrections.slice(0, MAX_CORRECTIONS),
    codeRefus,
    ...(q7Seule ? { q7Seule: true } : {}),
  };
}

/** Schéma de lecture de la sortie du rôle (exporté pour les tests de valeurs admises). */
export { sortieSchema as schemaSortieExpert };
