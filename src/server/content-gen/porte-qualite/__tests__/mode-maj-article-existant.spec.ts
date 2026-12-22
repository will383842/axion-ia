/**
 * Mode « mise_a_jour » sur un article DÉJÀ publié : un texte réellement conforme est autorisé,
 * un texte fautif reste refusé. Contenu neuf : voir porte.spec.ts (inchangé).
 */
import { describe, expect, it, vi } from "vitest";
import { compterMots, texteDe } from "../html";
import {
  DRAPEAU_POINT_FINAL,
  appliquerPorteMiseAJour,
  type EntreePorteMiseAJour,
} from "../mode-maj";
import { deciderModeMiseAJour } from "../mode-maj";
import { REGLAGES_PAR_DEFAUT } from "../reglages";
import type { MotifRefus, VerdictPorte } from "../types";
import { corpsValide, mots, REPONSE_DIRECTE } from "./fixtures";

const ON = { [DRAPEAU_POINT_FINAL]: "true" };
const TITRE = "Démarrer avec l'IA dans une PME : les 4 premières étapes";
const sansH1 = (h: string) => h.replace(/<h1\b[^>]*>[\s\S]*?<\/h1>\s*/i, "");
const sansApports = (h: string) => h.replace(/<!--\/?apport[^>]*-->/g, "");

const deps = () => ({
  lireConfig: vi.fn(async () => null),
  ecrireVerdict: vi.fn(async () => undefined),
  maintenant: () => new Date("2026-11-28T10:00:00Z"),
  journal: vi.fn(),
});

const entree = (s: Partial<EntreePorteMiseAJour> = {}): EntreePorteMiseAJour => ({
  articleId: "a1",
  contentType: "blog_article",
  titre: TITRE,
  corpsHtml: sansH1(corpsValide({ h2: 5, motsParSection: 300 })),
  directAnswer: REPONSE_DIRECTE,
  keyTakeaway: "Commencez par une seule tâche répétitive, mesurez le gain, puis étendez.",
  datePublished: "2026-10-01",
  dateModified: "2026-11-28",
  corpsDejaPublie: sansH1(corpsValide({ h2: 5, motsParSection: 290 })),
  miseAJourDeLaPageProprietaire: true,
  ...s,
});

const lancer = (e: EntreePorteMiseAJour) => appliquerPorteMiseAJour(e, "mise_a_jour", deps(), ON);

describe("mise_a_jour : un texte conforme est autorisé", () => {
  it("texte conforme + données réelles de l'article : autorisé, critères non branchés tracés", async () => {
    const r = await lancer(entree());
    expect(r.action).toBe("autoriser");
    if (r.action !== "autoriser") return;
    const ids = r.avertissements.map((m) => m.id);
    // sources non branchées : avertissements ; les six jamais écrits sont dans le verdict (nonBranchesToleres)
    for (const id of ["B05", "B06", "B13"]) {
      expect(ids).toContain(id);
    }
    expect(r.avertissements.every((m) => /toléré/.test(m.raison))).toBe(true);
  });

  it("le H1 de contrôle n'est pas écrit : le corps reçu n'est pas modifié", async () => {
    const e = entree();
    const avant = e.corpsHtml;
    await lancer(e);
    expect(e.corpsHtml).toBe(avant);
  });

  it("apport original absent avant ET après (sans aggravation) : toléré, tracé", async () => {
    const r = await lancer(
      entree({
        corpsHtml: sansApports(sansH1(corpsValide({ h2: 5, motsParSection: 300 }))),
        corpsDejaPublie: sansApports(sansH1(corpsValide({ h2: 5, motsParSection: 290 }))),
      }),
    );
    expect(r.action).toBe("autoriser");
    if (r.action === "autoriser") {
      expect(r.avertissements.find((m) => m.id === "B07")?.raison).toMatch(/pas aggravé/);
    }
  });

  it("nombre de H2 hérité (2 avant, 2 après) : toléré ; 2 avant, 1 après : noté sans bloquer (C46)", async () => {
    const h2 = (n: number) => sansH1(corpsValide({ h2: n, motsParSection: Math.round(1500 / n) }));
    // texte DIFFÉRENT de l'ancien (B14 lit le corps seul : identique + date neuve est refusé)
    const ancien = sansH1(corpsValide({ h2: 2, motsParSection: 740 }));
    const ok = await lancer(entree({ corpsHtml: h2(2), corpsDejaPublie: ancien }));
    expect(ok.action).toBe("autoriser");
    // C46 : un nombre de H2 hors fourchette est une cause LÉGÈRE de B11 (notée, jamais bloquante).
    const pire = await lancer(entree({ corpsHtml: h2(1), corpsDejaPublie: ancien }));
    expect(pire.action).toBe("autoriser");
  });
});

