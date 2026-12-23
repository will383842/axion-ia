// Axion-IA.com intervient dans TOUTE la France : la carte n'affiche jamais un nombre de régions,
// qui ferait croire à une zone limitée. Fiches FICTIVES.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import type { FichePublique } from "@/lib/equipe";
import { composerPresenceRegions } from "@/lib/equipe/presence-par-region";

import { CarteFranceUnique } from "../CarteFranceUnique";
import { proprietesUsage, type PropsUsage } from "../usages";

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

const CAS: ReadonlyArray<{ nom: string; props: PropsUsage; titre: RegExp; libelles: string[] }> = [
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
  it.each(CAS)("$nom", ({ props, titre, libelles }) => {
    const p = proprietesUsage(props);
    expect(p.titre).toMatch(titre);
    expect((p.compteurs ?? []).map((c) => c.libelle)).toEqual(libelles);

    const html = renderToStaticMarkup(<CarteFranceUnique {...props} />);
    const rendus = [...html.matchAll(/<dt[^>]*>([^<]*)<\/dt>/g)].map((m) => m[1]);
    expect(rendus).toEqual(libelles);
    for (const l of rendus) expect(l).not.toMatch(/r[ée]gion/i);
    // Ni chiffre ni « treize » devant « régions », où que ce soit dans le rendu.
    expect(html).not.toMatch(/(?:\d|treize)\s+(?:grandes\s+)?r[ée]gions?/i);
  });
});
