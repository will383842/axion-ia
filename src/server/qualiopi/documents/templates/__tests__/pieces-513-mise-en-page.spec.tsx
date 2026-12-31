// @vitest-environment node

/**
 * REFONTE-513 — mise en page des quinze pièces sur PDF réel : textes longs, champs vides, SPÉCIMEN,
 * COPIE, les 22 formations. Aucun bloc rogné, aucun texte superposé ou hors page, aucune page vide,
 * aucun signe absent des polices.
 */

import { describe, expect, it } from "vitest";

import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";
import { registerPdfTestFontsFallback } from "@/server/qualiopi/documents/register-pdf-test-fonts";

import * as D from "./cas-513.spec-util";
import { chevauchements, horsPage, mm, rendre, HAUTEUR_PAGE } from "./geometrie-507.spec-util";
import { CAS_513, type Cas513 } from "./pieces-513-cas.spec-util";

void registerPdfTestFontsFallback;

const long = (n: number): string =>
  "Une phrase de démonstration assez ordinaire pour remplir un champ libre. "
    .repeat(Math.ceil(n / 73))
    .slice(0, n);
const NOM = "Association Interprofessionnelle des Artisans et Commerçants du Grand Ouest Lyonnais";
const ADRESSE = "Bâtiment C, escalier 3, 128 avenue du Maréchal de Lattre de Tassigny, 69000 Lyon";
// L'émetteur est nous : adresse longue mais réelle de forme, sans numéro d'activité (ligne du pied la
// plus longue). Une raison sociale démesurée fait déborder le pied du cadre `contrat.tsx` partagé.
const IDENTITE_LONGUE = {
  ...D.IDENTITE_513,
  adresseSiege: "11 avenue de la République — Bureaux du Centre boîte 53 — 38100 Grenoble",
  nda: "",
};

const cas = (nom: string): Cas513 => CAS_513.find((c) => c.nom === nom)!;

async function exiger(
  c: Cas513,
  data: object,
  identite: object = D.IDENTITE_513,
  libelle = c.nom,
): Promise<void> {
  const r = await rendre(c.Nouveau, { data, identite });
  expect(r.alertes, libelle).toEqual([]);
  for (const [i, page] of r.pages.entries()) {
    expect(chevauchements(page), `${libelle} p${i + 1}`).toEqual([]);
    expect(horsPage(page), `${libelle} p${i + 1}`).toEqual([]);
    const corps = page.filter((t) => t.corps < 40 && t.y > mm(28) && t.y < HAUTEUR_PAGE - mm(24));
    expect(corps.length, `${libelle} p${i + 1} vide`).toBeGreaterThan(2);
    expect(page.map((t) => t.str).join(" "), libelle).not.toMatch(/[→≥≤✓☐\u0000]/);
  }
}

