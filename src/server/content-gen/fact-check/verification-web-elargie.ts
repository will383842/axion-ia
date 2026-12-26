/**
 * AUD-L5b-2 — Vérification web des faits élargie aux guides, FAQ, définitions, comparatifs et cas.
 *
 * PAYANTE quand elle est allumée, donc ÉTEINTE par défaut : il faut
 * `CONTENU_VERIFICATION_WEB_ELARGIE=true` ET `CONTENT_GEN_BLOG_CLAUDE=true`.
 * Elle NOTE (verdicts et sources dans la sortie), elle ne bloque jamais : une panne, un refus
 * de plafond ou un fait contredit ne font pas échouer la rédaction. Délai insuffisant ou panne
 * sans aucun verdict (hors plafond d'argent) : aucune note, seulement un `console.warn`. La rédaction de ces types
 * ne passe pas à Claude pour autant.
 *
 * Module léger : le registre de types l'importe, le client Claude, la porte de coût et le
 * journal ne sont chargés qu'à la vérification.
 */

import {
  extractClaimsComplet,
  retirerSectionSourcesPlateforme,
  splitSentences,
} from "./claims-extractor";
import { factCheckClaudeActif, type EnvFactCheck } from "./fact-check-claude-drapeau";
import { PLAFOND_CONTENU_USD, TYPES_VERIFICATION_WEB } from "../providers/types-claude";
import type { DependancesFactCheck, VerdictAffirmation } from "../clients/claude-search";
import type { GeneratorOutput } from "../generators/types";

export { PLAFOND_CONTENU_USD, TYPES_VERIFICATION_WEB };

/** Lots de vérification par contenu (12 affirmations chacun), appelés en série. */
export const MAX_LOTS = 2;
/** Temps de job restant sous lequel aucun lot n'est lancé (un appel peut durer 5 min). */
const TEMPS_MINIMAL_PAR_LOT_MS = 12 * 60_000;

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
  /** Temps restant au job, en millisecondes. Absent = non borné. */
  readonly tempsRestantMs?: () => number;
  /** Job annulé ou relancé ? Lu entre deux lots. Absent = jamais annulé. */
  readonly estAnnule?: () => boolean | Promise<boolean>;
  readonly journaliser?: (
    jobId: string,
    message: string,
    metadata: Record<string, unknown>,
  ) => Promise<void>;
  /** Le coût perdu d'une exécution précédente entre dans `totalCostUsd`. */
  readonly compterDejaPaye?: boolean;
  /** Sortie précédente : sa note est gardée si le registre refuse de revérifier le texte neuf. */
  readonly ancienne?: Parameters<typeof reporterNote>[0];
}

const RAISON_DEJA_PAYEE = "déjà payée lors d'une exécution précédente, résultat perdu";
const RAISON_ANCIENS_VERDICTS =
  "en partie déjà payée lors d'une exécution précédente, anciens verdicts gardés à part (texte réécrit depuis)";

const message = (err: unknown): string =>
  (err instanceof Error ? err.message : String(err)).slice(0, 300);

/** Longueur au-delà de laquelle l'extracteur partagé tronque une phrase : on coupe avant. */
const MAX_PHRASE = 280;

const BALISES_DE_BLOC =
  /<\/?(?:address|article|aside|blockquote|br|caption|dd|div|dl|dt|figcaption|figure|h[1-6]|hr|li|ol|p|pre|section|table|tbody|tfoot|thead|tr|ul)\b[^>]*>/gi;

const sansBalises = (html: string): string =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Chaque ligne de tableau devient « en-tête : valeur ; … », lisible hors du tableau. */
function lignesDeTableau(interieur: string): string {
  let enTetes: string[] = [];
  const phrases: string[] = [];
  for (const [, ligne = ""] of interieur.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cellules = [...ligne.matchAll(/<(t[hd])\b[^>]*>([\s\S]*?)<\/\1>/gi)];
    const textes = cellules.map((c) => sansBalises(c[2] ?? ""));
    if (enTetes.length === 0 && cellules.every((c) => c[1]?.toLowerCase() === "th")) {
      enTetes = textes;
      // La ligne d'en-têtes peut porter elle-même un fait.
      phrases.push(textes.join(" ; "));
      continue;
    }
    phrases.push(
      textes
        .map((t, i) => (enTetes[i] ? `${enTetes[i]} : ${t}` : t))
        .filter(Boolean)
        .join(" ; "),
    );
  }
  const legende = /<caption\b[^>]*>([\s\S]*?)<\/caption>/i.exec(interieur)?.[1] ?? "";
  return [legende, ...phrases].map((p) => `<p>${p}</p>`).join("");
}

