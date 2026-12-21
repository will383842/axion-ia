// @vitest-environment node
/**
 * G9-4 — logique pure du hub `/galerie` : query string propre, filtres
 * inconnus, titres sans marque en double, vues éditoriales.
 */
import { describe, expect, it } from "vitest";
import {
  activeFreeFilters,
  buildHubDescription,
  buildHubH1,
  buildHubTitle,
  buildQueryString,
  contenuEditorial,
  hasUnknownFilter,
  isBareHub,
} from "../filtres";

describe("G9-4 — buildQueryString", () => {
  it("supprime utm_*, fbclid et gclid", () => {
    const sale = {
      module: "audits",
      utm_source: "x",
      utm_medium: "y",
      fbclid: "abc",
      gclid: "def",
    } as unknown as Parameters<typeof buildQueryString>[0];
    expect(buildQueryString(sale)).toBe("?module=audits");
  });

  it("ordre stable quel que soit l'ordre d'entrée", () => {
    const a = buildQueryString({ targetCity: "lyon", module: "audits" }, 3);
    const b = buildQueryString({ module: "audits", targetCity: "lyon" }, 3);
    expect(a).toBe("?module=audits&targetCity=lyon&page=3");
    expect(b).toBe(a);
  });

  it("page 1 omise, hub nu = chaîne vide", () => {
    expect(buildQueryString({}, 1)).toBe("");
    expect(buildQueryString({ page: "5" })).toBe("");
  });
});

describe("G9-4 — validation des filtres", () => {
  it("module inconnu → inconnu ; modules réels (dont ville) acceptés", () => {
    expect(hasUnknownFilter({ module: "foo" })).toBe(true);
    for (const m of ["audits", "implementations", "interventions", "un-a-un", "ville"]) {
      expect(hasUnknownFilter({ module: m })).toBe(false);
    }
  });

  it("une ville réelle (slug) n'est jamais jugée inconnue sans la base", () => {
    expect(hasUnknownFilter({ targetCity: "saint-etienne" })).toBe(false);
  });

  it("valeur mal formée → inconnue", () => {
    expect(hasUnknownFilter({ targetCity: "../zz" })).toBe(true);
    expect(hasUnknownFilter({ targetCity: "" })).toBe(true);
  });

  it("filtres libres actifs listés pour le contrôle en base", () => {
    expect(activeFreeFilters({ module: "audits", targetCity: "lyon" })).toEqual([
      { key: "targetCity", value: "lyon" },
    ]);
  });
});

describe("G9-4 — titres, descriptions, H1", () => {
  it("une seule occurrence de « Axion-IA » dans le titre", () => {
    for (const f of [{}, { module: "audits" }, { module: "audits", targetCity: "lyon" }]) {
      const t = buildHubTitle(f, 1, "fr");
      expect(t.match(/Axion-IA/g)).toHaveLength(1);
      expect(t).not.toMatch(/générée? par IA/i);
    }
  });

  it("IMG-03 : le titre du hub nomme les publics et la marque, une seule fois", () => {
    const t = buildHubTitle({}, 1, "fr");
    expect(t).toMatch(/entreprises, associations,? (et )?collectivités/);
    expect(t.endsWith("Axion-IA.com")).toBe(true);
  });

  it("« — page N » dès la page 2, jamais en page 1", () => {
    expect(buildHubTitle({}, 1, "fr")).not.toContain("page");
    expect(buildHubTitle({}, 2, "fr")).toContain("— page 2");
    expect(buildHubDescription({}, 2, "fr")).toContain("— page 2");
    expect(buildHubH1({}, 2, "fr")).toContain("— page 2");
  });

  it("description différente par module", () => {
    const a = buildHubDescription({ module: "audits" }, 1, "fr");
    const b = buildHubDescription({ module: "implementations" }, 1, "fr");
    expect(a).not.toBe(b);
    expect(a).not.toBe(buildHubDescription({}, 1, "fr"));
  });
});

describe("G9-11 — vues qui portent introduction et FAQ", () => {
  it("page 1 du hub et des rubriques seulement, en français", () => {
    expect(contenuEditorial({}, 1, "fr")).not.toBeNull();
    expect(contenuEditorial({ module: "audits" }, 1, "fr")).not.toBeNull();
    expect(contenuEditorial({}, 2, "fr")).toBeNull();
    expect(contenuEditorial({ module: "audits", targetCity: "lyon" }, 1, "fr")).toBeNull();
    expect(contenuEditorial({ targetCity: "lyon" }, 1, "fr")).toBeNull();
    expect(contenuEditorial({}, 1, "en")).toBeNull();
  });

  it("isBareHub inchangé", () => {
    expect(isBareHub({}, 1)).toBe(true);
    expect(isBareHub({}, 2)).toBe(false);
    expect(isBareHub({ module: "audits" }, 1)).toBe(false);
  });
});

