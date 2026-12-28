/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";

import { echeancePaiement } from "@/features/apporteurs-reseau/autofacture-donnees";

import { echeanceExamen } from "../echeance-examen";
import { jourLimiteExamen } from "../examen-appel-delai";

const jour = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

describe("échéance d'un virement en attente d'examen", () => {
  it("le 15e jour de l'examen quand il est avant l'échéance de 30 jours", () => {
    const ouvertAt = new Date("2026-12-05T09:00:00Z");
    const r = echeanceExamen({ ouvertAt, emissionAutofacture: new Date("2026-12-01T09:00:00Z") });
    expect(jour(r)).toBe("2026-12-20");
    expect(jour(r)).toBe(jourLimiteExamen(ouvertAt));
  });

  it("l'échéance de 30 jours de l'autofacture quand elle est avant", () => {
    const emission = new Date("2026-11-14T09:00:00Z");
    const r = echeanceExamen({
      ouvertAt: new Date("2026-12-09T09:00:00Z"),
      emissionAutofacture: emission,
    });
    expect(jour(r)).toBe("2026-12-14");
    expect(r!.getTime()).toBe(echeancePaiement(emission, null).getTime());
  });

  it("un paiement intégral du client plus ancien avance l'échéance, comme sur le PDF", () => {
    const r = echeanceExamen({
      ouvertAt: new Date("2026-12-09T09:00:00Z"),
      emissionAutofacture: new Date("2026-12-01T09:00:00Z"),
      paiementIntegral: new Date("2026-11-01T09:00:00Z"),
    });
    expect(jour(r)).toBe("2026-12-01");
  });

  it("la date figée sur la pièce passe avant celle du contrat", () => {
    const r = echeanceExamen({
      ouvertAt: new Date("2027-03-25T09:00:00Z"),
      emissionAutofacture: new Date("2027-03-20T09:00:00Z"),
      echeancePiece: new Date("2027-02-10T12:00:00Z"),
      echeanceFigee: new Date("2027-04-08T12:00:00Z"),
    });
    expect(jour(r)).toBe("2027-04-08");
  });

  it("les deux dates égales : cette date", () => {
    const r = echeanceExamen({
      ouvertAt: new Date("2026-12-05T09:00:00Z"),
      emissionAutofacture: new Date("2026-11-20T09:00:00Z"),
    });
    expect(jour(r)).toBe("2026-12-20");
  });

  it("jour de Paris : l'ouverture à 23 h 30 UTC compte pour le lendemain", () => {
    const r = echeanceExamen({
      ouvertAt: new Date("2026-12-04T23:30:00Z"),
      emissionAutofacture: new Date("2026-12-01T09:00:00Z"),
    });
    expect(jour(r)).toBe("2026-12-20");
  });

  it("une date qui manque ou illisible : null", () => {
    const d = new Date("2026-12-05T09:00:00Z");
    expect(echeanceExamen({ ouvertAt: null, emissionAutofacture: d })).toBeNull();
    expect(echeanceExamen({ ouvertAt: d, emissionAutofacture: null })).toBeNull();
    expect(echeanceExamen({ ouvertAt: undefined, emissionAutofacture: undefined })).toBeNull();
    expect(echeanceExamen({ ouvertAt: new Date("x"), emissionAutofacture: d })).toBeNull();
  });
});
