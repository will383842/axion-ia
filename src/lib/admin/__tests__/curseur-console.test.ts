import { describe, expect, it } from "vitest";

import {
  apresDateCroissante,
  apresDateDecroissante,
  cleDecroissante,
  demanderPageConsole,
} from "../curseur-console";
import { construirePage } from "../liste-curseur";

describe("curseur-console (IMP-20)", () => {
  it("première page : 100 lignes demandées + 1 pour savoir s'il y a une suite", () => {
    const { requete, curseurRefuse } = demanderPageConsole(undefined);
    expect(requete.limite).toBe(100);
    expect(requete.take).toBe(101);
    expect(requete.apres).toBeNull();
    expect(curseurRefuse).toBe(false);
  });

  it("curseur trafiqué : retour au début ET l'écran en est informé", () => {
    const { requete, curseurRefuse } = demanderPageConsole("n.importe.quoi");
    expect(requete.apres).toBeNull();
    expect(curseurRefuse).toBe(true);
  });

  it("tri décroissant : trois pages sans doublon ni trou, ex-aequo départagés par l'id", () => {
    const d = (n: number) => new Date(Date.UTC(2026, 0, n));
    const source = [
      { id: "a", t: d(5) },
      { id: "b", t: d(5) },
      { id: "c", t: d(4) },
      { id: "d", t: d(3) },
      { id: "e", t: d(1) },
    ];
    const vus: string[] = [];
    let curseur: string | undefined;
    for (let i = 0; i < 5; i++) {
      const { requete } = demanderPageConsole(curseur, 2);
      const apres = apresDateDecroissante("t", requete.apres);
      const lues = source
        .filter((l) => {
          if (!apres) return true;
          const [avant, egal] = apres as Array<Record<string, unknown>>;
          const lt = (avant!.t as { lt: Date }).lt;
          const eg = egal as { t: Date; id: { gt: string } };
          return l.t < lt || (l.t.getTime() === eg.t.getTime() && l.id > eg.id.gt);
        })
        .slice(0, requete.take);
      const page = construirePage(
        lues,
        requete,
        (l) => cleDecroissante(l.t, l.id),
        process.env.AUTH_SECRET ?? "curseur-console-hors-production",
      );
      vus.push(...page.lignes.map((l) => l.id));
      if (!page.suite) break;
      curseur = page.curseurSuivant ?? undefined;
    }
    expect(vus).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("tri croissant : la clause couvre « plus tard » et « même instant, id suivant »", () => {
    const clause = apresDateCroissante("etatDepuis", { cle: 1000, id: "x" }, "apporteurId");
    expect(clause).toEqual([
      { etatDepuis: { gt: new Date(1000) } },
      { etatDepuis: new Date(1000), apporteurId: { gt: "x" } },
    ]);
    expect(apresDateCroissante("etatDepuis", null)).toBeNull();
  });
});
