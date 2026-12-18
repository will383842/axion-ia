// @vitest-environment node
// [DEM-1g] Accusé #13 : champ FACULTATIF `equipe.rappelLe` (jour de Paris, ex. « lundi 7 décembre »).
// Présent et bien formé → phrase F2 de l'e-mail ; absent ou mal formé → texte actuel inchangé.
import { render } from "@react-email/render";
import { describe, expect, it } from "vitest";

import { EMAIL_LEGAL } from "@/lib/email/legal-footer";

import { avecDonneesRendu } from "../_layout";
import { ContactConfirmedEmail } from "../contact-confirmed";

const BASE = {
  contactName: "Paul Martin",
  civilite: "Monsieur",
  prenom: "Paul",
  nomFamille: "Martin",
  submissionId: "11111111-1111-4111-8111-111111111111",
};
const EQUIPE = {
  prenom: "Marie",
  accord: "f",
  informe: true,
  rappelSouhaite: true,
  depuis: "equipe-marie-lyon-email",
};
const F2 = "Vous êtes rappelé le lundi 7 décembre, entre 9 h et 19 h.";
const ACTUELLE = "Axion-IA.com vous rappelle.";

async function texte(payload: Record<string, unknown>) {
  const element = <ContactConfirmedEmail locale="fr" payload={payload} />;
  return avecDonneesRendu(
    { oppositionHref: "https://axion-ia.com/fr/opposition?jeton=exemple", lienEspace: null },
    async () => (await render(element, { plainText: true })).replaceAll(EMAIL_LEGAL.address, ""),
  );
}

describe("contact-confirmed · equipe.rappelLe [DEM-1g]", () => {
  it("présent avec souhait de rappel : la phrase F2 remplace « dans tous les cas »", async () => {
    const t = await texte({ ...BASE, equipe: { ...EQUIPE, rappelLe: "lundi 7 décembre" } });
    expect(t).toContain(F2);
    expect(t).not.toContain(ACTUELLE);
    expect(t).toContain("Marie est informée de votre souhait.");
  });

  it("présent sans souhait de rappel : la phrase F2 est dite une fois, seule", async () => {
    const t = await texte({
      ...BASE,
      equipe: { ...EQUIPE, rappelSouhaite: false, rappelLe: "mardi 1er décembre" },
    });
    expect(t).toContain("Vous êtes rappelé le mardi 1er décembre, entre 9 h et 19 h.");
    expect(t.split("entre 9 h et 19 h").length - 1).toBe(1);
    expect(t).not.toContain("Vous avez indiqué souhaiter");
  });

  it("présent avec informe: false : la promesse reste celle d'Axion-IA.com, sans prénom", async () => {
    const t = await texte({
      ...BASE,
      equipe: { ...EQUIPE, informe: false, rappelLe: "lundi 7 décembre" },
    });
    expect(t).toContain(F2);
    expect(t).not.toContain("Marie");
  });

  it("aucun « dans tous les cas » dans le gabarit, avec ou sans jour", async () => {
    for (const rappelLe of [undefined, "lundi 7 décembre"]) {
      const t = await texte({ ...BASE, equipe: { ...EQUIPE, rappelLe } });
      expect(t).not.toContain("dans tous les cas");
    }
  });

  it("absent : texte actuel inchangé", async () => {
    const t = await texte({ ...BASE, equipe: EQUIPE });
    expect(t).toContain(ACTUELLE);
    expect(t).not.toContain("entre 9 h et 19 h");
  });

  it.each([
    ["vide", ""],
    ["aujourd'hui", "aujourd'hui"],
    ["injection", "lundi 7 décembre <script>"],
    ["trop long", "lundi 7 décembre ".repeat(10)],
    ["quantième impossible", "lundi 32 décembre"],
    ["jour inconnu", "lun 7 décembre"],
    ["pas une chaîne", 7],
  ])("mal formé (%s) : ignoré, texte actuel", async (_n, v) => {
    const t = await texte({ ...BASE, equipe: { ...EQUIPE, rappelLe: v } });
    expect(t).toContain(ACTUELLE);
    expect(t).not.toContain("entre 9 h et 19 h");
  });

  it("T-G3 : jamais « {Prénom} vous rappelle » ni « rappelé par {Prénom} » hors la case de souhait", async () => {
    for (const equipe of [
      { ...EQUIPE, rappelLe: "lundi 7 décembre" },
      { ...EQUIPE, rappelSouhaite: false, rappelLe: "lundi 7 décembre" },
      { ...EQUIPE, informe: false, rappelLe: "lundi 7 décembre" },
    ]) {
      const t = await texte({ ...BASE, equipe });
      expect(t).not.toMatch(/Marie (vous rappelle|vous rappellera)/);
      expect(t).not.toMatch(/vous rappellera/);
      expect(t).not.toMatch(/indépendant|freelance|apporteur d/i);
      if (!equipe.rappelSouhaite) expect(t).not.toMatch(/rappelé par/);
    }
  });

  it("en anglais : `rappelLe` ignoré", async () => {
    const element = (
      <ContactConfirmedEmail
        locale="en"
        payload={{ ...BASE, equipe: { ...EQUIPE, rappelLe: "lundi 7 décembre" } }}
      />
    );
    const t = await render(element, { plainText: true });
    expect(t).not.toContain("entre 9 h et 19 h");
  });
});
