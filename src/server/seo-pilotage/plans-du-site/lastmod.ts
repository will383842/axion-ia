/**
 * `lastmod` honnêtes (P-sitemap-3) : détecteurs PURS (aucun réseau, base ni variable d'environnement).
 * Des chemins de plans publics, des dates et des empreintes seulement.
 *
 * Règles : la date d'un plan dans l'index est le MAXIMUM des dates de ses adresses (jamais moins) ;
 * aucune date dans le futur ; une date qui avance sans que le contenu du plan change est mensongère ;
 * beaucoup d'adresses avec une seule date est un signal faible (info).
 */
import { createHash } from "node:crypto";
import { extraireLocsDates } from "../coherence-plan/analyser";

export const FUTUR_TOLERANCE_MS = 60 * 60 * 1000;
const JOUR_MS = 24 * 60 * 60 * 1000;
export const UNIFORME_SEUIL = 50;
/** Jours consécutifs d'avance sans changement avant d'alerter. */
export const AVANCES_AVANT_ALERTE = 2;

export interface MesureLastmod {
  /** Empreinte SHA-256 de la liste triée `(loc, lastmod)` du plan. */
  readonly empreinte: string;
  /** Plus récent `<lastmod>` du plan, `null` s'il n'y en a pas. */
  readonly max: Date | null;
  readonly urls: number;
  /** Plus grand nombre d'adresses partageant la même date. */
  readonly memeDateMax: number;
}

/** Plus récent `<lastmod>` lisible d'un plan, `null` si aucun. */
function dernierLastmod(xml: string): Date | null {
  let max: number | null = null;
  for (const m of xml.matchAll(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/g)) {
    const t = Date.parse(m[1] ?? "");
    if (Number.isFinite(t) && (max === null || t > max)) max = t;
  }
  return max === null ? null : new Date(max);
}

export function mesurerLastmod(xml: string): MesureLastmod {
  const lignes = extraireLocsDates(xml);
  const tri = lignes.map((l) => `${l.loc}\t${l.lastmod ?? ""}`).sort();
  const parDate = new Map<string, number>();
  for (const l of lignes) {
    if (l.lastmod) parDate.set(l.lastmod, (parDate.get(l.lastmod) ?? 0) + 1);
  }
  return {
    empreinte: createHash("sha256").update(tri.join("\n")).digest("hex"),
    max: dernierLastmod(xml),
    urls: lignes.length,
    memeDateMax: Math.max(0, ...parDate.values()),
  };
}

/** Date d'index de chaque plan listé, par chemin de plan. */
export function lastmodsDeLIndex(indexXml: string): Map<string, Date | null> {
  const out = new Map<string, Date | null>();
  for (const m of indexXml.matchAll(/<sitemap\b[\s\S]*?<\/sitemap>/gi)) {
    const loc = /<loc>\s*([^<]+?)\s*<\/loc>/i.exec(m[0])?.[1];
    if (!loc) continue;
    let chemin = loc;
    try {
      chemin = new URL(loc).pathname;
    } catch {
      /* adresse brute */
    }
    const lm = /<lastmod>\s*([^<]+?)\s*<\/lastmod>/i.exec(m[0])?.[1];
    const t = lm ? Date.parse(lm) : NaN;
    out.set(chemin, Number.isFinite(t) ? new Date(t) : null);
  }
  return out;
}

export interface MemoireLastmod {
  readonly empreinte: string;
  readonly lastmodIndex: string | null;
  /** Jours consécutifs où la date d'index a avancé sans que l'empreinte change. */
  readonly avances: number;
}

export type MotifLastmod =
  "lastmod_mensonger" | "index_sous_declare" | "lastmod_futur" | "lastmod_uniforme";

export interface ConstatLastmod {
  readonly motif: MotifLastmod;
  readonly chemin: string;
  /** Une « info » ne déclenche aucune alerte. */
  readonly info: boolean;
}

export function evaluerLastmod(a: {
  readonly chemin: string;
  readonly mesure: MesureLastmod;
  readonly lastmodIndex: Date | null;
  readonly avant: MemoireLastmod | null;
  readonly maintenant: Date;
}): { readonly constats: ConstatLastmod[]; readonly memoire: MemoireLastmod } {
  const { chemin, mesure, lastmodIndex, avant, maintenant } = a;
  const constats: ConstatLastmod[] = [];
  const limite = maintenant.getTime() + FUTUR_TOLERANCE_MS;
  if (
    (lastmodIndex && lastmodIndex.getTime() > limite) ||
    (mesure.max && mesure.max.getTime() > limite)
  ) {
    constats.push({ motif: "lastmod_futur", chemin, info: false });
  }
  // Un max dans le futur est déjà signalé : il ne sert pas de repère pour « sous-déclare ».
  // Une date d'index au jour seul (minuit UTC) couvre toute la journée : pas de fausse alerte pour une
  // adresse datée à l'heure du même jour.
  const marge = lastmodIndex && lastmodIndex.getTime() % JOUR_MS === 0 ? JOUR_MS - 1 : 0;
  if (
    mesure.max &&
    lastmodIndex &&
    mesure.max.getTime() <= limite &&
    mesure.max.getTime() > lastmodIndex.getTime() + marge
  ) {
    constats.push({ motif: "index_sous_declare", chemin, info: false });
  }
  const indexIso = lastmodIndex ? lastmodIndex.toISOString() : null;
  let avances = 0;
  if (
    avant &&
    avant.empreinte === mesure.empreinte &&
    indexIso &&
    avant.lastmodIndex &&
    Date.parse(indexIso) > Date.parse(avant.lastmodIndex)
  ) {
    avances = avant.avances + 1;
  }
  if (avances >= AVANCES_AVANT_ALERTE)
    constats.push({ motif: "lastmod_mensonger", chemin, info: false });
  if (mesure.memeDateMax >= UNIFORME_SEUIL) {
    constats.push({ motif: "lastmod_uniforme", chemin, info: true });
  }
  return { constats, memoire: { empreinte: mesure.empreinte, lastmodIndex: indexIso, avances } };
}

export function libelleLastmod(m: MotifLastmod): string {
  switch (m) {
    case "lastmod_mensonger":
      return "date d'index qui avance sans changement du plan";
    case "index_sous_declare":
      return "date d'index plus ancienne que la plus récente adresse du plan";
    case "lastmod_futur":
      return "date dans le futur";
    case "lastmod_uniforme":
      return "une seule date pour la plupart des adresses (signal faible)";
  }
}
