/** K10 (V2-8) : consignes déterministes, un cas par ligne du tableau du plan. */
import { describe, it, expect } from "vitest";
import {
  proposerCorrections,
  PLAFOND_DECISIONS,
  type AdresseInventaire,
  type ContexteConsignes,
} from "../consignes";

const NOW = new Date("2026-12-14T11:17:00Z");
const J = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

const adr = (chemin: string, o: Partial<AdresseInventaire> = {}): AdresseInventaire => ({
  chemin,
  famille: "a_classer",
  etatAttendu: "a_classer",
  dernierCode: null,
  depuis: null,
  affichageLe: null,
  statutHttp: null,
  ...o,
});
const ctx = (o: Partial<ContexteConsignes> = {}): ContexteConsignes => ({
  maintenant: NOW,
  successeurs: new Map(),
  cibleVerifiee: () => true,
  liensRediriges: new Map(),
  ...o,
});
const actions = (l: ReturnType<typeof proposerCorrections>) => l.map((p) => p.action);

describe("consignes", () => {
  it("404 + successeur 200 indexable de même famille ⇒ redirection_301 vers lui", () => {
    const r = proposerCorrections(
      [adr("/fr/blog/vieux", { dernierCode: "introuvable_404", famille: "blog" })],
      ctx({ successeurs: new Map([["/fr/blog/vieux", "/fr/blog/nouveau"]]) }),
    );
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ action: "redirection_301", cibleProposee: "/fr/blog/nouveau" });
    expect(r[0]!.decision).toBe(false);
  });

  it("successeur non vérifié par le contrôle du plan ⇒ pas de 301", () => {
    const r = proposerCorrections(
      [adr("/fr/blog/vieux", { dernierCode: "introuvable_404" })],
      ctx({
        successeurs: new Map([["/fr/blog/vieux", "/fr/blog/nouveau"]]),
        cibleVerifiee: () => false,
      }),
    );
    expect(actions(r)).not.toContain("redirection_301");
  });

  it("jamais de cible « / » ni l'accueil, même si un successeur le prétend", () => {
    for (const cible of ["/", "/fr", "/fr/"]) {
      const r = proposerCorrections(
        [adr("/fr/blog/vieux", { dernierCode: "introuvable_404" })],
        ctx({ successeurs: new Map([["/fr/blog/vieux", cible]]) }),
      );
      expect(r.some((p) => p.cibleProposee !== undefined)).toBe(false);
    }
  });

  it("404 sans successeur et sans affichage depuis 90 jours ⇒ laisser_404, marquée décision", () => {
    const r = proposerCorrections(
      [adr("/fr/x", { dernierCode: "introuvable_404", affichageLe: J(120) })],
      ctx(),
    );
    expect(r[0]).toMatchObject({ action: "laisser_404", decision: true });
  });

  it("404 sans successeur mais affichée il y a 10 jours ⇒ rien", () => {
    const r = proposerCorrections(
      [adr("/fr/x", { dernierCode: "introuvable_404", affichageLe: J(10) })],
      ctx(),
    );
    expect(r).toEqual([]);
  });

  it("jamais plus de 50 propositions « décision » par semaine", () => {
    const toutes = Array.from({ length: 80 }, (_, i) =>
      adr(`/fr/x${i}`, { dernierCode: "introuvable_404" }),
    );
    const r = proposerCorrections(toutes, ctx());
    expect(r.filter((p) => p.decision)).toHaveLength(PLAFOND_DECISIONS);
  });

  it("redirection + liens internes vers elle ⇒ corriger_liens, ≤ 20 pages sources", () => {
    const sources = Array.from({ length: 30 }, (_, i) => `/fr/s${i}`);
    const r = proposerCorrections(
      [adr("/fr/ancien", { dernierCode: "redirection" })],
      ctx({ liensRediriges: new Map([["/fr/ancien", sources]]) }),
    );
    expect(r[0]).toMatchObject({ action: "corriger_liens" });
    expect(r[0]!.sources).toHaveLength(20);
  });

  it("adresse au plan avec un motif d'exclusion ⇒ retirer_du_plan (renvoi V2-1)", () => {
    const r = proposerCorrections(
      [adr("/fr/a-propos", { famille: "au_plan", dernierCode: "noindex" })],
      ctx(),
    );
    expect(actions(r)).toEqual(["retirer_du_plan"]);
  });

  it("FAQ Track B en noindex ⇒ seulement decision_will_1 (une ligne groupée), jamais 410/301", () => {
    const r = proposerCorrections(
      [
        adr("/fr/faq/a", { famille: "faq_track_b", dernierCode: "noindex" }),
        adr("/fr/faq/b", { famille: "faq_track_b", dernierCode: "introuvable_404" }),
        adr("/fr/faq/c", { famille: "faq_track_b", dernierCode: "redirection" }),
      ],
      ctx({ successeurs: new Map([["/fr/faq/b", "/fr/faq/z"]]) }),
    );
    expect(actions(r)).toEqual(["decision_will_1"]);
    expect(r[0]!.sources.length).toBeGreaterThan(0);
  });

  it("offre close encore connue ⇒ url_deleted, UNIQUEMENT sous /carrieres/", () => {
    const r = proposerCorrections(
      [
        adr("/fr/carrieres/charge-subventions", { famille: "offre_close", dernierCode: "indexe" }),
        adr("/fr/blog/hors-sujet", { famille: "offre_close", dernierCode: "indexe" }),
      ],
      ctx(),
    );
    expect(r.filter((p) => p.action === "url_deleted").map((p) => p.chemin)).toEqual([
      "/fr/carrieres/charge-subventions",
    ]);
  });

  it("indexable + explorée non indexée depuis plus de 28 jours ⇒ enrichir_ou_fusionner", () => {
    const r = proposerCorrections(
      [
        adr("/fr/p1", {
          etatAttendu: "indexable",
          dernierCode: "explore_non_indexe",
          depuis: J(40),
        }),
        adr("/fr/p2", {
          etatAttendu: "indexable",
          dernierCode: "explore_non_indexe",
          depuis: J(5),
        }),
      ],
      ctx(),
    );
    expect(r.map((p) => `${p.action}:${p.chemin}`)).toEqual(["enrichir_ou_fusionner:/fr/p1"]);
  });

  it("adresse mal codée en 5xx ⇒ corriger_proxy", () => {
    const r = proposerCorrections(
      [adr("/fr/%E9", { famille: "mal_codee", dernierCode: "erreur_5xx", statutHttp: 502 })],
      ctx(),
    );
    expect(actions(r)).toEqual(["corriger_proxy"]);
  });

  it("clé (cible) unique et stable ; priorité = adresses concernées × poids", () => {
    const l = [
      adr("/fr/a", { dernierCode: "introuvable_404" }),
      adr("/fr/ancien", { dernierCode: "redirection" }),
    ];
    const c = ctx({ liensRediriges: new Map([["/fr/ancien", ["/fr/s1", "/fr/s2"]]]) });
    const r1 = proposerCorrections(l, c);
    const r2 = proposerCorrections([...l].reverse(), c);
    expect(r1.map((p) => p.cible)).toEqual(r2.map((p) => p.cible));
    expect(new Set(r1.map((p) => p.cible)).size).toBe(r1.length);
    const cl = r1.find((p) => p.action === "corriger_liens")!;
    expect(cl.priorite).toBeGreaterThan(r1.find((p) => p.action === "laisser_404")!.priorite);
  });
});
