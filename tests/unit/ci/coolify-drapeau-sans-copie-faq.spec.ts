// AUD-L17a : `CONTENU_SANS_COPIE_FAQ_V1` arrête la recopie des questions des NOUVEAUX articles en pages
// à part. Lu par le worker de publication seulement : posable sur « worker », lisible, true ou false.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const CLE = "CONTENU_SANS_COPIE_FAQ_V1";
const drapeau = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lecteur = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");

describe("CONTENU_SANS_COPIE_FAQ_V1 : posable et lisible", () => {
  it("dans la liste fermée une seule fois, cible « worker » seulement", () => {
    expect(drapeau.match(new RegExp(`^\\s+- "${CLE}"$`, "gm"))).toHaveLength(1);
    expect(drapeau).toContain(`[ "$CLE" = "${CLE}" ] && [ "$CIBLE" != "worker" ]`);
  });

  it("lisible par coolify-lire-drapeaux.yml", () => {
    expect(lecteur.split(`"${CLE}"`)).toHaveLength(2);
  });
});
