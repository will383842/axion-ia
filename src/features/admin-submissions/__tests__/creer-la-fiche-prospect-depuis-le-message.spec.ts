// @vitest-environment node
/**
 * Le geste « Créer la fiche prospect » de la console (lot L1b) : la garde d'accès, la forme de
 * l'identifiant, et surtout le sens des réponses (un refus se DIT, il ne ressemble jamais à un
 * succès). L'écriture elle-même est testée avec `assurerFicheDemande`
 * (`dossier-client/__tests__/creer-la-fiche-prospect-depuis-un-message.spec.ts`).
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const assurer = vi.fn();
const garde = vi.fn();

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: (...a: unknown[]) => garde(...a),
}));
vi.mock("@/features/dossier-client/fiche-demande", () => ({
  assurerFicheDemande: (...a: unknown[]) => assurer(...a),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { creerFicheProspectAction } from "../fiche-prospect-action";

const UUID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
  garde.mockResolvedValue({ userId: "admin-1", role: "admin" });
});

describe("creerFicheProspectAction", () => {
  it("passe la personne qui clique à l'écriture, en mode manuel", async () => {
    assurer.mockResolvedValue({ statut: "creee", clientId: "c-1", proches: [] });
    const r = await creerFicheProspectAction(UUID);
    expect(r).toMatchObject({ ok: true, clientId: "c-1" });
    expect(assurer).toHaveBeenCalledTimes(1);
    expect(assurer.mock.calls[0]?.[1]).toBe(UUID);
    expect(assurer.mock.calls[0]?.[2]).toEqual({ manuelle: { parAdminId: "admin-1" } });
  });

  it("sans droit d'écriture : refus, rien n'est lu ni écrit", async () => {
    garde.mockRejectedValue(new Error("forbidden"));
    const r = await creerFicheProspectAction(UUID);
    expect(r.ok).toBe(false);
    expect(assurer).not.toHaveBeenCalled();
  });

  it("un identifiant qui n'est pas un UUID n'atteint jamais l'écriture", async () => {
    const r = await creerFicheProspectAction("pas-un-uuid");
    expect(r.ok).toBe(false);
    expect(assurer).not.toHaveBeenCalled();
  });

  it("une fiche existante reliée, ou un message déjà relié : succès qui le dit", async () => {
    assurer.mockResolvedValue({ statut: "liee", clientId: "c-2" });
    expect(await creerFicheProspectAction(UUID)).toMatchObject({ ok: true, clientId: "c-2" });
    assurer.mockResolvedValue({ statut: "deja_liee" });
    expect(await creerFicheProspectAction(UUID)).toMatchObject({ ok: true, clientId: null });
  });

  it("🔴 chaque refus est un échec avec une phrase simple, jamais un succès", async () => {
    for (const raison of [
      "adresse_illisible",
      "sans_nom",
      "plusieurs_fiches",
      "opposition",
      "effacee",
      "refus_porte",
    ]) {
      assurer.mockResolvedValue({ statut: "doute", raison });
      const r = await creerFicheProspectAction(UUID);
      expect(r.ok).toBe(false);
      expect(r.message.length).toBeGreaterThan(10);
    }
    assurer.mockResolvedValue({ statut: "ignoree" });
    expect((await creerFicheProspectAction(UUID)).ok).toBe(false);
  });

  it("une panne de l'écriture : échec dit, rien n'est annoncé comme fait", async () => {
    assurer.mockRejectedValue(new Error("boom"));
    const r = await creerFicheProspectAction(UUID);
    expect(r).toMatchObject({ ok: false });
    expect(r.message).toContain("Rien n'a été écrit");
  });
});
