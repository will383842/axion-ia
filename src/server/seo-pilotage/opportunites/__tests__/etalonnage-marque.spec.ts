import { describe, expect, it, vi } from "vitest";
import type { GscLotResultat } from "@/server/content-gen/seo/gsc-client";
import * as requetesGoogle from "../../lecture-unique/requetes-google";
import { libelleMarque } from "../marque-affichage";
import { CLE_ETALONNAGE_MARQUE, ecartParts, tacheEtalonnageMarque } from "../etalonnage-marque";

const ALLUME = { GSC_MARQUE_OFFICIELLE_ENABLED: "true" };
const MAINTENANT = () => new Date("2026-12-16T08:00:00Z");

function prismaFactice() {
  const upsert = vi.fn().mockResolvedValue({});
  vi.spyOn(requetesGoogle, "lireRequetesParPage").mockResolvedValue([
    { requete: "axion ia avis", chemin: "/a", position: 1, impressions: 100, clics: 10 },
    { requete: "formation ia entreprise", chemin: "/b", position: 2, impressions: 300, clics: 10 },
  ]);
  return { upsert, prisma: { contentGenConfig: { upsert } } as never };
}
const lot = (rows: GscLotResultat["rows"]): GscLotResultat => ({ etat: "ok", rows, complet: true });

describe("tacheEtalonnageMarque", () => {
  it("éteinte : aucun appel", async () => {
    const recherche = vi.fn();
    const { prisma } = prismaFactice();
    expect(await tacheEtalonnageMarque({ prisma, recherche, env: {} })).toEqual({
      issue: "saute",
      motif: "eteinte",
    });
    expect(recherche).not.toHaveBeenCalled();
  });

  it("0 ligne : stocke « indisponible pour la propriete », sans lire l'heuristique", async () => {
    const { prisma, upsert } = prismaFactice();
    const recherche = vi.fn().mockResolvedValue(lot([]));
    const r = await tacheEtalonnageMarque({
      prisma,
      recherche,
      env: ALLUME,
      maintenant: MAINTENANT,
    });
    expect(r).toEqual({ issue: "fait", etat: "indisponible" });
    expect(recherche).toHaveBeenCalledTimes(1);
    expect(recherche.mock.calls[0]![0].dimensions).toEqual(["date", "brandedClassification"]);
    const arg = upsert.mock.calls[0]![0];
    expect(arg.where.key).toBe(CLE_ETALONNAGE_MARQUE);
    expect(arg.update.value.motif).toBe("indisponible pour la propriete");
    expect(libelleMarque(arg.update.value)).toBe("classement officiel indisponible");
  });

  it("lignes présentes : stocke les parts officielles et l'écart avec l'heuristique", async () => {
    const { prisma, upsert } = prismaFactice();
    const recherche = vi.fn().mockResolvedValue(
      lot([
        { keys: ["2026-12-01", "BRANDED"], clicks: 20, impressions: 200, ctr: 0, position: 0 },
        { keys: ["2026-12-01", "NON_BRANDED"], clicks: 20, impressions: 200, ctr: 0, position: 0 },
      ]),
    );
    const r = await tacheEtalonnageMarque({
      prisma,
      recherche,
      env: ALLUME,
      maintenant: MAINTENANT,
    });
    expect(r).toEqual({ issue: "fait", etat: "ok" });
    const v = upsert.mock.calls[0]![0].update.value;
    expect(v.officielle).toEqual({ impressions: 0.5, clics: 0.5 });
    expect(v.heuristique).toEqual({ impressions: 0.25, clics: 0.5 });
    expect(v.ecart).toEqual({ impressions: 0.25, clics: 0 });
    expect(libelleMarque(v)).toBe("Part marque officielle 50.0 % / heuristique 25.0 %");
  });

  it("refus ou quota : saute sans rien écrire", async () => {
    const { prisma, upsert } = prismaFactice();
    const recherche = vi.fn().mockResolvedValue({ etat: "refus", rows: [], complet: false });
    expect(await tacheEtalonnageMarque({ prisma, recherche, env: ALLUME })).toEqual({
      issue: "saute",
      motif: "refus",
    });
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe("ecartParts", () => {
  it("rend null si une des parts manque", () => {
    expect(ecartParts({ impressions: 0.3, clics: null }, { impressions: 0.1, clics: 0.2 })).toEqual(
      { impressions: 0.2, clics: null },
    );
  });
});