/** Les champs qui portent du texte libre ou un nom, pièce par pièce. */
const LONGS: Record<string, (n: number) => object> = {
  "kit-opco": () => ({ intituleFormation: long(300), nomOpco: NOM }),
  "kit-france-travail": () => ({
    intituleFormation: long(300),
    entreprisePoei: { raisonSociale: NOM, siret: "98765432100011" },
  }),
  "kit-cpf": () => ({
    intituleFormation: long(300),
    beneficiaire: { nom: NOM, prenom: "Camille" },
  }),
  "mandat-opco": () => ({
    entreprise: { ...D.MANDAT_513.entreprise, raisonSociale: NOM, adresse: ADRESSE },
    action: {
      ...D.MANDAT_513.action,
      intitule: long(300),
      stagiaires: Array.from({ length: 40 }, (_, i) => `Stagiaire Exemple ${i}`),
    },
  }),
  "releve-connexion": () => ({
    intituleFormation: long(300),
    participants: Array.from({ length: 40 }, (_, i) => ({
      ...D.RELEVE_513.participants[0],
      nomPrenom: `Stagiaire Exemple ${i}`,
    })),
  }),
  "autorisation-captation": (n) => ({ finalites: [long(n)], lieu: ADRESSE }),
  "contrat-sous-traitance": (n) => ({
    missions: [long(n), long(200)],
    remuneration: long(n),
    sousTraitant: { nom: NOM, adresse: ADRESSE, siret: "98765432100011" },
  }),
  "contrat-formation": (n) => ({
    objectifs: [long(n)],
    stagiaire: { nomPrenom: NOM, adresse: ADRESSE },
  }),
  "contrat-travail": (n) => ({
    motifCdd: long(n),
    salarie: { ...D.TRAVAIL_513.salarie, adresse: ADRESSE },
  }),
  "cv-formateur": (n) => ({
    actionsDeveloppement: [{ date: "12/06/2026", type: "Formation suivie", description: long(n) }],
  }),
  "liste-formateurs": () => ({
    formateurs: Array.from({ length: 30 }, (_, i) => ({
      ...D.LISTE_513.formateurs[1],
      nomPrenom: `Intervenant Exemple ${i}`,
      domaines: [long(120)],
    })),
  }),
  "fiche-adaptation": (n) => ({ adaptationsRealisees: long(n) }),
  "procedure-sous-traitance": () => ({ signataireNom: NOM }),
  "inventaire-moyens": (n) => ({
    moyens: [{ ...D.INVENTAIRE_513.moyens[0], description: long(n) }],
  }),
  registre: (n) => ({ lignes: [["01/10/2026", "Stagiaire", long(n), "", "", ""]] }),
};

/** Tous les textes vides, listes vides. */
const vider = (v: unknown): unknown =>
  typeof v === "string"
    ? ""
    : Array.isArray(v)
      ? []
      : v && typeof v === "object"
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, vider(x)]))
        : v;

describe("REFONTE-513 — mise en page", () => {
  for (const c of CAS_513) {
    it(`${c.nom} : textes de 3 000 puis 6 000 caractères, noms et adresses longs`, async () => {
      for (const n of [3000, 6000]) {
        await exiger(c, { ...c.data, ...LONGS[c.nom]!(n) }, IDENTITE_LONGUE, `${c.nom} ${n}`);
      }
    }, 120_000);

    it(`${c.nom} : SPÉCIMEN et COPIE, puis champs vides`, async () => {
      await exiger(c, { ...c.data, estCopie: true, estSpecimen: true });
      const vide = vider(c.data) as Record<string, unknown>;
      // Énumérations et nombres gardés : sans eux la pièce n'a pas de forme.
      for (const k of ["dispositif", "modalite", "type", "nature", "dessin", "signatures"]) {
        if (k in c.data) vide[k] = c.data[k];
      }
      for (const k of ["titre", "numero", "colonnes"]) if (k in c.data) vide[k] = c.data[k];
      await exiger(c, vide, D.IDENTITE_513, `${c.nom} vide`);
    }, 120_000);
  }

  it("les 22 formations du catalogue", async () => {
    expect(FORMATIONS_V2.length).toBeGreaterThanOrEqual(22);
    for (const f of FORMATIONS_V2) {
      const titre = f.titreFr;
      await exiger(cas("contrat-formation"), {
        ...D.CONTRAT_FORMATION_513,
        intitule: titre,
        objectifs: f.objectifsFr,
      });
      for (const nom of ["mandat-opco", "kit-opco", "releve-connexion"]) {
        const c = cas(nom);
        await exiger(c, {
          ...c.data,
          intituleFormation: titre,
          ...(nom === "mandat-opco" ? { action: { ...D.MANDAT_513.action, intitule: titre } } : {}),
        });
      }
    }
    await exiger(cas("cv-formateur"), {
      ...D.CV_513,
      formationsHabilitees: FORMATIONS_V2.map((f) => f.titreFr),
    });
  }, 600_000);
});
