/** Les marques internes de la chaîne ne sont pas du texte ; tout autre commentaire fait refuser. */
import { describe, expect, it } from "vitest";
import { marquerBlocsExemple } from "../blocs-exemple";

const TABLE =
  "<p>Hypothèses de calcul : outil 3 600 € par an.</p><table><tr><th>Poste</th><th>sans l'IA</th><th>avec l'IA</th></tr><tr><td>Marge après coûts, première année</td><td>144 000 €</td><td>160 000 €</td></tr></table>";
const PHRASE =
  "Dans cet exemple, la ligne « Marge après coûts, première année » donne 160 000 € dans la colonne « avec l'IA », contre 144 000 € dans la colonne « sans l'IA ».";

const admise = (html: string) =>
  marquerBlocsExemple(html.split(/(?=<(?:p|li|td|h2|h3)[\s>])/i)).at(-1) === true;

describe.each(["<!--apport:A-->", "<!--/apport-->"])("marque %s", (m) => {
  it.each([
    ["après la phrase", `${TABLE}<p>${PHRASE}${m}</p>`],
    ["avant la phrase", `${TABLE}<p>${m}${PHRASE}</p>`],
    ["dans la phrase", `${TABLE}<p>${PHRASE.replace("donne ", `donne ${m}`)}</p>`],
    ["entre tableau et paragraphe", `${TABLE}${m}<p>${PHRASE}</p>`],
    ["après le paragraphe", `${TABLE}<p>${PHRASE}</p>${m}`],
    ["dans le tableau", `${TABLE.replace("<td>160", `<td>${m}160`)}<p>${PHRASE}</p>`],
  ])("admise : %s", (_n, html) => {
    expect(admise(html)).toBe(true);
  });
});

describe.each([
  "<!-- note -->",
  "<!--apport:E-->",
  "<!--apport:A caché-->",
  "<!-- /apport -->",
  "<!--garanti-->",
])("autre commentaire %s", (c) => {
  it.each([
    ["après la phrase", `${TABLE}<p>${PHRASE}${c}</p>`],
    ["dans la phrase", `${TABLE}<p>${PHRASE.replace("donne ", `donne ${c}`)}</p>`],
    ["entre tableau et paragraphe", `${TABLE}${c}<p>${PHRASE}</p>`],
    ["après le paragraphe", `${TABLE}<p>${PHRASE}</p>${c}`],
    ["dans le tableau", `${TABLE.replace("<td>160", `<td>${c}160`)}<p>${PHRASE}</p>`],
  ])("refusée : %s", (_n, html) => {
    expect(admise(html)).toBe(false);
  });
});

it("un texte ajouté après la marque fait toujours refuser", () => {
  expect(admise(`${TABLE}<p>${PHRASE}<!--/apport--> Garanti.</p>`)).toBe(false);
});
