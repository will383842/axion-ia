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
