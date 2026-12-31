/**
 * Content Generator — OpenAI provider (text + rerank).
 *
 * Sprint 1 Day 2 AGT-B step 09:00 — implémentation complète :
 * - streaming `stream: true` + `onStreamChunk` hook (anti-waterfall § 9.11.2)
 * - retry × 3 backoff exp 10s/30s/60s via withRetry
 * - timeout 30s default (60s pour long-form)
 * - tracking cost atomic via trackCost (CostLedger + ProviderConfig increment)
 * - cost cap check pré-call via assertCostCapAvailable
 * - détection content_filter → ProviderError non-retryable
 *
 * Pricing 2026-05 (à mettre à jour si OpenAI change) :
 * - gpt-4o      : $2.50 / 1M input · $10.00 / 1M output
 * - gpt-4o-mini : $0.15 / 1M input · $0.60 / 1M output
 *
 * Cf. _AUDIT/PROMPT-CONTENT-GENERATOR-MASTER-2026.md § 7.1 + § 0.4.
 */

import OpenAI from "openai";
import {
  ProviderError,
  type GenerationRequest,
  type GenerationResponse,
  type IProvider,
} from "./IProvider";
import { withRetry } from "../lib/retry";
import { estAnnulationJob } from "../chaine/est-annulation-job";
import { fetchSaufArret, type SuiviEnvois } from "@/server/queue/lib/signal-job";
import {
  assertCostCapAvailable,
  erreurSiCoupeParPlafond,
  releaseCostReservation,
  reserveCostCap,
  trackCost,
} from "../lib/cost-tracker";
import { ESTIMATION_APPEL_JOB_USD, avecReservationJob } from "./plafond-job";
import { readProviderConfig } from "../lib/config-reader";
import { isOpenAiQuotaError } from "@/server/notifications/openai-quota-error";

const DEFAULT_TIMEOUT_MS = 30_000;

/**
 * Pricing table USD per token (input/output). Stable enough pour V1.
 * V2 : déplacer en DB `ProviderConfig.extraConfig.pricing` éditable admin.
 */
const PRICING: Record<string, { input: number; output: number }> = {
  "gpt-4o": { input: 2.5 / 1_000_000, output: 10.0 / 1_000_000 },
  "gpt-4o-mini": { input: 0.15 / 1_000_000, output: 0.6 / 1_000_000 },
  // 2026-12-16 (audit CG-complétude, constat 10) : gpt-4.1 ≠ gpt-4o. Prix alignés sur
  // `seo/panel-geo/moteurs/openai.ts` pour le mini ; l'ancien prix (4o-mini) sous-comptait ×2,7.
  "gpt-4.1": { input: 2.0 / 1_000_000, output: 8.0 / 1_000_000 },
  "gpt-4.1-mini": { input: 0.4 / 1_000_000, output: 1.6 / 1_000_000 },
};

/** Prix connu pour ce modèle ? Sinon l'appel est refusé AVANT toute dépense (comme anthropic.ts). */
function hasKnownPrice(model: string): boolean {
  return Object.prototype.hasOwnProperty.call(PRICING, model);
}

function computeCost(model: string, tokensInput: number, tokensOutput: number): number {
  const rates = PRICING[model];
  if (!rates) return 0; // inatteignable : `generate` refuse un modèle sans prix avant l'appel.
  return tokensInput * rates.input + tokensOutput * rates.output;
}

/** Au-delà, une génération est « longue » : BullMQ relance déjà le job, pas de relance interne. */
const LONG_GENERATION_MIN_TOKENS = 2000;

/**
 * Map erreurs SDK OpenAI vers ProviderError typés.
 *
 * Exporté uniquement pour les tests : la distinction 429 rate-limit / 429 quota
 * décide du flag `retryable`, donc du fait qu'un job reboucle indéfiniment ou
 * échoue net. Cf. `__tests__/provider-error-mapping.spec.ts`.
 */