/** Position de coupe d'une phrase trop longue, sans jamais séparer un nombre (« 1 200 EUR »). */
function positionDeCoupe(phrase: string): number {
  const debut = phrase.slice(0, MAX_PHRASE);
  let coupe = -1;
  for (const m of debut.matchAll(/[;,:](?= )/g)) coupe = m.index + 1;
  if (coupe > 0) return coupe;
  const espaces = [...phrase.matchAll(/(?<!\d) (?!\d)/g)].map((m) => m.index);
  return espaces.filter((i) => i <= MAX_PHRASE).pop() ?? espaces[0] ?? -1;
}

function morceaux(phrase: string): string[] {
  const sortie: string[] = [];
  let reste = phrase;
  while (reste.length > MAX_PHRASE) {
    const coupe = positionDeCoupe(reste);
    if (coupe <= 0) break;
    sortie.push(reste.slice(0, coupe).trim());
    reste = reste.slice(coupe).trim();
  }
  sortie.push(reste);
  return sortie;
}

/** Phrases à vérifier, dédoublonnées : le corps d'abord, pour qu'il garde les places des lots. */
function affirmationsDe(output: GeneratorOutput): string[] {
  const corps = retirerSectionSourcesPlateforme(output.bodyHtml ?? "").replace(
    /<table\b[^>]*>([\s\S]*?)<\/table>/gi,
    (_, interieur: string) => lignesDeTableau(interieur),
  );
  const parties = [
    ...corps.split(BALISES_DE_BLOC),
    output.title,
    output.metaTitle,
    output.metaDescription,
    output.directAnswer,
    output.keyTakeaway,
    output.expertQuote?.text,
    ...output.faq.flatMap((f) => [f.question, f.answer]),
  ];
  const phrases = parties.flatMap((p) => splitSentences(p ?? "").flatMap(morceaux));
  return [...new Set(phrases.filter((p) => extractClaimsComplet(p).length > 0))];
}

/** Refus de la porte de coût qui tiennent à un plafond d'argent (note gardée). */
const estPlafondArgent = (err: unknown): boolean => {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === "string" && (code.startsWith("plafond_") || code === "reserve_qualiopi");
};

/** Lecteur du cumul pour un budget de rédaction : la vérification web n'y entre pas. */
export function cumulRedaction<T>(
  type: string,
  total: T,
  horsVerification: T,
  env: EnvFactCheck = process.env,
): T {
  return verificationWebActive(type, env) ? horsVerification : total;
}

/**
 * Texte réécrit : la note déjà payée (avec au moins un verdict) est gardée et signalée « texte
 * réécrit depuis », sans nouvel appel. Ne touche ni au texte ni au coût.
 * `sansVerdict` : au renvoi de l'équipe, la vérification n'est pas relancée ; la note
 * « impossible » suit donc aussi, sinon sa raison disparaîtrait.
 */
