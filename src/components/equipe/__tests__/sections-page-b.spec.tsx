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
  "1. Vous écrivez à Camille depuis cette page",
  "2. Axion-IA.com vous envoie aussitôt un e-mail pour réserver une visio",
  "3. Axion-IA.com étudie votre besoin, fait la proposition et réalise le travail",
];

describe("GAB-4b : sections de la personne (2)", () => {
  it("camille-v2 : titres exacts, ordre de la maquette v4 (mise en relation, qui est, zone, terrain, pourquoi)", () => {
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
        "Ce que Camille entend sur le terrain",
        TITRES_RELATION[0],
      ]),
    );
    // « Ce que Camille aime dans sa région » n'a plus de section : le texte est dans « Qui est Camille ? ».
    expect(r.h2).not.toContain("Ce que Camille aime dans sa région");
    expect(r.c.querySelector("#presentation")?.textContent).toContain("Monts du Lyonnais");
    const ordre = Array.from(r.c.querySelectorAll("section[id]")).map((s) => s.id);
    const suite = ordre.filter((i) =>
      [
        "mise-en-relation",
        "presentation",
        "parcours",
        "secteurs",
        "zone",
        "terrain",
        "pourquoi-axion",
      ].includes(i),
    );
    expect(suite).toEqual([
      "mise-en-relation",
      "presentation",
      "parcours",
      "secteurs",
      "zone",
      "terrain",
      "pourquoi-axion",
    ]);
    expect(r.h3).toEqual(expect.arrayContaining(TITRES_RELATION.slice(1)));
  });

  it("pourquoi_axion : un texte d'une ligne devient jusqu'à trois cartes de couleurs différentes", () => {
    const r = rendre(
      membre(CAMILLE_V2, {
        pourquoi_axion:
          "On commence par mesurer. Le travail est fait, pas seulement expliqué. Une start-up française qui parle simplement.",
      }),
    );
    const cartes = Array.from(r.c.querySelectorAll("#pourquoi-axion li.rs"));
    expect(cartes.map((c) => c.className.match(/\br[123]\b/)?.[0])).toEqual(["r1", "r2", "r3"]);
    expect(cartes.map((c) => c.textContent)).toEqual([
      "On commence par mesurer.",
      "Le travail est fait, pas seulement expliqué.",
      "Une start-up française qui parle simplement.",
    ]);
  });

  it("pourquoi_axion : un seul texte en paragraphes, sans H3", () => {
    const r = rendre(
      membre(CAMILLE_V2, { pourquoi_axion: "Premier paragraphe.\n\nSecond paragraphe." }),
    );
    const s = r.c.querySelector("#pourquoi-axion")!;
    expect(s.querySelectorAll("h3")).toHaveLength(0);
    expect(s.querySelectorAll("p[data-origine='personne']")).toHaveLength(2);
  });

  it("region_aime vide : aucun texte de région dans « Qui est Camille ? »", () => {
    const r = rendre(membre(CAMILLE_V2, { region_aime: "Les Monts du Lyonnais." }));
    expect(r.c.querySelector("#presentation")?.textContent).toContain("Monts du Lyonnais");
    const sans = rendre(membre(CAMILLE_V2, { region_aime: "" }));
    expect(sans.c.querySelector("#presentation")?.textContent).not.toContain("Monts du Lyonnais");
    expect(sans.c.querySelector("#region-aime")).toBeNull();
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
      "Votre message arrive chez Axion-IA.com, qui vous répond et vous rappelle. Thomas peut en être informé",
    );
    expect(t).toContain("Ou réservez-la directement, si vous préférez.");
    expect(t).toContain("Thomas reste un visage connu, près de chez vous.");
    expect(t).toContain(
      "Thomas vous met en relation ; Axion-IA.com fait la proposition et réalise l'accompagnement.",
    );
    // La section vient juste après les chiffres, avant « Qui est Thomas ? ».
    const ordre = Array.from(r.c.querySelectorAll("section[id]")).map((s) => s.id);
    expect(ordre.indexOf("mise-en-relation")).toBeLessThan(ordre.indexOf("presentation"));
    const sansPhrase = t.replace(
      /Votre message arrive chez Axion-IA\.com, qui vous répond et vous rappelle\. \S+ peut en être informé(e|\(e\))?\./g,
      "",
    );
    for (const mot of ["recommande", "informé", "transmis", "sous 24"]) {
      expect(sansPhrase).not.toContain(mot);
    }
  });
});
