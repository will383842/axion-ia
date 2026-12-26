/**
 * La pastille ronde de « Rejoindre l'équipe » dépasse de l'encart : sur mobile, il faut de la place
 * au-dessus. La feuille `.css` est la source, le `.ts` est généré : les deux doivent le dire.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CSS_HUB } from "../hub-maquette-css";

const css = readFileSync(
  join(process.cwd(), "src/components/equipe/hub-maquette/hub-maquette.css"),
  "utf8",
);

const marges = (feuille: string): string[] =>
  [...feuille.matchAll(/\.hubm \.rej-sec \{[^}]*?padding-block:\s*([^;]+);/g)].map(
    (m) => m[1] ?? "",
  );

describe(".rej-sec : padding-block", () => {
  it.each([
    ["hub-maquette.css", css],
    ["hub-maquette-css.ts", CSS_HUB],
  ])("%s garde la place de la pastille sur mobile", (_nom, feuille) => {
    expect(marges(feuille)).toEqual(["var(--sec2)", "3.5rem 1.75rem"]);
  });
});
