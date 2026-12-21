/**
 * Données des deux usages « vitrine » de la carte (régions ; collaborateurs présents), traduites en propriétés de
 * `CarteFranceUnique`. Aucune notion de dessin ici : tout part vers le composant central.
 */
import { REGIONS } from "@/content/regions";
import { estPlacable } from "@/components/equipe/carte-donnees";
import { TERRITOIRES_DROM } from "@/components/equipe/outre-mer-donnees";
import { projeter } from "@/lib/equipe/geo";
import { codeDepartementConnu } from "@/lib/equipe/presence";
import type { FichePublique } from "@/lib/equipe";

import type { EncartOutreMer, ItemListeCarte, PropsCarteGenerique, RepereCarte } from "./types";

export type PropsUsage =
  | { usage: "regions" }
  | {
      usage: "collaborateurs";
      fiches: ReadonlyArray<FichePublique>;
      hrefFiche?: (slug: string) => string;
      /** Conservé pour compatibilité : la liste complète est celle des pastilles. */
      hrefListe?: string;
    };

export const estUsage = (p: unknown): p is PropsUsage =>
  typeof p === "object" && p !== null && "usage" in p;

const adresse = (href: string): string => `/fr${href}`;
const METROPOLE = REGIONS.filter((r) => r.type === "metropole");

function position(lat: number, lon: number): { x: number; y: number } | null {
  const p = projeter(lat, lon);
  return p ? { x: p.x, y: p.y } : null;
}

function outreMer(presents: ReadonlySet<string>, avecEtat: boolean): EncartOutreMer[] {
  return TERRITOIRES_DROM.map((t) => ({
    code: t.code,
    nom: t.nom,
    silhouette: t.silhouette,
    href: adresse(`/implantations/${t.region}`),
    present: avecEtat && presents.has(t.code),
  }));
}

function regions(): PropsCarteGenerique {
  const reperes: RepereCarte[] = METROPOLE.flatMap((r) => {
    const p = position(r.geo.lat, r.geo.lon);
    return p ? [{ id: r.slug, ...p, libelle: r.nameFr, etat: "neutre" as const }] : [];
  });
  const items: ItemListeCarte[] = METROPOLE.map((r) => ({
    id: r.slug,
    texte: r.nameFr,
    etat: "neutre",
    href: adresse(`/implantations/${r.slug}`),
  }));
  return {
    titre: "Carte de France : les treize régions",
    reperes,
    outreMer: outreMer(new Set(), false),
    attributs: { "data-carte-regions": "" },
    listes: [{ libelle: "Régions", items }],
  };
}

function collaborateurs(
  fiches: ReadonlyArray<FichePublique>,
  hrefFiche: (slug: string) => string,
): PropsCarteGenerique {
  const parRegion = new Map<string, FichePublique[]>();
  const drom = new Set<string>();
  for (const f of fiches.filter((x) => estPlacable(x))) {
    const code = codeDepartementConnu(f.departement);
    if (!code) continue;
    const region = METROPOLE.find((r) => r.departements.includes(code));
    if (region) parRegion.set(region.slug, [...(parRegion.get(region.slug) ?? []), f]);
    else if (TERRITOIRES_DROM.some((t) => t.code === code)) drom.add(code);
  }
  const presentes = METROPOLE.filter((r) => parRegion.has(r.slug)).length;
  const reperes: RepereCarte[] = METROPOLE.flatMap((r) => {
    const p = position(r.geo.lat, r.geo.lon);
    const present = parRegion.has(r.slug);
    return p
      ? [
          {
            id: r.slug,
            ...p,
            etat: present ? ("present" as const) : ("neutre" as const),
            libelle: present ? `${r.nameFr} : déjà présent` : r.nameFr,
          },
        ]
      : [];
  });
  const items: ItemListeCarte[] = METROPOLE.map((r) => {
    const present = parRegion.has(r.slug);
    return {
      id: r.slug,
      texte: r.nameFr,
      etat: present ? "present" : "neutre",
      ...(present ? { precision: " : déjà présent" } : {}),
    };
  });
  const personnes: ItemListeCarte[] = METROPOLE.flatMap((r) =>
    (parRegion.get(r.slug) ?? []).map((f) => ({
      id: f.slug,
      texte: f.ville ? `${f.nom} · ${f.ville}` : f.nom,
      href: hrefFiche(f.slug),
      etat: "neutre" as const,
    })),
  );
  return {
    titre: `Carte de France : ${presentes} région${presentes > 1 ? "s" : ""} avec un collaborateur déjà présent`,
    reperes,
    outreMer: outreMer(drom, true),
    attributs: { "data-carte-regions": "" },
    listes: [
      { libelle: "Régions", items },
      { libelle: "Collaborateurs présents", items: personnes },
    ],
  };
}

export function proprietesUsage(p: PropsUsage): PropsCarteGenerique {
  if (p.usage === "regions") return regions();
  return collaborateurs(p.fiches, p.hrefFiche ?? ((slug) => `/fr/equipe/${slug}`));
}
