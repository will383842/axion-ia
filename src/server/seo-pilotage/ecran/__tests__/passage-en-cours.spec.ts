/** 558 : pendant le contrôle Google, l'écran montrait l'échec de la veille comme s'il était actuel. */
import { describe, expect, it } from "vitest";

import { construireFeuxSante } from "../../lecture-unique/feux-sante";
import { construireAujourdhui, type EntreeAujourdhui } from "../aujourdhui";
import { lireTaches, type TravauxOuverts } from "../aujourdhui-lecture";

const MAINTENANT = "2026-12-26T06:51:00.000Z";
const DEBUT = Date.parse("2026-12-26T06:00:00Z");
const ECHEC = {
  name: "inspection",
  finishedOn: Date.parse("2026-12-25T07:40:00Z"),
  failedReason: "job started more than allowable limit",
};
const actif = (id: string, processedOn = DEBUT) => ({ id, name: "inspection", processedOn });
const hash = (plus: Record<string, string> = {}) => ({
  debut: String(DEBUT),
  job: "repeat:x:1",
  pages: "448",
  ...plus,
});
async function vue(ouverts: Partial<TravauxOuverts>, reussis: never[] | object[] = []) {
  const taches = await lireTaches(
    async () => ({
      reussis: reussis as never,
      echoues: [ECHEC],
      ouverts: { actifs: [], enAttente: [], passageInspection: null, ...ouverts },
    }),
    new Date(MAINTENANT),
  );
  const v = construireAujourdhui({
    maintenant: MAINTENANT,
    source: { etat: "disponible", donneesJusquAu: "2026-12-23", explication: "" },
    changements: [],
    propositions: 0,
    majArticles: 0,
    taches,
    indexation: null,
    depenses: [],
  } satisfies EntreeAujourdhui);
  if (v.taches.etat !== "ok") throw new Error("tâches attendues");
  return { v, l: v.taches.lignes.find((x) => x.cle === "inspection")! };
}

describe("passage en cours", () => {
  it("dit depuis quand et combien de pages, et range l'échec de la veille au passé", async () => {
    const { v, l } = await vue({ actifs: [actif("repeat:x:1")], passageInspection: hash() });
    expect(l).toMatchObject({
      etat: "en_cours",
      phrase:
        "En cours depuis 07:00, 448 pages contrôlées pour l'instant. Le passage précédent, le 25/12, avait échoué.",
    });
    expect(v.problemes.map((p) => p.id)).not.toContain("echec-inspection");
    const feu = construireFeuxSante(v, MAINTENANT).find((f) => f.constat.includes("En cours"));
    expect(feu?.etat).toBe("attention");
  });

  it("coupé puis repris : depuis le vrai début, pas depuis la reprise", async () => {
    const coupe = {
      name: "inspection",
      finishedOn: DEBUT + 10 * 60_000,
      returnvalue: { issue: "fait", interrompuApres: 90 },
    };
    const { l } = await vue(
      {
        actifs: [actif("inspection-suite-1", DEBUT + 12 * 60_000)],
        passageInspection: hash(),
      },
      [coupe],
    );
    expect(l.phrase).toBe("En cours depuis 07:00, 448 pages contrôlées pour l'instant.");
  });

  it("entre la coupure et la suite (une minute) : toujours en cours", async () => {
    const { l } = await vue({
      enAttente: [{ id: "inspection-suite-1", name: "inspection" }],
      passageInspection: hash(),
    });
    expect(l.etat).toBe("en_cours");
  });

  it("le passage de demain, déjà en file, n'est pas un passage en cours : l'échec se dit", async () => {
    const { v, l } = await vue({
      enAttente: [{ id: "repeat:x:2", name: "inspection" }],
      passageInspection: hash(),
    });
    expect(l.etat).toBe("echec");
    expect(v.problemes.map((p) => p.id)).toContain("echec-inspection");
  });

  it("worker d'avant ce suivi : l'heure de la file, sans nombre de pages inventé", async () => {
    const { l } = await vue({ actifs: [actif("repeat:x:9")], passageInspection: hash() });
    expect(l.phrase).toContain("En cours depuis 07:00.");
  });

  it("trace morte (plus de 12 h) : pas « en cours »", async () => {
    const { l } = await vue({ actifs: [actif("repeat:x:1", DEBUT - 13 * 3_600_000)] });
    expect(l.etat).toBe("echec");
  });

  it("tâche courte en train de tourner après une réussite : le feu reste vert", async () => {
    const fait = {
      name: "inspection",
      finishedOn: Date.parse("2026-12-26T05:00:00Z"),
      returnvalue: { issue: "fait" },
    };
    const { v } = await vue({ actifs: [actif("repeat:x:9")] }, [fait]);
    expect(construireFeuxSante(v, MAINTENANT).some((f) => f.constat.includes("En cours"))).toBe(
      false,
    );
  });
});
