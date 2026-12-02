/** Plan T2, PR1 — la ville et le code postal lus dans le registre (réponse figée). */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { luhnValid } from "@/lib/siret";

import { lireEntrepriseParSiren, lireEtablissementParSiret } from "../annuaire";

const SIREN = "732829320";
let SIRET = "";
for (let i = 0; i < 100000 && !SIRET; i++) {
  const c = `${SIREN}${String(i).padStart(5, "0")}`;
  if (luhnValid(c)) SIRET = c;
}

const reponse = (etab: Record<string, unknown>, unite = "A") =>
  vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              siren: SIREN,
              nom_complet: "SOCIETE EXEMPLE",
              etat_administratif: unite,
              nature_juridique: "5710",
              siege: { siret: SIRET, adresse: "1 RUE A 69006 LYON", ...etab },
              matching_etablissements: [{ siret: SIRET, adresse: "1 RUE A 69006 LYON", ...etab }],
            },
          ],
        }),
        { status: 200 },
      ),
  );

describe("ville et code postal du registre", () => {
  it("par SIRET : libelle_commune et code_postal de l'établissement", async () => {
    const r = await lireEtablissementParSiret(SIRET, {
      fetch: reponse({
        libelle_commune: "LYON 6EME",
        code_postal: "69006",
        etat_administratif: "A",
      }),
    });
    expect(r.ok && r.entreprise.ville).toBe("LYON 6EME");
    expect(r.ok && r.entreprise.codePostal).toBe("69006");
  });

  it("par SIRET : libelle_commune absent → null", async () => {
    const r = await lireEtablissementParSiret(SIRET, {
      fetch: reponse({ libelle_commune: null, etat_administratif: "A" }),
    });
    expect(r.ok && r.entreprise.ville).toBeNull();
    expect(r.ok && r.entreprise.codePostal).toBeNull();
  });

  it("par SIRET : établissement fermé (F), unité légale active → active faux", async () => {
    const r = await lireEtablissementParSiret(SIRET, {
      fetch: reponse(
        { libelle_commune: "LYON 6EME", code_postal: "69006", etat_administratif: "F" },
        "A",
      ),
    });
    expect(r.ok && r.entreprise.active).toBe(false);
    expect(r.ok && r.entreprise.ville).toBe("LYON 6EME");
  });

  it("par SIREN : ville et code postal du siège", async () => {
    const r = await lireEntrepriseParSiren(SIREN, {
      fetch: reponse({ libelle_commune: "LYON 6EME", code_postal: "69006" }),
    });
    expect(r.ok && r.entreprise.ville).toBe("LYON 6EME");
    expect(r.ok && r.entreprise.codePostal).toBe("69006");
  });
});
