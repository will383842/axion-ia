// Le réglage de la liste « ne pas démarcher » : posable sur le WORKER seulement, lisible, éteint par
// défaut. Aucun workflow n'est lancé ici.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const CLES = ["CRM_SYNC_RESEAU_ABSTENTION_ENABLED", "CRM_SYNC_RESEAU_APPORTEURS_EXCLUS_ENABLED"];
const poser = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");

describe.each(CLES)("« ne pas démarcher » vers le CRM : réglage Coolify %s", (CLE) => {
  it("posable, lisible une seule fois, éteint par défaut", () => {
    expect(poser).toMatch(new RegExp(`^\\s+- "${CLE}"`, "m"));
    expect(lire.split(`"${CLE}"`)).toHaveLength(2);
    expect(readFileSync(".env.example", "utf8")).toMatch(new RegExp(`^${CLE}=false$`, "m"));
  });

  it("worker seulement", () => {
    expect(poser).toContain(`"$CLE" = "${CLE}" ] && [ "$CIBLE" != "worker" ]`);
  });
});
