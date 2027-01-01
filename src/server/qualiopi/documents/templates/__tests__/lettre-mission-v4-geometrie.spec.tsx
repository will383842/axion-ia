// @vitest-environment node

/** REFONTE-525 — géométrie du rendu réel : aucun mot hors page, aucun chevauchement, aucun « can't wrap ». */

import { describe, expect, it } from "vitest";

import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";

import { LettreMissionPdf, type LettreMissionData } from "../lettre-mission";

import { CAS_525, IDENTITE_525, LETTRE_525, SIGNEE_525 } from "./cas-525.spec-util";
import { HAUTEUR_PAGE, LARGEUR_PAGE, lignes, rendre } from "./geometrie-507.spec-util";

const LONG = "Atelier appliqué aux métiers du bâtiment et des services. ".repeat(52);

const TOUTES_LES_FORMATIONS: LettreMissionData = {
  ...LETTRE_525,
  periode: { du: "01/09/2026", au: "31/12/2026" },
  formations: FORMATIONS_V2.map((f) => ({
    intitule: f.titreFr,
    dateDebut: "01/10/2026",
    dateFin: "02/10/2026",
    lieuOuModalite: "Saint-Étienne / Présentiel",
    dureeHeures: 14,
  })),
  remunerations: FORMATIONS_V2.map((f) => ({
    intitule: f.titreFr,
    libelle: "450,00 € HT par jour",
  })),
};

const CAS: ReadonlyArray<readonly [string, LettreMissionData]> = [
  ...CAS_525,
  ["les formations du catalogue", TOUTES_LES_FORMATIONS],
  ["objet de 6 000 caractères", { ...LETTRE_525, objetMission: LONG + LONG }],
  [
    "signée, noms et adresse longs",
    {
      ...SIGNEE_525,
      formateur: {
        ...LETTRE_525.formateur,
        nomPrenom: "Marie-Charlotte de La Rochefoucauld-Montmorency ".repeat(3).trim(),
        email: "prenom.tres.long.compose.de.la.rochefoucauld@societe-exemple-formation.example.fr",
        adresse: "Bâtiment B, zone artisanale des Grands Champs, ".repeat(6),
      },
    },
  ],
];

describe("REFONTE-525 — géométrie de la lettre v4", () => {
  for (const [nom, data] of CAS) {
    it(
      nom,
      async () => {
        const r = await rendre(LettreMissionPdf, { data, identite: IDENTITE_525 });
        expect(r.alertes).toEqual([]);
        // Contre-témoin : les intitulés sont bien IMPRIMÉS (un champ vide rendrait l'essai creux).
        const imprime = r.pages
          .flat()
          .map((t) => t.str)
          .join("")
          .replace(/[\s-]+/g, "")
          .replace(/’/g, "'");
        for (const f of data.formations) {
          const mot = f.intitule
            .split(/[\s-]+/)
            .sort((x, y) => y.length - x.length)[0]!
            .replace(/’/g, "'");
          expect(imprime).toContain(mot);
        }
        const hors = r.pages.flatMap((page, p) =>
          page
            .filter((t) => t.x < 0 || t.x + t.l > LARGEUR_PAGE + 1 || t.y < 0 || t.y > HAUTEUR_PAGE)
            // Le filigrane est tourné : sa boîte mesurée à plat dépasse, son tracé non.
            .filter((t) => t.corps < 50)
            .map((t) => `p${p + 1} « ${t.str} »`),
        );
        expect(hors).toEqual([]);
        const chevauchements = r.pages.flatMap((page, p) => {
          const ls = lignes(page.filter((t) => t.corps < 50));
          return ls.flatMap((a, i) =>
            ls
              .slice(i + 1)
              .filter(
                (b) =>
                  Math.abs(a.y - b.y) < Math.min(a.corps, b.corps) * 0.75 &&
                  a.x < b.x + b.l - 1 &&
                  b.x < a.x + a.l - 1,
              )
              .map((b) => `p${p + 1} « ${a.str} » / « ${b.str} »`),
          );
        });
        expect(chevauchements).toEqual([]);
        expect(
          r.pages
            .flat()
            .map((t) => t.str)
            .join(""),
        ).not.toMatch(/[≥→�]/);
      },
      120_000,
    );
  }
});
