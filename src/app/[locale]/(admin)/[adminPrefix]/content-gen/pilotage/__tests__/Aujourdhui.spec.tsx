import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  construireAujourdhui,
  type EntreeAujourdhui,
} from "@/server/seo-pilotage/ecran/aujourdhui";
import { Aujourdhui } from "../_v2/Aujourdhui";

const BASE = "/fr/admin/content-gen/pilotage";
const sain: EntreeAujourdhui = {
  maintenant: "2026-12-04T10:00:00.000Z",
  source: { etat: "disponible", donneesJusquAu: "2026-12-02", explication: "ok" },
  changements: [
    {
      id: "a",
      page: "/fr/blog/x",
      champ: "metaTitle",
      etat: "appliquee",
      appliqueeLe: "2026-12-03T08:00:00.000Z",
    },
  ],
  propositions: 2,
  majArticles: "eteint",
  taches: [
    {
      cle: "liens",
      dernier: { quand: "2026-12-03T05:00:00.000Z", issue: "saute", motif: "interrupteur_eteint" },
    },
  ],
  indexation: { total: 1, parCouverture: [], parType: [], canoniquesDivergentes: [], enrichis: [] },
  depenses: [{ fournisseur: "anthropic", plafondUsd: 100, depenseUsd: 90 }],
};
const rendre = (e: EntreeAujourdhui) =>
  renderToStaticMarkup(<Aujourdhui vue={construireAujourdhui(e)} base={BASE} />);

describe("Aujourdhui (rendu)", () => {
  it("montre les quatre sections, le lien d'annulation et le lien de validation", () => {
    const h = rendre(sain);
    for (const t of [
      "Ce qui ne va pas",
      "Ce qui attend votre validation",
      "Ce qui a été fait ces 7 derniers jours",
      "tâche par tâche",
    ])
      expect(h).toContain(t);
    expect(h).toContain(`href="${BASE}?onglet=en_mesure"`);
    expect(h).toContain(`href="${BASE}?onglet=propositions"`);
    expect(h).toContain("Éteinte");
    expect(h).toContain("03/12/2026");
  });

  it("article modifié : son titre et son adresse ; le reste garde sa seule adresse", () => {
    const [c] = sain.changements!;
    expect(rendre({ ...sain, changements: [{ ...c!, titre: "L'IA en PME" }] })).toContain(
      "« L&#x27;IA en PME », ",
    );
    expect(rendre({ ...sain, changements: [{ ...c!, titre: null }] })).toContain(
      'modifié sur <span class="break-all">/fr/blog/x</span>',
    );
  });

  it("problème : rouge accompagné d'un mot et d'une action, accessible (liste, aucun tableau)", () => {
    const h = rendre(sain);
    expect(h).toContain("Problème : ");
    expect(h).toContain("Quoi faire :");
    expect(h).toContain("90 % du plafond");
    expect(h).toContain("color:var(--color-admin-destructive)");
    expect(h).toContain("<h2");
    expect(h).not.toContain("<table");
  });

  it("sources illisibles : phrases « indisponible », aucun « 0 », pas de « tout va bien »", () => {
    const h = rendre({
      ...sain,
      source: null,
      changements: null,
      propositions: null,
      majArticles: null,
      taches: null,
      indexation: null,
      depenses: null,
    });
    expect(h).toContain("Indisponible.");
    expect(h).toContain("Je n&#x27;ai pas pu vérifier");
    expect(h).not.toContain("Tout va bien");
    expect(h).not.toMatch(/>0</);
  });

  it("tout va bien : le dit, et n'invente pas de problème", () => {
    const h = rendre({ ...sain, propositions: 0, depenses: [], taches: [] });
    expect(h).toContain("Tout va bien");
    expect(h).not.toContain("Problème : ");
    expect(h).toContain("Rien n&#x27;attend votre accord");
    expect(h).toContain("État inconnu");
  });
});

describe("courbe horaire (P-gsc-4)", () => {
  it("absente sans relevé ; présente avec repère de mise en ligne et heures partielles", () => {
    expect(rendre(sain)).not.toContain("Google, heure par heure");
    const point = (h: number, partiel: boolean) => ({
      heure: `2026-12-04T0${h}:00:00.000Z`,
      clics: 1,
      impressions: 10,
      partiel,
    });
    const h = renderToStaticMarkup(
      <Aujourdhui
        base={BASE}
        vue={{
          ...construireAujourdhui(sain),
          horaire: {
            calculeLe: "2026-12-04T09:13:00.000Z",
            points: [point(5, false), point(6, false), point(7, true)],
            misesEnLigne: [{ sha: "abcdef1", le: "2026-12-04T06:30:00.000Z", prs: [12] }],
          },
        }}
      />,
    );
    expect(h).toContain("Google, heure par heure");
    expect(h).toContain("abcdef1");
    expect(h).toContain("stroke-dasharray");
    expect(h).toContain("partielles");
  });
});
