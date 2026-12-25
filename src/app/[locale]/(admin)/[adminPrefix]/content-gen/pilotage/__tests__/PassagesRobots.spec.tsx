import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { VueRobots } from "@/server/seo-pilotage/lecture-unique/exploration-robots";
import { PassagesRobots } from "../_v2/PassagesRobots";

const VUE: VueRobots = {
  mesureLe: "2026-12-25T06:37:00.000Z",
  perime: false,
  jours: ["2026-12-23", "2026-12-24"],
  joursDemandes: 3,
  joursIncomplets: 1,
  codes: [200, 404],
  lignes: [
    { robot: "Googlebot", total: 17, parCode: { "200": 15, "404": 2 } },
    { robot: "GPTBot", total: 40, parCode: { "200": 40 } },
  ],
};
const rendre = (vue: VueRobots | "illisible" | null) =>
  renderToStaticMarkup(<PassagesRobots vue={vue} />).replace(/&#x27;/g, "'");

describe("PassagesRobots (rendu)", () => {
  it("tableau robot × code, date du relevé, jours, mention « déclaré, non vérifié »", () => {
    const h = rendre(VUE);
    expect(h).toContain("Code 200");
    expect(h).toContain("Code 404");
    expect(h).toContain("Relevé du 25 déc. à 07 h 37");
    expect(h).toContain("23/12/2026, 24/12/2026");
    expect(h).toContain("1 jour incomplet, non compté");
    expect(h).toContain("Nom déclaré par le robot, non vérifié");
    expect(h).not.toContain("Relevé périmé");
    expect(h).toContain("—"); // GPTBot n'a aucun 404 relevé : ce n'est pas écrit « 0 »
    expect(h).not.toMatch(/>0</);
  });

  it("relevé périmé : dit clairement", () => {
    expect(rendre({ ...VUE, perime: true })).toContain("Relevé périmé");
  });

  it("jour sans passage rendu : dit, sans l'appeler incomplet", () => {
    const h = rendre({ ...VUE, joursIncomplets: 0 });
    expect(h).toContain("1 jour sans aucun passage rendu par Cloudflare");
    expect(h).not.toContain("incomplet,");
  });

  it("pas de relevé ou illisible : une phrase, aucun chiffre", () => {
    expect(rendre(null)).toContain("Pas encore de relevé");
    expect(rendre("illisible")).toContain("n'a pas pu être lu");
    for (const v of [null, "illisible"] as const) expect(rendre(v)).not.toContain("<table");
  });
});
