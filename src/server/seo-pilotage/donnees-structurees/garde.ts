/**
 * Garde de CI (O3) : une PR ne réduit ni le JSON-LD ni les liens internes d'un gabarit.
 * Module PUR : compte, par page témoin, les objets JSON-LD par `@type` et les liens internes du HTML
 * rendu, puis compare une mesure de la PR à la référence de `main`. Aucune entrée-sortie ici.
 */
import { extraireJsonLd, typesDuNoeud } from "./valider-html";

export interface MesurePage {
  /** Nombre d'objets JSON-LD par `@type`. */
  readonly types: Readonly<Record<string, number>>;
  /** Nombre de liens internes distincts (href relatif ou vers le domaine du site). */
  readonly liens: number;
  /** JSON-LD illisible : la page ne peut pas être comparée. */
  readonly illisibles: number;
}

/** Mesure par gabarit témoin. */
export type Mesure = Readonly<Record<string, MesurePage>>;

export type RegleGarde = "type-disparu" | "type-en-baisse" | "liens-en-baisse" | "page-manquante";
export interface Regression {
  readonly gabarit: string;
  readonly regle: RegleGarde;
  readonly detail: string;
}

/** Tolérance sur les liens internes (une page peut perdre un lien de pied de liste sans régression). */
export const TOLERANCE_LIENS = 0.05;

type Noeud = Record<string, unknown>;

function aplatir(v: unknown, sortie: Noeud[] = []): Noeud[] {
  if (Array.isArray(v)) v.forEach((x) => aplatir(x, sortie));
  else if (typeof v === "object" && v !== null) {
    const n = v as Noeud;
    if (Array.isArray(n["@graph"])) aplatir(n["@graph"], sortie);
    else sortie.push(n);
  }
  return sortie;
}

const LIEN = /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;

/** Liens internes distincts : `/chemin`, ou absolus vers l'hôte du site ; ancres et `//` exclus. */
export function compterLiensInternes(html: string, hote = "axion-ia.com"): number {
  const vus = new Set<string>();
  for (const m of html.matchAll(LIEN)) {
    const href = (m[1] ?? m[2] ?? "").trim();
    let chemin: string | null = null;
    if (href.startsWith("/") && !href.startsWith("//")) chemin = href;
    else {
      const abs = new RegExp(
        `^https?://(?:www\\.)?${hote.replace(/\./g, "\\.")}(?::\\d+)?(?=[/?#]|$)(/[^#]*)?`,
        "i",
      ).exec(href);
      if (abs) chemin = abs[1] ?? "/";
    }
    if (chemin === null) continue;
    const propre = chemin.split("#")[0] ?? "";
    if (propre !== "") vus.add(propre);
  }
  return vus.size;
}

export function mesurerHtml(html: string): MesurePage {
  const types: Record<string, number> = {};
  let illisibles = 0;
  for (const brut of extraireJsonLd(html)) {
    try {
      for (const n of aplatir(JSON.parse(brut) as unknown)) {
        for (const t of typesDuNoeud(n)) types[t] = (types[t] ?? 0) + 1;
      }
    } catch {
      illisibles += 1;
    }
  }
  return { types, liens: compterLiensInternes(html), illisibles };
}

/** Régressions de `pr` par rapport à `base`. Un gabarit absent de `base` est nouveau : jamais une régression. */
export function comparer(base: Mesure, pr: Mesure): Regression[] {
  const sortie: Regression[] = [];
  for (const [gabarit, ref] of Object.entries(base)) {
    const cur = pr[gabarit];
    if (!cur) {
      sortie.push({
        gabarit,
        regle: "page-manquante",
        detail: "Page témoin non mesurée sur la PR.",
      });
      continue;
    }
    for (const [type, n] of Object.entries(ref.types)) {
      const m = cur.types[type] ?? 0;
      if (m === 0) {
        sortie.push({ gabarit, regle: "type-disparu", detail: `${type} : ${n} → 0.` });
      } else if (m < n) {
        sortie.push({ gabarit, regle: "type-en-baisse", detail: `${type} : ${n} → ${m}.` });
      }
    }
    if (ref.liens > 0 && cur.liens < ref.liens * (1 - TOLERANCE_LIENS)) {
      sortie.push({
        gabarit,
        regle: "liens-en-baisse",
        detail: `Liens internes : ${ref.liens} → ${cur.liens}.`,
      });
    }
  }
  return sortie;
}

/**
 * Adresse d'un témoin résolu par motif : premier (ou dernier) lien `href="/…"` de la page `depuis`
 * dont le chemin satisfait `motif`. `null` si aucun.
 */
export function resoudreTemoin(
  html: string,
  motif: string,
  rang: "premier" | "dernier" = "premier",
): string | null {
  const re = new RegExp(motif);
  const chemins = [...html.matchAll(/<a\b[^>]*?\bhref="(\/[^"#?]*)"/gi)]
    .map((m) => m[1] ?? "")
    .filter((c) => re.test(c));
  const uniques = [...new Set(chemins)];
  return (rang === "dernier" ? uniques[uniques.length - 1] : uniques[0]) ?? null;
}

/** Verdict de la garde : l'étiquette humaine `seo-reduction-voulue` rend les régressions avertissements. */
export function verdict(
  regressions: readonly Regression[],
  reductionVoulue: boolean,
): { code: 0 | 1; lignes: string[] } {
  const niveau = reductionVoulue ? "warning" : "error";
  return {
    code: regressions.length > 0 && !reductionVoulue ? 1 : 0,
    lignes: regressions.map((r) => `::${niveau}::[${r.gabarit}] ${r.regle} — ${r.detail}`),
  };
}
