/**
 * Branchement du fact-check par Claude (PR 5). Drapeau dédié `CONTENT_GEN_FACTCHECK_CLAUDE`,
 * ÉTEINT par défaut : exactement « true » allume, toute autre valeur = éteint (comportement
 * d'avant : correction OpenAI + vérification Perplexity après publication, inchangées).
 *
 * Allumé, il faut AUSSI l'interrupteur général `CONTENT_GEN_BLOG_CLAUDE` = « true » et un type
 * dans `CONTENT_GEN_CLAUDE_TYPES` : sinon éteint. Règle de Will : affirmation non vérifiée,
 * erreur, plafond atteint ou recherche indisponible = article NON publié (barrière de
 * relecture `fact-check-claude`), jamais de repli silencieux sur OpenAI ou Perplexity.
 */

import type { BarriereRelecture } from "../quality/barrieres-publication";
import { extractClaimsComplet } from "./claims-extractor";
import {
  MAX_AFFIRMATIONS,
  verifierAffirmationsAvecClaude,
  type ResultatFactCheck,
} from "../clients/claude-search";
import { equipeEditorialeActive, type EnvEquipeEditoriale } from "./equipe-editoriale-drapeau";
import { plafondVerificationActif } from "../providers/blog-claude-plafonds";
import {
  memesPhrases,
  resultatDejaPaye,
  type LotVerifie,
  type MemoireVerification,
  type PortMemoireVerification,
} from "./memoire-verification-finale";
import {
  empreinteVerificationFinale,
  verifierTexteFinal,
  type DossierPreuves,
  type ResultatVerificationFinale,
} from "./verificateur-deux-phases";
import {
  verifierPhrasesSansPreuve,
  type PhraseSansPreuveVerifiee,
  type ReponseVerificateur,
} from "./verifier-phrases-sans-preuve";

export {
  factCheckClaudeActif,
  factCheckClaudePasse,
  MARQUEUR_FACT_CHECK_CLAUDE,
  type EnvFactCheck,
} from "./fact-check-claude-drapeau";

/**
 * Lots de vérification par article (L3). Chaque lot est un appel Claude payé et plafonné ; au-delà,
 * l'article est NON vérifié (barrière), jamais « vérifié sur un échantillon ».
 */
export const MAX_LOTS_FACT_CHECK = 4;
const MAX_PHRASES_LOT_DEUX_PHASES = 25;

function enLots<T>(xs: ReadonlyArray<T>, taille: number): ReadonlyArray<ReadonlyArray<T>> {
  const lots: T[][] = [];
  for (let i = 0; i < xs.length; i += taille) lots.push(xs.slice(i, i + taille));
  return lots;
}

export interface DecisionFactCheckClaude {
  readonly barriere: BarriereRelecture | null;
  /** Sources (URL) trouvées : à garder avec l'article. */
  readonly sources: ReadonlyArray<{ url: string; title: string }>;
  readonly affirmations: number;
  readonly coutUsd: number;
  readonly recherches: number;
  /** Nombre d'affirmations du texte (extraction complète) quand la vérification a abouti sans réserve. */
  readonly affirmationsCouvertes?: number;
  /** Phrases marquées À RETIRER (vérificateur en deux phases seulement ; absent sinon). */
  readonly phrasesARetirer?: ReadonlyArray<string>;
  /**
   * Promesses et clients nommés, sans chiffre, montrés EN PLUS au vérificateur. Une note : n'entre ni
   * dans `barriere`, ni dans la couverture. Absent quand le texte n'en porte pas.
   */
  readonly phrasesSansPreuve?: ReadonlyArray<PhraseSansPreuveVerifiee>;
}

/** Décision sur les affirmations, avec les phrases confirmées (reprises pour les clients nommés). */
type DecisionAffirmations = DecisionFactCheckClaude & {
  readonly confirmees?: ReadonlyArray<string>;
};

