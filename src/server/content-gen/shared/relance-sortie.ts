/**
 * Relance partagée d'une sortie de modèle défaillante (lot CG-L23, 2026-12-16).
 *
 * Avant ce module, la relance « meta description / directAnswer absents ou hors
 * norme » n'existait que dans la boucle qualité du générateur RSS, et une sortie
 * coupée par la limite de jetons (OpenAI `finish_reason="length"`, Anthropic
 * `stop_reason="max_tokens"`) n'était qu'un avertissement dans les journaux : le
 * texte incomplet partait tel quel vers la publication automatique.
 *
 * `generateAvecRelance` enrobe n'importe quel appel au routeur (même signature
 * `generate(requête) → réponse`) et :
 *   1. relance une sortie COUPÉE avec un plafond de jetons relevé (+50 %, borné
 *      par PLAFOND_JETONS_RELANCE) ;
 *   2. si `controleMeta`, relance une sortie JSON dont la `metaDescription` ou le
 *      `directAnswer` est absent ou hors norme, en rappelant la règle au modèle ;
 *   3. borne le nombre de relances (RELANCES_MAX) ET le coût cumulé
 *      (PLAFOND_COUT_RELANCE_USD) : un appel facturé et rejeté compte toujours ;
 *   4. rend UNE réponse dont coût et jetons sont CUMULÉS sur toutes les tentatives
 *      (les générateurs additionnent déjà `costUsd` : rien à changer chez eux) ;
 *   5. lève `tronque: true` si la dernière sortie reste coupée — le worker envoie
 *      alors la fiche en relecture humaine (barrière `sortie-tronquee`), jamais
 *      en publication automatique.
 *
 * Pur : le routeur est injecté (testable sans fournisseur).
 */

import { coutErreurTronquee } from "../providers/IProvider";
import type { GenerationRequest, GenerationResponse } from "../providers/IProvider";
import { META_LENGTH, countWords } from "./meta-length";
import { parseLlmJson } from "./parse-llm-json";
import { interrupteurBlogClaude } from "../providers/blog-claude";
import { typeClaudeAutorise } from "../providers/types-claude";

/** Relances maximum APRÈS l'appel initial (donc 3 appels au plus). */
export const RELANCES_MAX = 2;
/**
 * Plafond de jetons de sortie qu'une relance ne dépasse jamais sur le chemin OpenAI
 * (gpt-4o refuse plus de 16 384 jetons en sortie).
 */
export const PLAFOND_JETONS_RELANCE = 16_000;
/** Plafond des relances qui partent vraiment chez Claude (voir `plafondRelancePour`). */
export const PLAFOND_JETONS_RELANCE_CLAUDE = 24_000;
/** Plafond de coût cumulé (appelant + relances) au-delà duquel on ne relance plus. */
export const PLAFOND_COUT_RELANCE_USD = 0.5;
/** Plafond de départ quand la requête n'en porte pas (défaut des fournisseurs : 4096). */
const JETONS_DEFAUT = 4096;

/** Seuils de relance : plus tolérants que la cible 140-160 (on ne relance pas pour 3 car.). */
const META_DESCRIPTION_RELANCE = { min: 120, max: 180 } as const;
const DIRECT_ANSWER_RELANCE_MOTS = { min: 30, max: 120 } as const;

export interface OptionsRelance {
  /** Contrôler `metaDescription` / `directAnswer` de la sortie JSON. */
  readonly controleMeta?: boolean;
  /**
   * C44 : `false` coupe les relances de FORME (métadonnées hors norme) ; seule la relance d'une sortie
   * tronquée reste. Défaut `true` : les autres générateurs ne changent pas. Passé par la chaîne seulement.
   */
  readonly relancesForme?: boolean;
  /** Relances maximum (défaut RELANCES_MAX, jamais au-delà). */
  readonly relancesMax?: number;
  /** Plafond de coût cumulé en USD (défaut PLAFOND_COUT_RELANCE_USD). */
  readonly plafondCoutUsd?: number;
  /** Coût déjà engagé par l'appelant pour ce job, compté dans le plafond. */
  readonly coutDejaEngageUsd?: number;
}

export interface ReponseAvecRelance extends GenerationResponse {
  /** Nombre de relances effectuées (0 = premier appel conforme). */
  readonly relances: number;
}

/**
 * Plafond de relance selon le chemin réellement pris : même test que `provider-router`
 * (`blogClaudeRole` défini, interrupteur allumé, type autorisé). Sinon la requête part chez
 * OpenAI : jamais plus de PLAFOND_JETONS_RELANCE.
 */
export function plafondRelancePour(requete: {
  readonly blogClaudeRole?: GenerationRequest["blogClaudeRole"];
  readonly contentType: GenerationRequest["contentType"] | string;
}): number {
  return requete.blogClaudeRole !== undefined &&
    interrupteurBlogClaude() &&
    typeClaudeAutorise(requete.contentType as GenerationRequest["contentType"])
    ? PLAFOND_JETONS_RELANCE_CLAUDE
    : PLAFOND_JETONS_RELANCE;
}

/** Plafond de relance d'un appel d'écriture de blog (rôle « ecriture » : plans et expansions). */
export function plafondRelanceEcriture(contentType: string): number {
  return plafondRelancePour({ contentType, blogClaudeRole: "ecriture" });
}

/** +50 % de jetons, borné par `plafond` (défaut : plafond OpenAI). */
export function rehausserPlafondJetons(
  actuel: number | undefined,
  plafond: number = PLAFOND_JETONS_RELANCE,
): number {
  const base = actuel ?? JETONS_DEFAUT;
  return Math.min(Math.ceil(base * 1.5), Math.max(base, plafond));
}

