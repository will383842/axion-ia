/** Montants éteints : pas de section vide. Texte commun : retiré en entier, compté une fois. */
import { describe, expect, it } from "vitest";

import { chiffresPages } from "../chiffres";
import pageAvecPaliers from "../contenus/qui-peut-devenir-apporteur-d-affaires.json";
import { formuleLongue } from "../formules";
import { developper } from "../jetons";
import { textesCommuns, textesPropres } from "../textes";
import { pageSchema } from "../types";

const page = pageSchema.parse(pageAvecPaliers);
const c = chiffresPages(true);
const types = (allume: boolean) =>
  developper(page, chiffresPages(allume)).sections.map((s) => s.bloc.type);

describe("paliers et textes communs", () => {
  it("la section des paliers disparaît quand les montants sont éteints", () => {
    expect(types(true)).toContain("paliers");
    expect(types(false)).not.toContain("paliers");
  });

  it("une formule est retirée entière et comptée une seule fois", () => {
    const avec = { ...page, sections: [], questions: [], reponse: formuleLongue(c) };
    expect(textesPropres(avec, c).join(" ")).not.toMatch(/par le client, et 15/);
    const longue = textesCommuns(avec, c).filter((t) => formuleLongue(c).includes(t));
    expect(longue.filter((t) => t === formuleLongue(c))).toHaveLength(1);
  });
});
