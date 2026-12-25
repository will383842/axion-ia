// Le réglage de l'envoi des indicateurs au CRM : posable sur le WORKER seulement, lisible, éteint
// par défaut. Aucun workflow n'est lancé ici.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const CLE = "CRM_SYNC_RESEAU_INDICATEURS_ENABLED";
const poser = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");

describe("indicateurs vers le CRM : réglage Coolify", () => {
  it("posable, lisible, éteint par défaut", () => {
    expect(poser).toMatch(new RegExp(`^\\s+- "${CLE}"`, "m"));
    expect(lire).toContain(`"${CLE}"`);
    expect(readFileSync(".env.example", "utf8")).toMatch(new RegExp(`^${CLE}=false$`, "m"));
  });

  it("worker seulement", () => {
    expect(poser).toContain(`"$CLE" = "${CLE}" ] && [ "$CIBLE" != "worker" ]`);
  });
});
