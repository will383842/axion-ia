// La règle des rappels J+3 / J+5 de l'e-mail « après notre échange » (2026-12-08), module PUR.

import { describe, expect, it } from "vitest";

import {
  PREFIXE_JOB_RAPPEL_APRES_ECHANGE,
  jobIdRappelApresEchange,
  motifSansRelance,
  rappelDu,
  type EtatRelanceApresEchange,
} from "../relance-apres-echange";

const T0 = new Date("2026-12-01T10:00:00Z");
const apres = (jours: number, heures = 0) =>
  new Date(T0.getTime() + jours * 86_400_000 + heures * 3_600_000);

describe("rappelDu — bornes", () => {
  it("rien avant J+3", () => {
    expect(rappelDu(T0, apres(0))).toBeNull();
    expect(rappelDu(T0, apres(2, 23))).toBeNull();
  });
  it("le rappel 1 sur [J+3, J+5[", () => {
    expect(rappelDu(T0, apres(3))).toBe(1);
    expect(rappelDu(T0, apres(4, 23))).toBe(1);
  });
  it("le rappel 2 sur [J+5, J+10[", () => {
    expect(rappelDu(T0, apres(5))).toBe(2);
    expect(rappelDu(T0, apres(9, 23))).toBe(2);
  });
  it("rien à partir de J+10", () => {
    expect(rappelDu(T0, apres(10))).toBeNull();
    expect(rappelDu(T0, apres(40))).toBeNull();
  });
  it("J+3 raté et J+5 atteint : seul le 2 est dû, jamais les deux", () => {
    expect(rappelDu(T0, apres(5, 3))).toBe(2);
  });
});

const LIBRE: EtatRelanceApresEchange = {
  contratDemande: false,
  dossierOuvert: false,
  corbeille: false,
  archiveeLe: null,
  rebond: false,
  oppose: false,
  interdit: false,
  efface: false,
};

describe("motifSansRelance", () => {
  it("rien ne s'oppose : on relance", () => {
    expect(motifSansRelance(LIBRE, T0)).toBeNull();
  });
  it("chaque motif d'arrêt", () => {
    expect(motifSansRelance({ ...LIBRE, contratDemande: true }, T0)).toBe("contrat-demande");
    expect(motifSansRelance({ ...LIBRE, dossierOuvert: true }, T0)).toBe("dossier");
    expect(motifSansRelance({ ...LIBRE, corbeille: true }, T0)).toBe("corbeille");
    expect(motifSansRelance({ ...LIBRE, rebond: true }, T0)).toBe("rebond");
    expect(motifSansRelance({ ...LIBRE, oppose: true }, T0)).toBe("oppose");
    expect(motifSansRelance({ ...LIBRE, interdit: true }, T0)).toBe("interdit");
    expect(motifSansRelance({ ...LIBRE, efface: true }, T0)).toBe("efface");
  });
  it("archivée APRÈS l'envoi : arrêt ; archivée AVANT : on relance (décision produit)", () => {
    expect(motifSansRelance({ ...LIBRE, archiveeLe: apres(1) }, T0)).toBe("archive");
    expect(motifSansRelance({ ...LIBRE, archiveeLe: apres(-1) }, T0)).toBeNull();
  });
  it("« non retenu » / « sans suite » ne sont PAS des motifs : la pure fonction ne les connaît pas", () => {
    const etat = { ...LIBRE, sansSuite: true, nonRetenu: true } as EtatRelanceApresEchange;
    expect(motifSansRelance(etat, T0)).toBeNull();
  });
});

describe("jobIdRappelApresEchange", () => {
  it("clé <préfixe><empreinte>-<id du journal d'origine>-j3|j5, sans « : »", () => {
    expect(PREFIXE_JOB_RAPPEL_APRES_ECHANGE).toBe("apporteur-apres-echange-rappel-");
    const j3 = jobIdRappelApresEchange("h:abc", "log-1", 1);
    const j5 = jobIdRappelApresEchange("h:abc", "log-1", 2);
    expect(j3).toBe("apporteur-apres-echange-rappel-h-abc-log-1-j3");
    expect(j5).toBe("apporteur-apres-echange-rappel-h-abc-log-1-j5");
    expect(j3).not.toContain(":");
    expect(jobIdRappelApresEchange("h:abc", "log-2", 1)).not.toBe(j3);
  });
});
