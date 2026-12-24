// Interrupteurs du tri des sujets : lus par le WORKER seulement (`keyword-selector.ts` n'est appelé
// que par la génération), donc posables par `coolify-drapeau.yml` sur la cible « worker » seule.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const drapeau = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const garde =
  /if \[\[ "\$CLE" =~ \^\(([A-Z_|]*SUJETS_[A-Z_|]*)\)\$ \]\] && \[ "\$CIBLE" != "worker" \]/.exec(
    drapeau,
  )?.[1];

describe("coolify-drapeau.yml : tri des sujets", () => {
  it.each(["SUJETS_CIBLES_ENABLED", "SUJETS_VOLUME_PRIORITAIRE_ENABLED"])(
    "%s : liste fermée, « worker » seul",
    (cle) => {
      expect(drapeau.match(new RegExp(`^\\s+- "${cle}"$`, "gm"))).toHaveLength(1);
      expect(garde?.split("|")).toContain(cle);
    },
  );
});
