/**
 * Question fermée posée au vérificateur sur le texte ENTIER d'un article qui partirait sans relecture
 * humaine : reste-t-il une promesse de gain, ou un client, un témoignage ou un résultat client non
 * prouvé ? Les motifs de `phrases-sans-preuve` restent une liste, donc incomplète ; ceci la complète.
 *
 * Échec fermé : seul `{"reste": false}`, seul dans la réponse, libère. Module PUR : ni base ni réseau.
 */

import { createHash } from "node:crypto";
import { MODELES } from "../providers/blog-claude";
import { CONSIGNE_DONNEES, encadrerDonnees } from "../textes-lus/encadrement";

/** À augmenter quand la consigne ou la lecture de la réponse change : l'ancien verdict ne vaut plus. */
const VERSION_QUESTION = 1;
/** Au-delà, le texte ne serait pas lu en entier : la question n'est pas posée. */
export const CARACTERES_MAX_QUESTION = 60_000;
export const JETONS_REPONSE_QUESTION = 4000;

const SYSTEME = `Tu relis un article qui serait publié SANS relecture humaine. Réponds à UNE seule question : reste-t-il dans le texte une promesse de gain (chiffre d'affaires, marges, charges, productivité, rentabilité, temps gagné, résultat garanti ou assuré), ou un client, un témoignage ou un résultat client qui n'est pas prouvé (nommé ou anonyme) ?
Réponds UNIQUEMENT par un objet JSON, sans autre texte :
{"reste": false} s'il n'en reste aucun ;
{"reste": true, "phrases": ["phrase exacte recopiée de l'article"]} sinon.
Ne comptent pas : un but ou une possibilité (« peut », « vise à »), une mise en garde contre ces promesses, un exemple clairement annoncé comme fictif, la garantie écrite dans les conditions de l'offre, les phrases listées comme déjà confirmées, les faits repris de la dépêche quand elle est fournie.
En cas de doute, réponds "reste": true.
${CONSIGNE_DONNEES}`;

export interface DemandeQuestionFinale {
  readonly system: string;
  readonly user: string;
}

/** `null` quand le texte est trop long pour être examiné en entier. */
export function preparerQuestionFinale(a: {
  readonly textes: ReadonlyArray<string>;
  readonly confirmees: ReadonlyArray<string>;
  readonly depeche: string;
}): DemandeQuestionFinale | null {
  const article = a.textes.join("\n\n");
  if (article.length + a.depeche.length > CARACTERES_MAX_QUESTION) return null;
  const parties = [
    a.confirmees.length > 0
      ? `Phrases déjà confirmées par une source :\n${encadrerDonnees("phrases confirmées", a.confirmees.join("\n"))}`
      : "",
    a.depeche ? `Dépêche :\n${encadrerDonnees("dépêche", a.depeche)}` : "",
    `Article (titre, description, corps, FAQ) :\n${encadrerDonnees("article", article)}`,
  ];
  return { system: SYSTEME, user: parties.filter(Boolean).join("\n\n") };
}

export function empreinteQuestionFinale(d: DemandeQuestionFinale): string {
  return createHash("sha256")
    .update(JSON.stringify([VERSION_QUESTION, MODELES.court, d.system, d.user]))
    .digest("hex");
}

export interface ReponseQuestionFinale {
  readonly reste: boolean;
  readonly phrases: ReadonlyArray<string>;
}

/** `null` = illisible (dont « non » accompagné de phrases, ou un texte autour de l'objet). */
export function lireReponseQuestionFinale(texte: string): ReponseQuestionFinale | null {
  const nu = texte
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  let lu: unknown;
  try {
    lu = JSON.parse(nu);
  } catch {
    return null;
  }
  if (typeof lu !== "object" || lu === null || Array.isArray(lu)) return null;
  const { reste, phrases } = lu as Record<string, unknown>;
  if (typeof reste !== "boolean") return null;
  if (phrases !== undefined && !Array.isArray(phrases)) return null;
  const citees = ((phrases ?? []) as unknown[]).filter((p): p is string => typeof p === "string");
  if (!reste && (phrases as unknown[] | undefined)?.length) return null;
  return { reste, phrases: citees.map((p) => p.slice(0, 280)).slice(0, 10) };
}
