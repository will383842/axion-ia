// @vitest-environment node
/** Espace client (ADR 0086, lot L7) : les props des écrans, et les formes venues de l'adresse. */
import { describe, expect, it } from "vitest";

import { ROLES_ESPACE_CLIENT } from "@/server/qualiopi/espace-client/acces-membre";
import type { PrestationVue } from "@/server/qualiopi/espace-client/vue-prestations";

import { adresseSurUneLigne } from "../lecture/compte";
import {
  documentsASigner,
  familleDemandee,
  famillesVisibles,
  statutDePrestation,
  versDocumentClient,
  versPrestationResumee,
} from "../lecture/presentation";
import { estMontree } from "../lecture/prestations";
import { cheminPrestation, cleDepuisAdresse, type PieceVue } from "../lecture/types";

const ID = "0b9f7a52-3c1d-4e8a-9f60-1a2b3c4d5e6f";

const piece = (plus: Partial<PieceVue> = {}): PieceVue => ({
  genre: "document",
  id: ID,
  type: "convention",
  famille: "conventions",
  numero: "DOC-1",
  // 31 décembre à 23 h 30 en temps universel : déjà le 1er janvier à Paris.
  date: new Date("2026-12-31T23:30:00Z"),
  format: "PDF",
  servable: true,
  statut: null,
  signature: null,
  prestation: { cle: `session:${ID}`, libelle: "Formations IA" },
  ...plus,
});

const prestation = (plus: Partial<PrestationVue> = {}): PrestationVue => ({
  cle: `session:${ID}`,
  type: "formation",
  libelle: "Formations IA",
  etape: "accepte",
  projet: null,
  devis: [],
  sessions: [],
  missions: [],
  contratsCoaching: [],
  ...plus,
});
const objet = { id: ID, numero: "S-1", statut: "x", dateDebut: new Date(), dateFin: new Date() };

describe("familles", () => {
  it("celles de chaque rôle ; une famille interdite vaut une valeur inconnue", () => {
    const parRole = Object.fromEntries(ROLES_ESPACE_CLIENT.map((r) => [r, famillesVisibles(r)]));
    expect(parRole).toEqual({
      responsable: ["devis", "factures", "conventions", "attestations", "livrables"],
      facturation: ["devis", "factures", "conventions"],
      formation_rh: ["conventions", "attestations", "livrables"],
      lecteur: ["livrables"],
    });
    expect(familleDemandee("facturation", "factures")).toBe("factures");
    for (const v of ["attestations", "livrables", "constructor", undefined, ["factures"]]) {
      expect(familleDemandee("facturation", v)).toBeNull();
    }
  });
});