export function mapOpenAiError(err: unknown): ProviderError {
  if (err instanceof OpenAI.APIError) {
    const status = err.status;
    if (status === 401 || status === 403) {
      return new ProviderError(
        `OpenAI auth failed: ${err.message}`,
        "auth_failed",
        "openai",
        false,
      );
    }
    // ⚠️ AUDIT 2026-07-21 — OpenAI renvoie 429 pour DEUX situations opposées :
    //   - `rate_limit_exceeded`  → transitoire, le retry a du sens
    //   - `insufficient_quota`   → crédit du compte épuisé, le retry ne peut
    //                              JAMAIS réussir tant qu'un humain n'a pas payé
    // L'ancien code mappait les deux vers `rate_limited` + `retryable: true` ET
    // écrasait `err.message` par une constante. Conséquences observées en prod :
    //   - 919 jobs échoués en 2 semaines, tous étiquetés « OpenAI rate limited »
    //     alors que le compte était en `insufficient_quota` depuis des jours ;
    //   - retries infinis sur une opération structurellement impossible, chaque
    //     tentative consommant un slot de couverture (slots monotones = perdus) ;
    //   - cause réelle invisible en base, en console admin et dans les alertes.
    if (status === 429) {
      // ⚠️ 2026-09-01 — LE MOT EXACT ÉTAIT DANS LE MAUVAIS CHAMP.
      //
      // Le correctif du 21/07 ci-dessus n'a rattrapé qu'UNE forme de solde nul.
      // Le 28/08, le compte est retombé à zéro et OpenAI a répondu ceci :
      //
      //   { "type": "insufficient_quota",
      //     "code": "credit_balance_exhausted",
      //     "message": "You have no credits remaining. Add credits to continue…" }
      //
      // `insufficient_quota` était bien là — dans `type`, pas dans `code`. Et le
      // message ne contient aucune des trois formes cherchées. Le 429 est donc
      // reparti en `rate_limited` RETRYABLE, le garde-fou `quota-guard` (qui ne
      // compte que les codes permanents) n'a jamais été appelé, le kill switch
      // est resté levé, et la chaîne a produit 54 échecs sur 4 jours SANS que
      // rien ne le signale. Dernier article publié : 28/08 06:32.
      //
      // 🔑 Une seule forme écrite ne couvre pas la famille. On interroge donc
      // les trois porteurs de l'information, du plus structuré au moins sûr :
      // `type` (champ canonique OpenAI), puis `code`, puis le message en dernier
      // recours. Les motifs de message restent DÉLIBÉRÉMENT étroits : élargir
      // ferait basculer de vrais rate-limits transitoires en non-retryable, et
      // tuerait des jobs qui auraient abouti.
      const isQuota = isOpenAiQuotaError(err);
      if (isQuota) {
        return new ProviderError(
          `OpenAI quota épuisé (compte à recharger) : ${err.message}`,
          "quota_exhausted",
          "openai",
          false,
        );
      }
      return new ProviderError(
        `OpenAI rate limited: ${err.message}`,
        "rate_limited",
        "openai",
        true,
      );
    }
    if (status && status >= 500) {
      return new ProviderError(`OpenAI server error ${status}`, "down", "openai", true);
    }
    // 400 + content_filter
    if (err.code === "content_filter" || /content[_-]filter/i.test(err.message)) {
      return new ProviderError(`OpenAI content filter`, "content_filter", "openai", false);
    }
    // 🔴 Cette branche est celle où `status` peut manquer : toutes les autres
    // sont gardées par un test sur sa valeur. Interpolé tel quel, il produisait
    // « OpenAI API error undefined: Connection error. » — le message que la
    // console affiche encore sur les jobs échoués, et qui ne dit rien à qui le
    // lit. Sans statut, on n'en invente pas : on n'écrit que ce qu'on sait.
    return new ProviderError(
      status === undefined
        ? `Erreur OpenAI (sans code HTTP) : ${err.message}`
        : `Erreur OpenAI ${status} : ${err.message}`,
      "unknown",
      "openai",
      false,
    );
  }
  if (err instanceof OpenAI.APIConnectionTimeoutError) {
    return new ProviderError(`OpenAI timeout`, "timeout", "openai", true);
  }
  if (err instanceof OpenAI.APIConnectionError) {
    return new ProviderError(`OpenAI connection error`, "down", "openai", true);
  }
  return new ProviderError(
    `OpenAI unknown error: ${err instanceof Error ? err.message : String(err)}`,
    "unknown",
    "openai",
    false,
  );
}

function getClient(suivi: SuiviEnvois = { parti: false }): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new ProviderError("OPENAI_API_KEY not set", "auth_failed", "openai", false);
  }
  // CORRECTIF 2026-06-19 — Forcer le fetch NATIF de Node. Le client HTTP par
  // défaut du SDK openai (node-fetch bundlé) coupe les réponses longues
  // (« Invalid response body … Premature close » à ~9s) sur les gros prompts de
  // génération (8000 maxTokens, 30-60s), faisant échouer TOUS les jobs content-gen.
  // Le fetch natif (globalThis.fetch / undici) tient les requêtes longues. Vérifié
  // en prod : SDK défaut → Premature close ; SDK + fetch natif → OK (13s).
  // `fetchSaufArret` appelle ce fetch natif, et refuse tout envoi après le délai maximal.
  return new OpenAI({ apiKey, timeout: DEFAULT_TIMEOUT_MS, fetch: fetchSaufArret(suivi) });
}

