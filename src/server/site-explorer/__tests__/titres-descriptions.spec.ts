/** R10 : titres, descriptions et contenu (analyse pure + relevé). Fixtures inventées. */
import { describe, it, expect } from "vitest";
import {
  analyserTitresDescriptions,
  anneePerimee,
  CLE_TITRES_DESCRIPTIONS,
  estBourre,
  lireEtatTitres,
  modeleCommun,
  releverTitresDescriptions,
  titresDescriptionsActif,
  type PageMeta,
} from "../titres-descriptions";

const NOW = new Date("2026-12-16T03:00:00Z");
const VIDE = { titres: new Set<string>(), descriptions: new Set<string>() };
const DESC =
  "Une description inventée, assez longue pour rester dans les bornes conseillées par le guide.";

const page = (id: string, o: Partial<PageMeta> = {}): PageMeta => ({
  id,
  chemin: `/fr/exemple/${id}`,
  gabarit: `/fr/exemple/${id}`,
  famille: "contenu",
  titre: `Un titre inventé et assez long pour la page ${id}`,
  description: DESC,
  h1: `Titre principal ${id}`,
  ...o,
});

const VILLES = ["Brissac", "Valmont", "Orvaux", "Lescure", "Montvert", "Pradelle"];

describe("modeleCommun (micro-gabarit)", () => {
  it("titres qui ne diffèrent que par le nom de ville → modèle", () => {
    const m = modeleCommun(VILLES.map((v) => `Formation inventée à ${v} | Exemple`));
    expect(m).toBe("Formation inventée à … | Exemple");
  });
  it("ville composée de plusieurs mots : toujours un gabarit (≤ 3 mots variables)", () => {
    const m = modeleCommun([...VILLES, "Saint Jean Pont"].map((v) => `Atelier inventé ${v}`));
    expect(m).toBe("Atelier inventé …");
  });
  it("moins de 5 titres distincts → rien", () => {
    expect(modeleCommun(VILLES.slice(0, 4).map((v) => `Formation à ${v} | Exemple`))).toBeNull();
  });
  it("titres réellement différents → rien", () => {
    expect(
      modeleCommun([
        "Comprendre les agents en trois étapes",
        "Un guide pour choisir son outil",
        "Ce que change la mise à jour de mars",
        "Retour d'expérience sur un projet inventé",
        "Glossaire des termes courants",
      ]),
    ).toBeNull();
  });
  it("partie variable trop longue (> 3 mots) → rien", () => {
    expect(
      modeleCommun(VILLES.map((v) => `Formation ${v} avec un long texte propre à ${v} | Exemple`)),
    ).toBeNull();
  });
});

describe("anneePerimee et estBourre", () => {
  it("année passée → périmée ; année en cours ou plage qui l'atteint → non", () => {
    expect(anneePerimee("Le guide inventé 2025", 2026)).toBe(true);
    expect(anneePerimee("Le guide inventé 2026", 2026)).toBe(false);
    expect(anneePerimee("Tendances 2025-2027", 2026)).toBe(false);
    expect(anneePerimee("Modèle 12025 ou réf 20251", 2026)).toBe(false);
    expect(anneePerimee(null, 2026)).toBe(false);
  });
  it("même mot répété 3 fois (accents et casse ignorés) → bourrage ; mots outils ignorés", () => {
    expect(estBourre("Formation IA, formation Lyon, FORMATION pas chère")).toBe(true);
    expect(estBourre("Éligible, eligible et éligible")).toBe(true);
    expect(estBourre("Formation pour vous, pour nous, pour tous")).toBe(false);
    expect(estBourre("Formation IA à Lyon")).toBe(false);
  });
});