describe("document", () => {
  it("lecture, téléchargement et date de Paris", () => {
    expect(versDocumentClient(piece())).toEqual({
      cle: `document:${ID}`,
      famille: "conventions",
      titre: "Convention de formation N°\u00a0DOC-1",
      titreAvecArticle: "la convention de formation N°\u00a0DOC-1",
      date: "1 janvier 2027",
      format: "PDF",
      prestation: "Formations IA",
      hrefLecture: `/fr/espace-client/pieces/document/${ID}`,
      hrefTelechargement: `/fr/espace-client/pieces/document/${ID}?dl=1`,
    });
  });

  it("document de projet : « Compte rendu », sa date d'envoi, son vrai format, et pas de numéro", () => {
    const d = versDocumentClient(
      piece({
        genre: "document_projet",
        type: "document_projet",
        famille: "livrables",
        numero: "",
        date: new Date("2027-01-05T00:00:00Z"),
        format: "Word",
      }),
    );
    expect(d).toEqual({
      cle: `document_projet:${ID}`,
      famille: "livrables",
      titre: "Compte rendu du 5 janvier 2027",
      titreAvecArticle: "le compte rendu du 5 janvier 2027",
      format: "Word",
      prestation: "Formations IA",
      hrefLecture: `/fr/espace-client/pieces/document_projet/${ID}`,
      hrefTelechargement: `/fr/espace-client/pieces/document_projet/${ID}?dl=1`,
    });
  });

  it("sans fichier : la ligne, sans bouton", () => {
    const d = versDocumentClient(piece({ servable: false }));
    expect(d).not.toHaveProperty("hrefLecture");
    expect(d).not.toHaveProperty("hrefTelechargement");
  });

  it.each([
    ["payee", "reglee"],
    ["emise", "a_regler"],
    ["partiellement_payee", "a_regler"],
    ["en_retard", "a_regler"],
    ["annulee", undefined],
    ["valeur_de_demain", undefined],
  ])("facture %s : %s", (statut, etat) => {
    const facture = piece({ genre: "facture", type: "facture", famille: "factures", statut });
    expect(versDocumentClient(facture).etat).toBe(etat);
    expect(versDocumentClient({ ...facture, type: "avoir" }).etat).toBeUndefined();
  });

  it("une facture annulée le dit", () => {
    const f = piece({ genre: "facture", type: "facture", statut: "annulee", numero: "F-1" });
    expect(versDocumentClient(f).titre).toBe("Facture N°\u00a0F-1, annulée");
  });

  it("« le lien a été envoyé » seulement s'il existe", () => {
    const a = (lienEnvoye: boolean) =>
      versDocumentClient(piece({ signature: { etat: "a_signer", lienEnvoye } }));
    expect(a(true)).toMatchObject({ etat: "a_signer", signature: expect.stringMatching(/envoyé/) });
    expect(a(false).etat).toBe("a_signer");
    expect(a(false)).not.toHaveProperty("signature");
    const signee = { signature: { etat: "signee" } } as const;
    expect(versDocumentClient(piece(signee)).etat).toBe("signee");
    expect(versDocumentClient(piece({ ...signee, type: "devis" })).etat).toBe("signe");
  });
});

describe("devis refusé en console", () => {
  const devis = (statut: string, plus: Partial<PieceVue> = {}) =>
    piece({ genre: "devis", type: "devis", famille: "devis", statut, ...plus });

  it("le dit : « refusé », même si sa pièce porte une signature", () => {
    expect(versDocumentClient(devis("refuse")).etat).toBe("refuse");
    expect(versDocumentClient(devis("refuse", { signature: { etat: "signee" } })).etat).toBe(
      "refuse",
    );
  });

  it("ne change rien à un devis signé, à signer ou expiré", () => {
    const signe = devis("accepte", { signature: { etat: "signee" } });
    expect(versDocumentClient(signe).etat).toBe("signe");
    const aSigner = devis("envoye", { signature: { etat: "a_signer", lienEnvoye: false } });
    expect(versDocumentClient(aSigner).etat).toBe("a_signer");
    expect(versDocumentClient(devis("expire")).etat).toBeUndefined();
    expect(versDocumentClient(devis("envoye")).etat).toBeUndefined();
  });
});

