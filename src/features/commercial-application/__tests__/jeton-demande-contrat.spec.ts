import { afterEach, describe, expect, it, vi } from "vitest";

import { lienDemandeContrat, signatureDemandeValide } from "../jeton-demande-contrat";

const FICHE = "11111111-1111-4111-8111-111111111111";
const AUTRE = "22222222-2222-4222-8222-222222222222";
const T0 = new Date("2026-12-10T10:00:00Z");

const signatureDe = (lien: string | null): string => (lien ?? "").split("/").pop() ?? "";
const secondes = (d: Date): number => Math.floor(d.getTime() / 1000);

afterEach(() => vi.unstubAllEnvs());

describe("lien signé de la demande de contrat (domaine apporteur-demande-contrat)", () => {
  it("le lien vit sous /apporteur/dossier/demande-contrat/<fiche>/<signature>", () => {
    const l = lienDemandeContrat(FICHE, T0)!;
    expect(l).toContain(`/apporteur/dossier/demande-contrat/${FICHE}/`);
  });

  it("aller-retour : la signature émise est valable avant l'échéance (60 jours)", () => {
    const sig = signatureDe(lienDemandeContrat(FICHE, T0));
    expect(signatureDemandeValide(FICHE, sig, secondes(T0))).toBe(true);
    const veille = secondes(new Date(T0.getTime() + 60 * 86_400_000 - 1000));
    expect(signatureDemandeValide(FICHE, sig, veille)).toBe(true);
  });

  it("expirée au-delà de 60 jours", () => {
    const sig = signatureDe(lienDemandeContrat(FICHE, T0));
    const apres = secondes(new Date(T0.getTime() + 60 * 86_400_000 + 1000));
    expect(signatureDemandeValide(FICHE, sig, apres)).toBe(false);
  });

  it("une signature d'une autre fiche est refusée", () => {
    const sig = signatureDe(lienDemandeContrat(FICHE, T0));
    expect(signatureDemandeValide(AUTRE, sig, secondes(T0))).toBe(false);
  });

  it("une signature falsifiée, vide ou mal formée est refusée", () => {
    const sig = signatureDe(lienDemandeContrat(FICHE, T0));
    const [exp, mac] = sig.split(".");
    expect(signatureDemandeValide(FICHE, `${exp}.${"A".repeat(43)}`, secondes(T0))).toBe(false);
    expect(signatureDemandeValide(FICHE, `${Number(exp) + 99999}.${mac}`, secondes(T0))).toBe(
      false,
    );
    expect(signatureDemandeValide(FICHE, "", secondes(T0))).toBe(false);
    expect(signatureDemandeValide(FICHE, "x.y", secondes(T0))).toBe(false);
  });

  it("l'identifiant est lu sans tenir compte de la casse", () => {
    const sig = signatureDe(lienDemandeContrat(FICHE.toUpperCase(), T0));
    expect(signatureDemandeValide(FICHE, sig, secondes(T0))).toBe(true);
  });

  it("sans AUTH_SECRET en production : aucun lien, aucune signature valable", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_SECRET", "");
    expect(lienDemandeContrat(FICHE, T0)).toBeNull();
    expect(signatureDemandeValide(FICHE, "1.".padEnd(45, "A"), 0)).toBe(false);
  });
});
