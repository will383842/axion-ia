import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Un e-mail apporteur qui ANNONCE une pièce (« ci-joint », « en pièce jointe », « est jointe »,
 * « document joint »…) doit la JOINDRE, à chacun de ses points d'appel (premier envoi, relance,
 * renvoi manuel). Ce test échoue dans deux cas :
 *   1. un texte annonce une pièce sans être déclaré ci-dessous (nouvelle promesse non vérifiée) ;
 *   2. un émetteur déclaré ne passe plus de `attachments` dans l'appel du gabarit.
 *
 * Il lit les SOURCES (les gabarits et leurs émetteurs) : c'est un garde-fou de structure. Le
 * comportement (pièce vide, introuvable, empreintes) est verrouillé par les tests de chaque émetteur.
 */

const RACINE = join(__dirname, "..", "..", "..");
const lire = (chemin: string): string => readFileSync(join(RACINE, chemin), "utf8");

const GABARITS_ANNONCANT = [
  "lib/email/templates/apporteur-demarrage.tsx",
  "lib/email/templates/apporteur-avenant.tsx",
  "lib/email/templates/apporteur-releve-mensuel.tsx",
  "lib/email/templates/apporteur-issue-echange.tsx",
] as const;

/** Une annonce de pièce, dans un gabarit : le mot qui la trahit. */
const ANNONCE = /ci-joint|en pièce jointe|est jointe|document joint|avoir joint|sont jointes/i;

/** Chaque annonce connue : un extrait du texte → le gabarit qui la porte. */
const ANNONCES_DECLAREES: ReadonlyArray<{ extrait: string; gabarit: string }> = [
  {
    extrait: "Vous trouvez ci-joint l'avenant, le contrat 2.8",
    gabarit: "apporteur-avenant-enregistre",
  },
  {
    // Avenant n° 2 : même e-mail, même émetteur (pièces jointes vérifiées plus bas), version lue dans la charge.
    extrait: "Vous trouvez ci-joint l'avenant, le contrat ${cible}",
    gabarit: "apporteur-avenant-enregistre",
  },
  {
    // Avenant n° 4 : même e-mail ; la fiche des commissions est la quatrième pièce préparée par `pieces.ts`.
    extrait: "Vous trouvez ci-joint l'avenant, le contrat 2.13",
    gabarit: "apporteur-avenant-enregistre",
  },
  {
    extrait: "Votre contrat signé des deux parties est en pièce jointe",
    gabarit: "apporteur-contrat-signe",
  },
  { extrait: "la facture est jointe à ce message", gabarit: "apporteur-releve" },
  { extrait: "Votre facture, établie par nos soins, est jointe", gabarit: "apporteur-releve" },
  {
    extrait: "Vous trouverez ci-joint l'avoir d'autofacture annoncé",
    gabarit: "apporteur-manquement",
  },
  { extrait: "Commission annulée : avoir joint", gabarit: "apporteur-commission-avoir-client" },
  {
    extrait: "vous trouverez ci-joint l'avoir d'autofacture qui la neutralise",
    gabarit: "apporteur-commission-avoir-client",
  },
  {
    extrait: "Le détail commission par commission est dans le document joint",
    gabarit: "apporteur-releve-mensuel",
  },
  { extrait: "somme indiquée en pièce jointe", gabarit: "apporteur-releve" },
];

/**
 * Les points d'appel qui annoncent la pièce : le fichier et une ANCRE (texte unique de l'appel). Ce
 * qui prouve que l'appel joint la pièce : le mot `attachments` dans les caractères qui entourent
 * l'ancre. (Les variantes du même gabarit SANS pièce annoncée, ex. les annonces d'ajustement de
 * l'avoir client, n'ont volontairement pas d'ancre.)
 */
const EMETTEURS: ReadonlyArray<{ gabarit: string; fichier: string; ancre: string }> = [
  {
    gabarit: "apporteur-avenant-enregistre",
    fichier: "features/apporteurs-reseau/avenant/console.ts",
    ancre: '"apporteur-avenant-enregistre",\n    { dateEffet',
  },
  {
    gabarit: "apporteur-contrat-signe",
    fichier: "features/apporteurs-reseau/verification.ts",
    ancre: "jobIdContrat",
  },
  {
    gabarit: "apporteur-releve",
    fichier: "features/apporteurs-reseau/facturation.ts",
    ancre: 'gabarit: "apporteur-releve"',
  },
  {
    gabarit: "apporteur-manquement",
    fichier: "features/apporteurs-reseau/manquement.ts",
    ancre: 'gabarit: "apporteur-manquement"',
  },
  {
    gabarit: "apporteur-commission-avoir-client",
    fichier: "features/apporteurs-reseau/avoir-client.ts",
    ancre: "avoir d'autofacture joint",
  },
  {
    gabarit: "apporteur-releve-mensuel",
    fichier: "features/apporteurs-reseau/releve-mensuel/envoi.ts",
    ancre: 'gabarit: "apporteur-releve-mensuel"',
  },
];

describe("les pièces annoncées par un e-mail apporteur sont jointes", () => {
  it("toute annonce de pièce dans un gabarit est déclarée (sinon : la déclarer ET la vérifier)", () => {
    const inconnues: string[] = [];
    for (const f of GABARITS_ANNONCANT) {
      for (const [i, ligne] of lire(f).split("\n").entries()) {
        const t = ligne.trim();
        if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*") || t.startsWith("{/*"))
          continue;
        if (!ANNONCE.test(t)) continue;
        if (!ANNONCES_DECLAREES.some((a) => t.includes(a.extrait)))
          inconnues.push(`${f}:${i + 1} ${t.slice(0, 90)}`);
      }
    }
    expect(inconnues).toEqual([]);
  });

  it("chaque annonce déclarée existe encore dans les gabarits (pas de déclaration périmée)", () => {
    const sources = GABARITS_ANNONCANT.map(lire).join("\n");
    const periimees = ANNONCES_DECLAREES.filter((a) => !sources.includes(a.extrait));
    expect(periimees).toEqual([]);
  });

  for (const e of EMETTEURS) {
    it(`${e.gabarit} : l'appel de ${e.fichier} joint ses pièces`, () => {
      const src = lire(e.fichier);
      const at = src.indexOf(e.ancre);
      expect(at, `${e.fichier} : ancre introuvable`).toBeGreaterThan(-1);
      const fenetre = src.slice(Math.max(0, at - 1200), at + 1500);
      expect(fenetre, `${e.fichier} : ${e.gabarit} sans attachments`).toMatch(
        /attachments|pieces\.pieces/,
      );
    });
  }

  it("le renvoi manuel du contrat signé joint les mêmes pièces que le premier envoi", () => {
    const src = lire("features/apporteurs-reseau/verification.ts");
    expect(src.match(/piecesDuContratSigne\(/g)?.length).toBeGreaterThanOrEqual(2);
    expect(src.match(/attachments: pieces/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("l'avoir « joint » n'est jamais envoyé sans son PDF", () => {
    const src = lire("features/apporteurs-reseau/avoir-client.ts");
    expect(src).toMatch(/if \(!avoir\)[\s\S]{0,600}return;/);
  });
});
