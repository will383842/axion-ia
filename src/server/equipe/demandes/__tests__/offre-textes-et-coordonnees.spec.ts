/**
 * @vitest-environment node
 */
// Gardes de texte de l'offre de priorité (verdict final G2 et G4, avenant [X].6 et [X].18) :
//  · aucun texte montré à l'apporteur ne promet « rien d'autre ne change » ou « aucun blocage » : la caducité est la
//    prise en charge ordinaire de l'article 3.5, « pas une pénalité » ;
//  · les émetteurs d'e-mails de l'offre n'ont PLUS de champ « contact » : aucune coordonnée du client avant acceptation.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const SOURCES_TEXTES = [
  "src/app/apporteur/dossier/[id]/[jeton]/demandes/textes-garde.ts",
  "src/lib/email/templates/demande-garde.tsx",
  "src/lib/email/templates/apporteur-demande-via-page.tsx",
  "src/server/equipe/interrupteurs.ts",
];
const lire = (f: string) => readFileSync(resolve(process.cwd(), f), "utf8");

describe("textes de l'offre : la caducité n'est ni « sans conséquence » ni « sans blocage » (G2)", () => {
  for (const f of SOURCES_TEXTES) {
    it(`${f.split("/").pop()} ne promet pas « rien d'autre ne change »`, () => {
      const t = lire(f);
      expect(t).not.toMatch(/Rien d'autre ne change/i);
      expect(t).not.toMatch(/Aucune autre conséquence/i);
      expect(t).not.toMatch(/aucun blocage/i);
      expect(t).not.toMatch(/sans autre conséquence/i);
    });
  }

  it("la FAQ de l'offre dans l'interrupteur dit que, l'heure limite passée, Axion-IA.com s'en occupe", () => {
    expect(lire("src/server/equipe/interrupteurs.ts")).toContain(
      "une fois l'heure limite passée, Axion-IA.com s'en occupe",
    );
  });

  it("le message d'acceptation refusée ne promet pas « sans conséquence »", () => {
    const t = lire("src/server/equipe/demandes/garde-messages.ts");
    const debut = t.indexOf("export const MESSAGE_APRES_HEURE");
    const fin = t.indexOf("export const RAISONS_REFUS");
    expect(debut).not.toBe(-1);
    expect(fin).toBeGreaterThan(debut);
    const messages = t.slice(debut, fin);
    expect(messages.length).toBeGreaterThan(0);
    expect(messages).not.toMatch(/sans conséquence/i);
  });
});

describe("aucune coordonnée du client dans les e-mails d'offre avant l'acceptation (G4)", () => {
  it("emails-garde.ts n'accepte plus ni contact, ni fonction, ni téléphone, ni message", () => {
    const t = lire("src/server/equipe/demandes/emails-garde.ts");
    const interfaceDonnees = t.slice(
      t.indexOf("export interface DonneesGardeApporteur"),
      t.indexOf("/** Champs requis"),
    );
    for (const champ of ["contact", "fonction", "telephone", "message"]) {
      expect(interfaceDonnees).not.toMatch(new RegExp(`\\b${champ}\\??:`));
    }
    expect(t).not.toMatch(/"entreprise",\s*"contact"/);
  });

  it("le passage planifié (garde.ts) ne lit ni ne passe le nom du client au rappel", () => {
    const t = lire("src/server/equipe/demandes/garde.ts");
    expect(t).not.toMatch(/contactName/);
    expect(t).not.toMatch(/contact:\s/);
  });
});
