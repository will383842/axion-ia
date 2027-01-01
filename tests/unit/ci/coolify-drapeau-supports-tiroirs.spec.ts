// Le réglage des supports en quatre tiroirs : posable sur le site seulement, lisible. Aucun workflow n'est lancé.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const CLE = "APPORTEUR_SUPPORTS_TIROIRS_ENABLED";
const poser = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
const lisibles: string[] = JSON.parse(/^\s*cles='(\[.*\])'\s*$/m.exec(lire)?.[1] ?? "[]");
const acceptees = /^\s*(RESERVATION_DIRECTE_ACTIVE\|\S+)\) ;;$/m.exec(poser)?.[1]?.split("|") ?? [];
const siteSeul =
  /\^\(([A-Z0-9_|]*APPORTEUR_KIT_IMPRIMER_ENABLED[A-Z0-9_|]*)\)\$ \]\] && \[ "\$CIBLE" != "site" \]/
    .exec(poser)?.[1]
    ?.split("|") ?? [];

describe(`réglage Coolify ${CLE}`, () => {
  it("est posable et lisible", () => {
    expect(poser).toMatch(new RegExp(`^\\s+- "${CLE}"$`, "m"));
    expect(acceptees).toContain(CLE);
    expect(lisibles.filter((c) => c === CLE)).toHaveLength(1);
  });

  it("est éteint dans l'exemple d'environnement", () => {
    expect(readFileSync(".env.example", "utf8")).toMatch(new RegExp(`^${CLE}=false$`, "m"));
  });

  it("cible « site » seulement", () => {
    expect(siteSeul).toContain(CLE);
  });
});