/** Options du vérificateur en deux phases (`CONTENT_EQUIPE_EDITORIALE`). */
export interface OptionsDeuxPhases {
  readonly env?: EnvEquipeEditoriale;
  /** Dossier de la phase A, constitué avant la rédaction. */
  readonly dossier?: DossierPreuves;
  readonly verifierFinal?: typeof verifierTexteFinal;
  /** Lots déjà payés par une exécution précédente du même job. Absent : chaque lot est payé. */
  readonly memoire?: PortMemoireVerification;
}

type Verifier = typeof verifierAffirmationsAvecClaude;

/**
 * Décision sur les affirmations chiffrées ou attribuées, puis, à part, note sur les phrases qui
 * affirment un résultat sans chiffre. Ne lève jamais.
 */
export async function decisionFactCheckClaude(
  args: { readonly jobId: string; readonly contentType: string; readonly texte: string },
  verifier: Verifier = verifierAffirmationsAvecClaude,
  options: OptionsDeuxPhases = {},
): Promise<DecisionFactCheckClaude> {
  // Dernière mémoire écrite : le lot des phrases en plus s'y ajoute, sans effacer les lots payés.
  let ecrite: MemoireVerification | null = null;
  const port = options.memoire;
  const suivies: OptionsDeuxPhases = port
    ? {
        ...options,
        memoire: {
          lire: port.lire,
          enregistrer: (m) => {
            ecrite = m;
            return port.enregistrer(m);
          },
        },
      }
    : options;
  const { confirmees, ...decision } = await decisionAffirmations(args, verifier, suivies);
  const enEquipe = equipeEditorialeActive(options.env);
  const extra = await verifierPhrasesSansPreuve(
    args.texte,
    new Set(extractClaimsComplet(args.texte).map((c) => c.sentence)),
    enEquipe ? MAX_PHRASES_LOT_DEUX_PHASES : MAX_AFFIRMATIONS,
    // Vérificateur déjà en panne (ou plafond atteint) sur les affirmations : pas de second appel.
    decision.barriere?.detail?.["erreur"] === true
      ? () => Promise.reject(new Error("vérificateur indisponible"))
      : enEquipe
        ? (phrases) => demanderEnEquipe(args, phrases, options, decision.recherches, () => ecrite)
        : async (affirmations) => {
            const r = await verifier({
              jobId: args.jobId,
              contentType: args.contentType,
              affirmations,
            });
            return {
              verdicts: new Map(
                r.verdicts.map((v) => [
                  v.affirmation,
                  { confirmee: v.statut === "verifiee", note: v.note },
                ]),
              ),
              coutUsd: r.coutUsd,
              recherches: r.recherches,
            };
          },
    new Set(confirmees),
  );
  if (!extra) return decision;
  return {
    ...decision,
    coutUsd: decision.coutUsd + extra.coutUsd,
    recherches: decision.recherches + extra.recherches,
    phrasesSansPreuve: extra.phrases,
  };
}

/** Vérificateur en deux phases, pour les phrases en plus. Un lot déjà payé est relu, jamais repayé. */
async function demanderEnEquipe(
  args: { readonly jobId: string; readonly contentType: string; readonly texte: string },
  phrases: ReadonlyArray<string>,
  options: OptionsDeuxPhases,
  recherchesFaites: number,
  derniereEcrite: () => MemoireVerification | null,
): Promise<ReponseVerificateur> {
  const dossier = options.dossier ?? DOSSIER_VIDE;
  const demande = {
    jobId: args.jobId,
    contentType: args.contentType,
    phrases,
    dossier: { ...dossier, recherches: Math.max(dossier.recherches, recherchesFaites) },
  };
  const port = options.memoire;
  const base = port ? (derniereEcrite() ?? port.lire()) : null;
  // Rang -1 : ce lot n'est jamais confondu avec un lot d'affirmations.
  const empreinte = port
    ? empreinteVerificationFinale(demande, { texte: args.texte, rang: -1, total: 1 })
    : "";
  const deja = port ? resultatDejaPaye(port.lire(), empreinte, phrases) : null;
  const r = deja?.resultat ?? (await (options.verifierFinal ?? verifierTexteFinal)(demande));
  if (port && !deja) {
    await Promise.resolve(
      port.enregistrer({
        version: 1,
        dossier: base?.dossier ?? options.dossier ?? null,
        lots: [
          ...(base?.lots ?? []),
          { empreinte, verifieLe: new Date().toISOString(), resultat: r },
        ],
      }),
    ).catch(() => undefined);
  }
  return {
    verdicts: new Map(
      r.phrases.map((p) => [p.phrase, { confirmee: p.statut === "confirmee", note: p.note }]),
    ),
    coutUsd: r.coutUsd,
    recherches: r.recherches,
  };
}

