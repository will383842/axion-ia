/**
 * Plan 39-4 (relecture) : une adresse NEUTRALISÉE (`effaceLe` posé, e-mail remplacé par
 * `erased:<empreinte>@erased.local`, empreinte gardée) n'identifie, ne rattache et ne rapproche
 * plus personne. Une personne effacée qui revient avec le même e-mail est une NOUVELLE personne.
 *
 * Mutation qui fait rougir : retirer `effaceLe: null` de `personneParAdresse`, de la vérification
 * `connue`, ou des deux lectures de `chargerFichesCandidates`.
 */
import { describe, expect, it } from "vitest";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { definirContactFacturation, creerOuRetrouverPersonne } from "../contact-facturation";
import { chargerFichesCandidates, type CandidatPrepare } from "../porte-client";
import { adresse, baseEnMemoire, commePrisma, ficheClient, personne } from "./_base-en-memoire";

const EMAIL = "ancienne@fictive.example";

function baseAvecPersonneEffacee() {
  const fiche = ficheClient({ numero: "AXI-CLI-390", raisonSociale: "Fictive Effacement SA" });
  const effacee = personne(fiche.id, "Personne effacée", true);
  const hash = hashEmailForLookup(EMAIL) ?? "";
  const neutralisee = {
    ...adresse(effacee.id, `erased:${hash}@erased.local`),
    emailHash: hash,
    effaceLe: new Date("2026-12-01T10:00:00Z"),
  };
  const db = baseEnMemoire({ clients: [fiche], contacts: [effacee], adresses: [neutralisee] });
  return { db, fiche, effacee, neutralisee };
}

describe("une adresse effacée n'identifie plus personne (contact de facturation)", () => {
  it("creerOuRetrouverPersonne : le même e-mail crée une NOUVELLE personne", async () => {
    const { db, fiche, effacee } = baseAvecPersonneEffacee();
    const r = await db.$transaction((tx) =>
      creerOuRetrouverPersonne(commePrisma(tx), {
        clientId: fiche.id,
        nom: "Nouvelle Personne",
        email: EMAIL,
        fonction: null,
        telephone: null,
        origine: "saisie",
        estContactFacturation: false,
        creeParId: null,
      }),
    );
    expect(r.cree).toBe(true);
    expect(r.personne.id).not.toBe(effacee.id);
    // La ligne neutralisée est intacte (rien n'est supprimé) ; la nouvelle porte l'adresse en clair.
    expect(db.etat.adresses).toHaveLength(2);
    expect(db.etat.adresses.filter((a) => a.effaceLe)).toHaveLength(1);
  });

  it("definirContactFacturation : la personne effacée n'est pas rattachée, ni réutilisée", async () => {
    const { db, fiche, effacee } = baseAvecPersonneEffacee();
    const r = await db.$transaction((tx) =>
      definirContactFacturation(commePrisma(tx), {
        clientId: fiche.id,
        nom: "Nouvelle Personne",
        email: EMAIL,
      }),
    );
    expect(r.cree).toBe(true);
    expect(r.contactId).not.toBe(effacee.id);
    // L'ancienne perd la marque de facturation ; la nouvelle porte l'adresse en clair.
    expect(db.etat.contacts.find((c) => c.id === effacee.id)?.estContactFacturation).toBe(false);
    const claires = db.etat.adresses.filter((a) => !a.effaceLe);
    expect(claires).toHaveLength(1);
    expect(claires[0]?.contactId).toBe(r.contactId);
    expect(claires[0]?.email).toBe(EMAIL);
    expect(db.etat.adresses).toHaveLength(2);
  });

  it("definirContactFacturation : sans nom transmis, la personne effacée n'est pas reprise non plus", async () => {
    const { db, fiche, effacee } = baseAvecPersonneEffacee();
    const r = await db.$transaction((tx) =>
      definirContactFacturation(commePrisma(tx), { clientId: fiche.id, email: EMAIL }),
    );
    expect(r.contactId).not.toBe(effacee.id);
    expect(db.etat.adresses.filter((a) => !a.effaceLe && a.contactId === effacee.id)).toHaveLength(
      0,
    );
  });
});

describe("une adresse effacée ne rapproche plus de fiche (porte-client)", () => {
  const hash = hashEmailForLookup(EMAIL) ?? "";
  const candidat: CandidatPrepare = {
    type: "entreprise",
    raisonSociale: "Autre Société Fictive",
    siren: null,
    emailHashes: [hash],
    emails: [EMAIL],
    domainesPro: [],
    ville: null,
    codePostal: null,
  };

  it("signal fort par empreinte : la fiche de la personne effacée n'est pas ramenée", async () => {
    const { db } = baseAvecPersonneEffacee();
    const fiches = await chargerFichesCandidates(commePrisma(db), candidat);
    expect(fiches).toHaveLength(0);
  });

  it("une fiche dont une autre adresse est vivante reste ramenée, sans l'empreinte effacée", async () => {
    const { db, effacee } = baseAvecPersonneEffacee();
    db.etat.adresses.push(adresse(effacee.id, "vivante@fictive.example"));
    const fiches = await chargerFichesCandidates(commePrisma(db), {
      ...candidat,
      emailHashes: [hashEmailForLookup("vivante@fictive.example") ?? ""],
      emails: [],
    });
    expect(fiches).toHaveLength(1);
    expect(fiches[0]?.emailHashes).not.toContain(hash);
  });

  it("proposition par domaine pro : une adresse effacée ne propose pas la fiche", async () => {
    const { db } = baseAvecPersonneEffacee();
    const fiches = await chargerFichesCandidates(commePrisma(db), {
      ...candidat,
      emailHashes: [],
      emails: [],
      domainesPro: ["erased.local"],
    });
    expect(fiches).toHaveLength(0);
  });
});
