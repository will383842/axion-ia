// Art. 3.5 : la Société ne prend pas en charge une entreprise pendant le délai de quinze jours
// ouvert à l'apporteur en attente au premier rang.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../occupation", () => ({ perimetreOccupe: vi.fn(async () => false) }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { prendreEnCharge } from "../prise-en-charge-societe";
import { creerFauxPrisesEnCharge, D, ligneFile } from "./prise-en-charge-faux";

const MAINT = D("2026-12-01T10:00:00Z");

describe("prise en charge refusée pendant la fenêtre du premier rang", () => {
  it("une ligne informée dont la fenêtre court refuse la prise en charge", async () => {
    const { db } = creerFauxPrisesEnCharge({
      file: [
        ligneFile({ id: "f1", statut: "informee", fenetreFinAt: D("2026-12-15T22:59:59.999Z") }),
      ],
    });
    const r = await prendreEnCharge("123456782", "12345678200017", "ADMIN", null, MAINT, db);
    expect(r).toEqual({ ok: false, motif: "fenetre_premier_rang" });
  });

  it("fenêtre échue : la prise en charge redevient possible", async () => {
    const { db } = creerFauxPrisesEnCharge({
      file: [
        ligneFile({ id: "f1", statut: "informee", fenetreFinAt: D("2026-11-30T22:59:59.999Z") }),
      ],
    });
    const r = await prendreEnCharge("123456782", "12345678200017", "ADMIN", null, MAINT, db);
    expect(r).toEqual({ ok: true, id: "PEC1" });
  });

  it("une ligne en attente (pas encore informée) ne bloque pas", async () => {
    const { db } = creerFauxPrisesEnCharge({
      file: [ligneFile({ id: "f1", statut: "en_attente", fenetreFinAt: null })],
    });
    const r = await prendreEnCharge("123456782", "12345678200017", "ADMIN", null, MAINT, db);
    expect(r).toEqual({ ok: true, id: "PEC1" });
  });

  it("une ligne informée sur un AUTRE SIRET ne bloque pas ce SIRET", async () => {
    const { db } = creerFauxPrisesEnCharge({
      file: [
        ligneFile({
          id: "f1",
          siret: "12345678200025",
          statut: "informee",
          fenetreFinAt: D("2026-12-15T22:59:59.999Z"),
        }),
      ],
    });
    const r = await prendreEnCharge("123456782", "12345678200017", "ADMIN", null, MAINT, db);
    expect(r).toEqual({ ok: true, id: "PEC1" });
  });
});
