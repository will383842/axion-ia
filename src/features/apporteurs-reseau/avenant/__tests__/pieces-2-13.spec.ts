// @vitest-environment node
/** La fiche des commissions jointe à l'avenant n° 4 : celle en service à l'acceptation, jamais la courante. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lire: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/r2-storage", () => ({}));
vi.mock("../../annexes-versions", () => ({ listerVersions: h.lire }));

import { DOCUMENTS_ANNEXES } from "../../documents-joints";
import { NOM_FICHE_JOINTE, cleFicheAcceptee } from "../fiche-acceptee";

const version = (cleR2: string, depose: string, retiree: string | null = null) => ({
  cleR2,
  deposeAt: new Date(depose),
  retireeAt: retiree ? new Date(retiree) : null,
});
const LE = new Date("2027-02-10T10:00:00Z");

beforeEach(() => {
  h.lire.mockReset();
});

describe("cleFicheAcceptee", () => {
  it("porte le nom de l'annexe", () => {
    expect(NOM_FICHE_JOINTE).toBe(DOCUMENTS_ANNEXES[0].nomFichier);
  });

  it("la plus récente déposée avant l'acceptation, non retirée à cette date", async () => {
    h.lire.mockResolvedValue([
      version("v1", "2027-01-01"),
      version("v2", "2027-02-01", "2027-02-05"),
      version("v3", "2027-03-01"),
    ]);
    expect(await cleFicheAcceptee(LE)).toBe("v1");
  });

  it("aucune version tracée, ou table absente : la clé fixe", async () => {
    h.lire.mockResolvedValue([]);
    expect(await cleFicheAcceptee(LE)).toBe(DOCUMENTS_ANNEXES[0].cleR2);
    h.lire.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    expect(await cleFicheAcceptee(LE)).toBe(DOCUMENTS_ANNEXES[0].cleR2);
  });

  it("des versions mais aucune en service à cette date : rien ; panne : levée", async () => {
    h.lire.mockResolvedValue([version("v3", "2027-03-01")]);
    expect(await cleFicheAcceptee(LE)).toBeNull();
    h.lire.mockRejectedValue(new Error("panne"));
    await expect(cleFicheAcceptee(LE)).rejects.toThrow("panne");
  });
});
