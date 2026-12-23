/**
 * CONTACT-1 — quand le NOM du contact de facturation change réellement, la
 * civilité, le prénom et le nom de famille de l'ancien nom ne restent pas : sinon
 * l'e-mail suivant salue l'ancienne personne. Rien n'est deviné : un champ non
 * transmis est remis à null.
 */
import { describe, expect, it } from "vitest";
import { definirContactFacturation } from "../contact-facturation";
import { baseEnMemoire, commePrisma, ficheClient } from "./_base-en-memoire";

type Db = ReturnType<typeof baseEnMemoire>;
async function definir(db: Db, e: Parameters<typeof definirContactFacturation>[1]) {
  return db.$transaction((tx) => definirContactFacturation(commePrisma(tx), e));
}

const IDENTITE = { civilite: "madame", prenom: "Claire", nomFamille: "Martin" };
const COPIE = {
  contactCivilite: "madame",
  contactPrenom: "Claire",
  contactNomFamille: "Martin",
};
const VIDE = { civilite: null, prenom: null, nomFamille: null };
const COPIE_VIDE = { contactCivilite: null, contactPrenom: null, contactNomFamille: null };

async function depart() {
  const fiche = ficheClient({ numero: "AXI-CLI-040", raisonSociale: "Fictive SA" });
  const db = baseEnMemoire({ clients: [fiche] });
  await definir(db, {
    clientId: fiche.id,
    nom: "Claire Martin",
    email: "contact@fictive.example",
    ...IDENTITE,
  });
  return { fiche, db };
}

describe("renommer le contact de facturation ne garde pas l'ancienne identité", () => {
  it("« Modifier la fiche » : nouveau nom sans identité → plus aucune trace de l'ancienne", async () => {
    const { fiche, db } = await depart();
    const r = await definir(db, { clientId: fiche.id, nom: "Paul Durand", nomCorrige: true });
    expect(r.cree).toBe(false);
    expect(db.etat.contacts).toHaveLength(1);
    expect(db.etat.adresses).toHaveLength(1);
    expect(db.etat.contacts[0]).toMatchObject({ nom: "Paul Durand", ...VIDE });
    expect(fiche).toMatchObject({ contactNom: "Paul Durand", ...COPIE_VIDE });
  });

  it("même adresse retransmise avec un autre nom : identité vidée aussi", async () => {
    const { fiche, db } = await depart();
    await definir(db, { clientId: fiche.id, nom: "Paul Durand", email: "contact@fictive.example" });
    expect(db.etat.contacts[0]).toMatchObject({ nom: "Paul Durand", ...VIDE });
    expect(fiche).toMatchObject(COPIE_VIDE);
  });

  it("un champ transmis explicitement est respecté, les autres sont vidés", async () => {
    const { fiche, db } = await depart();
    await definir(db, {
      clientId: fiche.id,
      nom: "Paul Durand",
      prenom: "Paul",
      nomCorrige: true,
    });
    expect(db.etat.contacts[0]).toMatchObject({ ...VIDE, prenom: "Paul" });
    expect(fiche).toMatchObject({ ...COPIE_VIDE, contactPrenom: "Paul" });
  });

  it("nom inchangé aux espaces et à la casse près : identité intacte", async () => {
    const { fiche, db } = await depart();
    await definir(db, { clientId: fiche.id, nom: "  claire   MARTIN ", nomCorrige: true });
    expect(db.etat.contacts[0]).toMatchObject(IDENTITE);
    expect(fiche).toMatchObject(COPIE);
  });

  it("fiche d'avant le dossier client (aucune personne) : le renommage n'hérite pas de l'identité", async () => {
    const fiche = ficheClient({
      numero: "AXI-CLI-041",
      raisonSociale: "Ancienne SA",
      contactNom: "Claire Martin",
      contactTelephone: "01",
      ...COPIE,
    });
    const db = baseEnMemoire({ clients: [fiche] });
    await definir(db, { clientId: fiche.id, nom: "Paul Durand", nomCorrige: true });
    expect(db.etat.contacts[0]).toMatchObject({ nom: "Paul Durand", telephone: "01" });
    expect(db.etat.contacts[0]).not.toMatchObject({ prenom: "Claire" });
    expect(fiche).toMatchObject(COPIE_VIDE);
  });

  it("personne sans nom que l'on nomme : l'identité déjà saisie reste", async () => {
    const fiche = ficheClient({ numero: "AXI-CLI-042", raisonSociale: "Fictive SA" });
    const db = baseEnMemoire({ clients: [fiche] });
    await definir(db, { clientId: fiche.id, email: "contact@fictive.example", ...IDENTITE });
    await definir(db, { clientId: fiche.id, nom: "Claire Martin", nomCorrige: true });
    expect(db.etat.contacts[0]).toMatchObject(IDENTITE);
    expect(fiche).toMatchObject(COPIE);
  });
});
