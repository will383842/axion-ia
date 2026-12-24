/**
 * AUD-L5b-2 — Vérification web des faits élargie aux guides, FAQ, définitions, comparatifs et cas.
 *
 * PAYANTE quand elle est allumée, donc ÉTEINTE par défaut : il faut
 * `CONTENU_VERIFICATION_WEB_ELARGIE=true` ET `CONTENT_GEN_BLOG_CLAUDE=true`.
 * Elle NOTE (verdicts et sources dans la sortie), elle ne bloque jamais : une panne, un refus
 * de plafond ou un fait contredit ne font pas échouer la rédaction. La rédaction de ces types
 * ne passe pas à Claude pour autant.
 *
 * Module léger : le registre de types l'importe, le client Claude, la porte de coût et le
 * journal ne sont chargés qu'à la vérification.
 */

import { extractClaimsComplet } from "./claims-extractor";
import { factCheckClaudeActif, type EnvFactCheck } from "./fact-check-claude-drapeau";
import { PLAFOND_CONTENU_USD, TYPES_VERIFICATION_WEB } from "../providers/types-claude";
import type { DependancesFactCheck, VerdictAffirmation } from "../clients/claude-search";
import type { GeneratorOutput } from "../generators/types";

export { PLAFOND_CONTENU_USD, TYPES_VERIFICATION_WEB };

/** Lots de vérification par contenu (12 affirmations chacun), appelés en série. */
export const MAX_LOTS = 2;

export function verificationWebActive(type: string, env: EnvFactCheck = process.env): boolean {
  return (
    env["CONTENU_VERIFICATION_WEB_ELARGIE"] === "true" &&
    env["CONTENT_GEN_BLOG_CLAUDE"] === "true" &&
    TYPES_VERIFICATION_WEB.has(type) &&
    // Jamais de double paiement : le fact-check Claude couvre déjà ce type.
    !factCheckClaudeActif(type, env)
  );
}

export interface DependancesVerificationWeb extends DependancesFactCheck {
  readonly journaliser?: (
    jobId: string,
    message: string,
    metadata: Record<string, unknown>,
  ) => Promise<void>;
}

const message = (err: unknown): string =>
  (err instanceof Error ? err.message : String(err)).slice(0, 300);

/** Phrases à vérifier : corps, réponse directe et FAQ, dédoublonnées. */
function affirmationsDe(output: GeneratorOutput): string[] {
  const parties = [
    output.bodyHtml,
    output.directAnswer,
    ...output.faq.flatMap((f) => [f.question, f.answer]),
  ];
  return [...new Set(parties.flatMap((p) => extractClaimsComplet(p ?? "").map((c) => c.sentence)))];
}

/** Ne lève JAMAIS. */
export async function verifierSortie(
  output: GeneratorOutput,
  contexte: { readonly jobId: string; readonly contentType: string },
  deps: DependancesVerificationWeb = {},
): Promise<GeneratorOutput> {
  const verdicts: VerdictAffirmation[] = [];
  const sources = new Map<string, string>();
  let coutUsd = 0;
  let total = 0;
  let raison: string | undefined;
  let sansVerdict = 0;
  try {
    const affirmations = affirmationsDe(output);
    total = affirmations.length;
    if (total > 0) {
      const { verifierAffirmationsAvecClaude, MAX_AFFIRMATIONS } =
        await import("../clients/claude-search");
      const reserver: NonNullable<DependancesFactCheck["reserver"]> =
        deps.reserver ??
        (async (req, role, maintenant, frais) => {
          const { assertPlafondsClaude } = await import("../providers/blog-claude");
          return assertPlafondsClaude(req, role, maintenant, frais, undefined, undefined, {
            plafondJobUsd: PLAFOND_CONTENU_USD,
          });
        });
      for (let lot = 0; lot < MAX_LOTS && lot * MAX_AFFIRMATIONS < total; lot++) {
        let solde: number | undefined;
        try {
          const r = await verifierAffirmationsAvecClaude(
            {
              ...contexte,
              affirmations: affirmations.slice(
                lot * MAX_AFFIRMATIONS,
                (lot + 1) * MAX_AFFIRMATIONS,
              ),
            },
            {
              ...(deps.appeler ? { appeler: deps.appeler } : {}),
              reserver,
              // Le montant soldé au registre est le coût réel, même si la réponse est ensuite refusée.
              solder: async (id, cout, jetons) => {
                solde = cout;
                const solder =
                  deps.solder ??
                  (await import("../providers/blog-claude-ledger")).solderReservation;
                await solder(id, cout, jetons);
              },
            },
          );
          coutUsd += r.coutUsd;
          // Aucun verdict lisible dans tout le lot : on s'arrête, sans rien tenir pour lu.
          if ((r.sansVerdict ?? 0) >= r.verdicts.length) {
            raison = "réponse du modèle sans verdict exploitable";
            break;
          }
          sansVerdict += r.sansVerdict ?? 0;
          verdicts.push(...r.verdicts);
          for (const s of r.sources) sources.set(s.url, s.title);
        } catch (err) {
          // Arrêt à la première erreur : les résultats déjà obtenus sont gardés.
          coutUsd += solde ?? (err as { coutUsd?: number }).coutUsd ?? 0;
          raison = message(err);
          break;
        }
      }
      if (!raison && sansVerdict > 0) {
        raison = `${sansVerdict} affirmation(s) sans verdict dans la réponse du modèle`;
      }
      if (!raison && verdicts.length < total) {
        raison = `${total - verdicts.length} affirmation(s) au-delà des ${MAX_LOTS} lots`;
      }
    }
  } catch (err) {
    raison = message(err);
  }

  const statut = !raison ? "complete" : verdicts.length > 0 ? "partielle" : "impossible";
  try {
    const journaliser =
      deps.journaliser ??
      (async (jobId: string, texte: string, metadata: Record<string, unknown>) => {
        const { logStep } = await import("../shared/generation-log");
        await logStep(jobId, "validation", texte, metadata);
      });
    const contredites = verdicts.filter((v) => v.statut === "refutee").length;
    await journaliser(
      contexte.jobId,
      `Vérification web élargie : ${statut}, ${verdicts.length}/${total} affirmation(s), ${contredites} contredite(s)${raison ? ` (${raison})` : ""}`,
      { statut, affirmations: total, contredites, cout_usd: coutUsd },
    );
  } catch {
    // Le journal n'est jamais bloquant.
  }

  return {
    ...output,
    totalCostUsd: output.totalCostUsd + coutUsd,
    verificationWeb: {
      statut,
      ...(raison ? { raison } : {}),
      verdicts,
      sources: [...sources].map(([url, title]) => ({ url, title })),
    },
  };
}
