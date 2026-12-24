// @vitest-environment node
// Le lien de connexion de l'espace ressources est personnel : il n'est porté que
// par le bouton, jamais recopié en clair dessous.
import { render } from "@react-email/render";
import { describe, expect, it } from "vitest";

import { RessourcesMagicLinkEmail } from "../ressources-magic-link";

const LIEN = "https://axion-ia.com/fr/ressources/connexion?jeton=jeton-dessai-123";

describe("lien de connexion ressources", () => {
  it.each(["fr", "en"] as const)("%s : une seule fois, dans le bouton", async (locale) => {
    // Charge telle qu'une file plus ancienne la porte (avec `destinataireNom`).
    const el = RessourcesMagicLinkEmail({
      locale,
      payload: { magicLink: LIEN, destinataireNom: "Camille", expiresInMin: 15 },
    });
    const html = await render(el);
    expect(html.split(LIEN).length - 1).toBe(1);
    expect(html.replace(/<[^>]*>/g, " ")).not.toContain("jeton-dessai-123");
  });
});
