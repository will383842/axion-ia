/**
 * Générateur de texte RÉEL des propositions (lot 2 SEO-GSC, P14 branché).
 *
 * Fabrique la dépendance `produireTexte` attendue par `proposerModifications` : une réécriture de
 * la méta-description (ou du titre) d'un article, par Claude, SANS jamais écrire sur le site (la
 * proposition reste `proposee` jusqu'à validation, ou jusqu'à P16).
 *
 * Argent (échec fermé) : un job porteur de P0 (`origine: "pilotage"`) et `assertPlafondsClaude`
 * RÉSERVENT le coût maximal AVANT chaque appel ; le coût réel solde la réservation. Le premier
 * refus de la porte arrête la passe (les appels suivants rendent `null` sans rien réserver).
 *
 * Clés : l'appel passe par `appelerMessagesApi`, donc par `anthropic-keys.ts` : ANTHROPIC_API_KEY,
 * puis _2, puis _3 quand une clé est vide ou répond 400 « credit balance » (ou 402, 401, 403).
 *
 * Jamais en silence : chaque échec écrit une ligne de journal (motif fixe, jamais une clé ni un
 * texte d'article) ; les 3 clés vides ou toutes épuisées déclenchent une alerte (anti-doublon 6 h).
 * La fonction ne lève jamais : `null` = « aucune production », le proposeur n'écrit alors rien.
 */
import { appelerMessagesApi, type AppelMessages } from "../../content-gen/clients/claude-search";
import {
  alerterBlogClaude,
  type TypeAlerteBlogClaude,
} from "../../content-gen/providers/anthropic-credit-alert";
import { listerCles, type EnvCles } from "../../content-gen/providers/anthropic-keys";
import { computeCost } from "../../content-gen/providers/anthropic";
import { assertPlafondsClaude, MODELES } from "../../content-gen/providers/blog-claude";
import {
  BlogClaudeRefusError,
  solderReservation,
} from "../../content-gen/providers/blog-claude-ledger";
import type { JobPorteur } from "../../content-gen/providers/job-porteur";
import type { GenerationRequest } from "../../content-gen/providers/IProvider";
import { LONGUEUR_MAX, type DependancesProposer, type OpportuniteEntree } from "./proposer";

export const MAX_TOKENS_PROPOSITION = 300;
/** Plafond de coût d'UNE passe de propositions sur le job porteur, en dollars. */
export const PLAFOND_PASSE_PROPOSITIONS_USD = 1;

export interface DepsProduction {
  readonly porteur: JobPorteur;
  readonly appeler?: AppelMessages;
  readonly reserver?: typeof assertPlafondsClaude;
  readonly solder?: typeof solderReservation;
  readonly env?: EnvCles;
  /** Journal sans secret. Défaut : console.warn. */
  readonly journal?: (message: string) => void;
  readonly alerter?: (type: TypeAlerteBlogClaude, detail?: string) => Promise<unknown>;
  readonly maintenant?: () => Date;
}

const NOM_CHAMP: Record<string, string> = {
  metaDescription: "méta-description",
  metaTitle: "titre (balise title)",
};

function systeme(champ: string): string {
  const max = LONGUEUR_MAX[champ as keyof typeof LONGUEUR_MAX] ?? 160;
  return (
    `Tu réécris la ${NOM_CHAMP[champ] ?? champ} d'un article d'un site français de formation à l'IA ` +
    `pour les dirigeants de TPE et PME. Objectif : donner envie de cliquer en résultat de recherche, sans promesse exagérée. ` +
    `Contraintes : français, ${max} caractères au maximum, ton sobre et factuel, le sujet de l'article inchangé. ` +
    `N'introduis aucun chiffre, prix, pourcentage ni date absent du texte actuel (aucun chiffre nouveau). ` +
    `Ne cite aucune ville, aucun organisme, aucun financement. ` +
    `Réponds par le seul nouveau texte, sans guillemets, sans préfixe, sans commentaire.`
  );
}

