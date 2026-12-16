import { describe, expect, it, vi } from "vitest";

import { accesLignes } from "../donnees";
import { recopierDansInventaire } from "../recopie-inventaire";

const QUAND = new Date("2026-12-08T07:00:00Z");

function prismaInventaire(dernierCode: string | null | "absente") {
  const findUnique = vi.fn().mockResolvedValue(dernierCode === "absente" ? null : { dernierCode });
  const update = vi.fn().mockResolvedValue({});
  return { prisma: { seoUrlConnue: { findUnique, update } }, findUnique, update };
}

describe("recopie du motif dans l'inventaire", () => {
  it("écrit motif, code canonique, verdict et date ; garde l'ancien code quand il change", async () => {
    const { prisma, update } = prismaInventaire("indexe");
    const ok = await recopierDansInventaire(
      prisma as never,
      "https://axion-ia.com/fr/a",
      { couverture: "Excluded by 'noindex' tag", verdict: "NEUTRAL" },
      QUAND,
    );
    expect(ok).toBe(true);
    expect(update).toHaveBeenCalledWith({
      where: { adresse: "https://axion-ia.com/fr/a" },
      data: {
        dernierMotif: "Excluded by 'noindex' tag",
        dernierCode: "noindex",
        dernierVerdict: "NEUTRAL",
        inspecteLe: QUAND,
        codePrecedent: "indexe",
        codeChangeLe: QUAND,
      },
    });
  });

  it("même code : pas de changement de code (codePrecedent intact)", async () => {
    const { prisma, update } = prismaInventaire("indexe");
    await recopierDansInventaire(
      prisma as never,
      "https://axion-ia.com/fr/a",
      { couverture: "Submitted and indexed", verdict: "PASS" },
      QUAND,
    );
    const data = update.mock.calls[0]![0].data;
    expect(data.dernierCode).toBe("indexe");
    expect(data).not.toHaveProperty("codePrecedent");
    expect(data).not.toHaveProperty("codeChangeLe");
  });

  it("couverture nulle + SUCCESSFUL : dernierCode inchangé, pas de codeChangeLe", async () => {
    const { prisma, update } = prismaInventaire("noindex");
    await recopierDansInventaire(
      prisma as never,
      "https://axion-ia.com/fr/a",
      { couverture: null, verdict: null, pageFetchState: "SUCCESSFUL" },
      QUAND,
    );
    const data = update.mock.calls[0]![0].data;
    expect(data).not.toHaveProperty("dernierCode");
    expect(data).not.toHaveProperty("codePrecedent");
    expect(data).not.toHaveProperty("codeChangeLe");
  });

  it("pageFetchState SOFT_404 seul : code soft_404, changement daté", async () => {
    const { prisma, update } = prismaInventaire("indexe");
    await recopierDansInventaire(
      prisma as never,
      "https://axion-ia.com/fr/a",
      { couverture: null, verdict: null, pageFetchState: "SOFT_404" },
      QUAND,
    );
    const data = update.mock.calls[0]![0].data;
    expect(data.dernierCode).toBe("soft_404");
    expect(data.codePrecedent).toBe("indexe");
    expect(data.codeChangeLe).toBe(QUAND);
  });

  it("première inspection (aucun code avant) : pas de « précédent »", async () => {
    const { prisma, update } = prismaInventaire(null);
    await recopierDansInventaire(
      prisma as never,
      "https://axion-ia.com/fr/a",
      { couverture: "Submitted and indexed", verdict: "PASS" },
      QUAND,
    );
    expect(update.mock.calls[0]![0].data).not.toHaveProperty("codePrecedent");
  });

  it("couverture absente : le motif connu n'est pas écrasé par du vide", async () => {
    const { prisma, update } = prismaInventaire("indexe");
    await recopierDansInventaire(
      prisma as never,
      "https://axion-ia.com/fr/a",
      { couverture: null, verdict: "PASS" },
      QUAND,
    );
    const data = update.mock.calls[0]![0].data;
    expect(data).not.toHaveProperty("dernierCode");
    expect(data).not.toHaveProperty("dernierMotif");
  });

  it("adresse inconnue de l'inventaire : rien n'est écrit, aucune ligne créée", async () => {
    const { prisma, update } = prismaInventaire("absente");
    expect(
      await recopierDansInventaire(
        prisma as never,
        "https://axion-ia.com/x",
        { couverture: "a", verdict: null },
        QUAND,
      ),
    ).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });

  it("table absente (P2021) : ignoré, sans lever", async () => {
    const erreur = Object.assign(new Error("table absente"), { code: "P2021" });
    const prisma = {
      seoUrlConnue: { findUnique: vi.fn().mockRejectedValue(erreur), update: vi.fn() },
    };
    await expect(
      recopierDansInventaire(
        prisma as never,
        "https://axion-ia.com/x",
        { couverture: "a", verdict: null },
        QUAND,
      ),
    ).resolves.toBe(false);
  });

  it("modèle absent du client (ancien client Prisma) : ignoré", async () => {
    await expect(
      recopierDansInventaire(
        {},
        "https://axion-ia.com/x",
        { couverture: "a", verdict: null },
        QUAND,
      ),
    ).resolves.toBe(false);
  });
});

describe("la rotation recopie le motif à l'écriture d'une ligne", () => {
  const ligne = {
    chemin: "/fr/a",
    verdict: "PASS",
    couverture: "Submitted and indexed",
    canoniqueGoogle: null,
    canoniqueDeclaree: null,
    dernierPassageRobot: null,
  };

  it("écrit la ligne d'inspection PUIS recopie dans l'inventaire (adresse https du site)", async () => {
    const create = vi.fn().mockResolvedValue({});
    const { prisma: inv, update } = prismaInventaire("explore_non_indexe");
    const acces = accesLignes({ gscInspection: { create, findFirst: vi.fn() }, ...inv } as never, {
      hset: vi.fn(),
    });
    await acces.ecrireLigne(ligne);
    expect(create).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0]![0].where).toEqual({ adresse: "https://axion-ia.com/fr/a" });
    expect(update.mock.calls[0]![0].data.dernierCode).toBe("indexe");
  });

  it("table de l'inventaire absente : la ligne d'inspection est écrite quand même", async () => {
    const create = vi.fn().mockResolvedValue({});
    const erreur = Object.assign(new Error("absente"), { code: "P2021" });
    const acces = accesLignes(
      {
        gscInspection: { create, findFirst: vi.fn() },
        seoUrlConnue: { findUnique: vi.fn().mockRejectedValue(erreur), update: vi.fn() },
      } as never,
      { hset: vi.fn() },
    );
    await expect(acces.ecrireLigne(ligne)).resolves.toBeUndefined();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("code tiré de pageFetchState (texte inconnu ou vide) : dernierMotif est vidé", async () => {
    const { prisma, update } = prismaInventaire("indexe");
    await recopierDansInventaire(
      prisma as never,
      "https://axion-ia.com/fr/a",
      { couverture: null, verdict: "FAIL", pageFetchState: "NOT_FOUND" },
      QUAND,
    );
    const data = update.mock.calls[0]![0].data;
    expect(data.dernierCode).toBe("introuvable_404");
    expect(data.dernierMotif).toBeNull();
  });
});
