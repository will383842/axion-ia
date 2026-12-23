/**
 * Changer le nom du contact de facturation ne garde pas la civilité, le prénom
 * ni le nom de famille de l'ancien : sinon un e-mail salue la mauvaise personne.
 * Changer la seule adresse n'efface rien, mais le signale.
 */
import { describe, expect, it } from "vitest";
import { definirContactFacturation } from "../contact-facturation";
import { baseEnMemoire, commePrisma, ficheClient } from "./_base-en-memoire";

type Db = ReturnType<typeof baseEnMemoire>;
type Entree = Parameters<typeof definirContactFacturation>[1];
const definir = (db: Db, e: Entree) =>
  db.$transaction((tx) => definirContactFacturation(commePrisma(tx), e));

const IDENTITE_VIDE = { contactCivilite: null, contactPrenom: null, contactNomFamille: null };
const IDENTITE_LEA = {
  contactCivilite: "madame",
  contactPrenom: "Léa",
  contactNomFamille: "Dupont",
};

async function depart() {
  const fiche = ficheClient({ numero: "AXI-CLI-040", raisonSociale: "Fictive SA" });
  const db = baseEnMemoire({ clients: [fiche] });
  await definir(db, {
    clientId: fiche.id,
    nom: "Léa Dupont",
    email: "lea@fictive.example",
    civilite: "madame",
    prenom: "Léa",
    nomFamille: "Dupont",
  });
  return { fiche, db };
}

describe("l'identité de salutation suit le nom", () => {
  it("nom seul changé (« Modifier la fiche ») : identité vidée, personne et copie", async () => {
    const { fiche, db } = await depart();
    const r = await definir(db, { clientId: fiche.id, nom: "Bruno Martin", nomCorrige: true });
    expect(fiche).toMatchObject({ contactNom: "Bruno Martin", ...IDENTITE_VIDE });
    expect(db.etat.contacts[0]).toMatchObject({
      civilite: null,
      prenom: null,
      nomFamille: null,
    });
    expect(fiche.contactEmail).toBe("lea@fictive.example");
    expect(r.nomAVerifier).toBeUndefined();
  });

  it("nom changé avec une identité partielle : le reste de l'ancienne ne survit pas", async () => {
    const { fiche, db } = await depart();
    await definir(db, {
      clientId: fiche.id,
      nom: "Bruno Martin",
      civilite: "monsieur",
      nomCorrige: true,
    });
    expect(fiche).toMatchObject({ ...IDENTITE_VIDE, contactCivilite: "monsieur" });
  });

  // La même règle sur « Modifier la fiche » (`nomCorrige`) et hors écran.
  const ECRANS = [
    { ecran: "Modifier la fiche", nomCorrige: true },
    { ecran: "hors écran", nomCorrige: false },
  ];

  async function renommer(avant: string, apres: string, nomCorrige: boolean) {
    const fiche = ficheClient({ numero: "AXI-CLI-043", raisonSociale: "Fictive SA" });
    const db = baseEnMemoire({ clients: [fiche] });
    await definir(db, {
      clientId: fiche.id,
      nom: avant,
      civilite: "madame",
      prenom: "Léa",
      nomFamille: "Dupont",
    });
    const r = await definir(db, { clientId: fiche.id, nom: apres, nomCorrige });
    return { fiche, db, r };
  }

  describe.each(ECRANS)("$ecran", ({ nomCorrige }) => {
    it.each([
      ["Léa Dupont", "LEA  dupont"],
      ["Léa Dupont", "  lea dupont "],
      ["Léa Dupont", "Dupont Léa"],
      ["Léa Dupont", "Dupont, Léa."],
      ["Jean-Paul Roy", "Jean Paul Roy"],
    ])("« %s » → « %s » : identité gardée, aucune seconde personne", async (avant, apres) => {
      const { fiche, db, r } = await renommer(avant, apres, nomCorrige);
      expect(fiche).toMatchObject(IDENTITE_LEA);
      expect(db.etat.contacts).toHaveLength(1);
      expect(r.identiteVidee).toBeUndefined();
    });

    it.each([
      ["Maria Sa", "Maria"],
      ["Léa Dupond", "Léa Dupont"],
      ["Léa Dupont", "Bruno Martin"],
    ])("« %s » → « %s » : identité vidée", async (avant, apres) => {
      const { fiche, r } = await renommer(avant, apres, nomCorrige);
      expect(fiche).toMatchObject({ contactNom: apres, ...IDENTITE_VIDE });
      expect(r.identiteVidee).toBe(true);
    });
  });

  it("nom changé sur une fiche sans personne : l'identité de la fiche n'est pas reprise", async () => {
    const fiche = ficheClient({
      numero: "AXI-CLI-041",
      raisonSociale: "Fictive SA",
      contactNom: "Léa Dupont",
    });
    Object.assign(fiche, IDENTITE_LEA);
    const db = baseEnMemoire({ clients: [fiche] });
    await definir(db, { clientId: fiche.id, nom: "Bruno Martin", nomCorrige: true });
    expect(fiche).toMatchObject({ contactNom: "Bruno Martin", ...IDENTITE_VIDE });
  });

  it("adresse seule changée : rien n'est effacé, le nom est à vérifier", async () => {
    const { fiche, db } = await depart();
    const r = await definir(db, {
      clientId: fiche.id,
      email: "compta@fictive.example",
      nomCorrige: true,
    });
    expect(fiche).toMatchObject({ contactNom: "Léa Dupont", ...IDENTITE_LEA });
    expect(r.nomAVerifier).toBe(true);
  });

  it("première adresse posée sur une fiche qui n'en avait pas : rien à signaler", async () => {
    const fiche = ficheClient({
      numero: "AXI-CLI-042",
      raisonSociale: "Fictive SA",
      contactNom: "Léa Dupont",
    });
    const db = baseEnMemoire({ clients: [fiche] });
    const r = await definir(db, {
      clientId: fiche.id,
      nom: "Léa Dupont",
      email: "lea@fictive.example",
      nomCorrige: true,
    });
    expect(fiche.contactEmail).toBe("lea@fictive.example");
    expect(r.nomAVerifier).toBeUndefined();
  });

  it("même adresse à la casse près : rien à signaler", async () => {
    const { fiche, db } = await depart();
    const r = await definir(db, { clientId: fiche.id, email: " Lea@Fictive.example " });
    expect(r.nomAVerifier).toBeUndefined();
  });
});
