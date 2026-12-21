/**
 * R6 · Vérificateur de faits (conception § 3 ; PR C9). Modèle : Sonnet + web.
 *
 * Reprend CHAQUE affirmation vérifiable du texte final (chiffre, année, texte de loi) et la
 * rapproche du dossier de preuves, puis, si absente, de la source rouverte. « En cas de doute,
 * a_retirer ». Le modèle remplit le tableau ; le CODE :
 *  - extrait lui-même les phrases vérifiables : une phrase chiffrée que le modèle n'a pas
 *    examinée est À RETIRER (fail-closed) ;
 *  - rétrograde tout « confirme » dont la source n'est ni au dossier ni lue par l'outil, ou dont
 *    l'extrait est introuvable dans la source ;
 *  - teste les liens sortants (réponse 200, pas de redirection vers un autre domaine) ; une erreur
 *    de test = lien mort. Les liens internes ne sont pas testés.
 * Toute affirmation non confirmée retourne en réécriture ciblée (corrections localisées).
 * L'appel au modèle et le test de lien sont injectés : aucune entrée-sortie ici.
 */

import { z } from "zod";
import type { CodeRefus } from "../codes-refus";
import type { FaitSource } from "./collecteur-faits";
import {
  CONSIGNE_DONNEES,
  appelerRole,
  encadrerDonnees,
  diagnosticDe,
  lireJsonAvecUneCorrection,
  listeFermee,
  normaliserSection,
  type AppelModele,
  type CompteurCout,
  type Correction,
  hrefsDe,
} from "./commun";
import { marquerBlocsHypotheses, nombresDe } from "./nombres";
import { decouperSections } from "./redacteur";
import { normaliserTitre } from "./structure-hn";

export const PLAFOND_RECHERCHES_VERIFICATION = 6;
export const MAX_LECTURES_VERIFICATION = 6;

export const CODES_VERIF = [
  "fait_non_source",
  "chiffre_retire",
  "lien_mort",
] as const satisfies ReadonlyArray<CodeRefus>;
export type CodeRefusVerif = (typeof CODES_VERIF)[number];

export interface ResultatLien {
  readonly statut: number;
  readonly urlFinale: string;
}

export interface EntreeVerification {
  readonly directAnswer: string;
  readonly bodyHtml: string;
  readonly faq: ReadonlyArray<{ readonly question: string; readonly answer: string }>;
  readonly faits: ReadonlyArray<FaitSource>;
  /**
   * Suit les redirections et rend le statut final et l'URL finale ; lève en cas d'erreur réseau.
   * CONTRAT (anti-SSRF) : l'implémentation suit les redirections À LA MAIN et refuse, à chaque saut,
   * `hotePublic` faux ou une adresse résolue privée (127/8, 10/8, 172.16/12, 192.168/16, 169.254/16).
   */
  readonly testerLien: (url: string) => Promise<ResultatLien>;
}

export type VerdictAffirmation = "confirme" | "a_retirer" | "a_nuancer";
export type MotifVerif =
  "non_examinee" | "source_non_reconnue" | "extrait_introuvable" | "jugement_modele";

export interface LigneVerification {
  readonly affirmation: string;
  readonly section: Correction["section"];
  readonly verdict: VerdictAffirmation;
  readonly sourceUrl: string | null;
  readonly motif: MotifVerif | null;
}

export type ResultatVerification =
  | {
      readonly verdict: "verifie" | "a_corriger";
      readonly tableau: ReadonlyArray<LigneVerification>;
      readonly corrections: ReadonlyArray<Correction>;
      readonly liensMorts: ReadonlyArray<string>;
      readonly codeRefus: CodeRefusVerif | null;
    }
  | { readonly verdict: "illisible"; readonly raison: string; readonly diagnostic?: string };

export const VERDICTS_AFFIRMATION = ["confirme", "a_retirer", "a_nuancer"] as const;
export const SECTIONS_SPECIALES_VERIF = ["directAnswer", "faq", "global"] as const;

/** Plafond de sortie de l'appel du rôle, repris tel quel par son éventuelle correction JSON. */
const MAX_TOKENS_VERIFICATEUR = 12000;

const sortieSchema = z
  .object({
    affirmations: z
      .array(
        z
          .object({
            affirmation: z.string().trim().min(1),
            section: z.preprocess(
              (v) => normaliserSection(v, SECTIONS_SPECIALES_VERIF),
              z.union([
                z.number().int().min(0),
                z.literal("directAnswer"),
                z.literal("faq"),
                z.literal("global"),
              ]),
            ) as z.ZodType<number | (typeof SECTIONS_SPECIALES_VERIF)[number]>,
            verdict: listeFermee(VERDICTS_AFFIRMATION, {
              confirmee: "confirme",
              valide: "confirme",
              exact: "confirme",
              verifie: "confirme",
              retirer: "a_retirer",
              supprimer: "a_retirer",
              "a supprimer": "a_retirer",
              nuancer: "a_nuancer",
              nuance: "a_nuancer",
              "a nuancer": "a_nuancer",
            }),
            sourceUrl: z.string().nullable().optional(),
            extrait: z.string().nullable().optional(),
          })
          .strict(),
      )
      .max(80),
  })
  .strict();

