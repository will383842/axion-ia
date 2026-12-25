/**
 * @vitest-environment node
 *
 * État `non_retenue` : fiche d'apporteur refusée depuis la console (brouillon + dernier événement « refus »).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  tm: { findUnique: vi.fn() },
  ev: { findFirst: vi.fn() },
  sub: { findFirst: vi.fn() },
  retrait: vi.fn(),
  brouillon: vi.fn(),
  refus: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMember: m.tm, teamMemberEvent: m.ev, teamQuestionnaireSubmission: m.sub },
}));
vi.mock("@/server/equipe/textes/demander", () => ({ lireEtatAmelioration: vi.fn() }));
vi.mock("../retrait", () => ({ retraitDe: m.retrait }));
vi.mock("../page-equipe-brouillon", () => ({ lireBrouillon: m.brouillon }));
vi.mock("../page-equipe-refus", () => ({ refusActif: m.refus }));
vi.mock("../page-equipe-regles", async (orig) => ({
  ...(await orig<typeof import("../page-equipe-regles")>()),
  peutDemanderSaPage: () => true,
}));

import { lireVuePageEquipeV2 } from "../page-equipe-lecture";

const fiche = (over: Record<string, unknown> = {}) => ({
  id: "fiche-1",
  status: "brouillon",
  slug: "julie",
  firstName: "Julie",
  photoStoragePath: "originaux/x",
  photoRefusMotif: null,
  withdrawnAt: null,
  publicationConsentVersion: "team-publication-apporteur-v2",
  afficherVille: true,
  ...over,
});
const lire = () => lireVuePageEquipeV2({ id: "d1", statut: "signe" } as never);

beforeEach(() => {
  vi.resetAllMocks();
  m.retrait.mockResolvedValue(null);
  m.brouillon.mockResolvedValue(null);
  m.refus.mockResolvedValue(null);
  m.sub.findFirst.mockResolvedValue(null);
});

describe("état non_retenue", () => {
  it("brouillon dont le dernier événement est un refus : état non_retenue avec la note", async () => {
    m.tm.findUnique.mockResolvedValue(fiche());
    m.ev.findFirst.mockResolvedValue({
      action: "refus",
      details: { note: "  Trop court.  ", envoyeALaPersonne: true },
    });
    const v = await lire();
    expect(v.etat).toBe("non_retenue");
    expect(v.nonRetenue).toEqual({ note: "Trop court." });
  });

  it("ancien refus (note interne, sans marqueur) : jamais montré, pas d'état non_retenue", async () => {
    m.tm.findUnique.mockResolvedValue(fiche());
    m.ev.findFirst.mockResolvedValue({
      action: "refus",
      details: { note: "photo douteuse, à vérifier" },
    });
    const v = await lire();
    expect(v.etat).toBe("en_relecture");
    expect(v.nonRetenue ?? null).toBeNull();
  });

  it("une remise en brouillon plus récente que le refus : pas d'état non_retenue", async () => {
    m.tm.findUnique.mockResolvedValue(fiche());
    m.ev.findFirst.mockResolvedValue({ action: "mise_en_brouillon", details: null });
    expect((await lire()).etat).toBe("en_relecture");
  });

  it("fiche à valider (nouvelle demande) : pas d'état non_retenue, aucune lecture du journal", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ status: "a_valider" }));
    expect((await lire()).etat).toBe("en_relecture");
    expect(m.ev.findFirst).not.toHaveBeenCalled();
  });

  it("aucun refus au journal : état inchangé", async () => {
    m.tm.findUnique.mockResolvedValue(fiche());
    m.ev.findFirst.mockResolvedValue(null);
    expect((await lire()).etat).toBe("en_relecture");
  });

  it("refus depuis la console d'une fiche SANS accord v2 : le mot est gardé ET le nouvel accord reste demandé", async () => {
    m.tm.findUnique.mockResolvedValue(
      fiche({ publicationConsentVersion: "team-publication-apporteur-v1" }),
    );
    m.ev.findFirst.mockResolvedValue({
      action: "refus",
      details: { note: "Trop court.", envoyeALaPersonne: true },
    });
    const v = await lire();
    expect(v.etat).toBe("accord_a_renouveler");
    expect(v.nonRetenue).toEqual({ note: "Trop court." });
  });

  it("brouillon sans accord v2 et sans refus : nouvel accord seul", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ publicationConsentVersion: null }));
    m.ev.findFirst.mockResolvedValue(null);
    const v = await lire();
    expect(v.etat).toBe("accord_a_renouveler");
    expect(v.nonRetenue ?? null).toBeNull();
  });

  it("fiche à valider sans accord v2 : aucune lecture du journal de refus", async () => {
    m.tm.findUnique.mockResolvedValue(
      fiche({ status: "a_valider", publicationConsentVersion: null }),
    );
    expect((await lire()).etat).toBe("accord_a_renouveler");
    expect(m.ev.findFirst).not.toHaveBeenCalled();
  });
});