const openaiBase: IProvider = {
  key: "openai",
  supportedRoles: ["text", "image", "rerank"],

  async generate(req: GenerationRequest): Promise<GenerationResponse> {
    if (req.role !== "text" && req.role !== "rerank") {
      throw new ProviderError(
        `OpenAI provider V1 supports text/rerank only (got '${req.role}')`,
        "unknown",
        "openai",
        false,
      );
    }

    // 1. Config + cost cap check
    const config = await readProviderConfig("openai");
    if (!config.enabled) {
      const plafond = await erreurSiCoupeParPlafond("openai");
      if (plafond) throw plafond;
      throw new ProviderError("OpenAI provider disabled in DB", "auth_failed", "openai", false);
    }
    const model = req.model ?? config.model;

    // Modèle sans prix connu : refus net AVANT le plafond et avant tout appel payant
    // (dépenser sans pouvoir comptabiliser ouvrait le plafond en silence).
    if (!hasKnownPrice(model)) {
      throw new ProviderError(
        `OpenAI : prix inconnu pour le modèle ${model} — appel refusé avant dépense`,
        "invalid_response",
        "openai",
        false,
      );
    }

    // Le client AVANT toute réservation : une clé absente lève ici, sans avoir immobilisé
    // de budget (la réservation n'était alors jamais rendue).
    const suivi: SuiviEnvois = { parti: false };
    const client = getClient(suivi);

    // Estimation cost : ~10 cents par job text typique (V1 — affinée Day 5).
    await assertCostCapAvailable("openai", 0.1);
    // Réservation ATOMIQUE de cette estimation (constat 6) : soldée au coût réel du
    // 1er essai suivi, rendue si aucun flux n'a été ouvert.
    let reserveRestante = await reserveCostCap("openai", 0.1);

    const startedAt = Date.now();
    let tokensInput = 0;
    let tokensOutput = 0;
    let fullText = "";
    let coutTotalUsd = 0;
    let contentFilterTriggered = false;
    let truncatedByLength = false;

    // JSON mode (2026-07-01) : quand un générateur demande explicitement une sortie
    // JSON (plans/outlines) ET que le modèle le supporte, on force
    // `response_format: {type:"json_object"}` → GPT ne peut plus renvoyer de prose
    // hors JSON (cause des « plan invalide » / « outline parse failed »). Les prompts
    // de plan contiennent déjà « JSON » (contrainte OpenAI). Familles gpt-4o/4.1/4-turbo.
    const supportsJsonMode =
      /^gpt-4o/.test(model) || /^gpt-4\.1/.test(model) || /^gpt-4-turbo/.test(model);
    const useJsonFormat = req.responseFormatJson === true && supportsJsonMode;

    // Passe à true dès que le flux est ouvert : à partir de là, l'essai est facturé.
    let fluxOuvert = false;

    const executeCall = async () => {
      fluxOuvert = false;
      // Constat 1 : chaque essai repart de zéro. Sans cela, le texte partiel d'un essai
      // coupé en plein flux précédait le texte complet du suivant.
      tokensInput = 0;
      tokensOutput = 0;
      fullText = "";
      contentFilterTriggered = false;
      truncatedByLength = false;

      const stream = await client.chat.completions
        .create({
          model,
          messages: [
            { role: "system", content: req.systemPrompt },
            { role: "user", content: req.userPrompt },
          ],
          stream: true,
          stream_options: { include_usage: true },
          ...(req.maxTokens !== undefined ? { max_tokens: req.maxTokens } : {}),
          ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
          ...(useJsonFormat ? { response_format: { type: "json_object" as const } } : {}),
        })
        .catch((err: unknown) => {
          throw suivi.refus ?? err;
        });

      fluxOuvert = true;
      // Le flux est ouvert : l'essai est facturable, qu'il aboutisse ou non (coupure
      // réseau, filtre de contenu, sortie vide). On le compte dans tous les cas.
      try {
        for await (const chunk of stream) {
          // content_filter signal côté OpenAI (rare en streaming, plus souvent en delta finish_reason)
          const finishReason = chunk.choices[0]?.finish_reason;
          if (finishReason === "content_filter") {
            contentFilterTriggered = true;
          }
          // Troncature LLM (audit 2026-06-25) : finish_reason="length" = sortie coupée
          // (maxTokens atteint). On NE throw PAS (les gates word-count en aval gèrent),
          // mais on rend la troncature OBSERVABLE au lieu de la persister en silence.
          if (finishReason === "length") {
            truncatedByLength = true;
          }
          const delta = chunk.choices[0]?.delta?.content;
          if (delta) {
            fullText += delta;
            if (req.onStreamChunk) req.onStreamChunk(delta);
          }
          if (chunk.usage) {
            tokensInput = chunk.usage.prompt_tokens;
            tokensOutput = chunk.usage.completion_tokens;
          }
        }
      } finally {
        // Usage réel si OpenAI l'a rendu ; sinon repli sur le prompt estimé (~4 car./jeton)
        // + max_tokens, par prudence (jamais 0 pour un essai facturé).
        const usageConnu = tokensInput > 0 || tokensOutput > 0;
        const entrees = usageConnu
          ? tokensInput
          : Math.ceil((req.systemPrompt.length + req.userPrompt.length) / 4);
        const sorties = usageConnu ? tokensOutput : (req.maxTokens ?? 4096);
        const coutEssai = computeCost(model, entrees, sorties);
        coutTotalUsd += coutEssai;
        const reserve = reserveRestante;
        reserveRestante = 0;
        await trackCost({
          ...(req.jobId ? { jobId: req.jobId } : {}),
          provider: "openai",
          model,
          tokensInput: entrees,
          tokensOutput: sorties,
          costUsd: coutEssai,
          ...(reserve > 0 ? { reservedUsd: reserve } : {}),
        });
      }
    };

    // Les longues générations ne sont pas rejouées une fois le flux ouvert : BullMQ relance
    // déjà le job, et chaque essai rouvre un flux facturé. Une erreur survenue AVANT
    // l'ouverture du flux (429, réseau, 5xx à la création) n'a rien coûté : elle reste
    // relançable ici comme pour une génération courte.
    const longue = req.maxTokens === undefined || req.maxTokens >= LONG_GENERATION_MIN_TOKENS;
    let erreurFluxOuvert: ProviderError | null = null;

    try {
      await withRetry(async () => {
        try {
          await executeCall();
        } catch (err) {
          if (estAnnulationJob(err)) throw err;
          const mappee = mapOpenAiError(err);
          if (longue && fluxOuvert && mappee.retryable) {
            // Flux ouvert = essai facturé : on coupe le retry, et l'appelant reçoit
            // l'erreur d'origine (retryable) pour que le job soit relancé plus haut.
            erreurFluxOuvert = mappee;
            throw new ProviderError(mappee.message, mappee.code, "openai", false);
          }
          throw mappee;
        }
      });
    } catch (errBrute) {
      const err = erreurFluxOuvert ?? errBrute;
      // Aucun flux ouvert : rien n'a été facturé, on rend la réservation au compteur.
      if (reserveRestante > 0) {
        await releaseCostReservation("openai", reserveRestante);
        reserveRestante = 0;
      }
      if (estAnnulationJob(err)) throw err;
      // ProviderError final après retry exhausted ou non-retryable
      throw err instanceof ProviderError ? err : mapOpenAiError(err);
    }

    if (contentFilterTriggered) {
      throw new ProviderError(
        "OpenAI content filter triggered mid-stream",
        "content_filter",
        "openai",
        false,
      );
    }
    if (!fullText || fullText.trim().length === 0) {
      // Sortie VIDE (throttling « soft » OpenAI sans 429, ou quota dégradé) :
      // RETRYABLE=true → le routeur bascule sur le fallback (Anthropic) au lieu
      // d'échouer le job. Avant : `false` (non-retryable) = échec sec SANS fallback
      // → cause racine des « plan invalide » / « outline parse failed » / « aucun
      // output valide » intermittents (2026-07-02).
      throw new ProviderError("OpenAI returned empty content", "invalid_response", "openai", true);
    }
    if (truncatedByLength) {
      console.warn(
        `[openai] ⚠️ sortie TRONQUÉE (finish_reason="length", model=${model}, ` +
          `maxTokens=${req.maxTokens ?? "default"}, ${tokensOutput} tokens) — ` +
          `contenu potentiellement incomplet ; les gates word-count en aval s'appliquent.`,
      );
    }

    // Coût de TOUS les essais ouverts (déjà suivis un à un dans `executeCall`).
    const costUsd = coutTotalUsd;
    const durationMs = Date.now() - startedAt;

    return {
      provider: "openai",
      model,
      output: fullText,
      tokensInput,
      tokensOutput,
      costUsd,
      durationMs,
      contentFilterTriggered: false,
      ...(truncatedByLength ? { tronque: true } : {}),
    };
  },

  async healthCheck(): Promise<boolean> {
    if (!process.env.OPENAI_API_KEY) return false;
    try {
      const config = await readProviderConfig("openai");
      if (!config.enabled) return false;
      // Health check léger via /v1/models (pas de cost). Sprint 1 Day 2 implémente
      // un cache Redis 60s pour éviter hammering.
      const client = getClient();
      await client.models.list();
      return true;
    } catch {
      return false;
    }
  },
};

/**
 * Fournisseur exposé : chaque appel payant d'un job qui porte un plafond (`plafondJobUsd`) passe par
 * une réservation atomique (`avecReservationJob`) ; un job sans plafond passe tel quel.
 */
export const openaiProvider: IProvider = {
  ...openaiBase,
  generate: (req) =>
    avecReservationJob(req.jobId, "openai", ESTIMATION_APPEL_JOB_USD["openai"] ?? 0.5, () =>
      openaiBase.generate(req),
    ),
};