export const SYSTEM_VERIFICATEUR = [
  "Tu es le vérificateur de faits d'une équipe éditoriale. Tu reprends CHAQUE affirmation vérifiable de l'article (chiffre, date, nom propre, texte de loi) et tu la rapproches du dossier de preuves ; si elle n'y est pas, tu rouvres la source avec web_search et web_fetch.",
  "Pour chaque affirmation : affirmation (copie de la phrase), section (index du H2 en partant de 0, ou directAnswer, faq, global), verdict (confirme, a_retirer, a_nuancer), sourceUrl et extrait (copie exacte d'une phrase de la source) quand tu confirmes. En cas de doute : a_retirer.",
  `Valeurs admises (copie-les exactement) : verdict = ${VERDICTS_AFFIRMATION.join(", ")} ; section = un index de H2 (entier à partir de 0) ou ${SECTIONS_SPECIALES_VERIF.join(", ")}.`,
  CONSIGNE_DONNEES,
  'Réponds uniquement par un objet JSON : {"affirmations":[...]} (80 affirmations au plus). Exemple : {"affirmations":[{"affirmation":"Le délai maximal est de 60 jours.","section":1,"verdict":"confirme","sourceUrl":"https://exemple.gouv.fr/page","extrait":"…phrase exacte de la source…"}]}.',
].join("\n\n");

const sansBalises = (h: string) =>
  h
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const phrases = (t: string) =>
  t
    .split(/(?<=[.!?])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
const LOI = /\b(loi|décret|règlement|directive|ordonnance)\b|\barticle\s+[LRD]\.?\s?\d/i;

function estVerifiable(phrase: string): boolean {
  return nombresDe(phrase).some((n) => n.notable || n.annee) || LOI.test(phrase);
}

interface Phrase {
  readonly texte: string;
  readonly section: Correction["section"];
}

const segmenterHtml = (html: string): string[] =>
  html.split(/(?=<(?:p|li|td|h2|h3)[\s>])/i).filter((x) => x.trim() !== "");

/**
 * Phrases vérifiables de l'article. Un exemple de calcul étiqueté « hypothèses » en est exclu
 * (ses chiffres sont posés, pas sourcés) ; `hypotheses` les rend pour écarter aussi les lignes
 * que le modèle aurait écrites sur elles. Hors de ce bloc, rien ne change.
 */
function lirePhrases(e: EntreeVerification): { verifiables: Phrase[]; hypotheses: string[] } {
  const sortie: Phrase[] = [];
  const hypotheses: string[] = [];
  const ajouter = (t: string, s: Correction["section"]) => {
    for (const p of phrases(t)) if (estVerifiable(p)) sortie.push({ texte: p, section: s });
  };
  const ajouterHtml = (html: string, s: Correction["section"]) => {
    const segs = segmenterHtml(html);
    const hyp = marquerBlocsHypotheses(segs);
    ajouter(sansBalises(segs.filter((_, k) => !hyp[k]).join("")), s);
    for (const seg of segs.filter((_, k) => hyp[k])) hypotheses.push(...phrases(sansBalises(seg)));
  };
  ajouter(e.directAnswer, "directAnswer");
  const positions = [...e.bodyHtml.matchAll(/<h2[\s>]/gi)].map((m) => m.index ?? 0);
  ajouterHtml(e.bodyHtml.slice(0, positions[0] ?? e.bodyHtml.length), "global");
  positions.forEach((d, i) =>
    ajouterHtml(e.bodyHtml.slice(d, positions[i + 1] ?? e.bodyHtml.length), i),
  );
  for (const f of e.faq) ajouter(`${f.question} ${f.answer}`, "faq");
  return { verifiables: sortie, hypotheses };
}

const phrasesVerifiables = (e: EntreeVerification): Phrase[] => lirePhrases(e).verifiables;

const correspond = (phrase: string, affirmation: string) => {
  const a = normaliserTitre(phrase);
  const b = normaliserTitre(affirmation);
  if (b.length < 15) return false;
  // Pas de sur-ensemble : une affirmation géante ne « couvre » pas toutes les phrases.
  const [court, long] = a.length <= b.length ? [a, b] : [b, a];
  return long.includes(court) && long.length <= court.length * 1.6 + 20;
};

/** Seuls des hôtes publics sont testés (jamais localhost, adresse IP ou nom interne : SSRF). */
export function hotePublic(url: string): boolean {
  const h = hote(url).replace(/\.$/, "");
  if (!h || !h.includes(".")) return false;
  // Services de résolution d'IP (127.0.0.1.nip.io…) et noms contenant une adresse : refusés.
  if (
    /(^|\.)(nip\.io|sslip\.io|xip\.io|localtest\.me)$/i.test(h) ||
    /\d+[.-]\d+[.-]\d+[.-]\d+/.test(h)
  )
    return false;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes(":") || h.startsWith("[")) return false;
  return !/(^|\.)(localhost|local|internal|intranet|lan)$/i.test(h);
}

