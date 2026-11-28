import { describe, expect, it } from "vitest";
import { PLANCHER_ATTRIBUTION } from "../../suivi/resultat";
import {
  construireDossier,
  type EntreesDossier,
  type ResultatSemaine,
} from "./dossier";

const LUNDI = new Date("2026-11-23T00:00:00Z");

function entrees(sur: Partial<EntreesDossier> = {}): EntreesDossier {
  return {
    semaine: LUNDI,
    besoins: { nouveau: 3, en_brief: 1 },
    briefs: { valide: 2, pas_d_angle: 1 },
    refus: [
      { role: "expert", code: "generique" },
      { role: "expert", code: "generique" },
      { role: "verificateur", code: "chiffre_retire" },
    ],
    couts: [
      { jobId: "j1", role: "redacteur", costUsd: 1.5, statutJob: "publie" },
      { jobId: "j1", role: "expert", costUsd: 0.5, statutJob: "publie" },
      { jobId: "j2", role: "redacteur", costUsd: 1, statutJob: "abandonne" },
    ],
    resultats: [
      {
        echeance: "j28",
        affichages: PLANCHER_ATTRIBUTION + 120,
        clics: 12,
        position: 6,
        donneesInsuffisantes: false,
      },
      {
        echeance: "j28",
        affichages: PLANCHER_ATTRIBUTION + 80,
        clics: 8,
        position: 8,
        donneesInsuffisantes: false,
      },
    ],
    gabarits: [
      { slug: "blog-from-title-v1", contentType: "blog_from_title", systemPrompt: "prompt" },
    ],
    ...sur,
  };
}

