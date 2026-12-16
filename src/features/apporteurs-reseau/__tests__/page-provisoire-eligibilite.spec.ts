/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({ app: vi.fn(), fiche: vi.fn(), brouillon: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: h.app },
    apporteurReseauRetrait: { findUnique: vi.fn(async () => null) },
    apporteurResiliation: { findUnique: vi.fn(async () => null) },
    teamPageRefus: { findUnique: vi.fn(async () => null) },
    teamMember: { findUnique: h.fiche },
    teamPageBrouillon: { findUnique: h.brouillon },
  },
}));

import { eligibiliteAccordV2, eligibiliteInvitationPage } from "../page-equipe-eligibilite";

beforeEach(() => {
  vi.clearAllMocks();
  h.app.mockResolvedValue({ statut: "signe", resilieAt: null, effaceLe: null });
  h.brouillon.mockResolvedValue(null);
});

describe("éligibilité à « Ma page » avec une page provisoire", () => {
  it("la page provisoire n'est pas une demande de page : l'invitation part", async () => {
    h.fiche.mockResolvedValue({
      status: "provisoire",
      publicationConsentVersion: null,
      withdrawnBy: null,
    });
    expect(await eligibiliteInvitationPage("a1")).toEqual({ ok: true });
  });
  it("le nouvel accord (#5) ne concerne pas une page provisoire", async () => {
    h.fiche.mockResolvedValue({
      status: "provisoire",
      publicationConsentVersion: null,
      withdrawnBy: null,
    });
    expect((await eligibiliteInvitationPage("a1")).ok).toBe(true);
    expect((await eligibiliteAccordV2("a1")).ok).toBe(false);
  });
  it("page retirée depuis la console (blocage, démission) : plus d'invitation", async () => {
    for (const withdrawnBy of ["blocage", "demission"]) {
      h.fiche.mockResolvedValue({ status: "retire", publicationConsentVersion: null, withdrawnBy });
      expect(await eligibiliteInvitationPage("a1")).toEqual({ ok: false, motif: "retire" });
    }
  });
  it("page retirée par la personne : comportement inchangé (l'invitation reste possible)", async () => {
    h.fiche.mockResolvedValue({
      status: "retire",
      publicationConsentVersion: null,
      withdrawnBy: "personne",
    });
    expect(await eligibiliteInvitationPage("a1")).toEqual({ ok: true });
  });
  it("page déjà demandée (a_valider) : toujours exclue", async () => {
    h.fiche.mockResolvedValue({
      status: "a_valider",
      publicationConsentVersion: null,
      withdrawnBy: null,
    });
    expect(await eligibiliteInvitationPage("a1")).toEqual({ ok: false, motif: "page_demandee" });
  });
});
