// Axion-IA.com intervient dans TOUTE la France : la carte n'affiche jamais un nombre de régions,
// qui ferait croire à une zone limitée. Fiches FICTIVES.
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { ReseauFiche } from "@/components/equipe/ReseauFiche";
import { preparerCarte } from "@/components/equipe/carte-donnees";
import { PartoutEnFrance } from "@/components/equipe/visuels/PartoutEnFrance";
import { REGIONS } from "@/content/regions";
import type { FichePublique } from "@/lib/equipe";
import { composerPresenceRegions } from "@/lib/equipe/presence-par-region";
import { nomsRegions, villesPhares } from "@/lib/equipe/villes-phares";

import { CarteFranceUnique } from "../CarteFranceUnique";
import { proprietesUsage, type PropsUsage } from "../usages";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, ...p }: { href: string }) => <a href={href} {...(p as object)} />,
}));

/** Nombre de villes rendues par `villesPhares` : `null` = la vraie liste du dépôt. */
const limite = vi.hoisted(() => ({ villes: null as number | null }));
vi.mock("@/lib/equipe/villes-phares", async (importOriginal) => {
  const vrai = await importOriginal<typeof import("@/lib/equipe/villes-phares")>();
  return {
    ...vrai,
    villesPhares: (max?: number) => vrai.villesPhares(max).slice(0, limite.villes ?? undefined),
  };
});
afterEach(() => {
  limite.villes = null;
});

const fiche = (slug: string, departement: string) =>
  ({
    slug,
    nom: slug,
    departement,
    categorie: "apporteur",
    accord: "f",
    afficherSurCarte: true,
    estDirigeantPrincipal: false,
  }) as FichePublique;

const membre = (slug: string, departmentCode: string) => ({
  slug,
  category: "apporteur" as const,
  showOnMap: true,
  firstName: slug,
  departmentCode,
  afficherVille: false,
  citySlug: null,
  locationLabel: null,
});

const collaborateurs = (...f: FichePublique[]): PropsUsage => ({
  usage: "collaborateurs",
  fiches: f,
});
const presence = (...m: ReturnType<typeof membre>[]): PropsUsage => ({
  usage: "presence",
  presence: composerPresenceRegions(m),
});

/** Un membre fictif dans chacune des `n` premières régions de métropole. */
const unParRegion = (n: number) =>
  REGIONS.filter((r) => r.type === "metropole")
    .slice(0, n)
    .map((r, i) => membre(`m${i}`, r.departements[0]!));
const NB_METROPOLE = REGIONS.filter((r) => r.type === "metropole").length;

const libellesRendus = (html: string) =>
  [...html.matchAll(/<dt[^>]*>([^<]*)<\/dt>/g)].map((m) => m[1]);

interface Cas {
  nom: string;
  props: PropsUsage;
  titre: RegExp;
  libelles: string[];
  villes?: number;
}

const CAS: ReadonlyArray<Cas> = [
  {
    nom: "regions",
    props: { usage: "regions" },
    titre: /^Carte de France : toutes les régions$/,
    libelles: [],
  },
  {
    nom: "reference",
    props: { usage: "reference" },
    titre:
      /^Carte de France : Axion-IA\.com intervient dans toute la France, dont \d+ villes présentées ici$/,
    libelles: ["villes"],
  },
  {
    nom: "reference, une seule ville",
    props: { usage: "reference" },
    villes: 1,
    titre:
      /^Carte de France : Axion-IA\.com intervient dans toute la France, dont 1 ville présentée ici$/,
    libelles: ["ville"],
  },
  {
    nom: "reference, aucune ville",
    props: { usage: "reference" },
    villes: 0,
    titre: /^Carte de France : Axion-IA\.com intervient dans toute la France$/,
    libelles: [],
  },
  {
    nom: "presence, personne",
    props: presence(),
    titre: /^Carte de France : des places libres dans toute la France$/,
    libelles: ["places libres"],
  },
  {
    nom: "presence, deux régions",
    props: presence(membre("ana", "38"), membre("luc", "29")),
    titre:
      /^Carte de France : des collaborateurs déjà présents, des places libres dans toute la France$/,
    libelles: ["personnes", "places libres"],
  },
  {
    nom: "presence, un seul collaborateur",
    props: presence(membre("ana", "38")),
    titre:
      /^Carte de France : un collaborateur déjà présent, des places libres dans toute la France$/,
    libelles: ["personne", "places libres"],
  },
  {
    nom: "presence, une seule place libre",
    props: presence(...unParRegion(NB_METROPOLE - 1)),
    titre:
      /^Carte de France : des collaborateurs déjà présents, une place libre dans toute la France$/,
    libelles: ["personnes", "place libre"],
  },
  {
    nom: "presence, aucune place libre",
    props: presence(...unParRegion(NB_METROPOLE)),
    titre: /^Carte de France : des collaborateurs déjà présents dans toute la France$/,
    libelles: ["personnes", "place libre"],
  },
  {
    nom: "collaborateurs, une personne",
    props: collaborateurs(fiche("ana", "38")),
    titre: /^Carte de France : 1 personne d'Axion-IA\.com, qui intervient dans toute la France$/,
    libelles: ["personne", "rôle"],
  },
  {
    nom: "collaborateurs, trois régions dont l'outre-mer",
    props: collaborateurs(fiche("ana", "38"), fiche("luc", "29"), fiche("lia", "974")),
    titre:
      /^Carte de France : 3 personnes d'Axion-IA\.com, qui interviennent dans toute la France$/,
    libelles: ["personnes", "rôle"],
  },
];

