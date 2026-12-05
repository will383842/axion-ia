import { describe, expect, it } from "vitest";
import {
  signerInvitation,
  verifierInvitation,
  lienInvitation,
} from "@/lib/reviews/jeton-invitation";
import { SITE_URL } from "@/lib/site-url";
import { fabriqueLienSigne } from "@/lib/security/lien-signe";

const ID = "3f2b8c1e-0a4d-4f6e-9b7a-1c2d3e4f5a6b";
const MAINTENANT = 1_800_000_000;
const DANS_UN_MOIS = MAINTENANT + 30 * 86400;

describe("jeton d'invitation d'avis", () => {
  it("signé puis vérifié", () => {
    const j = signerInvitation(ID, DANS_UN_MOIS)!;
    expect(j).toMatch(/^\d+\./);
    expect(verifierInvitation(ID, j, MAINTENANT)).toBe(true);
  });
  it("insensible à la casse de l'identifiant", () => {
    const j = signerInvitation(ID.toUpperCase(), DANS_UN_MOIS)!;
    expect(verifierInvitation(ID, j, MAINTENANT)).toBe(true);
  });
  it("jeton altéré refusé", () => {
    const j = signerInvitation(ID, DANS_UN_MOIS)!;
    const alt = j.slice(0, -1) + (j.endsWith("A") ? "B" : "A");
    expect(verifierInvitation(ID, alt, MAINTENANT)).toBe(false);
  });
  it("autre invitation refusée", () => {
    const j = signerInvitation(ID, DANS_UN_MOIS)!;
    expect(verifierInvitation("00000000-0000-4000-8000-000000000000", j, MAINTENANT)).toBe(false);
  });
  it("expiré refusé", () => {
    const j = signerInvitation(ID, MAINTENANT - 10)!;
    expect(verifierInvitation(ID, j, MAINTENANT)).toBe(false);
  });
  it("jeton sans échéance refusé", () => {
    const sans = fabriqueLienSigne({
      domaine: "avis-invitation",
      version: 1,
      cle: "axion-avis-invitation",
    }).signer(ID)!;
    expect(verifierInvitation(ID, sans, MAINTENANT)).toBe(false);
  });
  it("jeton d'un autre domaine refusé", () => {
    const autre = fabriqueLienSigne({
      domaine: "apporteur-compte",
      version: 1,
      cle: "axion-apporteur-compte",
    }).signer(ID, { expireA: DANS_UN_MOIS })!;
    expect(verifierInvitation(ID, autre, MAINTENANT)).toBe(false);
  });
  it("M09 : la durée vient de expire_at (60 j client, 90 j collaborateur), rien n'est figé", () => {
    const j60 = signerInvitation(ID, MAINTENANT + 60 * 86400)!;
    const j90 = signerInvitation(ID, MAINTENANT + 90 * 86400)!;
    expect(verifierInvitation(ID, j60, MAINTENANT + 59 * 86400)).toBe(true);
    expect(verifierInvitation(ID, j60, MAINTENANT + 61 * 86400)).toBe(false);
    expect(verifierInvitation(ID, j90, MAINTENANT + 89 * 86400)).toBe(true);
    expect(verifierInvitation(ID, j90, MAINTENANT + 91 * 86400)).toBe(false);
  });
  it("M09 : une relance repousse expire_at et porte un nouveau jeton", () => {
    const ancien = signerInvitation(ID, MAINTENANT + 60 * 86400)!;
    const relance = signerInvitation(ID, MAINTENANT + 90 * 86400)!;
    expect(relance).not.toBe(ancien);
    expect(verifierInvitation(ID, relance, MAINTENANT + 75 * 86400)).toBe(true);
    expect(verifierInvitation(ID, ancien, MAINTENANT + 75 * 86400)).toBe(false);
  });
  it("les URL : clients et collaborateurs, jamais d'autre forme", () => {
    const j = signerInvitation(ID, DANS_UN_MOIS)!;
    expect(lienInvitation("client", ID, j)).toBe(`${SITE_URL}/fr/avis/donner/${ID}/${j}`);
    expect(lienInvitation("collaborateur", ID, j)).toBe(
      `${SITE_URL}/fr/avis/collaborateur/${ID}/${j}`,
    );
  });
});