describe("mise_a_jour : un texte fautif reste refusé", () => {
  const refuse = async (e: EntreePorteMiseAJour, id: string) => {
    const r = await lancer(e);
    expect(r.action).toBe("retenir");
    expect(r.action === "retenir" && r.code).toContain(id);
  };

  it("B01 : doctrine (financement public)", async () => {
    const corps = entree().corpsHtml.replace(
      "</p>",
      " Votre formation est financée à 100 % par le CPF et l'OPCO.</p>",
    );
    await refuse(entree({ corpsHtml: corps }), "B01");
  });

  it("B11b : saut de niveau de titre", async () => {
    await refuse(
      entree({ corpsHtml: entree().corpsHtml + "<h2>Fin</h2><h4>Saut</h4><p>x</p>" }),
      "B11b",
    );
  });

  it("B14 : date de publication absente", async () => {
    await refuse(entree({ datePublished: null }), "B14");
  });

  it("B08 : réponse directe absente ou trop courte", async () => {
    await refuse(entree({ directAnswer: null }), "B08");
    await refuse(entree({ directAnswer: "Trop court." }), "B08");
  });

  it("B11c : réponse sous le H1 absente (le H1 de contrôle ne la fabrique pas)", async () => {
    const corps = entree().corpsHtml.replace(/^<p>[\s\S]*?<\/p>\s*/, "");
    await refuse(entree({ corpsHtml: corps }), "B11c");
  });

  it("B11 : texte trop court, même si l'ancien l'était aussi (défaut de mots jamais hérité)", async () => {
    const court = sansH1(corpsValide({ h2: 4, motsParSection: 100 }));
    await refuse(entree({ corpsHtml: court, corpsDejaPublie: court }), "B11");
  });

  it("B11 : le titre n'ajoute aucun mot au plancher (corps sous 850 mots, titre long)", async () => {
    let m = 100;
    let corps = sansH1(corpsValide({ h2: 5, motsParSection: m }));
    while (compterMots(texteDe(corps)) < 840)
      corps = sansH1(corpsValide({ h2: 5, motsParSection: ++m }));
    expect(compterMots(texteDe(corps))).toBeLessThan(850);
    const titreLong = mots(20);
    expect(compterMots(texteDe(corps)) + 20).toBeGreaterThanOrEqual(850);
    await refuse(entree({ corpsHtml: corps, titre: titreLong, corpsDejaPublie: corps }), "B11");
  });

  it("le code de refus ne cite que les critères bloquants, pas les critères tolérés", async () => {
    const r = await lancer(entree({ datePublished: null }));
    expect(r.action === "retenir" && r.code).toBe("porte_maj:B14");
  });
});

describe("mise_a_jour : sans titre, le comportement d'avant est conservé", () => {
  it("titre vide : pas de H1 de contrôle, B11a refuse", async () => {
    const r = await lancer(entree({ titre: "" }));
    expect(r.action).toBe("retenir");
    expect(r.action === "retenir" && r.code).toContain("B11a");
  });
});

