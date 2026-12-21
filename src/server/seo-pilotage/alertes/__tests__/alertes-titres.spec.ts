/** R10 : alertes « titres, descriptions » (détecteur pur, sous CONTENT_PILOTAGE_ALERTES). Fixtures inventées. */
import { describe, it, expect } from "vitest";
import {
  alertesTitresDescriptions,
  FRAICHEUR_TITRES_JOURS,
  REPETITION_TITRES_S,
  type TitresDescriptionsLus,
} from "../detecteurs";

const NOW = new Date("2026-12-16T09:00:00Z");
const base = (o: Partial<TitresDescriptionsLus> = {}): TitresDescriptionsLus => ({
  calculeLe: "2026-12-16T03:00:00Z",
  familles: [],
  gabarits: [],
  ...o,
});

describe("alertesTitresDescriptions", () => {
  it("absent, illisible ou trop vieux → rien", () => {
    expect(alertesTitresDescriptions(null, NOW)).toEqual([]);
    const defaut = { famille: "contenu", defauts: { titre_absent: { nombre: 2 } } };
    expect(
      alertesTitresDescriptions(base({ calculeLe: "pas une date", familles: [defaut] }), NOW),
    ).toEqual([]);
    const vieux = new Date(NOW.getTime() - (FRAICHEUR_TITRES_JOURS + 1) * 86_400_000);
    expect(
      alertesTitresDescriptions(base({ calculeLe: vieux.toISOString(), familles: [defaut] }), NOW),
    ).toEqual([]);
  });

  it("titre absent et doublons → une « alerte » par famille, clé stable, rappel hebdomadaire", () => {
    const a = alertesTitresDescriptions(
      base({
        familles: [
          {
            famille: "contenu",
            defauts: { titre_absent: { nombre: 2 }, description_en_double: { nombre: 4 } },
          },
          { famille: "legal", defauts: {} },
        ],
      }),
      NOW,
    );
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({
      cle: "titres:contenu:titre_absent+description_en_double",
      repetitionS: REPETITION_TITRES_S,
    });
    expect(a[0]!.niveau).toBeUndefined();
    expect(a[0]!.quoi).toContain("2 page(s) sans titre");
    expect(a[0]!.quoi).toContain("4 page(s) à la description en double");
  });

  it("longueurs, année, bourrage, micro-gabarits → « info » seulement (jamais de courriel)", () => {
    const a = alertesTitresDescriptions(
      base({
        familles: [
          { famille: "villes", defauts: { annee_perimee: { nombre: 1 }, bourrage: { nombre: 3 } } },
        ],
        gabarits: [{ famille: "villes", pages: 40 }],
      }),
      NOW,
    );
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ cle: "titres-info:villes", niveau: "info" });
    expect(a[0]!.quoi).toContain("1 gabarit(s) de titre qui ne changent que d'un mot (40 pages)");
  });

  it("nombre nul, négatif ou non fini → ignoré ; nom de famille assaini dans la clé", () => {
    const a = alertesTitresDescriptions(
      base({
        familles: [
          {
            famille: "a b/<c>",
            defauts: {
              titre_absent: { nombre: 0 },
              description_absente: { nombre: -1 },
              titre_en_double: { nombre: Number.NaN },
              description_en_double: { nombre: 1 },
            },
          },
        ],
      }),
      NOW,
    );
    expect(a.map((x) => x.cle)).toEqual(["titres:a_b__c_:description_en_double"]);
  });
});