describe("prestation", () => {
  const aSigner = piece({ signature: { etat: "a_signer", lienEnvoye: false } });

  it("« à faire » seulement pour SA pièce à signer", () => {
    expect(documentsASigner([piece(), aSigner])).toEqual([aSigner]);
    expect(statutDePrestation(prestation(), [piece()])).toBe("en_cours");
    expect(statutDePrestation(prestation(), [aSigner])).toBe("a_faire");
    expect(statutDePrestation(prestation({ cle: `devis:${ID}` }), [aSigner])).toBe("en_cours");
    expect(statutDePrestation(prestation({ etape: "terminee" }), [])).toBe("terminee");
  });

  it("« à venir » tant que rien n'a commencé, jour de Paris compris", () => {
    const seance = (jour: string) => ({ ...objet, statut: "planifiee", dateDebut: new Date(jour) });
    const avec = (jour: string, maintenant: string) =>
      statutDePrestation(prestation({ missions: [seance(jour)] }), [], new Date(maintenant));
    expect(avec("2027-02-01T08:00:00Z", "2027-01-31T22:00:00Z")).toBe("a_venir");
    // Le jour même, à Paris, la prestation a commencé.
    expect(avec("2027-02-01T08:00:00Z", "2027-01-31T23:00:00Z")).toBe("en_cours");
  });

  it("pas « à venir » : projet en pause, ou séance déjà en cours", () => {
    const maintenant = new Date("2027-01-15T12:00:00Z");
    const seance = (statut: string) => ({
      ...objet,
      statut,
      dateDebut: new Date("2027-02-01T08:00:00Z"),
    });
    const de = (plus: Partial<PrestationVue>) =>
      statutDePrestation(prestation(plus), [], maintenant);
    expect(de({ etape: "en_pause", missions: [seance("planifiee")] })).toBe("en_cours");
    expect(de({ missions: [seance("en_cours")] })).toBe("en_cours");
  });

  it("numéro du projet, sinon du premier objet, sinon vide ; jamais d'étape", () => {
    const n = (p: PrestationVue) => versPrestationResumee(p, []).numero;
    expect(n(prestation({ projet: { id: ID, numero: "P-1" }, sessions: [] }))).toBe("P-1");
    expect(n(prestation({ missions: [objet] }))).toBe("S-1");
    expect(n(prestation())).toBe("");
    expect(versPrestationResumee(prestation(), [])).not.toHaveProperty("etape");
  });

  it("perdue, ou réduite à des devis sans suite : pas montrée", () => {
    const devis = (statut: string) => ({ id: ID, numero: "D-1", statut });
    expect(estMontree(prestation({ etape: "perdue", missions: [objet] }))).toBe(false);
    expect(estMontree(prestation({ devis: [devis("refuse"), devis("expire")] }))).toBe(false);
    expect(estMontree(prestation({ devis: [devis("refuse"), devis("envoye")] }))).toBe(true);
    expect(estMontree(prestation({ devis: [devis("refuse")], missions: [objet] }))).toBe(true);
  });

  it.each(["annulee", "reportee"])("que du %s : montrée seulement avec un devis vivant", (etat) => {
    const annulee = { ...objet, statut: etat };
    const session = (statut: string) => ({
      ...objet,
      statut,
      nomsOuverts: true,
      nbInscrits: 1,
      presence: null,
    });
    const devis = (statut: string) => ({ id: ID, numero: "D-1", statut });
    expect(estMontree(prestation({ sessions: [session(etat)] }))).toBe(false);
    expect(estMontree(prestation({ missions: [annulee] }))).toBe(false);
    expect(estMontree(prestation({ sessions: [session(etat)], devis: [devis("refuse")] }))).toBe(
      false,
    );
    expect(estMontree(prestation({ sessions: [session(etat)], devis: [devis("accepte")] }))).toBe(
      true,
    );
    expect(estMontree(prestation({ sessions: [session(etat), session("planifiee")] }))).toBe(true);
    expect(estMontree(prestation({ sessions: [session(etat)], missions: [objet] }))).toBe(true);
    expect(
      estMontree(
        prestation({ missions: [annulee], contratsCoaching: [{ id: ID, numero: "C-1" }] }),
      ),
    ).toBe(true);
  });

  it("l'adresse et la clé se répondent ; tout le reste est refusé", () => {
    const segment = cheminPrestation(`projet:${ID}`).split("/").at(-1)!;
    expect(cleDepuisAdresse(segment)).toBe(`projet:${ID}`);
    for (const s of ["", ID, `projet:${ID}`, `client-${ID}`, `projet-${ID}x`, `x projet-${ID}`]) {
      expect(cleDepuisAdresse(s), s).toBeNull();
    }
  });
});

describe("adresse de l'entreprise", () => {
  const vide = { adresse: null, adresseRue: null, adresseCodePostal: null, adresseVille: null };
  it("structurée d'abord, sinon le champ libre, sinon rien", () => {
    const rue = { ...vide, adresse: "ancienne", adresseRue: "1 rue X", adresseCodePostal: "69001" };
    expect(adresseSurUneLigne({ ...rue, adresseVille: "Lyon" })).toBe("1 rue X, 69001 Lyon");
    expect(adresseSurUneLigne({ ...vide, adresse: " 2 rue Y\n 69002  Lyon " })).toBe(
      "2 rue Y 69002 Lyon",
    );
    expect(adresseSurUneLigne({ ...vide, adresse: "  " })).toBeNull();
  });
});
