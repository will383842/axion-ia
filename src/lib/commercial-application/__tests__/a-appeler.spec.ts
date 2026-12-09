import { describe, expect, it } from "vitest";

import {
  AUCUN_APPEL,
  cleAlerte,
  decisionsPermises,
  echeanceAppel,
  estAAppeler,
  type ResumeAppels,
} from "../a-appeler";
import { etapeDuSuivi, type DossierApporteurResume } from "../etape-suivi-apporteur";

const ENVOYE = new Date("2026-12-01T09:00:00Z");
const J = (n: number) => new Date(ENVOYE.getTime() + n * 86_400_000);

function dossier(p: Partial<DossierApporteurResume> = {}): DossierApporteurResume {
  return {
    id: "d1",
    statut: "dossier_en_cours",
    signeParSocieteAt: null,
    contratEnvoyeLe: ENVOYE,
    ...p,
  };
}
const etape = (p: Partial<DossierApporteurResume> = {}) =>
  etapeDuSuivi({ dossier: dossier(p) }, J(0));

const appel = (
  decision: "va_signer" | "rappeler" | "clore",
  revoirLe: string | null,
  nombre = 1,
): ResumeAppels => ({
  nombre,
  dernier: { id: "a1", appeleAt: J(10), decision, revoirLe },
});

describe("À appeler : l'échéance", () => {
  it("J+9 : pas encore ; J+10 : dû", () => {
    expect(estAAppeler(etape(), AUCUN_APPEL, J(9))).toBe(false);
    expect(estAAppeler(etape(), AUCUN_APPEL, J(10))).toBe(true);
    expect(echeanceAppel(etape(), AUCUN_APPEL)).toEqual({ jour: "2026-12-11", motif: "premier" });
  });

  it("un dossier à vérifier (signé par la personne) n'est jamais à appeler", () => {
    expect(estAAppeler(etape({ statut: "a_verifier" }), AUCUN_APPEL, J(40))).toBe(false);
    expect(estAAppeler(etape({ signeParApporteurAt: J(2) }), AUCUN_APPEL, J(40))).toBe(false);
  });

  it("un dossier classé : étape « dossier-classe », jamais dû", () => {
    const e = etape({ classe: true });
    expect(e.type).toBe("dossier-classe");
    expect(estAAppeler(e, AUCUN_APPEL, J(40))).toBe(false);
    expect(etape({ classe: true, statut: "a_completer" }).type).toBe("dossier-classe");
  });

  it("rappeler : date future non, passée oui (idem « il va signer »)", () => {
    for (const d of ["rappeler", "va_signer"] as const) {
      expect(estAAppeler(etape(), appel(d, "2026-12-15"), J(13))).toBe(false); // 14/12
      expect(estAAppeler(etape(), appel(d, "2026-12-15"), J(14))).toBe(true); // 15/12
    }
    expect(echeanceAppel(etape(), appel("va_signer", "2026-12-15"))?.motif).toBe("verification");
    expect(echeanceAppel(etape(), appel("rappeler", "2026-12-15"))?.motif).toBe("rappel");
  });

  it("classé puis rouvert : dû aussitôt (origine + 10)", () => {
    const e = echeanceAppel(etape(), appel("clore", null));
    expect(e).toEqual({ jour: "2026-12-11", motif: "rouvert" });
    expect(estAAppeler(etape(), appel("clore", null), J(30))).toBe(true);
  });

  it("le jour se compte à Paris (23 h 30 UTC = lendemain à Paris)", () => {
    const tard = new Date("2026-12-10T23:30:00Z"); // 11/12 00 h 30 à Paris
    expect(estAAppeler(etape(), AUCUN_APPEL, tard)).toBe(true);
  });
});

describe("À appeler : les décisions et la clé d'alerte", () => {
  it("premier appel : trois décisions ; ensuite il signe ou clore", () => {
    expect(decisionsPermises(0)).toHaveLength(3);
    expect(decisionsPermises(1)).toEqual(["va_signer", "clore"]);
  });
  it("la clé d'alerte change après chaque appel", () => {
    expect(cleAlerte("x", AUCUN_APPEL)).toBe("apporteur-a-appeler-x");
    expect(cleAlerte("x", appel("rappeler", "2026-12-15"))).toBe("apporteur-a-appeler-x-appel-a1");
  });
});
