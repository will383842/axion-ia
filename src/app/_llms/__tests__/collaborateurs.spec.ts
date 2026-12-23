// @vitest-environment node
/**
 * [LLMS-1] Les collaborateurs dans `llms.txt` : filtre du plan du site, format de la norme, plafond de 30 lignes.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  actif: true,
  membres: [] as unknown[],
  hubs: [] as unknown[],
  arrivees: new Map<string, Date>(),
  indexables: true,
  generiques: [] as unknown[],
  panne: false,
}));
vi.mock("@/lib/equipe/provisoire-lecture", () => ({
  generiquesIndexables: async () => h.indexables,
  listFichesProvisoires: async () => {
    if (h.panne) throw new Error("base");
    return h.generiques;
  },
}));
vi.mock("@/lib/equipe/hubs-type-lecture", () => ({ lireHubsIndexables: async () => h.hubs }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  interrupteurEquipeActif: async (cle: string) => cle === "equipe.llms_collaborateurs" && h.actif,
}));
vi.mock("@/lib/equipe/collaborateurs", () => ({
  listPublishedMembers: async () => h.membres,
  lireArriveesParSlug: async () => h.arrivees,
}));

import type { MembrePublic } from "@/lib/equipe/depuis-membre";
import {
  collaborateursPourLlms,
  hubsTypePourLlms,
  sectionCollaborateursLlms,
} from "../collaborateurs";

const SITE = "https://axion-ia.com";
const LIEN_NORME = /^- \[[^\]]+\]\(https:\/\/axion-ia\.com[^)\s]*\): \S/;

const membre = (p: Partial<MembrePublic> & { slug: string }): MembrePublic => ({
  category: "developpeur",
  firstName: p.slug.charAt(0).toUpperCase() + p.slug.slice(1),
  organizationName: null,
  jobTitle: "Développeuse",
  headline: "Elle construit des outils pour les TPE.",
  bioMd: "x".repeat(320),
  skills: ["a", "b", "c"],
  languages: [],
  categoryAnswers: null,
  questionnaireVersion: null,
  linkedinUrl: null,
  websiteUrl: "https://exemple.fr",
  citySlug: null,
  afficherVille: true,
  departmentCode: null,
  locationLabel: null,
  latitude: null,
  longitude: null,
  showOnMap: false,
  photoKind: "reelle",
  photoUrl256: "https://x/256.avif",
  photoUrl1024: "https://x/1024.avif",
  photoAlt: null,
  photoConsentAt: new Date("2026-10-01"),
  linkedinConsentAt: null,
  publishedAt: new Date("2026-11-01"),
  updatedAt: new Date("2026-11-02"),
  ...p,
});

const lettres = "abcdefghijklmnopqrstuvwxyz".split("");
const nom = (i: number) => `${lettres[Math.floor(i / 26)]}${lettres[i % 26]}ne`;

beforeEach(() => {
  h.actif = true;
  h.membres = [];
  h.hubs = [];
  h.arrivees = new Map();
  h.indexables = true;
  h.generiques = [];
  h.panne = false;
});

describe("pages génériques dans llms", () => {
  const generique = (slug: string, ville: string | null = null) => ({
    slug,
    prenom: "Marie",
    departementCode: "38",
    ville,
    signeAt: new Date("2026-12-14T10:00:00Z"),
    provisoireEnLigneAt: new Date("2026-12-15T10:00:00Z"),
  });

  it("ajoutées, avec « depuis » tiré de la contresignature et la ville seulement si la lecture la rend", async () => {
    h.generiques = [generique("marie-isere"), generique("marie-grenoble", "Grenoble")];
    const l = await collaborateursPourLlms();
    expect(l).toHaveLength(2);
    const sans = l.find((x) => x.slug === "marie-isere")!;
    expect(sans).toMatchObject({ prenom: "Marie", departement: "38", depuis: "décembre 2026" });
    expect(sans.ville).toBeUndefined();
    expect(l.find((x) => x.slug === "marie-grenoble")?.ville).toBe("Grenoble");
    const t = sectionCollaborateursLlms(l, SITE, 30);
    expect(t).toContain("https://axion-ia.com/fr/equipe/marie-isere)");
  });

  it("coupe-circuit : aucune page générique", async () => {
    h.indexables = false;
    h.generiques = [generique("marie-isere")];
    expect(await collaborateursPourLlms()).toEqual([]);
  });

  it("interrupteur llms éteint : aucune page générique", async () => {
    h.actif = false;
    h.generiques = [generique("marie-isere")];
    expect(await collaborateursPourLlms()).toEqual([]);
  });

  it("pas de doublon d'adresse avec une page définitive", async () => {
    h.membres = [membre({ slug: "camille" })];
    h.generiques = [generique("camille")];
    expect((await collaborateursPourLlms()).map((x) => x.slug)).toEqual(["camille"]);
  });

  it("lecture des génériques en panne : la liste des définitives reste", async () => {
    h.membres = [membre({ slug: "camille" })];
    h.panne = true;
    expect((await collaborateursPourLlms()).map((x) => x.slug)).toEqual(["camille"]);
  });
});

describe("collaborateursPourLlms", () => {
  it("interrupteur éteint : liste vide, la base n'est pas lue", async () => {
    h.actif = false;
    h.membres = [membre({ slug: "camille" })];
    expect(await collaborateursPourLlms()).toEqual([]);
  });

  it("fiche pauvre présente aussi (jamais cachée) ; ordre alphabétique des prénoms", async () => {
    h.membres = [
      membre({ slug: "zoe" }),
      membre({
        slug: "pauvre",
        photoKind: "avatar",
        photoConsentAt: null,
        bioMd: null,
        skills: [],
        websiteUrl: null,
        photoUrl256: null,
        photoUrl1024: null,
      }),
      membre({ slug: "camille" }),
    ];
    const l = await collaborateursPourLlms();
    expect(l.map((x) => x.slug)).toEqual(["camille", "pauvre", "zoe"]);
  });
});

describe("mention « depuis » dans llms", () => {
  it("seulement pour une personne contresignée, mois et année", async () => {
    h.membres = [
      membre({ slug: "camille", category: "apporteur" }),
      membre({ slug: "zoe", category: "apporteur" }),
    ];
    h.arrivees = new Map([["camille", new Date("2026-12-14T10:00:00Z")]]);
    const l = await collaborateursPourLlms();
    expect(l.find((x) => x.slug === "camille")?.depuis).toBe("décembre 2026");
    expect(l.find((x) => x.slug === "zoe")?.depuis).toBeUndefined();
    const t = sectionCollaborateursLlms(l, SITE, 30);
    expect(t).toContain("d'Axion-IA.com depuis décembre 2026)");
    expect(t).not.toContain("depuis décembre 2026) ; fait connaître");
    expect(t).not.toMatch(/réseau/i);
    h.arrivees = new Map();
  });
});

describe("sectionCollaborateursLlms", () => {
  const trois = () =>
    Array.from({ length: 3 }, (_, i) => ({
      slug: nom(i),
      titre: `${nom(i)}, Axion-IA.com`,
      genre: "collaboratrice" as const,
    }));

  it("liste vide : rien", () => {
    expect(sectionCollaborateursLlms([], SITE, 30)).toBe("");
  });

  it("format de la norme, titre de section et phrase de la ville, mot pour mot", () => {
    const liste = trois().map((c) => ({
      ...c,
      prenom: c.slug,
      ville: "Nantes",
      departement: "44",
    }));
    const t = sectionCollaborateursLlms(liste, SITE, 30);
    const lignes = t.trim().split("\n");
    expect(lignes[0]).toBe("## Collaboratrices et collaborateurs d'Axion-IA.com");
    expect(lignes[1]).toBe("");
    expect(lignes[2]).toBe(
      "- [L’équipe Axion-IA.com](https://axion-ia.com/fr/equipe): voici l’équipe Axion-IA.com, fondée et dirigée par Williams Jullin : ses collaborateurs partout en France, avec la carte ; chaque personne fait partie de l’équipe, même si elle exerce sous son propre statut professionnel.",
    );
    expect(lignes).toContain("### Pays de la Loire");
    const phrase = lignes.filter((l) => l.startsWith("- À Nantes"));
    expect(phrase).toHaveLength(1);
    expect(phrase[0]).toContain(
      "[aane](https://axion-ia.com/fr/equipe/aane) (collaboratrice d'Axion-IA.com), [abne]",
    );
    expect(phrase[0]).toMatch(/ et \[acne\]/);
    for (const l of lignes.filter((x) => x.startsWith("- ["))) expect(l).toMatch(LIEN_NORME);
  });

  it("31 fiches : llms.txt liste les villes sans les personnes, llms-full.txt les nomme toutes", () => {
    const liste = Array.from({ length: 31 }, (_, i) => ({
      slug: nom(i),
      titre: `${nom(i)}, Axion-IA.com`,
      genre: "collaborateur" as const,
      ville: `Ville${i}`,
      departement: "44",
    }));
    const court = sectionCollaborateursLlms(liste, SITE, 30).trim().split("\n");
    expect(court.filter((l) => l.includes(`/fr/equipe/${nom(0)})`))).toHaveLength(0);
    expect(court.some((l) => l.includes("/fr/equipe/mise-en-relation"))).toBe(true);
    const complet = sectionCollaborateursLlms(liste, SITE, Infinity).trim().split("\n");
    expect(complet.filter((l) => l.includes("peuvent contacter"))).toHaveLength(31);
  });

  it("aucun mot interdit côté client", () => {
    const t = sectionCollaborateursLlms(trois(), SITE, 30);
    expect(t).not.toMatch(/indépendant|freelance|apporteur d['’]affaires|implantations|linkedin/i);
  });
});

describe("F2 : hubs par type dans llms.txt", () => {
  const HUB = {
    hubSlug: "mise-en-relation",
    type: {
      titreHub: "Les collaborateurs d’Axion-IA.com qui vous mettent en relation",
      phraseHub: "Ils vous présentent à Axion-IA.com, qui réalise la mission.",
    },
  };

  it("`equipe.llms_collaborateurs` éteint : aucun hub", async () => {
    h.actif = false;
    h.hubs = [HUB];
    expect(await hubsTypePourLlms()).toEqual([]);
  });

  it("allumé : les hubs indexables (N ≥ 2) seulement, ligne à la norme, après la liste", async () => {
    h.hubs = [HUB];
    const hubs = await hubsTypePourLlms();
    const t = sectionCollaborateursLlms(
      [{ slug: "aane", titre: "aane", genre: "collaboratrice" }],
      SITE,
      30,
      hubs,
    );
    const lignes = t.trim().split("\n");
    expect(lignes[3]).toBe(
      "- [Les collaborateurs d’Axion-IA.com qui vous mettent en relation](https://axion-ia.com/fr/equipe/mise-en-relation): Ils vous présentent à Axion-IA.com, qui réalise la mission.",
    );
    expect(lignes[3]).toMatch(LIEN_NORME);
    expect(lignes[3]).not.toMatch(/réseau|apporteur/i);
  });
});

describe("version courte : les génériques ne font pas disparaître les définitives (D8)", () => {
  const ligne = (i: number, provisoire: boolean) => ({
    slug: nom(i),
    prenom: nom(i),
    departement: "38",
    titre: nom(i),
    genre: "collaborateur" as const,
    ...(provisoire ? { generique: true } : {}),
  });
  const liste = (d: number, g: number) => [
    ...Array.from({ length: d }, (_, i) => ligne(i, false)),
    ...Array.from({ length: g }, (_, i) => ligne(100 + i, true)),
  ];
  const liens = (t: string) => [...t.matchAll(/\/fr\/equipe\/([a-z]+ne)\)/g)].map((x) => x[1]);

  it("20 définitives + 11 génériques : les 20 noms restent", () => {
    const noms = liens(sectionCollaborateursLlms(liste(20, 11), SITE, 30));
    for (let i = 0; i < 20; i += 1) expect(noms).toContain(nom(i));
    expect(noms).toHaveLength(30);
  });

  it("définitives seules au-delà du maximum : comportement inchangé (aucun nom)", () => {
    expect(liens(sectionCollaborateursLlms(liste(31, 2), SITE, 30))).toEqual([]);
  });

  it("sans plafond atteint (llms-full) : tout le monde est nommé", () => {
    expect(liens(sectionCollaborateursLlms(liste(20, 11), SITE, Infinity))).toHaveLength(31);
  });

  it("les pages génériques lues sont marquées comme telles", async () => {
    h.generiques = [
      {
        slug: "marie-isere",
        prenom: "Marie",
        departementCode: "38",
        ville: null,
        signeAt: new Date("2026-12-14T10:00:00Z"),
        provisoireEnLigneAt: new Date("2026-12-15T10:00:00Z"),
      },
    ];
    expect((await collaborateursPourLlms())[0]).toMatchObject({ generique: true });
  });
});
