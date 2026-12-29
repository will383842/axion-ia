// Virement gelé : la première alerte ne parle pas de date. Une SECONDE, une fois par demande, part à 5 jours
// ou moins de la date limite, avec la date et l'action à faire. Dates de la relecture : paiement du client le
// 20/01, demande confirmée le 25/01, date limite le 10/02. Données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Alerte = { jobId: string; code: string; titre: string; message: string; chemin?: string };
const h = vi.hoisted(() => ({ parties: new Map<string, unknown>(), gele: true }));
vi.mock("../alerte-interne", () => ({
  // Comme la vraie : une seule fois par `jobId`.
  alerteInterne: async (a: { jobId: string }) => {
    if (h.parties.has(a.jobId)) return false;
    h.parties.set(a.jobId, a);
    return true;
  },
}));
vi.mock("../virement-compte", () => ({
  demandesQuiGelent: async (ids: string[]) =>
    new Map(h.gele ? ids.map((i) => [i, { id: `d-${i}`, statut: "confirmee" }]) : []),
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { alerterVirementsGeles } from "../alerte-virement-gele";

const le = (jour: string) => new Date(`${jour}T09:00:00Z`);
const ligne = {
  apporteurId: "a1",
  emissionAt: le("2027-01-21"),
  paiementIntegralAt: le("2027-01-20"),
  echeanceFigee: new Date("2027-02-10T12:00:00Z"),
};
const passer = (jour: string) => alerterVirementsGeles(["a1"], le(jour), [ligne]);
const alertes = () => [...h.parties.values()] as Alerte[];
const aDate = () => alertes().filter((a) => a.code === "apporteur_virement_gele_echeance");

beforeEach(() => {
  h.parties.clear();
  h.gele = true;
});

describe("virement gelé : la date limite ne passe pas en silence", () => {
  it("loin de la date : l'alerte du gel seulement", async () => {
    await passer("2027-02-01");
    await passer("2027-02-04");
    expect(alertes().map((a) => a.code)).toEqual(["apporteur_virement_gele"]);
  });

  it("à 5 jours : une seconde alerte, avec la date et l'action, une seule fois", async () => {
    for (const j of ["2027-02-01", "2027-02-05", "2027-02-08", "2027-02-10", "2027-02-14"])
      await passer(j);
    expect(aDate()).toHaveLength(1);
    expect(aDate()[0]!.titre).toContain("10 février 2027");
    expect(aDate()[0]!.message).toContain("Validez ou refusez le changement de compte");
    expect(aDate()[0]!.chemin).toBe("apporteurs/changements-de-compte/d-a1");
    expect(alertes()).toHaveLength(2);
  });

  it("date déjà dépassée au premier passage : dite au passé", async () => {
    await passer("2027-02-14");
    expect(aDate()[0]!.message).toContain("était le 10 février 2027");
  });

  it("plus de gel, ou aucune somme à virer : aucune alerte de date", async () => {
    await alerterVirementsGeles(["a1"], le("2027-02-09"), []);
    expect(aDate()).toEqual([]);
    h.parties.clear();
    h.gele = false;
    await passer("2027-02-09");
    expect(alertes()).toEqual([]);
  });
});