/** Retire guillemets, préfixe « Description : » et espaces superflus de la réponse. */
function nettoyer(brut: string): string {
  let t = brut
    .trim()
    .replace(/^(?:nouvelle\s+)?(?:m[ée]ta-?description|description|titre)\s*:\s*/i, "");
  t = t.replace(/^["«“'\s]+|["»”'\s]+$/g, "");
  return t.replace(/\s+/g, " ").trim();
}

const estCleReelle = (c: string): boolean => !c.includes("stub.invalid");

export function creerProduireTexte(d: DepsProduction): DependancesProposer["produireTexte"] {
  const appeler = d.appeler ?? appelerMessagesApi;
  const reserver = d.reserver ?? assertPlafondsClaude;
  const solder = d.solder ?? solderReservation;
  const journal = d.journal ?? ((m: string) => console.warn(m));
  const alerter = d.alerter ?? alerterBlogClaude;
  const model = MODELES.court;
  /** Premier refus de la porte : la passe s'arrête, rien d'autre n'est réservé. */
  let arretPorte = false;

  const alerte = (type: TypeAlerteBlogClaude, detail: string): void => {
    try {
      void Promise.resolve(alerter(type, detail)).catch(() => undefined);
    } catch {
      // Une alerte en panne ne casse jamais la passe.
    }
  };

  return async (o: OpportuniteEntree, actuel: string) => {
    if (arretPorte) return null;
    const champ = o.champ ?? "metaDescription";
    const env = d.env ?? (process.env as EnvCles);
    if (listerCles(env, "content_gen").filter((c) => estCleReelle(c.cle)).length === 0) {
      journal("[seo-pilotage] propositions : aucune clé Anthropic utilisable (les 3 sont vides)");
      alerte("cles_absentes", "Les trois clés Anthropic sont vides sur le worker.");
      return null;
    }

    const userPrompt =
      `${NOM_CHAMP[champ] ?? champ} actuelle :\n${actuel}\n\n` +
      `Constat à corriger : ${o.raison}\n\nRéécris-la.`;
    const req: GenerationRequest = {
      jobId: d.porteur.jobId,
      contentType: d.porteur.contentType,
      role: "text",
      systemPrompt: systeme(champ),
      userPrompt,
      maxTokens: MAX_TOKENS_PROPOSITION,
    } as GenerationRequest;

    // 1. Réservation AVANT l'appel : un refus lève, rien n'est envoyé.
    let accord;
    try {
      accord = await reserver(req, "court", (d.maintenant ?? (() => new Date()))(), 0);
    } catch (err) {
      arretPorte = true;
      const code = err instanceof BlogClaudeRefusError ? err.code : "inconnu";
      journal(`[seo-pilotage] propositions : porte de coût refusée (${code}), passe arrêtée`);
      return null;
    }

    // 2. Appel (rotation des clés dans `appelerMessagesApi`). Sur erreur la réservation maximale
    // reste : on compte trop, jamais trop peu.
    let rep;
    try {
      rep = await appeler({
        model,
        max_tokens: MAX_TOKENS_PROPOSITION,
        system: req.systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      });
    } catch (err) {
      const e = err as { code?: unknown; toutesEpuisees?: unknown };
      if (e?.code === "cle_absente") {
        await solder(accord.reservation.id, 0, { input: 0, output: 0 }).catch(() => undefined);
        journal("[seo-pilotage] propositions : clé Anthropic absente à l'appel");
        alerte("cles_absentes", "Aucune clé Anthropic utilisable à l'appel.");
      } else if (e?.toutesEpuisees === true) {
        journal(
          "[seo-pilotage] propositions : toutes les clés Anthropic sont épuisées ou refusées",
        );
        alerte(
          "credit_refuse",
          "Toutes les clés Anthropic sont épuisées ou refusées (pilotage SEO).",
        );
      } else {
        journal(
          `[seo-pilotage] propositions : appel Claude en échec (${(err as Error)?.name ?? "erreur"})`,
        );
      }
      return null;
    }

    // 3. Solde au coût réel ; usage absent = réservation maximale conservée, rien d'écrit.
    const u = rep.usage;
    if (!u || typeof u.input_tokens !== "number" || typeof u.output_tokens !== "number") {
      journal("[seo-pilotage] propositions : usage absent de la réponse, coût non établi");
      return null;
    }
    const lecture = u.cache_read_input_tokens ?? 0;
    const ecriture = u.cache_creation_input_tokens ?? 0;
    const coutUsd = computeCost(model, u.input_tokens, u.output_tokens, lecture, ecriture);
    try {
      await solder(accord.reservation.id, coutUsd, {
        input: u.input_tokens + lecture + ecriture,
        output: u.output_tokens,
      });
    } catch {
      journal("[seo-pilotage] propositions : solde de la réservation en échec");
    }

    const texte = nettoyer(
      rep.content
        .filter((b) => b.type === "text" && typeof b.text === "string")
        .map((b) => b.text as string)
        .join(" "),
    );
    if (texte.length === 0) {
      journal("[seo-pilotage] propositions : réponse vide");
      return null;
    }
    return { texte, coutUsd };
  };
}
