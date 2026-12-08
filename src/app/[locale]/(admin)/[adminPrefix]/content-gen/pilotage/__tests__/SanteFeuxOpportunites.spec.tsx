import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  CATALOGUE_TACHES,
  construireAujourdhui,
  type EntreeAujourdhui,
} from "@/server/seo-pilotage/ecran/aujourdhui";
import type { OpportunitePageValeur } from "@/server/seo-pilotage/lecture-unique/opportunites-valeur";
import { SanteFeux } from "../_v2/SanteFeux";

const MAINTENANT = "2026-12-07T10:00:00.000Z";
const sain: EntreeAujourdhui = {
  maintenant: MAINTENANT,
  source: { etat: "disponible", donneesJusquAu: "2026-12-05", explication: "ok" },
  changements: [],
  propositions: 0,
  majArticles: "eteint",
  taches: CATALOGUE_TACHES.map((t) => ({
    cle: t.cle,
    dernier: { quand: "2026-12-07T05:00:00.000Z", issue: "fait" as const, motif: null },
  })),
  indexation: { total: 1, parCouverture: [], parType: [], canoniquesDivergentes: [], enrichis: [] },
  depenses: [{ fournisseur: "anthropic", plafondUsd: 100, depenseUsd: 10 }],
};
const page: OpportunitePageValeur = {
  chemin: "/fr/formation-ia",
  nbPistes: 2,
  detecteurs: ["a"],
  affichagesZone: 1200,
  prospectsEstimes: 8,
  estime: true,
  priorite: 1,
};
const rendre = (o: ReadonlyArray<OpportunitePageValeur> | null | undefined) =>
  renderToStaticMarkup(
    <SanteFeux
      vue={construireAujourdhui(sain)}
      base="/fr/admin/content-gen/pilotage"
      maintenant={MAINTENANT}
      opportunites={o}
    />,
  );

describe("SanteFeux : pistes classées par valeur (G5)", () => {
  it("les pistes entrent dans l'unique liste « À faire maintenant », marquées « estimé »", () => {
    const h = rendre([page]);
    expect(h.match(/À faire maintenant/g)).toHaveLength(1);
    expect(h).toContain("Piste : ");
    expect(h).toContain("/fr/formation-ia");
    expect(h).toContain("≈ 8 prospects");
    expect(h).toContain("estimé");
    expect(h).toContain("?onglet=equipe");
    expect(h).not.toContain("Rien à faire pour l");
  });

  it("pistes illisibles : le dit", () => {
    expect(rendre(null)).toContain("n&#x27;ont pas pu être classées");
  });

  it("non chargées (absent) : rien de plus que l'écran existant", () => {
    const h = rendre(undefined);
    expect(h).toContain("Rien à faire pour l");
    expect(h).not.toContain("classées");
  });
});