// ── L6 — `theme`, `region`, indexation ───────────────────────────────────
import { THEMES } from "@/content/galerie/classement";
import { vueIndexable } from "../filtres";

describe("L6 — theme et region : listes fermées", () => {
  const taches = THEMES.filter((t) => t.module === "implementations").map((t) => t.theme as string);

  it("une tâche réelle de la mise en place est acceptée, une inconnue est un 404", () => {
    expect(taches).toHaveLength(8);
    for (const theme of taches) {
      expect(hasUnknownFilter({ module: "implementations", theme })).toBe(false);
    }
    expect(hasUnknownFilter({ module: "implementations", theme: "inconnu" })).toBe(true);
  });

  it("`theme` n'a de sens que dans la mise en place", () => {
    expect(hasUnknownFilter({ module: "audits", theme: taches[0] as string })).toBe(true);
    expect(hasUnknownFilter({ theme: taches[0] as string })).toBe(true);
  });

  it("une région avec des villes est acceptée, une autre est un 404 ; Grenoble n'est pas une région", () => {
    expect(hasUnknownFilter({ module: "ville", region: "ile-de-france" })).toBe(false);
    expect(hasUnknownFilter({ module: "ville", region: "corse" })).toBe(true);
    expect(hasUnknownFilter({ module: "ville", region: "grenoble" })).toBe(true);
    expect(hasUnknownFilter({ module: "audits", region: "ile-de-france" })).toBe(true);
  });

  it("ordre fixe des paramètres : theme et region en fin, avant page", () => {
    expect(buildQueryString({ theme: "emails-courrier", module: "implementations" }, 2)).toBe(
      "?module=implementations&theme=emails-courrier&page=2",
    );
    expect(buildQueryString({ region: "bretagne", module: "ville", targetCity: "rennes" })).toBe(
      "?module=ville&targetCity=rennes&region=bretagne",
    );
  });

  it("theme et region ne sont jamais lus comme des colonnes de la base", () => {
    expect(
      activeFreeFilters({ module: "ville", region: "bretagne", targetCity: "rennes" }),
    ).toEqual([{ key: "targetCity", value: "rennes" }]);
  });

  it("textes propres à la vue par thème et par région, avec FAQ", () => {
    const theme = contenuEditorial(
      { module: "implementations", theme: "emails-courrier" },
      1,
      "fr",
    );
    expect(theme?.h1).toMatch(/E-mails et courrier/);
    expect(theme?.faq.length).toBeGreaterThanOrEqual(2);
    const region = contenuEditorial({ module: "ville", region: "bretagne" }, 1, "fr");
    expect(region?.h1).toMatch(/Bretagne/);
    expect(contenuEditorial({ module: "ville", region: "bretagne" }, 2, "fr")).toBeNull();
  });
});

describe("L6 — vueIndexable", () => {
  it("vrai pour le hub nu, module, module+theme et module=ville+region", () => {
    expect(vueIndexable({})).toBe(true);
    expect(vueIndexable({ module: "audits" })).toBe(true);
    expect(vueIndexable({ module: "implementations", theme: "emails-courrier" })).toBe(true);
    expect(vueIndexable({ module: "ville", region: "bretagne" })).toBe(true);
    expect(vueIndexable({ module: "audits", page: "2" })).toBe(true);
  });

  it("faux pour toutes les autres combinaisons", () => {
    const autres = [
      { module: "audits", targetSize: "tpe" },
      { module: "audits", targetPersona: "dirigeant" },
      { module: "audits", targetTechno: "x" },
      { module: "audits", subModule: "x" },
      { module: "ville", targetCity: "lyon" },
      { targetCity: "lyon" },
      { module: "ville", targetCity: "lyon", region: "auvergne-rhone-alpes" },
      { module: "implementations", theme: "emails-courrier", targetSize: "tpe" },
      { targetSector: "btp" },
      { targetRegion: "x" },
    ];
    for (const f of autres) expect(vueIndexable(f), JSON.stringify(f)).toBe(false);
  });
});
