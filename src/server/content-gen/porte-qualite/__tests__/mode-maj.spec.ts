import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  DRAPEAU_POINT_FINAL,
  appliquerPorteMiseAJour,
  deciderModeMiseAJour,
  type EntreePorteMiseAJour,
} from "../mode-maj";
import { REGLAGES_PAR_DEFAUT } from "../reglages";
import type { MotifRefus, VerdictPorte } from "../types";

const ON = { [DRAPEAU_POINT_FINAL]: "true" };

const entree = (surcharge: Partial<EntreePorteMiseAJour> = {}): EntreePorteMiseAJour => ({
  articleId: "article-1",
  contentType: "blog_article",
  titre: "Mettre à jour un article",
  metaDescription: "Une mise à jour utile pour un dirigeant de PME.",
  corpsHtml: "<p>Nous intervenons dans vos locaux, partout en France.</p>",
  datePublished: "2026-10-01",
  dateModified: "2026-11-28",
  corpsDejaPublie: "<p>Ancien corps publié.</p>",
  ...surcharge,
});

function deps(surcharge: Record<string, unknown> = {}) {
  return {
    lireConfig: vi.fn(async () => null),
    ecrireVerdict: vi.fn(async () => undefined),
    maintenant: () => new Date("2026-11-28T10:00:00Z"),
    journal: vi.fn(),
    ...surcharge,
  };
}

const motif = (id: string, classe: MotifRefus["classe"] = "dur"): MotifRefus => ({
  id,
  classe,
  statut: "echec",
  raison: `Motif ${id}`,
});

function verdict(surcharge: Partial<VerdictPorte> = {}): VerdictPorte {
  return {
    versionPorte: "test",
    verdict: "bloque",
    note: 100,
    criteres: [],
    motifs: [],
    criteresAbsents: [],
    seuilsFiges: REGLAGES_PAR_DEFAUT,
    ...surcharge,
  };
}

describe("drapeau du mode mise à jour", () => {
  it("ÉTEINT : inerte, aucune lecture, aucune écriture, dans les deux modes", async () => {
    for (const mode of ["mise_a_jour", "manuel"] as const) {
      const d = deps();
      expect(await appliquerPorteMiseAJour(entree(), mode, d, {})).toEqual({ action: "inerte" });
      expect(d.lireConfig).not.toHaveBeenCalled();
      expect(d.ecrireVerdict).not.toHaveBeenCalled();
      expect(d.journal).not.toHaveBeenCalled();
    }
  });
});

describe("mode « mise à jour » automatique", () => {
  it("un verdict non publiable retient l'écriture, avec un verdict en mode maj", async () => {
    const d = deps();
    const r = await appliquerPorteMiseAJour(entree(), "mise_a_jour", d, ON);
    expect(r.action).toBe("retenir");
    expect(d.ecrireVerdict).toHaveBeenCalledTimes(1);
    const ligne = (
      d.ecrireVerdict.mock.calls[0] as unknown as [
        { mode: string; articleId: string; jobId: unknown },
      ]
    )[0];
    expect(ligne.mode).toBe("maj");
    expect(ligne.articleId).toBe("article-1");
    expect(ligne.jobId).toBeNull();
  });

  it("table absente ou écriture en erreur : écriture refusée (échec fermé)", async () => {
    for (const erreur of [{ code: "P2021" }, new Error("boom")]) {
      const d = deps({ ecrireVerdict: vi.fn(async () => Promise.reject(erreur)) });
      const r = await appliquerPorteMiseAJour(entree(), "mise_a_jour", d, ON);
      expect(r.action).toBe("retenir");
      expect(r.action === "retenir" && r.code).toBe(
        (erreur as { code?: string }).code === "P2021"
          ? "porte_table_absente"
          : "porte_ecriture_impossible",
      );
    }
  });

  it("un corps vide n'est jamais écrit", async () => {
    const d = deps();
    const r = await appliquerPorteMiseAJour(entree({ corpsHtml: "   " }), "mise_a_jour", d, ON);
    expect(r).toMatchObject({ action: "retenir", code: "porte_sortie_inexploitable" });
    expect(d.ecrireVerdict).not.toHaveBeenCalled();
  });
});

