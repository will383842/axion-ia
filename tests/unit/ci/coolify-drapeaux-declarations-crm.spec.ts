// Les deux réglages de l'envoi des déclarations au CRM : posables sur le WORKER seulement, date
// UTC non passée, lisibles. Aucun workflow n'est lancé ici.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const poser = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
const CLES = ["CRM_SYNC_RESEAU_DECLARATIONS_ENABLED", "CRM_RESEAU_DECLARATIONS_DEPUIS"];

describe("déclarations vers le CRM : réglages Coolify", () => {
  it.each(CLES)("%s est posable et lisible", (cle) => {
    expect(poser).toMatch(new RegExp(`^\\s+- "${cle}"`, "m"));
    expect(lire).toContain(`"${cle}"`);
  });

  it("worker seulement", () => {
    expect(poser).toContain(`"$CLE" =~ ^(${CLES.join("|")})$ ]] && [ "$CIBLE" != "worker" ]`);
  });

  it("la date suit le traitement de ORIGINES_SUIVANTES_DEPUIS", () => {
    const commune =
      /"\$CLE" = "CRM_RESEAU_DECLARATIONS_DEPUIS" \] \|\| \[ "\$CLE" = "ORIGINES_SUIVANTES_DEPUIS" \]; then/g;
    // Contrôle de la valeur, puis pas de redéploiement.
    expect(poser.match(commune)).toHaveLength(2);
    expect(lire).toMatch(/CRM_RESEAU_DECLARATIONS_DEPUIS" and [^\n]*\(\$v \| test\(/);
  });
});
