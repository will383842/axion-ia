/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { controlerEtReserverContact } from "../controles-contact";

/** Une transaction qui échoue au moindre accès : les branches testées ne doivent rien lire ni écrire. */
const txIntouchable = new Proxy(
  {},
  {
    get() {
      throw new Error("la transaction ne doit pas être touchée");
    },
  },
);

const entree = (controle?: string | null) => ({
  apporteurId: "ap-1",
  demandeId: "d-1",
  submissionId: "s-1",
  siren: "123456789",
  siret: "12345678900012",
  declareAt: new Date("2027-02-15T10:00:00Z"),
  maintenant: new Date("2027-02-15T10:00:00Z"),
  ...(controle === undefined ? {} : { controle }),
});

describe("controlerEtReserverContact : contrôle « doute » ou « non retenue »", () => {
  it.each(["doute", "non_retenue"])(
    "%s : l'équipe tranche, aucune présentation, aucune lecture ni écriture",
    async (controle) => {
      const r = await controlerEtReserverContact(txIntouchable as never, entree(controle));
      expect(r).toEqual({
        presentationId: null,
        affectation: "a_trancher",
        motif: "appel_examine",
        creee: false,
      });
    },
  );

  it("un autre contrôle (ou aucun) ne prend pas ce raccourci : la transaction est lue", async () => {
    for (const c of ["a_controler", null, undefined] as const) {
      await expect(controlerEtReserverContact(txIntouchable as never, entree(c))).rejects.toThrow(
        "la transaction ne doit pas être touchée",
      );
    }
  });
});