describe("analyserTitresDescriptions", () => {
  it("absents, longueurs, doublons du détecteur, année, bourrage : comptés par famille avec exemples", () => {
    const pages = [
      page("a", { titre: null }),
      page("b", { description: "  " }),
      page("c", { titre: "Court" }),
      page("d", { description: "Trop courte." }),
      page("e", { titre: "Le guide inventé des outils pratiques 2024" }),
      page("f", { h1: "Outils outils outils" }),
      page("g"),
    ];
    const e = analyserTitresDescriptions(
      pages,
      { titres: new Set(["g"]), descriptions: new Set(["g", "f"]) },
      NOW,
    );
    const d = e.familles["contenu"]!.defauts;
    expect(e.familles["contenu"]!.pages).toBe(7);
    expect(d.titre_absent).toEqual({ nombre: 1, exemples: ["/fr/exemple/a"] });
    expect(d.description_absente?.nombre).toBe(1);
    expect(d.titre_longueur?.exemples).toEqual(["/fr/exemple/c"]);
    expect(d.description_longueur?.exemples).toEqual(["/fr/exemple/d"]);
    expect(d.titre_en_double?.exemples).toEqual(["/fr/exemple/g"]);
    expect(d.description_en_double?.nombre).toBe(2);
    expect(d.annee_perimee?.exemples).toEqual(["/fr/exemple/e"]);
    expect(d.bourrage?.exemples).toEqual(["/fr/exemple/f"]);
    expect(e.annee).toBe(2026);
  });

  it("un micro-gabarit est rendu avec sa famille, son modèle et 5 exemples au plus", () => {
    const pages = VILLES.map((v, i) =>
      page(`v${i}`, {
        chemin: `/fr/ville-inventee/${v.toLowerCase()}`,
        gabarit: "/fr/ville-inventee/[ville]",
        famille: "villes",
        titre: `Formation inventée à ${v} | Exemple`,
      }),
    );
    const e = analyserTitresDescriptions([...pages, page("x")], VIDE, NOW);
    expect(e.gabarits).toHaveLength(1);
    expect(e.gabarits[0]).toMatchObject({
      famille: "villes",
      gabarit: "/fr/ville-inventee/[ville]",
      modele: "Formation inventée à … | Exemple",
      pages: 6,
    });
    expect(e.gabarits[0]!.exemples).toHaveLength(5);
  });

  it("page saine → aucun défaut", () => {
    const e = analyserTitresDescriptions([page("ok")], VIDE, NOW);
    expect(e.familles["contenu"]!.defauts).toEqual({});
    expect(e.gabarits).toEqual([]);
  });

  it("aller-retour JSON : lireEtatTitres relit l'instantané ; forme inconnue → null", () => {
    const e = analyserTitresDescriptions([page("a", { titre: null })], VIDE, NOW);
    expect(lireEtatTitres(JSON.parse(JSON.stringify(e)))).toEqual(e);
    expect(lireEtatTitres(null)).toBeNull();
    expect(lireEtatTitres({ version: 2, calculeLe: "x", familles: {}, gabarits: [] })).toBeNull();
    expect(lireEtatTitres([])).toBeNull();
  });
});

describe("releverTitresDescriptions (worker d'anomalies)", () => {
  it("interrupteur : CONTENT_PILOTAGE_ALERTES exactement « true »", () => {
    expect(titresDescriptionsActif({ CONTENT_PILOTAGE_ALERTES: "true" })).toBe(true);
    expect(titresDescriptionsActif({ CONTENT_PILOTAGE_ALERTES: "TRUE" })).toBe(false);
    expect(titresDescriptionsActif({})).toBe(false);
  });

  it("lit les pages inspectées en 200, réutilise les doublons du détecteur, range l'instantané", async () => {
    const appels: Record<string, unknown>[] = [];
    let ecrit: { key: string; value: unknown } | null = null;
    const prisma = {
      siteRoute: {
        findMany: async (a: { where: Record<string, unknown> }) => {
          appels.push(a.where);
          return [
            {
              id: "r1",
              pathPattern: "/fr/exemple/[slug]",
              pathRendered: "/fr/exemple/un",
              section: "exemple",
              category: null,
              metaTitle: null,
              metaDescription: DESC,
              h1: null,
            },
          ];
        },
      },
      siteRouteAnomaly: {
        findMany: async () => [{ siteRouteId: "r1", type: "duplicate_meta_description" }],
      },
      contentGenConfig: {
        upsert: async (a: { create: { key: string; value: unknown } }) => {
          ecrit = a.create;
          return {};
        },
      },
    };
    const e = await releverTitresDescriptions(prisma as never, NOW);
    expect(appels[0]).toMatchObject({ httpStatus: 200, lastInspectedAt: { not: null } });
    expect(e.familles["exemple"]!.defauts.titre_absent?.exemples).toEqual(["/fr/exemple/un"]);
    expect(e.familles["exemple"]!.defauts.description_en_double?.nombre).toBe(1);
    expect(ecrit!.key).toBe(CLE_TITRES_DESCRIPTIONS);
    expect(lireEtatTitres(ecrit!.value)).toEqual(e);
  });
});
