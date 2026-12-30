/** La carte « faites la facture de ma prime » : textes validés, un seul geste, rien de coché d'avance. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { TEXTES_VERSEMENTS_V10 } from "../../_v10/textes-v10/versements";
import { CONTENU_FACTURE } from "../../mes-commissions/textes-accord";
import { CartesAccordFacture } from "../CarteAccordFacture";

vi.mock("server-only", () => ({}));
vi.mock("../../mes-commissions/actions-accord-facture", () => ({
  autoriserFactureDePrimeAction: async () => undefined,
}));

const demande = {
  challengeId: "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10",
  titre: "Challenge d'essai",
  etat: "a_donner" as const,
  montantHtCents: 71_300,
  donneLe: null,
  attente: null,
};
const rendre = (d: Record<string, unknown>) =>
  renderToStaticMarkup(<CartesAccordFacture demandes={[{ ...demande, ...d }]} id="i" jeton="j" />)
    .replace(/&#x27;/g, "'")
    .replace(/\s/g, " ");

describe("carte de l'accord", () => {
  it("prime validée : montant, texte accepté, cinq points, un bouton, aucune case", () => {
    const h = rendre({});
    expect(h).toContain("Votre prime : 713 € hors taxes");
    expect(h).toContain("Vous n'avez pas de facture à écrire.");
    expect(h).toContain("J'autorise Axion-IA.com à établir, en mon nom et pour mon compte");
    expect(h).toContain("J'autorise Axion-IA.com à faire ma facture");
    expect(h.match(/<li>/g)!.length).toBe(5 + CONTENU_FACTURE.length);
    expect(h).not.toContain('type="checkbox"');
  });
  it("en vérification : ni montant ni promesse", () => {
    const h = rendre({ etat: "a_verifier", montantHtCents: null });
    expect(h).toContain("Nous vérifions votre prime.");
    expect(h).not.toContain("Votre prime :");
  });
  it.each([
    [null, "Nous préparons votre facture."],
    ["tva", "Il nous manque votre régime de TVA"],
    ["pieces", "quand nous aurons vos pièces"],
    ["ferme", "Votre entreprise n'est plus active"],
  ])("accord donné, attente %s : la phrase juste, plus de bouton", (attente, phrase) => {
    const h = rendre({ etat: "donne", donneLe: new Date("2027-01-12T10:00:00Z"), attente });
    expect(h).toContain("Vous avez donné votre accord le 12 janvier 2027.");
    // La somme reste lisible : la ligne « à venir » disparaît jusqu'à la facture.
    expect(h).toContain("Votre prime : 713 € hors taxes");
    expect(h).toContain(phrase);
    expect(h).not.toContain("<form");
  });
  it("accord donné AVANT la validation : la facture n'est pas promise", () => {
    const h = rendre({
      etat: "donne",
      montantHtCents: null,
      donneLe: new Date("2027-01-05T10:00:00Z"),
    });
    expect(h).toContain("Si elle est validée, nous ferons votre facture");
    expect(h).not.toContain("Nous préparons votre facture.");
  });
  it("facture déjà reçue : rien d'autre à faire", () => {
    expect(rendre({ etat: "deja_recue" })).toContain("Vous n'avez rien d'autre à faire.");
  });
  it("la liste « ce qu'il faut écrire » est celle du nouvel espace", () => {
    expect(CONTENU_FACTURE).toEqual(TEXTES_VERSEMENTS_V10.contenuFacture);
  });
});
