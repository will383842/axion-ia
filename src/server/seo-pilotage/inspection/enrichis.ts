/**
 * Résultats enrichis lus dans l'inspection d'URL (`richResultsResult`) — lot 6.
 * Modules PURS. Aucune URL ni texte libre de Google n'est conservé : types et compteurs seulement.
 * La table `gsc_inspections` n'a pas de colonne pour eux (aucune migration) : ils sont gardés
 * dans un hash Redis (`CLE_ENRICHIS`), relu par l'onglet « Indexation ».
 */

export const CLE_ENRICHIS = "gsc:inspection:enrichis";

export interface ResumeEnrichi {
  readonly type: string;
  readonly elements: number;
  readonly erreurs: number;
  readonly avertissements: number;
}

interface RichBrut {
  readonly detectedItems?: ReadonlyArray<{
    readonly richResultType?: string;
    readonly items?: ReadonlyArray<{
      readonly issues?: ReadonlyArray<{ readonly severity?: string }>;
    }>;
  }>;
}

/** `undefined` (Google n'a rien rendu) → `null` : inconnu, jamais « aucun ». */
export function resumerEnrichis(brut: RichBrut | undefined): ResumeEnrichi[] | null {
  if (!brut) return null;
  return (brut.detectedItems ?? []).map((d) => {
    const items = d.items ?? [];
    let erreurs = 0;
    let avertissements = 0;
    for (const it of items) {
      for (const i of it.issues ?? []) {
        if (i.severity === "ERROR") erreurs++;
        else if (i.severity === "WARNING") avertissements++;
      }
    }
    return {
      type: (d.richResultType ?? "inconnu").slice(0, 60),
      elements: items.length,
      erreurs,
      avertissements,
    };
  });
}

// ─── Détail pour l'archive en base (P-mesure-3) ──────────────────────────────

/** Ligne témoin : Google a rendu une liste vide (page sans aucun résultat enrichi). */
export const TYPE_AUCUN = "_aucun";
const MESSAGE_MAX = 200;
/** Taille maximale (octets) des messages gardés pour une ligne : même borne que `donnees.ts`. */
const TAILLE_MAX_PROBLEMES = 8 * 1024;

export interface ProblemeEnrichi {
  readonly gravite: "erreur" | "avertissement";
  readonly message: string;
}

export interface LigneEnrichie {
  readonly type: string;
  readonly elements: number;
  /** Éléments sans aucun problème ERROR. */
  readonly valides: number;
  readonly erreurs: number;
  readonly avertissements: number;
  readonly problemes: ReadonlyArray<ProblemeEnrichi>;
}

export interface DetailEnrichi {
  readonly verdict: string | null;
  readonly lignes: ReadonlyArray<LigneEnrichie>;
}

interface RichDetaille {
  readonly verdict?: string;
  readonly detectedItems?: ReadonlyArray<{
    readonly richResultType?: string;
    readonly items?: ReadonlyArray<{
      readonly issues?: ReadonlyArray<{
        readonly severity?: string;
        readonly issueMessage?: string;
      }>;
    }>;
  }>;
}

/** `null` = rien reçu : rien à écrire. Résultat vide (`{}` ou liste vide) = une ligne témoin. */
export function detaillerEnrichis(brut: RichDetaille | null | undefined): DetailEnrichi | null {
  if (!brut) return null;
  const parType = new Map<
    string,
    {
      elements: number;
      valides: number;
      erreurs: number;
      avertissements: number;
      problemes: Map<string, ProblemeEnrichi>;
    }
  >();
  for (const d of brut.detectedItems ?? []) {
    const type = (d.richResultType ?? "inconnu").slice(0, 80);
    const c = parType.get(type) ?? {
      elements: 0,
      valides: 0,
      erreurs: 0,
      avertissements: 0,
      problemes: new Map<string, ProblemeEnrichi>(),
    };
    parType.set(type, c);
    for (const item of d.items ?? []) {
      let enErreur = false;
      for (const p of item.issues ?? []) {
        if (p.severity !== "ERROR" && p.severity !== "WARNING") continue;
        const gravite = p.severity === "ERROR" ? "erreur" : "avertissement";
        if (gravite === "erreur") {
          c.erreurs++;
          enErreur = true;
        } else c.avertissements++;
        const message = (p.issueMessage ?? "").slice(0, MESSAGE_MAX);
        c.problemes.set(`${gravite}|${message}`, { gravite, message });
      }
      c.elements++;
      if (!enErreur) c.valides++;
    }
  }
  const lignes = [...parType].map(([type, c]): LigneEnrichie => {
    // Les erreurs d'abord : ce sont les avertissements qui partent si ça déborde.
    const problemes = [...c.problemes.values()].sort((a, b) => b.gravite.localeCompare(a.gravite));
    while (Buffer.byteLength(JSON.stringify(problemes)) > TAILLE_MAX_PROBLEMES) problemes.pop();
    return { ...c, type, problemes };
  });
  if (lignes.length === 0) {
    lignes.push({
      type: TYPE_AUCUN,
      elements: 0,
      valides: 0,
      erreurs: 0,
      avertissements: 0,
      problemes: [],
    });
  }
  return { verdict: brut.verdict?.slice(0, 40) ?? null, lignes };
}

/** Vrai seulement si les deux canoniques sont connues et pointent vers des pages différentes. */
export function canoniqueDivergente(
  google: string | null | undefined,
  declaree: string | null | undefined,
): boolean {
  if (!google || !declaree) return false;
  const norm = (u: string) => {
    try {
      const x = new URL(u);
      return `${x.host}${x.pathname.replace(/\/+$/, "")}`;
    } catch {
      return u.replace(/\/+$/, "");
    }
  };
  return norm(google) !== norm(declaree);
}

export function lireEnrichisBrut(v: string | undefined): ResumeEnrichi[] | null {
  if (!v) return null;
  try {
    const p = JSON.parse(v) as unknown;
    return Array.isArray(p) ? (p as ResumeEnrichi[]) : null;
  } catch {
    return null;
  }
}
