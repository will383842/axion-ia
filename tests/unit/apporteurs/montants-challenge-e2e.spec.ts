// Le filtre de l'essai de bout en bout : AUCUN montant de prime n'est toléré, même publié, même dans son bloc.
import { describe, expect, it } from "vitest";

import { sansMontantsDuChallenge } from "../../e2e/flows/outillage/montants-challenge";

const bloc = (t: string) => `<section class="x" id="challenges-du-mois">${t}</section>`;
const restants = (html: string) => html.match(/\d+(?: \d{3})*(?:,\d+)? ?€/g) ?? [];
const PUBLIE = [{ paliers: [{ montantHtCents: 200_000 }, { montantHtCents: 123_450 }] }];

describe("aucun montant de prime toléré", () => {
  it("garde les montants d'un challenge publié, dans le bloc", () => {
    const html = bloc("<p>2 000 € HT</p><p>1 234,50 € HT</p>");
    expect(restants(sansMontantsDuChallenge(html, PUBLIE))).toEqual(["2 000 €", "1 234,50 €"]);
  });

  it("garde tout autre montant, y compris un montant plus long qui finit pareil", () => {
    const html = bloc("<p>300 €</p><p>12 000 €</p>");
    expect(restants(sansMontantsDuChallenge(html, PUBLIE))).toEqual(["300 €", "12 000 €"]);
  });

  it("garde un montant écrit hors du bloc", () => {
    const html = `<p>2 000 €</p>${bloc("<p>2 000 €</p>")}<p>1 234,50 €</p>`;
    expect(sansMontantsDuChallenge(html, PUBLIE)).toBe(html);
  });

  it("rien de publié : rien n'est retiré", () => {
    const html = bloc("<p>2 000 €</p>");
    expect(sansMontantsDuChallenge(html, [])).toBe(html);
  });
});
