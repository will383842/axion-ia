/**
 * Sonde « redirections déclarées » (R8) : chaque source déclarée doit rediriger en UN saut, avec le
 * statut annoncé, vers une cible qui répond 200 et reste indexable.
 *
 * Lecture seule, requêtes bornées, relevé sans donnée privée : chemins du site, motifs et nombres.
 * Une source qui répond 404/410 est « disparue » sauf si le registre des 404 voulues (P-ia-8) la
 * connaît. Aucune alerte ici : le relevé porte `statut: "signale"` et la liste des écarts.
 */
import { enteteNoindex, metaNoindex } from "../coherence-plan/analyser";
import { classer404 } from "../registres/404-voulues";
import { requeteBornee, texteBorne, type Fetcher } from "../sondes/http";
import { sourcesVersNoindexVoulu, type Declaration, type Declarations } from "./declarations";

export const SOURCES_MAX = 1_000;
export const ECARTS_LISTES_MAX = 50;

export type MotifEcart =
  | "non_appliquee"
  | "statut"
  | "destination"
  | "chaine"
  | "cible_absente"
  | "cible_statut"
  | "cible_noindex"
  | "source_disparue"
  | "non_retiree";

export interface Ecart {
  readonly source: string;
  readonly motif: MotifEcart;
}

export type ResultatRedirectionsDeclarees =
  | { readonly statut: "indisponible"; readonly motif: string }
  | {
      readonly statut: "ok" | "signale";
      readonly controlees: number;
      readonly nonSondees: number;
      readonly nonLues: number;
      readonly disparuesVoulues: number;
      readonly parMotif: Readonly<Partial<Record<MotifEcart, number>>>;
      readonly ecarts: ReadonlyArray<Ecart>;
      /** Écarts absents du relevé précédent : eux seuls déclenchent une alerte. */
      readonly nouveaux: ReadonlyArray<Ecart>;
      /** Tous les écarts en cours (`source|motif`), pour la comparaison du passage suivant. */
      readonly connus: ReadonlyArray<string>;
    };

const normaliser = (chemin: string): string =>
  chemin
    .replace(/[?#].*$/, "")
    .replace(/^\/fr(?=\/|$)/, "")
    .replace(/\/+$/, "") || "/";

function permanent(s: number): boolean {
  return s === 301 || s === 308;
}

/** Directives exactes (`noindex`/`none`, robots ou googlebot, tout ordre d'attributs) : `max-image-preview:none` n'en est pas une. */
function noindex(res: Response, corps: string): boolean {
  return enteteNoindex(res.headers.get("x-robots-tag")) || metaNoindex(corps);
}

const NOINDEX_VOULU = sourcesVersNoindexVoulu();

type Verdict = Ecart | "ok" | "voulue" | "non_lue";

const cleEcart = (e: Ecart): string => `${e.source}|${e.motif}`;

async function controler(d: Declaration, fetcher: Fetcher, hote: string): Promise<Verdict> {
  const base = `https://${hote}`;
  const r = await requeteBornee(fetcher, `${base}${d.source}`, { redirect: "manual" });
  if (!r.ok) return "non_lue";
  const s = r.res.status;
  if (s >= 500 || s === 429) return "non_lue";
  if (d.statut === 410) return s === 410 ? "ok" : { source: d.source, motif: "non_retiree" };
  if (s === 404 || s === 410)
    return classer404(d.source, {}).voulue
      ? "voulue"
      : { source: d.source, motif: "source_disparue" };
  if (s === 200) return { source: d.source, motif: "non_appliquee" };
  const attenduPermanent = permanent(d.statut);
  if (s < 300 || s >= 400 || (attenduPermanent ? !permanent(s) : permanent(s)))
    return { source: d.source, motif: "statut" };
  const loc = r.res.headers.get("location");
  let cible: URL;
  try {
    cible = new URL(loc ?? "", base);
  } catch {
    return { source: d.source, motif: "destination" };
  }
  // Un autre hôte n'est pas la destination déclarée, même chemin compris ; une cible en http coûte
  // un second saut (passage en https) : c'est une chaîne.
  if (cible.hostname !== hote) return { source: d.source, motif: "destination" };
  if (cible.protocol !== "https:") return { source: d.source, motif: "chaine" };
  const attendue = new URL(d.destination, base);
  if (
    normaliser(cible.pathname) !== normaliser(attendue.pathname) ||
    (d.sansCible && cible.search !== attendue.search)
  )
    return { source: d.source, motif: "destination" };
  if (d.sansCible) return "ok";
  const t = await requeteBornee(fetcher, cible.toString(), { redirect: "manual" });
  if (!t.ok || t.res.status >= 500 || t.res.status === 429) return "non_lue";
  const ts = t.res.status;
  if (ts >= 300 && ts < 400) return { source: d.source, motif: "chaine" };
  if (ts === 404 || ts === 410) return { source: d.source, motif: "cible_absente" };
  if (ts !== 200) return { source: d.source, motif: "cible_statut" };
  return noindex(t.res, await texteBorne(t.res, 300_000)) &&
    !NOINDEX_VOULU.has(normaliser(d.source))
    ? { source: d.source, motif: "cible_noindex" }
    : "ok";
}

/** Le worker n'injecte pas de pause : sans elle, des centaines de requêtes s'enchaîneraient. */
const PAUSE_MS = 150;
const dormir = () => new Promise<void>((r) => setTimeout(r, PAUSE_MS));

export async function sondeRedirectionsDeclarees(deps: {
  readonly fetcher: Fetcher;
  readonly hote: string;
  readonly declarations: Declarations;
  readonly pause?: () => Promise<void>;
  /** `connus` du relevé précédent. */
  readonly dejaConnus?: ReadonlyArray<string>;
}): Promise<ResultatRedirectionsDeclarees> {
  const liste = deps.declarations.sondables.slice(0, SOURCES_MAX);
  if (liste.length === 0) return { statut: "indisponible", motif: "aucune_declaration" };
  const pause = deps.pause ?? dormir;
  const ecarts: Ecart[] = [];
  let nonLues = 0;
  let voulues = 0;
  const avant = new Set(deps.dejaConnus ?? []);
  const gardes: string[] = [];
  for (const d of liste) {
    const v = await controler(d, deps.fetcher, deps.hote);
    const nom = d.etiquette ?? d.source;
    if (v === "non_lue") {
      nonLues += 1;
      // Non lue ce passage : un écart déjà connu le reste (pas de seconde alerte au retour).
      for (const k of avant) if (k.startsWith(`${nom}|`)) gardes.push(k);
    } else if (v === "voulue") voulues += 1;
    else if (v !== "ok") ecarts.push({ source: nom, motif: v.motif });
    await pause();
  }
  if (nonLues === liste.length) return { statut: "indisponible", motif: "aucune_lecture" };
  const parMotif: Partial<Record<MotifEcart, number>> = {};
  for (const e of ecarts) parMotif[e.motif] = (parMotif[e.motif] ?? 0) + 1;
  return {
    statut: ecarts.length > 0 ? "signale" : "ok",
    controlees: liste.length - nonLues,
    nonSondees: deps.declarations.nonSondees + (deps.declarations.sondables.length - liste.length),
    nonLues,
    disparuesVoulues: voulues,
    parMotif,
    ecarts: ecarts.slice(0, ECARTS_LISTES_MAX),
    nouveaux: ecarts.filter((e) => !avant.has(cleEcart(e))).slice(0, ECARTS_LISTES_MAX),
    connus: [...new Set([...ecarts.map(cleEcart), ...gardes])].sort(),
  };
}