describe("dossier hebdomadaire (C15)", () => {
  it("compte les refus par rôle et par code, jamais un taux de réussite par rôle inventé", () => {
    const d = construireDossier(entrees());
    expect(d.semaine).toBe("2026-11-23");
    expect(d.refus.total).toBe(3);
    expect(d.refus.parRole[0]).toEqual({ cle: "expert", nombre: 2 });
    expect(d.refus.parCode[0]).toEqual({ cle: "generique", nombre: 2 });
    expect(d.besoins).toEqual({ nouveau: 3, en_brief: 1 });
    expect(d.briefs).toEqual({ valide: 2, pas_d_angle: 1 });
    expect(d.roles.find((r) => r.role === "expert")).toMatchObject({
      refus: 2,
      coutUsd: 0.5,
      tentatives: null,
      tauxReussite: null,
    });
  });

  it("coût total, par rôle, et par contenu publié / abandonné (jobs distincts)", () => {
    const d = construireDossier(entrees());
    expect(d.couts.totalUsd).toBe(3);
    expect(d.couts.parRole).toEqual([
      { role: "redacteur", usd: 2.5 },
      { role: "expert", usd: 0.5 },
    ]);
    expect(d.couts.parContenuPublieUsd).toBe(2);
    expect(d.couts.parContenuAbandonneUsd).toBe(1);
    expect(d.publications).toEqual({
      contenusPublies: 1,
      contenusAbandonnes: 1,
      tauxReussite: 0.5,
    });
  });

  it("sans contenu publié ni abandonné : coûts unitaires et taux à null, jamais 0", () => {
    const d = construireDossier(
      entrees({ couts: [{ jobId: null, role: "strateg", costUsd: 0.2, statutJob: null }] }),
    );
    expect(d.couts.parContenuPublieUsd).toBeNull();
    expect(d.couts.parContenuAbandonneUsd).toBeNull();
    expect(d.publications.tauxReussite).toBeNull();
  });

  it("sous le plancher d'attribution : chiffres présents mais donneesInsuffisantes", () => {
    const faible: ResultatSemaine = {
      echeance: "j28",
      affichages: PLANCHER_ATTRIBUTION - 1,
      clics: 1,
      position: 10,
      donneesInsuffisantes: false,
    };
    const d = construireDossier(entrees({ resultats: [faible] }));
    expect(d.resultats.donneesInsuffisantes).toBe(true);
    expect(d.resultats.affichages).toBe(PLANCHER_ATTRIBUTION - 1);
    expect(d.resultats.nonMesure).toContain("impressions");
    expect(d.alertes).toContain(
      "Résultats insuffisants : aucune conclusion ne doit être tirée des mesures.",
    );
  });

  it("aucune mesure mûre : tout à null et aucune conclusion", () => {
    const d = construireDossier(
      entrees({
        resultats: [
          {
            echeance: "j7",
            affichages: 500,
            clics: 10,
            position: 4,
            donneesInsuffisantes: false,
          },
        ],
      }),
    );
    expect(d.resultats.mesures).toBe(0);
    expect(d.resultats.affichages).toBeNull();
    expect(d.resultats.clics).toBeNull();
    expect(d.resultats.positionMoyenne).toBeNull();
    expect(d.resultats.donneesInsuffisantes).toBe(true);
    expect(d.resultats.nonMesure).toBe("aucune mesure à J28 ou J90");
  });

  it("une mesure marquée insuffisante par C12 n'est pas exploitée", () => {
    const d = construireDossier(
      entrees({
        resultats: [
          {
            echeance: "j28",
            affichages: 900,
            clics: 10,
            position: 4,
            donneesInsuffisantes: true,
          },
        ],
      }),
    );
    expect(d.resultats.affichages).toBeNull();
    expect(d.resultats.donneesInsuffisantes).toBe(true);
  });

  it("moyenne de position simple par contenu mesuré, et alerte sous 25 % de réussite", () => {
    const d = construireDossier(
      entrees({
        couts: [
          { jobId: "j1", role: "redacteur", costUsd: 1, statutJob: "publie" },
          { jobId: "j2", role: "redacteur", costUsd: 1, statutJob: "abandonne" },
          { jobId: "j3", role: "redacteur", costUsd: 1, statutJob: "abandonne" },
          { jobId: "j4", role: "redacteur", costUsd: 1, statutJob: "abandonne" },
        ],
        resultats: [
          {
            echeance: "j28",
            affichages: 400,
            clics: 4,
            position: 4,
            donneesInsuffisantes: false,
          },
          {
            echeance: "j90",
            affichages: 400,
            clics: 4,
            position: 8,
            donneesInsuffisantes: false,
          },
        ],
      }),
    );
    expect(d.resultats.positionMoyenne).toBe(6);
    expect(d.publications.tauxReussite).toBe(0.25);
    expect(d.alertes).not.toContain(
      "Taux de réussite sous 25 % : ralentir la chaîne plutôt que continuer à dépenser.",
    );
  });

  it("alerte quand le taux de réussite passe sous 25 %", () => {
    const d = construireDossier(
      entrees({
        couts: [
          { jobId: "j1", role: "redacteur", costUsd: 1, statutJob: "publie" },
          { jobId: "j2", role: "redacteur", costUsd: 1, statutJob: "abandonne" },
          { jobId: "j3", role: "redacteur", costUsd: 1, statutJob: "abandonne" },
          { jobId: "j4", role: "redacteur", costUsd: 1, statutJob: "abandonne" },
          { jobId: "j5", role: "redacteur", costUsd: 1, statutJob: "abandonne" },
        ],
      }),
    );
    expect(d.publications.tauxReussite).toBe(0.2);
    expect(d.alertes).toContain(
      "Taux de réussite sous 25 % : ralentir la chaîne plutôt que continuer à dépenser.",
    );
  });

  it("les coûts invalides (négatifs, NaN) ne gonflent pas les totaux", () => {
    const d = construireDossier(
      entrees({
        couts: [
          { jobId: null, role: "redacteur", costUsd: -1, statutJob: null },
          { jobId: null, role: "redacteur", costUsd: Number.NaN, statutJob: null },
          { jobId: null, role: "redacteur", costUsd: 0.5, statutJob: null },
        ],
      }),
    );
    expect(d.couts.totalUsd).toBe(0.5);
  });
});
