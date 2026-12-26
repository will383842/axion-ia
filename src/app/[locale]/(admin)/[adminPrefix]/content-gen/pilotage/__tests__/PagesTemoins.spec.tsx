// Une date illisible en base ne doit pas faire tomber l'onglet « Santé ».
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PagesTemoins } from "../_v2/PagesTemoins";

const VUE = {
  verifieLe: "2026-12-07T05:12:00.000Z",
  motif: "releve_fait",
  releveLe: "2026-12-07T05:12:00.000Z",
  comparees: 12,
  regressions: 0,
  illisibles: 0,
  exemples: [],
};

describe("PagesTemoins : dates", () => {
  it("date lisible : heure de Paris", () => {
    const h = renderToStaticMarkup(<PagesTemoins vue={VUE} />);
    expect(h).toContain("07/12/2026 06:12");
    expect(h).not.toContain("date inconnue");
  });

  it.each(["", "pas une date"])("date illisible (« %s ») : « date inconnue », sans erreur", (d) => {
    const h = renderToStaticMarkup(<PagesTemoins vue={{ ...VUE, verifieLe: d, releveLe: d }} />);
    expect(h.match(/date inconnue/g)?.length).toBe(2);
    expect(h).toContain("12 page(s)");
  });
});
