/**
 * LA carte de France de la refonte 2027, au style de la page apporteurs d'affaires (section « Qui est dans votre
 * région ? ») : fond clair, terre abricot, repères en anneau (plein terracotta = une personne présente), pastilles
 * à droite (dessous sur mobile). Rendu partagé : `CarteStyleApporteurs`, aussi utilisé par `CarteRegions`.
 * - `usage="regions"` : les pastilles sont les liens vers les treize régions ; aucune notion de présence ni de place
 *   libre, aucune légende (rien d'affirmé sur une présence) ; cinq territoires d'outre-mer en liens ;
 * - `usage="collaborateurs"` : présence tirée des fiches publiées (jamais écrite ici) ; aucune légende ni « place libre »
 *   (pages tournées vers les clients : une région sans fiche reste neutre) ; les personnes en pastilles.
 * Composant SERVEUR, aucun JavaScript client, aucune feuille dédiée. Pastilles et liens ≥ 44 px, texte ≥ 16 px.
 */
import { REGIONS } from "@/content/regions";
import { estPlacable } from "@/components/equipe/carte-donnees";
import { TERRITOIRES_DROM } from "@/components/equipe/outre-mer-donnees";
import { projeter } from "@/lib/equipe/geo";
import { codeDepartementConnu } from "@/lib/equipe/presence";
import type { FichePublique } from "@/lib/equipe";

import {
  CarteStyleApporteurs,
  type Pastille,
  type PersonnePastille,
  type Repere,
  type TerritoireCarte,
} from "./CarteStyleApporteurs";

const adresse = (href: string): string => `/fr${href}`;
const METROPOLE = REGIONS.filter((r) => r.type === "metropole");

function positionRegion(lat: number, lon: number): { x: number; y: number } | null {
  const p = projeter(lat, lon);
  return p ? { x: p.x, y: p.y } : null;
}

function territoires(presents: ReadonlySet<string>, avecEtat: boolean): TerritoireCarte[] {
  return TERRITOIRES_DROM.map((t) => ({
    code: t.code,
    nom: t.nom,
    silhouette: t.silhouette,
    href: adresse(`/implantations/${t.region}`),
    present: avecEtat && presents.has(t.code),
  }));
}

function Regions() {
  const reperes: Repere[] = METROPOLE.flatMap((r) => {
    const p = positionRegion(r.geo.lat, r.geo.lon);
    return p ? [{ slug: r.slug, ...p, present: false, libelle: r.nameFr }] : [];
  });
  const pastilles: Pastille[] = METROPOLE.map((r) => ({
    slug: r.slug,
    nom: r.nameFr,
    etat: "neutre",
    href: adresse(`/implantations/${r.slug}`),
  }));
  return (
    <CarteStyleApporteurs
      grande
      ariaLabel="Carte de France : les treize régions"
      reperes={reperes}
      pastilles={pastilles}
      personnes={[]}
      territoires={territoires(new Set(), false)}
      libelleListe="Régions"
    />
  );
}

function Collaborateurs({
  fiches,
  hrefFiche,
}: {
  fiches: ReadonlyArray<FichePublique>;
  hrefFiche: (slug: string) => string;
}) {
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
  const reperes: Repere[] = METROPOLE.flatMap((r) => {
    const p = positionRegion(r.geo.lat, r.geo.lon);
    const present = parRegion.has(r.slug);
    return p
      ? [
          {
            slug: r.slug,
            ...p,
            present,
            libelle: present ? `${r.nameFr} : déjà présent` : r.nameFr,
          },
        ]
      : [];
  });
  const pastilles: Pastille[] = METROPOLE.map((r) => {
    const present = parRegion.has(r.slug);
    return {
      slug: r.slug,
      nom: r.nameFr,
      etat: present ? "present" : "neutre",
      ...(present ? { precision: " : déjà présent" } : {}),
    };
  });
  const personnes: PersonnePastille[] = METROPOLE.flatMap((r) =>
    (parRegion.get(r.slug) ?? []).map((f) => ({
      slug: f.slug,
      texte: f.ville ? `${f.nom} · ${f.ville}` : f.nom,
      href: hrefFiche(f.slug),
    })),
  );
  return (
    <CarteStyleApporteurs
      grande
      ariaLabel={`Carte de France : ${presentes} région${presentes > 1 ? "s" : ""} avec un collaborateur déjà présent`}
      reperes={reperes}
      pastilles={pastilles}
      personnes={personnes}
      territoires={territoires(drom, true)}
      libelleListe="Régions"
    />
  );
}

export type PropsCarteFranceUnique =
  | { usage: "regions" }
  | {
      usage: "collaborateurs";
      fiches: ReadonlyArray<FichePublique>;
      hrefFiche?: (slug: string) => string;
      /** Conservé pour compatibilité : la liste complète est celle des pastilles. */
      hrefListe?: string;
    };

export function CarteFranceUnique(props: PropsCarteFranceUnique) {
  if (props.usage === "regions") return <Regions />;
  return (
    <Collaborateurs
      fiches={props.fiches}
      hrefFiche={props.hrefFiche ?? ((slug) => `/fr/equipe/${slug}`)}
    />
  );
}
