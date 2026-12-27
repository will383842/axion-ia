import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ContratLisible } from "../ContratLisible";
import { alineasDuBloc } from "@/lib/alineas-contrat";

const CITATION =
  "> **Titre.**\n>\n> - premier\n> suite du premier\n> - second (`abc`)\n> (a) lettre";

describe("alinéas du contrat 2.13", () => {
  it("sépare puces et alinéas, garde les suites de ligne, retire les accents graves", () => {
    expect(alineasDuBloc(CITATION)).toEqual([
      { texte: "**Titre.**", puce: false },
      { texte: "premier suite du premier", puce: true },
      { texte: "second (abc)", puce: true },
      { texte: "(a) lettre", puce: false },
    ]);
  });

  it("sans l'option, le rendu reste celui d'avant : tout dans un seul bloc", () => {
    const html = renderToStaticMarkup(<ContratLisible texte={"- un\n- deux"} />);
    expect(html).toContain('<p class="my-2">- un - deux</p>');
  });
});
