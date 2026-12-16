/**
 * Lot L4c — mots du renvoi, délai de 24 h, lien « Appeler », et qui voit le numéro.
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  delaiRenvoiAtteint,
  libelleRefusEnvoi,
  lienAppel,
  LIBELLES_REFUS_ENVOI,
} from "../libelles-renvoi";
import { peutVoirEmailsDesFiches } from "@/features/admin-emails/emails-de-la-personne";

describe("lienAppel", () => {
  it("garde les chiffres et le + de tête", () => {
    expect(lienAppel("+33 6 12 34 56 78")).toBe("tel:+33612345678");
    expect(lienAppel("06.12.34.56.78")).toBe("tel:0612345678");
  });
  it("pas de numéro exploitable : pas de lien", () => {
    expect(lienAppel(null)).toBeNull();
    expect(lienAppel("")).toBeNull();
    expect(lienAppel("12 3")).toBeNull();
  });
  it("aucun caractère de script ne passe dans le lien", () => {
    expect(lienAppel("0612345678;javascript:alert(1)")).toMatch(/^tel:\+?\d+$/);
  });
});

describe("delaiRenvoiAtteint", () => {
  const maintenant = new Date("2026-12-13T12:00:00Z");
  it("avant 24 h : non ; après : oui ; sans date : non", () => {
    expect(delaiRenvoiAtteint(new Date("2026-12-13T00:00:00Z"), maintenant)).toBe(false);
    expect(delaiRenvoiAtteint(new Date("2026-12-12T11:59:00Z"), maintenant)).toBe(true);
    expect(delaiRenvoiAtteint(null, maintenant)).toBe(false);
  });
});

describe("libellés de refus", () => {
  it("chaque refus du pré-vol a une phrase, sans adresse", () => {
    for (const code of ["adresse_en_rebond_dur", "personne_ecartee", "verification_requise"]) {
      expect(LIBELLES_REFUS_ENVOI[code]).toBeTruthy();
      expect(LIBELLES_REFUS_ENVOI[code]).not.toMatch(/@/);
    }
  });
  it("un code inconnu reste lisible", () => {
    expect(libelleRefusEnvoi("zzz")).toContain("zzz");
  });
});

describe("qui voit le numéro", () => {
  it("🔴 seuls admin et super_admin ; un éditeur, un lecteur, rien : non", () => {
    expect(peutVoirEmailsDesFiches("admin")).toBe(true);
    expect(peutVoirEmailsDesFiches("super_admin")).toBe(true);
    expect(peutVoirEmailsDesFiches("editor")).toBe(false);
    expect(peutVoirEmailsDesFiches("viewer")).toBe(false);
    expect(peutVoirEmailsDesFiches(undefined)).toBe(false);
  });
});
