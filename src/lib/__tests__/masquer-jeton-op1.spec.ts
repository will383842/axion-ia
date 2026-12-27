// L'adresse voyage aussi en base64url dans le lien d'opposition `op1` des e-mails déjà partis :
// l'effacement doit la masquer là aussi, sans toucher au reste du texte.
import { afterEach, describe, expect, it, vi } from "vitest";
import { ADRESSE_MASQUEE, masquerAdresseDansTexte } from "@/lib/rgpd-erase";
import { jetonOpposition, lireJetonOpposition } from "@/server/email/opposition-jeton";

const ADRESSE = "camille.fictive@exemple-fictif.fr";

afterEach(() => vi.unstubAllEnvs());

describe("masquerAdresseDansTexte : ancien lien d'opposition op1", () => {
  const jeton = (adresse: string) => {
    vi.stubEnv("OPPOSITION_JETON_V2", "false");
    return jetonOpposition(adresse);
  };

  it("masque l'adresse d'un vrai jeton, quelle que soit la casse de l'adresse demandée", () => {
    const j = jeton(ADRESSE);
    const [, corps, signature] = j.split(".") as [string, string, string];
    expect(lireJetonOpposition(j)).toBe(ADRESSE);
    const texte = `<a href="https://axion-ia.com/api/unsubscribe?token=${encodeURIComponent(j)}">stop</a>`;
    const masque = masquerAdresseDansTexte(texte, ADRESSE.toUpperCase());
    expect(masque).not.toContain(corps);
    expect(masque).toBe(
      `<a href="https://axion-ia.com/api/unsubscribe?token=op1.${ADRESSE_MASQUEE}.${signature}">stop</a>`,
    );
  });

  it("ne touche ni au jeton d'une autre personne, ni à la même suite hors d'un jeton", () => {
    const autre = jeton(`x${ADRESSE}`);
    const nu = Buffer.from(ADRESSE, "utf8").toString("base64url");
    const texte = `${autre} et ${nu}`;
    expect(masquerAdresseDansTexte(texte, ADRESSE)).toBe(texte);
  });
});