function hote(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export async function verifierFaits(
  e: EntreeVerification,
  appel: AppelModele,
  compteur: CompteurCout,
): Promise<ResultatVerification> {
  const reponse = await appelerRole(appel, compteur, "verificateur", {
    system: SYSTEM_VERIFICATEUR,
    user: [
      encadrerDonnees(
        "article",
        `${e.directAnswer}\n\n${e.bodyHtml}\n\n${e.faq.map((f) => `${f.question} ${f.answer}`).join("\n")}`,
      ),
      encadrerDonnees(
        "dossier-de-preuves",
        e.faits.map((f) => `- ${f.enonce} [${f.url}] « ${f.extrait} »`).join("\n") ||
          "(aucun fait)",
      ),
    ].join("\n\n"),
    maxTokens: MAX_TOKENS_VERIFICATEUR,
    outils: ["web_search", "web_fetch"],
    maxRecherches: PLAFOND_RECHERCHES_VERIFICATION,
    maxLectures: MAX_LECTURES_VERIFICATION,
  });
  const lu = await lireJsonAvecUneCorrection(
    appel,
    compteur,
    "verificateur",
    reponse,
    sortieSchema,
    MAX_TOKENS_VERIFICATEUR,
    // Jamais de raccourci des affirmations à vérifier : couper la fin laisserait passer un chiffre non vérifié.
    { tableauxIntacts: ["affirmations"] },
  );
  if (!lu.ok)
    return {
      verdict: "illisible",
      raison: `Vérification illisible (${lu.raison})`,
      ...diagnosticDe(lu),
    };

  const pages = new Map<string, string>([
    ...e.faits.map((f) => [f.url, f.extrait] as const),
    ...(reponse.sources ?? []).map((s) => [s.url, s.texte ?? ""] as const),
  ]);
  /** Années de publication des sources citées (datePublication du dossier) : une année tirée de là est admise. */
  const anneesDePublication = (urls: ReadonlyArray<string>) =>
    new Set(
      e.faits
        .filter((f) => urls.includes(f.url))
        .map((f) => Number(f.datePublication.slice(0, 4)))
        .filter((n) => Number.isInteger(n)),
    );
  const textePage = (url: string) =>
    normaliserTitre(
      [pages.get(url) ?? "", ...e.faits.filter((f) => f.url === url).map((f) => f.extrait)].join(
        " ",
      ),
    );

  const { hypotheses } = lirePhrases(e);
  const estHypothese = (affirmation: string) => hypotheses.some((h) => correspond(h, affirmation));
  const tableau: LigneVerification[] = lu.valeur.affirmations
    .filter((a) => !estHypothese(a.affirmation))
    .map((a) => {
    let verdict: VerdictAffirmation = a.verdict;
    let motif: MotifVerif | null = a.verdict === "confirme" ? null : "jugement_modele";
    if (a.verdict === "confirme") {
      const url = a.sourceUrl ?? "";
      if (!url || !pages.has(url)) {
        verdict = "a_retirer";
        motif = "source_non_reconnue";
      } else if (
        !a.extrait ||
        normaliserTitre(a.extrait).length < 15 ||
        !textePage(url).includes(normaliserTitre(a.extrait))
      ) {
        verdict = "a_retirer";
        motif = "extrait_introuvable";
      } else {
        // Chaque chiffre et chaque année de l'affirmation doit figurer dans l'extrait confirmé.
        const dansExtrait = new Set(nombresDe(a.extrait).map((n) => n.cle));
        const anneePub = anneesDePublication([url]);
        if (
          nombresDe(a.affirmation).some(
            (n) =>
              (n.notable || n.annee) &&
              !dansExtrait.has(n.cle) &&
              !(n.annee && anneePub.has(n.valeur)),
          )
        ) {
          verdict = "a_retirer";
          motif = "extrait_introuvable";
        } else {
          // Chaque chiffre et chaque année de l'affirmation doit figurer dans l'extrait confirmé.
          const dansExtrait = new Set(nombresDe(a.extrait).map((n) => n.cle));
          if (
            nombresDe(a.affirmation).some((n) => (n.notable || n.annee) && !dansExtrait.has(n.cle))
          ) {
            verdict = "a_retirer";
            motif = "extrait_introuvable";
          }
        }
      }
      return {
        affirmation: a.affirmation,
        section: a.section,
        verdict,
        sourceUrl: a.sourceUrl ?? null,
        motif,
      };
    });

  // Fail-closed : toute phrase vérifiable que le modèle n'a pas examinée est à retirer.
  for (const p of phrasesVerifiables(e)) {
    if (!tableau.some((l) => correspond(p.texte, l.affirmation))) {
      tableau.push({
        affirmation: p.texte,
        section: p.section,
        verdict: "a_retirer",
        sourceUrl: null,
        motif: "non_examinee",
      });
    }
  }

  // Chaque phrase vérifiable couverte par une ligne « confirme » : TOUS ses chiffres doivent figurer
  // dans les extraits des lignes qui la couvrent (le contrôle porte sur la phrase de l'article).
  for (const p of phrasesVerifiables(e)) {
    const couvrantes = tableau.filter((l) => correspond(p.texte, l.affirmation));
    if (couvrantes.length === 0 || couvrantes.some((l) => l.verdict !== "confirme")) continue;
    const cles = new Set(
      couvrantes
        .flatMap((l) =>
          lu.valeur.affirmations.find((x) => x.affirmation === l.affirmation)?.extrait
            ? nombresDe(
                lu.valeur.affirmations.find((x) => x.affirmation === l.affirmation)!.extrait!,
              )
            : [],
        )
        .map((n) => n.cle),
    );
    const anneesPub = anneesDePublication(
      couvrantes.map((l) => l.sourceUrl).filter((u): u is string => u !== null),
    );
    if (
      nombresDe(p.texte).some(
        (n) => (n.notable || n.annee) && !cles.has(n.cle) && !(n.annee && anneesPub.has(n.valeur)),
      )
    ) {
      tableau.push({
        affirmation: p.texte,
        section: p.section,
        verdict: "a_retirer",
        sourceUrl: null,
        motif: "extrait_introuvable",
      });
    }
  }

  const corrections: Correction[] = tableau
    .filter((l) => l.verdict !== "confirme")
    .map((l) => ({
      section: l.section,
      probleme: `${l.verdict === "a_nuancer" ? "affirmation à nuancer" : "affirmation non confirmée"} : « ${l.affirmation} »`,
      attendu:
        l.verdict === "a_nuancer"
          ? "Nuancer selon la source"
          : "Retirer l'affirmation, ou la réécrire avec une source du dossier",
    }));

  // Liens sortants.
  const liensMorts: string[] = [];
  const tout = `${e.directAnswer}\n${e.bodyHtml}\n${e.faq.map((f) => `${f.question} ${f.answer}`).join("\n")}`;
  const hrefs = [...new Set(hrefsDe(tout).filter((h) => /^https?:\/\//i.test(h)))];
  for (const url of hrefs) {
    if (!hotePublic(url)) {
      liensMorts.push(url);
      continue;
    }
    try {
      const r = await e.testerLien(url);
      if (r.statut !== 200 || hote(r.urlFinale) !== hote(url)) liensMorts.push(url);
    } catch {
      liensMorts.push(url);
    }
  }
  for (const url of liensMorts) {
    const { sections } = decouperSections(e.bodyHtml);
    const idx = sections.findIndex((s) => s.includes(url));
    corrections.push({
      section: e.directAnswer.includes(url)
        ? "directAnswer"
        : idx >= 0
          ? idx
          : e.faq.some((f) => f.answer.includes(url))
            ? "faq"
            : "global",
      probleme: `lien mort ou détourné : ${url}`,
      attendu: "Remplacer par une source valide du dossier ou retirer le lien",
    });
  }

  const chiffreRetire = tableau.some(
    (l) =>
      l.verdict === "a_retirer" &&
      estVerifiable(l.affirmation) &&
      nombresDe(l.affirmation).some((n) => n.notable),
  );
  const codeRefus: CodeRefusVerif | null =
    corrections.length === 0
      ? null
      : tableau.some((l) => l.verdict !== "confirme")
        ? chiffreRetire
          ? "chiffre_retire"
          : "fait_non_source"
        : "lien_mort";
  return {
    verdict: corrections.length === 0 ? "verifie" : "a_corriger",
    tableau,
    corrections,
    liensMorts,
    codeRefus,
  };
}

/** Schéma de lecture de la sortie du rôle (exporté pour les tests de valeurs admises). */
export { sortieSchema as schemaSortieVerificateur };
