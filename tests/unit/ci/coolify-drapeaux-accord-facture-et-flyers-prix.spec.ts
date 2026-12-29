// Les réglages « accord de facture de la prime » (site et worker) et « flyers avec un prix » (site) :
// posables, lisibles, éteints par défaut. Aucun workflow n'est lancé ici.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const poser = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
const exemple = readFileSync(".env.example", "utf8");
// La liste des clés lisibles (ligne `cles=`), quel que soit leur ordre.
const lisibles: string[] = JSON.parse(/^\s*cles='(\[.*\])'\s*$/m.exec(lire)?.[1] ?? "[]");
// La liste blanche du motif `case` qui accepte une clé avant toute écriture.
const acceptees = /^\s*(RESERVATION_DIRECTE_ACTIVE\|\S+)\) ;;$/m.exec(poser)?.[1]?.split("|") ?? [];

describe.each([
  ["APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED", "les-deux"],
  ["APPORTEUR_FLYERS_PRIX_ENABLED", "site"],
])("réglage Coolify %s", (cle, cible) => {
  it("est posable et lisible", () => {
    expect(poser).toMatch(new RegExp(`^\\s+- "${cle}"`, "m"));
    expect(acceptees).toContain(cle);
    expect(lisibles.filter((c) => c === cle)).toHaveLength(1);
  });

  it(`éteint par défaut ; cible « ${cible} » seulement`, () => {
    expect(exemple).toMatch(new RegExp(`^${cle}=false$`, "m"));
    expect(poser).toContain(`"$CLE" = "${cle}" ] && [ "$CIBLE" != "${cible}" ]`);
  });
});