/** Ne lève jamais : toute erreur devient une barrière « non vérifié » (fail-closed). */
async function decisionAffirmations(
  args: {
    readonly jobId: string;
    readonly contentType: string;
    readonly texte: string;
  },
  verifier: Verifier,
  options: OptionsDeuxPhases,
): Promise<DecisionAffirmations> {
  // Phrases dédoublonnées : un même énoncé revient une fois par motif détecté et serait payé N fois.
  // Extraction COMPLÈTE (sans plafond de 30) : toutes les affirmations sont vérifiées, par lots.
  const claims = extractClaimsComplet(args.texte);
  const affirmations = [...new Set(claims.map((c) => c.sentence))];
  if (affirmations.length === 0) {
    // Rien à vérifier : ce n'est pas un refus (L3).
    return {
      barriere: null,
      sources: [],
      affirmations: 0,
      coutUsd: 0,
      recherches: 0,
      affirmationsCouvertes: claims.length,
    };
  }
  const tailleLot = equipeEditorialeActive(options.env)
    ? MAX_PHRASES_LOT_DEUX_PHASES
    : MAX_AFFIRMATIONS;
  if (affirmations.length > tailleLot * MAX_LOTS_FACT_CHECK) {
    // Fail-closed : trop d'affirmations pour être toutes vérifiées dans le budget ; jamais d'échantillon.
    return {
      barriere: {
        code: "fact-check-claude",
        libelle: `Fact-check par Claude : ${affirmations.length} affirmations, au-delà de ce qui peut être vérifié (${tailleLot * MAX_LOTS_FACT_CHECK}) — article NON vérifié, relecture humaine`,
        detail: { non_verifiees: affirmations.length, trop_d_affirmations: true },
      },
      sources: [],
      affirmations: affirmations.length,
      coutUsd: 0,
      recherches: 0,
    };
  }
  const lots = enLots(affirmations, tailleLot);
  if (equipeEditorialeActive(options.env)) {
    return decisionDeuxPhases(args, lots, options, claims.length);
  }
  let resultat: ResultatFactCheck;
  try {
    const parties: ResultatFactCheck[] = [];
    for (const lot of lots) {
      parties.push(
        await verifier({ jobId: args.jobId, contentType: args.contentType, affirmations: lot }),
      );
    }
    resultat = {
      verdicts: parties.flatMap((r) => r.verdicts),
      sources: [...new Map(parties.flatMap((r) => r.sources).map((x) => [x.url, x])).values()],
      recherches: parties.reduce((n, r) => n + r.recherches, 0),
      coutUsd: parties.reduce((n, r) => n + r.coutUsd, 0),
    };
  } catch (err) {
    return {
      barriere: {
        code: "fact-check-claude",
        libelle: `Fact-check par Claude indisponible : article NON vérifié, relecture humaine requise (${err instanceof Error ? err.message : String(err)})`,
        detail: { erreur: true, affirmations: affirmations.length },
      },
      sources: [],
      affirmations: affirmations.length,
      coutUsd: 0,
      recherches: 0,
    };
  }
  const refutees = resultat.verdicts.filter((v) => v.statut === "refutee");
  const nonVerifiees = resultat.verdicts.filter((v) => v.statut === "non-verifiee");
  // Défense : moins de verdicts que d'affirmations = les manquantes sont NON vérifiées.
  const manquantes = Math.max(0, affirmations.length - resultat.verdicts.length);
  const base = {
    sources: resultat.sources,
    affirmations: affirmations.length,
    coutUsd: resultat.coutUsd,
    recherches: resultat.recherches,
    confirmees: resultat.verdicts.filter((v) => v.statut === "verifiee").map((v) => v.affirmation),
  };
  if (refutees.length === 0 && nonVerifiees.length === 0 && manquantes === 0) {
    // ACTU-FC : « passé » exige au moins un fait RECOUPÉ (une source). Des affirmations sans aucune
    // source ne sont pas vérifiées : relecture humaine (signal de fond), jamais « passé ».
    if (resultat.sources.length === 0)
      return { ...base, barriere: barriereAucunFaitRecoupe(affirmations.length) };
    return { ...base, barriere: null, affirmationsCouvertes: claims.length };
  }
  return {
    ...base,
    barriere: {
      code: "fact-check-claude",
      libelle: `Fact-check par Claude : ${refutees.length} affirmation(s) contredite(s), ${nonVerifiees.length + manquantes} non vérifiée(s) — article NON publié, relecture humaine`,
      detail: {
        contredites: refutees.length,
        non_verifiees: nonVerifiees.length + manquantes,
        constats: [...refutees, ...nonVerifiees].slice(0, 20).map((v) => ({
          statut: v.statut,
          affirmation: v.affirmation,
          note: v.note,
          sources: v.sources,
        })),
      },
    },
  };
}

