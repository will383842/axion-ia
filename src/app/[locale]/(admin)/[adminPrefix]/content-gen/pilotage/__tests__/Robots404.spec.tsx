import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { VueRobots404 } from "@/server/seo-pilotage/lecture-unique/robots-404";
import { Robots404 } from "../_v2/Robots404";

const VUE: VueRobots404 = {
  mesureLe: "2026-12-25T06:37:00.000Z",
  perime: false,
  jours: ["2026-12-23", "2026-12-24"],
  joursIncomplets: 1,
  robots: [
    {
      robot: "meta-externalagent",
      total: 45,
      gabarits: [
        { gabarit: "/api/markdown/faq/*", nombre: 40 },
        { gabarit: "/fr/blog/*", nombre: 5 },
      ],
    },
  ],
};
const rendre = (vue: VueRobots404 | "illisible" | null) =>
  renderToStaticMarkup(<Robots404 vue={vue} />).replace(/&#x27;/g, "'");

describe("Robots404 (rendu)", () => {
  it("par robot : total, formes d'adresses et leur nombre, jours comptés", () => {
    const h = rendre(VUE);
    expect(h).toContain("meta-externalagent");
    expect(h).toContain("/api/markdown/faq/* : 40");
    expect(h).toContain("/fr/blog/* : 5");
    expect(h).toContain("23/12/2026, 24/12/2026");
    expect(h).toContain("Jours incomplets, non comptés : 1");
    expect(h).toContain("non vérifié");
    expect(h).not.toContain("périmé");
  });

  it("relevé périmé : dit", () => {
    expect(rendre({ ...VUE, perime: true })).toContain("Relevé périmé");
  });

  it("aucune 404 sur des jours lus : dit, sans tableau", () => {
    const h = rendre({ ...VUE, robots: [] });
    expect(h).toContain("Aucune adresse introuvable");
    expect(h).not.toContain("<table");
  });

  it("pas de relevé ou illisible : jamais « aucune », aucun chiffre", () => {
    expect(rendre(null)).toContain("Pas encore de relevé");
    expect(rendre("illisible")).toContain("n'a pas pu être lu");
    for (const v of [null, "illisible"] as const) {
      expect(rendre(v)).not.toContain("<table");
      expect(rendre(v)).not.toContain("Aucune adresse");
    }
  });
});
