// Une réservation annulée d'office (adresse interdite) ne montre ni l'adresse ni le téléphone.

import { describe, expect, it } from "vitest";

import { lignesDetailClient } from "../format-clients";
import { resumerDemande } from "../doublon-client";

const ADRESSE = "adresse-interdite-test@example.com";
const TELEPHONE = "+33 6 00 00 00 00";

function evenement(categorie: "CLIENT_CALL_CANCELED" | "CALENDLY_INVITEE_CANCELED", extra = {}) {
  return {
    category: categorie,
    payload: {
      eventUri: "evt_1",
      inviteeEmail: ADRESSE,
      inviteePhone: TELEPHONE,
      inviteeName: "Personne Test",
      ...extra,
    },
  } as Parameters<typeof lignesDetailClient>[0];
}

describe("alerte d'annulation d'office", () => {
  it.each(["CLIENT_CALL_CANCELED", "CALENDLY_INVITEE_CANCELED"] as const)(
    "%s : adresse et téléphone masqués même si la charge les porte",
    (categorie) => {
      const texte = lignesDetailClient(evenement(categorie, { annuleCarInterdit: true })).join(
        "\n",
      );
      expect(texte).not.toContain("adresse-interdite-test");
      expect(texte).not.toContain("+33 6 00");
      expect(texte).not.toContain("E-mail");
      expect(texte).toContain("adresse interdite");
    },
  );

  it("témoin : une annulation ordinaire garde l'adresse", () => {
    const texte = lignesDetailClient(evenement("CLIENT_CALL_CANCELED")).join("\n");
    expect(texte).toContain(ADRESSE);
  });
});

describe("résumé du salon : même règle", () => {
  it("annulée d'office : ni adresse ni téléphone", () => {
    const resume = resumerDemande(
      evenement("CLIENT_CALL_CANCELED", { annuleCarInterdit: true }) as never,
    );
    expect(JSON.stringify(resume)).not.toContain("adresse-interdite-test");
  });
});
