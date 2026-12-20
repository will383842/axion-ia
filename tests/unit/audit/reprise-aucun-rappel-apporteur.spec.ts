/**
 * @vitest-environment node
 *
 * Audit des relances aux entreprises (question 3) : une fois la demande reprise par Axion-IA.com
 * (`repriseAt` posé), le collaborateur ou l'apporteur ne doit plus recevoir de rappel sur cette demande.
 * Test d'audit : il ne change aucun code produit. Les `it.fails` décrivent un trou constaté (ils
 * passent tant que le trou existe, et rougiront le jour où il sera bouché : retirer alors `.fails`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { NOMS_APPEL_APPORTEUR } from "@/lib/email/templates/demande-appel-noms";
import { motifRetenueAppel, type LigneRegleAppel } from "@/server/email/motif-retenue-appel";

const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const maintenant = new Date("2026-12-21T10:00:00Z");
const plusTard = new Date("2026-12-21T15:00:00Z");

function ligne(over: Partial<LigneRegleAppel>): LigneRegleAppel {
  return {
    apporteurId: "a1",
    apporteurAttendu: "a1",
    appelEtat: null,
    appelJusquAt: null,
    appelContactId: null,
    appelPrisAt: null,
    gardeJusquAt: plusTard,
    repriseAt: null,
    affectation: null,
    limiteCharge: plusTard,
    ...over,
  };
}

describe("régime appel : relu au départ, rien ne part après une reprise", () => {
  const cas: Array<[string, Partial<LigneRegleAppel>]> = [
    [NOMS_APPEL_APPORTEUR.offre, {}],
    [NOMS_APPEL_APPORTEUR.rappelOffre, {}],
    [
      NOMS_APPEL_APPORTEUR.coordonnees,
      { appelEtat: "option", appelPrisAt: maintenant, appelJusquAt: plusTard },
    ],
    [
      NOMS_APPEL_APPORTEUR.rappeler,
      { appelEtat: "essai", appelPrisAt: maintenant, appelJusquAt: plusTard },
    ],
    [NOMS_APPEL_APPORTEUR.reponse, { appelEtat: "option", appelPrisAt: maintenant }],
  ];
  for (const [gabarit, etat] of cas) {
    it(`${gabarit} : part sans reprise, retenu avec reprise`, () => {
      expect(motifRetenueAppel(gabarit, ligne(etat), maintenant)).toBeNull();
      expect(
        motifRetenueAppel(gabarit, ligne({ ...etat, repriseAt: maintenant }), maintenant),
      ).toMatch(/reprise/);
    });
  }
  it("les émetteurs refusent de mettre en file après une reprise (offre, coordonnées, rappeler, réponse)", () => {
    const src = lire("src/server/equipe/demandes/emetteurs-appel.ts");
    for (const f of [
      "emettreOffre",
      "emettreCoordonnees",
      "emettreRappeler",
      "emettreReponseClient",
    ]) {
      const debut = src.indexOf(`export async function ${f}(`);
      expect(debut, f).toBeGreaterThan(-1);
      const fin = src.indexOf("envoyer(", debut);
      expect(src.slice(debut, fin), f).toContain("repriseAt !== null");
    }
  });
});

describe("régime garde : rappel « heure limite proche »", () => {
  it("le passage des rappels exige `repriseAt: null` (recherche ET réservation de la ligne)", () => {
    const src = lire("src/server/equipe/demandes/garde.ts");
    const debut = src.indexOf("async function passerRappels");
    expect(debut).toBeGreaterThan(-1);
    const corps = src.slice(debut, debut + 4000);
    expect((corps.match(/repriseAt: null/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });
});

describe("trous constatés (le collaborateur peut encore recevoir un e-mail après la reprise)", () => {
  const registre = lire("src/server/email/relecture-au-depart.ts");
  it.fails("`apporteur-demande-via-page` est relu au départ par le worker", () => {
    expect(registre).toContain('"apporteur-demande-via-page"');
  });
  it.fails("`garde-collaborateur-rappel` est relu au départ par le worker", () => {
    expect(registre).toContain("garde-collaborateur-rappel");
  });
});