export function reporterNote(
  ancienne:
    Pick<GeneratorOutput, "verificationWeb" | "verificationWebAbandonnee"> | null | undefined,
  nouvelle: GeneratorOutput,
  options: { readonly sansVerdict?: boolean } = {},
): GeneratorOutput {
  if (nouvelle.verificationWeb !== undefined || nouvelle.verificationWebAbandonnee !== undefined) {
    return nouvelle;
  }
  const note = ancienne?.verificationWeb;
  // Une note sans aucun verdict n'est pas reportée : la vérification pourra avoir lieu (le registre
  // empêche déjà tout double paiement).
  if (note && typeof note === "object" && (note.verdicts?.length || options.sansVerdict)) {
    return { ...nouvelle, verificationWeb: { ...note, texteReecrit: true } };
  }
  const marqueur = ancienne?.verificationWebAbandonnee;
  return marqueur === undefined ? nouvelle : { ...nouvelle, verificationWebAbandonnee: marqueur };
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
  // Délai dépassé ou erreur levée (hors plafond d'argent) : signalé par `console.warn`.
  let abandon = false;
  // Panne réelle, même après un lot déjà payé (la note est alors gardée) : signalée elle aussi.
  let panne = false;
  let plafondAtteint = false;
  // AUD-L5b-6 — lot refusé parce que déjà payé, et dépense relevée au registre.
  let dejaPayee = false;
  let dejaPayeUsd = 0;
  let lots = 0;
  let recherches = 0;
  try {
    const affirmations = affirmationsDe(output);
    total = affirmations.length;
    if (total > 0) {
      const { verifierAffirmationsAvecClaude, MAX_AFFIRMATIONS } =
        await import("../clients/claude-search");
      for (let lot = 0; lot < MAX_LOTS && lot * MAX_AFFIRMATIONS < total; lot++) {
        if (deps.tempsRestantMs && deps.tempsRestantMs() < TEMPS_MINIMAL_PAR_LOT_MS) {
          raison ??= "délai insuffisant";
          abandon = !dejaPayee;
          break;
        }
        // Contrôle en panne = non annulé.
        if (lot > 0 && (await (async () => deps.estAnnule?.())().catch(() => false))) {
          raison ??= "job annulé";
          break;
        }
        // AUD-L5b-6 — le rang du lot part avec la réservation : un lot déjà payé n'est pas repayé.
        const reserver: NonNullable<DependancesFactCheck["reserver"]> =
          deps.reserver ??
          (async (req, role, maintenant, frais) => {
            const { assertPlafondsClaude } = await import("../providers/blog-claude");
            return assertPlafondsClaude(req, role, maintenant, frais, undefined, undefined, {
              plafondJobUsd: PLAFOND_CONTENU_USD,
              lot,
            });
          });
        let lotDejaPaye = false;
        let solde: number | undefined;
        // Montant réservé au registre : reste compté si le lot échoue avant d'être soldé.
        let reserve = 0;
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
              reserver: async (...args) => {
                try {
                  const accord = await reserver(...args);
                  reserve = accord.coutReserveUsd ?? 0;
                  return accord;
                } catch (err) {
                  plafondAtteint = estPlafondArgent(err);
                  // Lu ICI : le client de recherche réemballe l'erreur et perd son code.
                  const refus = err as {
                    code?: unknown;
                    chiffres?: { cumulUsd?: number };
                  } | null;
                  if (refus?.code === "verification_deja_payee") {
                    dejaPayee = true;
                    lotDejaPaye = true;
                    dejaPayeUsd = refus.chiffres?.cumulUsd ?? 0;
                  }
                  throw err;
                }
              },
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
          lots += 1;
          recherches += r.recherches ?? 0;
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
          coutUsd += solde ?? Math.max(reserve, (err as { coutUsd?: number }).coutUsd ?? 0);
          // Lot déjà payé : on passe au suivant, qui ne l'est peut-être pas.
          if (lotDejaPaye) {
            raison = RAISON_DEJA_PAYEE;
            continue;
          }
          // Une raison déjà notée ne cache pas la panne.
          raison = raison ? `${raison} ; ${message(err)}` : message(err);
          abandon = !plafondAtteint && !dejaPayee;
          panne = !plafondAtteint;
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
    abandon = true;
  }

  if (abandon || panne) {
    console.warn(
      JSON.stringify({ event: "verification_web.abandon", jobId: contexte.jobId, raison }),
    );
  }

  // Lot déjà payé, puis verdicts neufs sur le reste : les anciens verdicts ne sont pas perdus.
  const anciens = deps.ancienne?.verificationWeb?.verdicts;
  const verdictsAnterieurs =
    dejaPayee && verdicts.length > 0 && Array.isArray(anciens) && anciens.length > 0
      ? anciens
      : undefined;
  if (verdictsAnterieurs) raison = raison?.replace(RAISON_DEJA_PAYEE, RAISON_ANCIENS_VERDICTS);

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
      {
        statut,
        affirmations: total,
        contredites,
        cout_usd: coutUsd,
        lots,
        recherches,
        ...(dejaPayee ? { cout_deja_paye_usd: dejaPayeUsd } : {}),
      },
    );
  } catch {
    // Le journal n'est jamais bloquant.
  }

  const totalCostUsd = output.totalCostUsd + coutUsd + (deps.compterDejaPaye ? dejaPayeUsd : 0);
  // Revérification refusée par le registre : l'ancienne note vaut mieux qu'une note vide.
  if (dejaPayee && verdicts.length === 0) {
    const base = { ...output, totalCostUsd };
    const reportee = reporterNote(deps.ancienne, base);
    if (reportee !== base) return reportee;
  }
  // Rien de vérifié et abandon : pas de note. Déjà payé : marqué, une reprise ne repaie pas.
  if (abandon && verdicts.length === 0) {
    return {
      ...output,
      totalCostUsd,
      ...(coutUsd > 0 ? { verificationWebAbandonnee: raison ?? "abandon" } : {}),
    };
  }
  return {
    ...output,
    totalCostUsd,
    verificationWeb: {
      statut,
      ...(raison ? { raison } : {}),
      verdicts,
      ...(verdictsAnterieurs ? { verdictsAnterieurs } : {}),
      sources: [...sources].map(([url, title]) => ({ url, title })),
    },
  };
}
