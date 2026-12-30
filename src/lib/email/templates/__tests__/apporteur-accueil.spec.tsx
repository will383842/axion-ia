// Lot 11-C1 : l'e-mail d'accueil et le lien du dossier porté par un seul e-mail (W-P1-12, W-P1-15a).
import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "../index";

const rendre = async (
  nom: "apporteur-accueil" | "apporteur-issue-retenu",
  payload: Record<string, unknown>,
) => (await renderEmailTemplate(nom, "fr", payload)).text;

const aPlat = (t: string) => t.replace(/\s+/g, " ");

describe("apporteur-accueil", () => {
  it("contrat 2.11 : attribution et période partent de la réservation du rendez-vous", async () => {
    const t = aPlat(await rendre("apporteur-accueil", { departSixMois: "reservation" }));
    expect(t).toContain("rendez-vous avec nous est réservé");
    expect(t).toContain("part de cette réservation ou de cette commande");
    expect(t).not.toMatch(/rendez-vous tenu/);
  });

  it("autre contrat : renvoie au contrat, sans règle affirmée", async () => {
    const t = aPlat(await rendre("apporteur-accueil", { departSixMois: "rendez_vous" }));
    expect(t).toContain("suivent les règles écrites dans votre contrat");
    expect(t).not.toContain("6 mois");
  });

  it("aucun montant, aucun gain, aucun lien de dossier", async () => {
    const t = aPlat(
      await rendre("apporteur-accueil", {
        contactName: "Camille Exemple",
        dateContreSignature: "3 mars 2027",
        departSixMois: "reservation",
        dossierUrl: "https://example.test/apporteur/dossier/x/y",
      }),
    );
    expect(t).toContain("depuis le 3 mars 2027");
    expect(t).not.toMatch(/€|gagn|revenu/i);
    expect(t).not.toContain("example.test");
  });
});

describe("apporteur-issue-retenu : le lien n'est porté qu'une fois", () => {
  const dossierUrl = "https://example.test/apporteur/dossier/x/y";

  it("lien déjà parti : ni bouton ni document personnel, et le texte y renvoie", async () => {
    const r = await renderEmailTemplate("apporteur-issue-retenu", "fr", {
      dossierUrl,
      lienDossierDejaEnvoye: true,
    });
    expect(r.html).not.toContain("example.test");
    expect(aPlat(r.text)).toContain("vous a déjà été envoyé dans un autre e-mail");
    expect(aPlat(r.text)).not.toContain("Nous vous enverrons votre contrat");
  });

  it("sans le champ, comme avant : le lien est là", async () => {
    const r = await renderEmailTemplate("apporteur-issue-retenu", "fr", { dossierUrl });
    expect(r.html).toContain("example.test");
  });
});