/**
 * Plafond de jetons du second essai d'un plan : +50 % si le premier JSON a été coupé par la
 * limite de jetons (le rejouer à l'identique le couperait au même endroit), sinon inchangé.
 */
export function jetonsDuSecondEssai(
  actuel: number,
  precedentTronque: boolean,
  plafond: number = PLAFOND_JETONS_RELANCE,
): number {
  return precedentTronque ? rehausserPlafondJetons(actuel, plafond) : actuel;
}

/**
 * Problèmes de `metaDescription` / `directAnswer` d'une sortie JSON, en phrases
 * à renvoyer au modèle. Sortie illisible ou non objet : aucun verdict (c'est au
 * générateur de traiter un JSON invalide).
 */
export function diagnostiquerMetaSortie(sortie: string): string[] {
  let objet: unknown;
  try {
    objet = parseLlmJson(sortie);
  } catch {
    return [];
  }
  if (objet === null || typeof objet !== "object" || Array.isArray(objet)) return [];
  const o = objet as Record<string, unknown>;
  const problemes: string[] = [];

  const meta = typeof o.metaDescription === "string" ? o.metaDescription.trim() : "";
  if (meta.length === 0) {
    problemes.push(
      `"metaDescription" absente : fournis-la, entre ${META_LENGTH.metaDescription.min} et ${META_LENGTH.metaDescription.max} caractères.`,
    );
  } else if (
    meta.length < META_DESCRIPTION_RELANCE.min ||
    meta.length > META_DESCRIPTION_RELANCE.max
  ) {
    problemes.push(
      `"metaDescription" fait ${meta.length} caractères : elle doit en faire ${META_LENGTH.metaDescription.min} à ${META_LENGTH.metaDescription.max}.`,
    );
  }

  const reponse = typeof o.directAnswer === "string" ? o.directAnswer : "";
  const nbMots = countWords(reponse);
  if (nbMots === 0) {
    problemes.push(
      `"directAnswer" absent : fournis-le, de ${META_LENGTH.directAnswerWords.min} à ${META_LENGTH.directAnswerWords.max} mots.`,
    );
  } else if (nbMots < DIRECT_ANSWER_RELANCE_MOTS.min || nbMots > DIRECT_ANSWER_RELANCE_MOTS.max) {
    problemes.push(
      `"directAnswer" fait ${nbMots} mots : il doit en faire ${META_LENGTH.directAnswerWords.min} à ${META_LENGTH.directAnswerWords.max}.`,
    );
  }
  return problemes;
}

function sortieLisible(sortie: string): boolean {
  try {
    parseLlmJson(sortie);
    return true;
  } catch {
    return false;
  }
}

type Generer = (requete: GenerationRequest) => Promise<GenerationResponse>;

/**
 * Appelle `generer` puis relance (borné) si la sortie est coupée ou, avec
 * `controleMeta`, si ses métadonnées sont absentes / hors norme.
 */
export async function generateAvecRelance(
  generer: Generer,
  requete: GenerationRequest,
  options: OptionsRelance = {},
): Promise<ReponseAvecRelance> {
  const relancesMax = Math.min(Math.max(options.relancesMax ?? RELANCES_MAX, 0), RELANCES_MAX);
  const plafondCout = options.plafondCoutUsd ?? PLAFOND_COUT_RELANCE_USD;

  let courante = requete;
  let cout = 0;
  let tokensInput = 0;
  let tokensOutput = 0;
  let relances = 0;
  let retenue: GenerationResponse | null = null;
  let problemesRetenue = Number.POSITIVE_INFINITY;

  for (;;) {
    let reponse: GenerationResponse;
    try {
      reponse = await generer(courante);
    } catch (err) {
      // Une relance qui échoue (plafond, 429/529, JSON tronqué) ne perd pas la
      // sortie déjà retenue : on compte le coût facturé de l'erreur et on rend
      // la meilleure sortie. Seul le tout premier appel laisse remonter l'erreur.
      if (retenue === null) throw err;
      cout += coutErreurTronquee(err);
      break;
    }
    cout += reponse.costUsd;
    tokensInput += reponse.tokensInput;
    tokensOutput += reponse.tokensOutput;

    const tronque = reponse.tronque === true;
    const problemes =
      options.controleMeta && options.relancesForme !== false && !tronque
        ? diagnostiquerMetaSortie(reponse.output)
        : [];
    // Non-régression : une relance qui rend pire (coupée, ou plus de défauts) ne
    // remplace pas la meilleure sortie déjà vue.
    // Une sortie JSON illisible (sans relance : le générateur la gère) vaut moins
    // qu'une sortie lisible, même défectueuse.
    const illisible = options.controleMeta === true && !tronque && !sortieLisible(reponse.output);
    const gravite = tronque ? 1000 : illisible ? 500 : problemes.length;
    if (retenue === null || gravite < problemesRetenue) {
      retenue = reponse;
      problemesRetenue = gravite;
    }

    if (!tronque && problemes.length === 0) break;
    if (relances >= relancesMax) break;
    if ((options.coutDejaEngageUsd ?? 0) + cout >= plafondCout) break;

    relances++;
    if (tronque) {
      courante = {
        ...courante,
        maxTokens: rehausserPlafondJetons(courante.maxTokens, plafondRelancePour(courante)),
      };
    } else {
      courante = {
        ...courante,
        userPrompt:
          `${requete.userPrompt}\n\n## Correction obligatoire (relance)\n` +
          `${problemes.join("\n")}\nRetourne le JSON complet corrigé.`,
      };
    }
  }

  const { tronque: _t, ...sansDrapeau } = retenue;
  void _t;
  return {
    ...sansDrapeau,
    ...(retenue.tronque === true ? { tronque: true } : {}),
    costUsd: cout,
    tokensInput,
    tokensOutput,
    relances,
  };
}