describe("décision : garde-fous des tolérances (verdicts construits)", () => {
  const mk = (
    motifs: MotifRefus[],
    criteres: VerdictPorte["criteres"] = [],
    absents: string[] = [],
  ): VerdictPorte => ({
    versionPorte: "t",
    verdict: "bloque",
    note: 100,
    criteres,
    motifs,
    criteresAbsents: absents,
    seuilsFiges: REGLAGES_PAR_DEFAUT,
  });
  const m = (id: string, statut: "echec" | "non_evalue", raison: string): MotifRefus => ({
    id,
    classe: "derogeable",
    statut,
    raison,
  });
  const cr = (id: string, statut: "echec" | "ok", raison: string | null, preuves: string[] = []) =>
    ({ id, classe: "derogeable", statut, raison, preuves }) as VerdictPorte["criteres"][number];

  it("B05, B06, B13 en échec réel : refusés", () => {
    for (const id of ["B05", "B06", "B13"]) {
      const d = deciderModeMiseAJour(mk([m(id, "echec", "défaut réel")]), "mise_a_jour");
      expect(d.refuse).toBe(true);
    }
  });

  it("B05, B06, B13 : erreur de critère (« Le contrôle a échoué ») refusée ; source absente tolérée", () => {
    for (const id of ["B05", "B06", "B13"]) {
      expect(
        deciderModeMiseAJour(
          mk([m(id, "non_evalue", "Le contrôle a échoué (boom).")]),
          "mise_a_jour",
        ).refuse,
      ).toBe(true);
      expect(
        deciderModeMiseAJour(mk([m(id, "non_evalue", "Source non branchée.")]), "mise_a_jour")
          .refuse,
      ).toBe(false);
    }
  });

  it("B07 : tolérance refusée si le défaut est nouveau, si aggravé, ou sans verdict d'avant", () => {
    const motifB07 = m("B07", "echec", "Aucun apport");
    const apres = mk([motifB07], [cr("B07", "echec", "x", ["B : vérifié"])]);
    // sans verdict d'avant
    expect(deciderModeMiseAJour(apres, "mise_a_jour", { verdictCorpsSeul: apres }).refuse).toBe(
      true,
    );
    // défaut absent avant (B07 ok dans le texte publié) : nouveau défaut
    const avantOk = mk([], [cr("B07", "ok", null, ["A : vérifié", "B : vérifié"])]);
    expect(
      deciderModeMiseAJour(apres, "mise_a_jour", { verdictCorpsSeul: apres, verdictAvant: avantOk })
        .refuse,
    ).toBe(true);
    // aggravé : 1 vérifié avant, 0 après
    const avant1 = mk([motifB07], [cr("B07", "echec", "x", ["B : vérifié"])]);
    const apres0 = mk([motifB07], [cr("B07", "echec", "x", ["B : refus"])]);
    expect(
      deciderModeMiseAJour(apres0, "mise_a_jour", {
        verdictCorpsSeul: apres0,
        verdictAvant: avant1,
      }).refuse,
    ).toBe(true);
    // même compte mais un type perdu (B avant, A après) : refusé
    const apresA = mk([motifB07], [cr("B07", "echec", "x", ["A : vérifié"])]);
    expect(
      deciderModeMiseAJour(apresA, "mise_a_jour", {
        verdictCorpsSeul: apresA,
        verdictAvant: avant1,
      }).refuse,
    ).toBe(true);
    // non aggravé : toléré
    expect(
      deciderModeMiseAJour(apres, "mise_a_jour", { verdictCorpsSeul: apres, verdictAvant: avant1 })
        .refuse,
    ).toBe(false);
  });
});

describe("B14 lu sur le corps seul, et critères tolérés tracés (relecture 1c)", () => {
  it("texte identique + date neuve : refusé même si le H1 de contrôle rend le texte différent", async () => {
    const corps = sansH1(corpsValide({ h2: 5, motsParSection: 300 }));
    const r = await lancer(entree({ corpsHtml: corps, corpsDejaPublie: corps }));
    expect(r.action).toBe("retenir");
    expect(r.action === "retenir" && r.code).toContain("B14");
  });

  it("decider : verdict complet publiable mais B14 en défaut sur le corps seul : refus", () => {
    const mk = (motifs: MotifRefus[], verdict: "publiable" | "bloque"): VerdictPorte => ({
      versionPorte: "t",
      verdict,
      note: 100,
      criteres: [],
      motifs,
      criteresAbsents: [],
      seuilsFiges: REGLAGES_PAR_DEFAUT,
    });
    const complet = mk([], "publiable");
    const corpsSeul = mk(
      [{ id: "B14", classe: "derogeable", statut: "echec", raison: "Date changée" }],
      "bloque",
    );
    const d = deciderModeMiseAJour(complet, "mise_a_jour", { verdictCorpsSeul: corpsSeul });
    expect(d.refuse).toBe(true);
    expect(d.idsBloquants).toContain("B14");
  });

  it("les critères tolérés sont écrits dans l'enveloppe du verdict (sans migration)", async () => {
    const ecrites: unknown[] = [];
    const d = {
      ...deps(),
      ecrireVerdict: async (l: unknown) => {
        ecrites.push(l);
      },
    };
    const r = await appliquerPorteMiseAJour(entree(), "mise_a_jour", d, ON);
    expect(r.action).toBe("autoriser");
    const ligne = ecrites[0] as {
      criteres: { toleres?: Array<{ id: string; raison: string }> };
    };
    const ids = (ligne.criteres.toleres ?? []).map((t) => t.id);
    expect(ids.length).toBeGreaterThan(0);
    const six = (
      (ligne.criteres as { nonBranchesToleres?: Array<{ id: string }> }).nonBranchesToleres ?? []
    ).map((t) => t.id);
    expect(six).toContain("B09");
  });
});