describe("la carte ne compte jamais les régions", () => {
  it.each(CAS)("$nom", ({ props, titre, libelles, villes }) => {
    limite.villes = villes ?? null;
    const p = proprietesUsage(props);
    expect(p.titre).toMatch(titre);
    expect((p.compteurs ?? []).map((c) => c.libelle)).toEqual(libelles);

    const html = renderToStaticMarkup(<CarteFranceUnique {...props} />);
    const rendus = libellesRendus(html);
    expect(rendus).toEqual(libelles);
    for (const l of rendus) expect(l).not.toMatch(/r[ée]gion/i);
    // Ni chiffre ni « treize » devant « régions », où que ce soit dans le rendu.
    expect(html).not.toMatch(/(?:\d|treize)\s+(?:grandes\s+)?r[ée]gions?/i);
  });
});

describe("les cartes qui passent leurs propres compteurs ne comptent jamais les régions", () => {
  const partout = () =>
    renderToStaticMarkup(
      <PartoutEnFrance
        surTitre="Partout en France"
        question="Où intervenons-nous ?"
        reponse="Texte de test."
        regions={nomsRegions()}
        villes={villesPhares()}
      />,
    );
  const membres = preparerCarte([fiche("ana", "38"), fiche("luc", "29")], [], {
    avecDirigeant: false,
  });
  const CARTES: ReadonlyArray<{
    nom: string;
    rendre: () => string;
    libelles: string[];
    villes?: number;
  }> = [
    { nom: "PartoutEnFrance", rendre: partout, libelles: ["villes"] },
    { nom: "PartoutEnFrance, une ville", rendre: partout, libelles: ["ville"], villes: 1 },
    { nom: "PartoutEnFrance, aucune ville", rendre: partout, libelles: [], villes: 0 },
    {
      nom: "ReseauFiche, avec membres",
      rendre: () => renderToStaticMarkup(<ReseauFiche carte={membres} />),
      libelles: ["personnes", "rôle"],
    },
    {
      nom: "ReseauFiche, sans membre",
      rendre: () => renderToStaticMarkup(<ReseauFiche />),
      libelles: ["villes"],
    },
    {
      nom: "ReseauFiche, sans membre, une ville",
      rendre: () => renderToStaticMarkup(<ReseauFiche />),
      libelles: ["ville"],
      villes: 1,
    },
  ];

  it.each(CARTES)("$nom", ({ rendre, libelles, villes }) => {
    limite.villes = villes ?? null;
    const html = rendre();
    expect(html).toContain('data-carte-france-unique=""');
    expect(libellesRendus(html)).toEqual(libelles);
    for (const l of libellesRendus(html)) expect(l).not.toMatch(/r[ée]gion/i);
    // Grille : deux colonnes jusqu'à deux compteurs (un seul compris) ; sans compteur, pas de liste vide.
    const grille = /<dl class="([^"]*)"/.exec(html)?.[1];
    if (libelles.length === 0) expect(grille).toBeUndefined();
    else expect(grille).toContain("grid-cols-[repeat(2,");
  });
});
