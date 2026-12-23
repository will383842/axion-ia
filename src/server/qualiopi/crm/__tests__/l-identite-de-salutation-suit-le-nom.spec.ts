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

  it.each(["LÉA  DUPONT", "  lea dupont ", "Dupont Léa"])(
    "« %s » n'est pas un changement de nom",
    async (nom) => {
      const { fiche, db } = await depart();
      await definir(db, { clientId: fiche.id, nom, nomCorrige: true });
      expect(fiche).toMatchObject(IDENTITE_LEA);
    },
  );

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

  it("même adresse à la casse près : rien à signaler", async () => {
    const { fiche, db } = await depart();
    const r = await definir(db, { clientId: fiche.id, email: " Lea@Fictive.example " });
    expect(r.nomAVerifier).toBeUndefined();
  });
});