describe("mode manuel : un humain assume les avertissements, B01 et B03 bloquent", () => {
  it("« partout en France » passe et l'édition est autorisée, verdict écrit", async () => {
    const d = deps();
    const r = await appliquerPorteMiseAJour(entree(), "manuel", d, ON);
    expect(r.action).toBe("autoriser");
    expect(d.ecrireVerdict).toHaveBeenCalledTimes(1);
    const ligne = (d.ecrireVerdict.mock.calls[0] as unknown as [{ mode: string }])[0];
    expect(ligne.mode).toBe("maj");
  });

  it("une faute de doctrine (B01) bloque l'édition", async () => {
    const d = deps();
    const r = await appliquerPorteMiseAJour(
      entree({ corpsHtml: "<p>Nous sommes certifiés Qualiopi.</p>" }),
      "manuel",
      d,
      ON,
    );
    expect(r.action).toBe("retenir");
    expect(r.action === "retenir" && r.raison).toContain("B01");
  });

  it("un prix hors source unique (B03) bloque l'édition", async () => {
    const d = deps();
    const r = await appliquerPorteMiseAJour(
      entree({ corpsHtml: "<p>Notre Diagnostic IA coûte 3 500 € HT.</p>" }),
      "manuel",
      d,
      ON,
    );
    expect(r.action).toBe("retenir");
    expect(r.action === "retenir" && r.raison).toContain("B03");
  });

  it("une erreur d'écriture du verdict refuse aussi l'édition (aucun chemin sans verdict)", async () => {
    const d = deps({ ecrireVerdict: vi.fn(async () => Promise.reject(new Error("boom"))) });
    const r = await appliquerPorteMiseAJour(entree(), "manuel", d, ON);
    expect(r.action).toBe("retenir");
    expect(r.action === "retenir" && r.code).toBe("porte_ecriture_impossible");
  });
});

describe("décision selon le mode", () => {
  it("automatique : seul « publiable » autorise", () => {
    expect(deciderModeMiseAJour(verdict({ verdict: "publiable" }), "mise_a_jour")).toEqual({
      refuse: false,
      raisons: [],
      avertissements: [],
    });
    for (const v of ["a_corriger", "bloque"] as const) {
      const d = deciderModeMiseAJour(
        verdict({ verdict: v, motifs: [motif("B11", "corrigeable")] }),
        "mise_a_jour",
      );
      expect(d.refuse).toBe(true);
      expect(d.raisons).toHaveLength(1);
    }
  });

  it("automatique : un verdict non publiable sans motif garde une raison lisible", () => {
    for (const v of ["a_corriger", "bloque"] as const) {
      const d = deciderModeMiseAJour(verdict({ verdict: v, motifs: [] }), "mise_a_jour");
      expect(d.refuse).toBe(true);
      expect(d.raisons).toHaveLength(1);
      expect(v).toMatch(/a_corriger|bloque/);
    }
  });

  it("manuel : B01 et B03 bloquent, les autres motifs sont des avertissements", () => {
    const d = deciderModeMiseAJour(
      verdict({
        motifs: [motif("B08", "corrigeable"), motif("B01"), motif("B03")],
      }),
      "manuel",
    );
    expect(d.refuse).toBe(true);
    expect(d.raisons).toHaveLength(2);
    expect(d.avertissements.map((m) => m.id)).toEqual(["B08"]);
  });

  it("manuel : les critères pas encore branchés ne sont pas des avertissements", () => {
    const d = deciderModeMiseAJour(
      verdict({
        verdict: "bloque",
        motifs: [motif("B02"), motif("B11", "corrigeable")],
        criteresAbsents: ["B02"],
      }),
      "manuel",
    );
    expect(d.refuse).toBe(false);
    expect(d.avertissements.map((m) => m.id)).toEqual(["B11"]);
  });
});

describe("chemins de contournement : câblage des écritures après publication", () => {
  const lire = (p: string) => readFileSync(p, "utf8");
  it("la mise à jour automatique appelle la porte avant d'écrire le corps", () => {
    const s = lire("src/server/content-gen/equipe/mise-a-jour.ts");
    const i = s.indexOf("await deps.porte(");
    expect(i).toBeGreaterThan(0);
    expect(i).toBeLessThan(s.indexOf("await deps.enregistrer("));
  });
  it("l'édition manuelle et le désarchivage passent par la porte", () => {
    const s = lire("src/server/actions/content-gen/article.ts");
    expect(s.match(/controlerMiseAJourPorte\(/g)?.length).toBe(2);
  });
  it("l'upsert admin du blog passe par la porte pour une édition existante", () => {
    expect(lire("src/features/admin-blog/actions.ts")).toContain("controlerMiseAJourPorte(");
  });
});
