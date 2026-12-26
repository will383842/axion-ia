// @vitest-environment node
import { describe, expect, it } from "vitest";

import { lienPieceJointe } from "../lien-piece-jointe";
import {
  NOM_AVENANT_JOINT,
  NOM_CONTRAT_2_8_JOINT,
  NOM_FICHE_4_JOINTE,
  NOM_PREUVE_JOINTE,
} from "../avenant/noms-pieces";
import { DOCUMENTS_ANNEXES, NOM_CONTRAT_APPORTEUR, NOM_CONTRAT_SIGNE } from "../documents-joints";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const base = "/fr/console";
const tout = { base, apporteurId: ID, peutOuvrirContrat: true, peutOuvrirDocuments: true };

describe("lienPieceJointe — pièces jointes de l'historique des e-mails", () => {
  it("le contrat signé et le contrat de l'apporteur ouvrent la route du contrat", () => {
    expect(lienPieceJointe(NOM_CONTRAT_SIGNE, tout)).toEqual({
      etat: "lien",
      href: `${base}/apporteurs/${ID}/contrat?quel=signe`,
    });
    expect(lienPieceJointe(NOM_CONTRAT_APPORTEUR, tout)).toEqual({
      etat: "lien",
      href: `${base}/apporteurs/${ID}/contrat?quel=apporteur`,
    });
  });

  it("chaque document annexe ouvre la route des documents envoyés", () => {
    for (const d of DOCUMENTS_ANNEXES) {
      expect(lienPieceJointe(d.nomFichier, tout)).toEqual({
        etat: "lien",
        href: `${base}/apporteurs/documents/${d.id}`,
      });
    }
  });

  it("un fichier inconnu est « non conservée »", () => {
    expect(lienPieceJointe("inconnu.pdf", tout)).toEqual({ etat: "non-conservee" });
  });

  it("l'accès est gardé comme la route : pas de lien si le rôle serait refusé", () => {
    const sans = { ...tout, peutOuvrirContrat: false, peutOuvrirDocuments: false };
    expect(lienPieceJointe(NOM_CONTRAT_SIGNE, sans)).toEqual({ etat: "reserve" });
    expect(lienPieceJointe(DOCUMENTS_ANNEXES[0]!.nomFichier, sans)).toEqual({ etat: "reserve" });
    expect(lienPieceJointe("inconnu.pdf", sans)).toEqual({ etat: "non-conservee" });
  });

  it("les pièces de l'avenant enregistré ouvrent la route de l'avenant de CET apporteur", () => {
    const cas: [string, string][] = [
      [NOM_AVENANT_JOINT, "avenant"],
      [NOM_CONTRAT_2_8_JOINT, "contrat"],
      [NOM_PREUVE_JOINTE, "preuve"],
      [NOM_FICHE_4_JOINTE, "fiche"],
    ];
    for (const [nom, quel] of cas) {
      expect(lienPieceJointe(nom, tout)).toEqual({
        etat: "lien",
        href: `${base}/apporteurs/${ID}/avenant/pdf?quel=${quel}`,
      });
    }
  });

  it("les pièces de l'avenant suivent le droit « contresigner » (documents), pas celui du contrat", () => {
    const sansDocs = { ...tout, peutOuvrirDocuments: false };
    for (const nom of [
      NOM_AVENANT_JOINT,
      NOM_CONTRAT_2_8_JOINT,
      NOM_PREUVE_JOINTE,
      NOM_FICHE_4_JOINTE,
    ])
      expect(lienPieceJointe(nom, sansDocs)).toEqual({ etat: "reserve" });
    const seulDocs = { ...tout, peutOuvrirContrat: false };
    expect(lienPieceJointe(NOM_AVENANT_JOINT, seulDocs).etat).toBe("lien");
  });
});
