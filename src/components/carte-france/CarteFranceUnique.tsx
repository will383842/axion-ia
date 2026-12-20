/**
 * LA carte de France de la refonte 2027, au style de la page apporteurs d'affaires (section « Qui est dans votre
 * région ? ») : fond clair, terre abricot, repères en anneau (plein terracotta = une personne présente), pastilles
 * à droite (dessous sur mobile). Rendu partagé : `CarteSocle` (interface de calques), aussi utilisé par `CarteRegions`.
 * - `usage="regions"` : les pastilles sont les liens vers les treize régions ; aucune notion de présence ni de place
 *   libre, aucune légende (rien d'affirmé sur une présence) ; cinq territoires d'outre-mer en liens ;
 * - `usage="collaborateurs"` : présence tirée des fiches publiées (jamais écrite ici) ; aucune légende ni « place libre »
 *   (pages tournées vers les clients : une région sans fiche reste neutre) ; les personnes en pastilles.
 * Composant SERVEUR, aucun JavaScript client, aucune feuille dédiée. Pastilles et liens ≥ 44 px, texte ≥ 16 px.
 */
import { estPlacable } from "@/components/equipe/carte-donnees";
import {
  REGIONS_DROM_REF,
  REGIONS_METROPOLE_REF,
  regionDuDepartement,
} from "@/lib/carte-france/referentiel";
import { codeDepartementConnu } from "@/lib/equipe/presence";
import type { FichePublique } from "@/lib/equipe";

import {
  CarteSocle,
  type EncartOutreMer,
  type Pastille,
  type PersonnePastille,
  type Repere,
} from "./CarteSocle";

const adresse = (href: string): string => `/fr${href}`;
const METROPOLE = REGIONS_METROPOLE_REF;

function territoires(presents: ReadonlySet<string>, avecEtat: boolean): EncartOutreMer[] {
  return REGIONS_DROM_REF.flatMap((r) =>
    r.departements.map((code) => ({
      code,
      href: adresse(`/implantations/${r.slug}`),
      present: avecEtat && presents.has(code),
    })),
  );
}

function Regions() {
  const reperes: Repere[] = METROPOLE.map((r) => ({
    slug: r.slug,
    zone: r.slug,
    present: false,
    libelle: r.nom,
  }));
  const pastilles: Pastille[] = METROPOLE.map((r) => ({
    slug: r.slug,
    nom: r.nom,
    etat: "neutre",
    href: adresse(`/implantations/${r.slug}`),
  }));
  return (
    <CarteSocle
      grande
      ariaLabel="Carte de France : les treize régions"
      reperes={reperes}
      pastilles={pastilles}
      personnes={[]}
      outreMer={territoires(new Set(), false)}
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
    const region = regionDuDepartement(code);
    if (region?.type === "metropole")
      parRegion.set(region.slug, [...(parRegion.get(region.slug) ?? []), f]);
    else if (region) drom.add(code);
  }
  const presentes = METROPOLE.filter((r) => parRegion.has(r.slug)).length;
  const reperes: Repere[] = METROPOLE.map((r) => {
    const present = parRegion.has(r.slug);
    return {
      slug: r.slug,
      zone: r.slug,
      present,
      libelle: present ? `${r.nom} : déjà présent` : r.nom,
    };
  });
  const pastilles: Pastille[] = METROPOLE.map((r) => {
    const present = parRegion.has(r.slug);
    return {
      slug: r.slug,
      nom: r.nom,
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
    <CarteSocle
      grande
      ariaLabel={`Carte de France : ${presentes} région${presentes > 1 ? "s" : ""} avec un collaborateur déjà présent`}
      reperes={reperes}
      pastilles={pastilles}
      personnes={personnes}
      outreMer={territoires(drom, true)}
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
