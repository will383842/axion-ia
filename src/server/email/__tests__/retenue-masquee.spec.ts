// L'adresse d'un envoi retenu n'est jamais écrite en clair, ni au journal, ni dans l'alerte.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ cree: vi.fn(), trouve: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { alerteSysteme: { findFirst: h.trouve, create: h.cree } },
}));

import { signalerRetenueRebondAuDepart } from "../alerte-retenue-depart";

const ADRESSE = "personne.essai@exemple.invalid";

beforeEach(() => {
  vi.clearAllMocks();
  h.trouve.mockResolvedValue(null);
  h.cree.mockResolvedValue({});
});

describe("alerte de retenue au départ", () => {
  it("masque l'adresse dans le journal et dans le texte de l'alerte", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    await signalerRetenueRebondAuDepart(ADRESSE, "facture-envoi");
    expect(JSON.stringify(journal.mock.calls)).not.toContain(ADRESSE);
    expect(JSON.stringify(h.cree.mock.calls)).not.toContain(ADRESSE);
    expect(h.cree.mock.calls[0]![0].data.message).toContain("p****@exemple.invalid");
    journal.mockRestore();
  });
});