/** Contrôle sans aucun fait recoupé (aucune source) : « non vérifié », jamais « passé ». */
function barriereAucunFaitRecoupe(affirmations: number): BarriereRelecture {
  return {
    code: "fact-check-claude",
    libelle: `Fact-check par Claude : ${affirmations} affirmation(s) à vérifier, aucun fait recoupé (aucune source) — article NON vérifié, relecture humaine`,
    detail: { non_verifiees: affirmations, aucun_fait_recoupe: true },
  };
}

const DOSSIER_VIDE: DossierPreuves = {
  preuves: [],
  refusees: 0,
  recherches: 0,
  coutUsd: 0,
  sources: [],
};

/** Phase B : ne lève jamais ; erreur = barrière « non vérifié » (fail-closed). */
async function decisionDeuxPhases(
  args: { readonly jobId: string; readonly contentType: string; readonly texte: string },
  lots: ReadonlyArray<ReadonlyArray<string>>,
  options: OptionsDeuxPhases,
  nbClaims: number,
): Promise<DecisionAffirmations> {
  const dossier = options.dossier ?? DOSSIER_VIDE;
  const verifierFinal = options.verifierFinal ?? verifierTexteFinal;
  const phrases = lots.flat();
  let r: ResultatVerificationFinale;
  const parties: ResultatVerificationFinale[] = [];
  let recherchesFaites = 0;
  try {
    const payes: LotVerifie[] = [];
    const anterieure = options.memoire?.lire() ?? null;
    for (const [rang, lot] of lots.entries()) {
      const demande = {
        jobId: args.jobId,
        contentType: args.contentType,
        phrases: lot,
        // Les recherches déjà faites par les lots précédents entament le plafond de l'article.
        dossier: { ...dossier, recherches: dossier.recherches + recherchesFaites },
      };
      const empreinte = options.memoire
        ? empreinteVerificationFinale(demande, { texte: args.texte, rang, total: lots.length })
        : "";
      const deja = options.memoire ? resultatDejaPaye(anterieure, empreinte, lot) : null;
      const p = deja?.resultat ?? (await verifierFinal(demande));
      recherchesFaites += p.recherches;
      parties.push(p);
      if (!options.memoire) continue;
      payes.push(deja ?? { empreinte, verifieLe: new Date().toISOString(), resultat: p });
      if (deja) {
        console.warn(
          JSON.stringify({ event: "verification_finale.reutilisee", jobId: args.jobId, lot: rang }),
        );
        continue;
      }
      // Dès que le lot est payé, avant toute autre étape. Une panne d'écriture ne change pas le verdict.
      try {
        await options.memoire.enregistrer({
          version: 1,
          dossier: options.dossier ?? null,
          // Un lot suivant déjà payé reste rangé : le premier peut être périmé avant lui.
          lots: [
            ...payes,
            ...(anterieure?.lots ?? []).filter((l) =>
              lots.slice(rang + 1).some((suivant) => memesPhrases(l, suivant)),
            ),
          ],
        });
      } catch (err) {
        console.warn(
          JSON.stringify({
            event: "verification_finale.non_enregistree",
            jobId: args.jobId,
            erreur: err instanceof Error ? err.name : "inconnue",
          }),
        );
      }
    }
    r = {
      phrases: parties.flatMap((p) => p.phrases),
      aRetirer: parties.flatMap((p) => p.aRetirer),
      recherches: recherchesFaites,
      lectures: parties.reduce((n, p) => n + p.lectures, 0),
      coutUsd: parties.reduce((n, p) => n + p.coutUsd, 0),
      sources: [...new Map(parties.flatMap((p) => p.sources).map((x) => [x.url, x])).values()],
    };
  } catch (err) {
    // Lots déjà payés avant l'échec : leurs constats sont montrés au relecteur. L'article reste NON
    // vérifié (ni preuve, ni retrait automatique de phrase). Leur coût n'est ajouté que réglage
    // allumé : éteint, le coût du job (et le plafond de la boucle qualité) reste celui d'avant.
    const faites = parties.flatMap((p) => p.phrases);
    const aRetirer = faites.filter((p) => p.statut === "a_retirer");
    const coutEchec = (err as { coutUsd?: unknown } | null)?.coutUsd;
    return {
      barriere: {
        code: "fact-check-claude",
        libelle: `Vérification finale par Claude indisponible : article NON vérifié, relecture humaine requise (${err instanceof Error ? err.message : String(err)})${faites.length > 0 ? ` ; ${faites.length} phrase(s) sur ${phrases.length} déjà vérifiée(s), dont ${aRetirer.length} non confirmée(s)` : ""}`,
        detail: {
          erreur: true,
          affirmations: phrases.length,
          ...(faites.length > 0
            ? {
                deja_verifiees: faites.length,
                a_retirer: aRetirer.length,
                constats: aRetirer.slice(0, 20).map((p) => ({ phrase: p.phrase, note: p.note })),
              }
            : {}),
        },
      },
      sources: [
        ...new Map(
          [...dossier.sources, ...parties.flatMap((p) => p.sources)].map((x) => [x.url, x]),
        ).values(),
      ],
      affirmations: phrases.length,
      coutUsd:
        dossier.coutUsd +
        (plafondVerificationActif()
          ? parties.reduce((n, p) => n + p.coutUsd, 0) +
            (typeof coutEchec === "number" && Number.isFinite(coutEchec) ? coutEchec : 0)
          : 0),
      recherches: dossier.recherches + recherchesFaites,
    };
  }
  const base = {
    sources: r.sources,
    affirmations: phrases.length,
    coutUsd: r.coutUsd + dossier.coutUsd,
    recherches: r.recherches + dossier.recherches,
    confirmees: r.phrases.filter((p) => p.statut === "confirmee").map((p) => p.phrase),
  };
  if (r.aRetirer.length === 0) {
    if (r.sources.length === 0) {
      return { ...base, barriere: barriereAucunFaitRecoupe(phrases.length), phrasesARetirer: [] };
    }
    return { ...base, barriere: null, phrasesARetirer: [], affirmationsCouvertes: nbClaims };
  }
  return {
    ...base,
    phrasesARetirer: r.aRetirer,
    barriere: {
      code: "fact-check-claude",
      libelle: `Vérification finale par Claude : ${r.aRetirer.length} phrase(s) non confirmée(s), à retirer — article NON publié, relecture humaine`,
      detail: {
        a_retirer: r.aRetirer.length,
        constats: r.phrases
          .filter((p) => p.statut === "a_retirer")
          .slice(0, 20)
          .map((p) => ({ phrase: p.phrase, note: p.note })),
      },
    },
  };
}
