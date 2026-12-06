import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { fichePublique } from "@/lib/equipe";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { CAMILLE_V2, type FicheV2Fixture } from "@/lib/equipe/__fixtures__/camille-v2";
import { THOMAS_V2 } from "@/lib/equipe/__fixtures__/thomas-v2";
import { ProfilCollaborateur } from "../ProfilCollaborateur";

// BlocAvis est un composant serveur asynchrone (lecture des avis) : hors de portée du rendu de test.
vi.mock("@/components/reviews/BlocAvis", () => ({ BlocAvis: () => null }));

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as object)} />
  ),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: string; children?: unknown }) => (
    <a href={href} {...(props as object)}>
      {children as never}
    </a>
  ),
}));

const D = new Date("2026-11-01T10:00:00Z");

function membre(
  f: FicheV2Fixture,
  ajouts: Record<string, string> = {},
  sur: Partial<MembrePublic> = {},
) {
  return {
    slug: f.prenom.toLowerCase(),
    category: "apporteur",
    firstName: f.prenom,
    organizationName: null,
    jobTitle: f.jobTitle,
    headline: null,
    bioMd: f.bioMd,
    skills: [],
    languages: [...f.languages],
    categoryAnswers: {
      commun: f.categoryAnswers.commun,
      categorie: { ...f.categoryAnswers.categorie, ...ajouts },
    },
    questionnaireVersion: "v2",
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: f.ville.toLowerCase(),
    afficherVille: true,
    departmentCode: f.departementCode,
    locationLabel: f.ville,
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "avatar",
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoConsentAt: null,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
    ...sur,
  } as MembrePublic;
}

function rendre(m: MembrePublic, anneeArrivee?: number) {
  const { fiche, contenu } = ficheDepuisMembre(
    m,
    anneeArrivee !== undefined ? { anneeArrivee } : {},
  );
  const vue = render(<ProfilCollaborateur fiche={fichePublique(fiche)!} contenu={contenu} />);
  const c = vue.container;
  const titres = (n: string) =>
    Array.from(c.querySelectorAll(n)).map((h) => (h.textContent ?? "").replace(/\s+/g, " ").trim());
  return { c, h2: titres("h2"), h3: titres("h3"), h4: titres("h4") };
}

const TITRES_RELATION = [
  "Comment se passe la mise en relation",
  "1. Vous écrivez à Axion-IA.com",
  "2. Axion-IA.com vous répond",
  "3. Axion-IA.com réalise l'accompagnement",
];

describe("GAB-4b : sections de la personne (2)", () => {
  it("camille-v2 : titres exacts, ordre de SECTIONS_PAGE (pourquoi, zone, région, terrain, mise en relation)", () => {
    const r = rendre(
      membre(CAMILLE_V2, {
        region_aime: "Les Monts du Lyonnais, le dimanche.\n\nEt le marché de la Croix-Rousse.",
        terrain_temps_perdu: "On perd un temps fou sur les devis.",
        terrain_comprendre: "Je voudrais juste comprendre.",
      }),
    );
    expect(r.h2).toEqual(
      expect.arrayContaining([
        "Pourquoi Camille a choisi de travailler avec Axion-IA.com",
        "Ce que Camille aime dans sa région",
        "Ce que Camille entend sur le terrain",
        "Comment se passe la mise en relation",
      ]),
    );
    const ordre = Array.from(r.c.querySelectorAll("section[id]")).map((s) => s.id);
    const suite = ordre.filter((i) =>
      ["pourquoi-axion", "zone", "region-aime", "terrain", "mise-en-relation"].includes(i),
    );
    expect(suite).toEqual(["pourquoi-axion", "zone", "region-aime", "terrain", "mise-en-relation"]);
    expect(r.h3).toEqual(expect.arrayContaining(TITRES_RELATION.slice(1)));
  });

  it("pourquoi_axion : un seul texte en paragraphes, sans H3", () => {
    const r = rendre(
      membre(CAMILLE_V2, { pourquoi_axion: "Premier paragraphe.\n\nSecond paragraphe." }),
    );
    const s = r.c.querySelector("#pourquoi-axion")!;
    expect(s.querySelectorAll("h3")).toHaveLength(0);
    expect(s.querySelectorAll("p[data-origine='personne']")).toHaveLength(2);
  });

  it("region_aime vide : H2 absent", () => {
    const r = rendre(membre(CAMILLE_V2, { region_aime: "" }));
    expect(r.h2.some((t) => t.startsWith("Ce que Camille aime"))).toBe(false);
    expect(r.c.querySelector("#region-aime")).toBeNull();
  });

  it("trois terrain_* vides : H2 absent", () => {
    const r = rendre(membre(CAMILLE_V2, { terrain_phrase: "" }));
    expect(r.h2.some((t) => t.includes("entend sur le terrain"))).toBe(false);
    expect(r.c.querySelector("#terrain")).toBeNull();
  });

  it("citations identiques aux réponses, en blockquote", () => {
    const ajouts = {
      terrain_phrase: "L'IA, c'est pour les grandes entreprises, pas pour nous.",
      terrain_temps_perdu: "On perd un temps fou.",
      terrain_comprendre: "Je voudrais comprendre.",
    };
    const r = rendre(membre(CAMILLE_V2, ajouts));
    const cits = Array.from(r.c.querySelectorAll("#terrain blockquote")).map((b) => b.textContent);
    expect(cits).toEqual(Object.values(ajouts));
    for (const b of Array.from(r.c.querySelectorAll("#terrain blockquote"))) {
      expect(b.getAttribute("data-origine")).toBe("personne");
    }
  });

  it("mise en relation : trois étapes fixes, aucun délai, aucun mot interdit", () => {
    const r = rendre(membre(THOMAS_V2));
    const t = r.c.textContent ?? "";
    expect(t).toContain(
      "Depuis cette page, avec le bouton « Écrire à Axion-IA.com », ou en réservant un appel.",
    );
    expect(t).toContain("Axion-IA.com prend contact avec vous et organise un premier échange.");
    expect(t).toContain("L'offre et le travail sont ceux d'Axion-IA.com.");
    for (const mot of ["recommande", "informé", "transmis", "sous 24"]) {
      expect(t).not.toContain(mot);
    }
  });
});
