import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { ID_ANNEXE_PAR_NOM_FICHIER } from "@/lib/email/templates/_annexes-jointes";

import { DOCUMENTS_ANNEXES, NOM_CONTRAT_APPORTEUR, NOM_CONTRAT_SIGNE } from "../documents-joints";
import { lienPieceJointe } from "../lien-piece-jointe";
import { libellePiece } from "../suivi-envoi-contrat";

const ancien = (nom: string): string => nom.replace("Axion-IA.com", "Axion-IA");
const contexte = {
  base: "/fr/p",
  apporteurId: "a1",
  peutOuvrirContrat: true,
  peutOuvrirDocuments: true,
};

describe("noms de fichiers reçus par l'apporteur", () => {
  it("portent « Axion-IA.com »", () => {
    for (const nom of [
      ...DOCUMENTS_ANNEXES.map((d) => d.nomFichier),
      NOM_CONTRAT_SIGNE,
      NOM_CONTRAT_APPORTEUR,
    ])
      expect(nom).toContain("Axion-IA.com");
  });
  it("les clés de stockage ne changent pas", () => {
    for (const d of DOCUMENTS_ANNEXES) expect(d.cleR2).not.toContain("Axion-IA.com");
  });
  it("l'historique garde les anciens noms : lien et libellé restent", () => {
    for (const d of DOCUMENTS_ANNEXES) {
      expect(lienPieceJointe(ancien(d.nomFichier), contexte).etat).toBe("lien");
      expect(libellePiece(ancien(d.nomFichier))).toBe(d.libelleConsole);
    }
    for (const nom of [NOM_CONTRAT_SIGNE, NOM_CONTRAT_APPORTEUR])
      expect(lienPieceJointe(ancien(nom), contexte)).toEqual(lienPieceJointe(nom, contexte));
  });
  it("la phrase « pièces jointes » reconnaît l'ancien et le nouveau nom", () => {
    for (const d of DOCUMENTS_ANNEXES) {
      expect(ID_ANNEXE_PAR_NOM_FICHIER[d.nomFichier]).toBe(d.id);
      expect(ID_ANNEXE_PAR_NOM_FICHIER[ancien(d.nomFichier)]).toBe(d.id);
    }
  });
});
