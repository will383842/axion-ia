// @vitest-environment node
/**
 * Parcours V8 — les collaborateurs déclarés deviennent des personnes de la fiche (`contacts-equipe.ts`).
 * Base en mémoire SANS aucune méthode de suppression : toute tentative de DELETE fait échouer le test.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/partners-sync/producteurs/client", () => ({
  chargeClientAvant: async () => null,
  emettreFaitClient: vi.fn(),
  CREATION_CLIENT: {},
}));

import { hashEmailForLookup } from "@/lib/security/email-hash";
import { empreinteCodeMembre } from "@/lib/security/empreinte-code-membre";
import { adresseGenerique, collaborateursAContacts, type ContexteEquipe } from "../contacts-equipe";
import { lireEquipe } from "../personnes";

const QID = "00000000-0000-4000-8000-000000000042";
const FICHE = "00000000-0000-4000-8000-0000000000c1";

interface LigneAdresse {
  id: string;
  email: string;
  emailHash: string;
  nature: string;
  effaceLe: Date | null;
}
interface LigneContact {
  id: string;
  clientId: string;
  nom: string;
  prenom: string | null;
  nomFamille: string | null;
  fonction: string | null;
  telephone: string | null;
  statut: "actif" | "parti";
  oppositionIaLe: Date | null;
  origine: string;
  estContactFacturation: boolean;
  creeParId: string | null;
  preauditQuestionnaireId: string | null;
  preauditMembreEmpreinte: string | null;
  createdAt: Date;
  adresses: LigneAdresse[];
}

function base() {
  let n = 0;
  const contacts: LigneContact[] = [];
  const oppositions = new Set<string>();
  const registre: Array<{ type: string; valueNormalized: string }> = [];
  const suivant = () => new Date(Date.UTC(2026, 0, 1, 0, 0, ++n));
  const copie = <T>(x: T): T => structuredClone(x);

  const tx = {
    clientContact: {
      async findMany(a: { where: { clientId: string } }) {
        return copie(contacts.filter((c) => c.clientId === a.where.clientId));
      },
      async findFirst(a: {
        where: { clientId: string; adresses: { some: { emailHash: string } } };
      }) {
        const h = a.where.adresses.some.emailHash;
        const c = contacts.find(
          (x) =>
            x.clientId === a.where.clientId &&
            x.adresses.some((d) => d.emailHash === h && d.effaceLe === null),
        );
        return c === undefined ? null : copie(c);
      },
      async create(a: { data: Partial<LigneContact> & { clientId: string; nom: string } }) {
        const c: LigneContact = {
          id: `p${contacts.length + 1}`,
          prenom: null,
          nomFamille: null,
          fonction: null,
          telephone: null,
          statut: "actif",
          oppositionIaLe: null,
          origine: "saisie",
          estContactFacturation: false,
          creeParId: null,
          preauditQuestionnaireId: null,
          preauditMembreEmpreinte: null,
          createdAt: suivant(),
          adresses: [],
          ...a.data,
        } as LigneContact;
        contacts.push(c);
        return copie(c);
      },
      async update(a: { where: { id: string }; data: Partial<LigneContact> }) {
        const c = contacts.find((x) => x.id === a.where.id);
        if (c === undefined) throw new Error("introuvable");
        Object.assign(c, a.data);
        return copie(c);
      },
    },
    clientContactAdresse: {
      async create(a: { data: Omit<LigneAdresse, "id" | "effaceLe"> & { contactId: string } }) {
        const c = contacts.find((x) => x.id === a.data.contactId);
        if (c === undefined) throw new Error("introuvable");
        c.adresses.push({
          id: `a${c.adresses.length}`,
          email: a.data.email,
          emailHash: a.data.emailHash,
          nature: a.data.nature,
          effaceLe: null,
        });
        return {};
      },
    },
    emailOpposition: {
      async findMany(a: { where: { emailHash: { in: string[] } } }) {
        return a.where.emailHash.in
          .filter((h) => oppositions.has(h))
          .map((emailHash) => ({ emailHash }));
      },
    },
    prospectionSuppressionEntry: {
      async findMany(a: {
        where: { OR: Array<{ type: string; valueNormalized: { in: string[] } }> };
      }) {
        return registre.filter((l) =>
          a.where.OR.some(
            (o) => o.type === l.type && o.valueNormalized.in.includes(l.valueNormalized),
          ),
        );
      },
    },
  };
  return { tx, contacts, oppositions, registre, suivant };
}

function ajouterExistante(
  b: ReturnType<typeof base>,
  nom: string,
  email: string | null,
  extra: Partial<LigneContact> = {},
) {
  const c: LigneContact = {
    id: `e${b.contacts.length + 1}`,
    clientId: FICHE,
    nom,
    prenom: null,
    nomFamille: null,
    fonction: null,
    telephone: null,
    statut: "actif",
    oppositionIaLe: null,
    origine: "saisie",
    estContactFacturation: false,
    creeParId: null,
    preauditQuestionnaireId: null,
    preauditMembreEmpreinte: null,
    createdAt: b.suivant(),
    adresses:
      email === null
        ? []
        : [
            {
              id: "a0",
              email,
              emailHash: hashEmailForLookup(email) ?? "",
              nature: "pro",
              effaceLe: null,
            },
          ],
    ...extra,
  };
  b.contacts.push(c);
  return c;
}

// Construit APRÈS la pose de la clé d'empreinte (beforeEach) : sinon les empreintes ne concordent pas.
const contexte = (): ContexteEquipe => ({
  questionnaireId: QID,
  emailsDuDirigeant: ["alice@societe-fictive.fr"],
  hashesExclus: [hashEmailForLookup("destinataire@societe-fictive.fr") ?? ""],
});

type Saisie = { prenom: string; nom: string; role?: string; email?: string; id?: string };
const equipe = (liste: Saisie[]) => lireEquipe({ equipe: liste }, () => false).personnes;

const lignes = (b: ReturnType<typeof base>) => ({
  personnes: b.contacts.length,
  adresses: b.contacts.reduce((n, c) => n + c.adresses.length, 0),
});

let b: ReturnType<typeof base>;
beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = "d".repeat(64);
  b = base();
  ajouterExistante(b, "Alice Martin", "alice@societe-fictive.fr", { estContactFacturation: true });
});

const lancer = (liste: Saisie[]) =>
  collaborateursAContacts(b.tx as never, FICHE, equipe(liste), contexte());

describe("collaborateursAContacts", () => {
  it("adresse pro du même domaine : personne créée AVEC son adresse, origine « mention », empreinte du code", async () => {
    const code = "CODE-COLLAB-0001";
    const r = await lancer([
      {
        prenom: "Bob",
        nom: "Durand",
        role: "Comptable",
        email: "bob@societe-fictive.fr",
        id: code,
      },
    ]);
    expect(r.collaborateursAjoutes).toBe(1);
    expect(r.adressesNonReprises).toBe(0);
    const bob = b.contacts.find((c) => c.nom === "Bob Durand");
    expect(bob?.origine).toBe("mention");
    expect(bob?.fonction).toBe("Comptable");
    expect(bob?.prenom).toBe("Bob");
    expect(bob?.adresses.map((a) => a.email)).toEqual(["bob@societe-fictive.fr"]);
    expect(bob?.preauditQuestionnaireId).toBe(QID);
    expect(bob?.preauditMembreEmpreinte).toBe(empreinteCodeMembre(code));
    // Jamais le code en clair.
    expect(JSON.stringify(b.contacts)).not.toContain(code);
  });

  it("doublon d'adresse : la plus ancienne est réutilisée, champs vides seulement, rien remis à zéro", async () => {
    const ancienne = ajouterExistante(b, "Bob D.", "bob@societe-fictive.fr", {
      statut: "parti",
      oppositionIaLe: new Date("2026-06-01T00:00:00Z"),
      fonction: "Chef comptable",
    });
    ajouterExistante(b, "Robert Durand", "bob@societe-fictive.fr");
    const avant = lignes(b);
    const r = await lancer([
      { prenom: "Bob", nom: "Durand", role: "Autre fonction", email: "bob@societe-fictive.fr" },
    ]);
    expect(r.collaborateursAjoutes).toBe(0);
    expect(r.doublonsPossibles).toBe(1);
    expect(lignes(b)).toEqual(avant);
    expect(ancienne.prenom).toBe("Bob"); // champ vide rempli
    expect(ancienne.fonction).toBe("Chef comptable"); // champ rempli : jamais écrasé
    expect(ancienne.statut).toBe("parti");
    expect(ancienne.oppositionIaLe).toEqual(new Date("2026-06-01T00:00:00Z"));
  });

  it("adresse du dirigeant ou du destinataire : personne créée SANS adresse", async () => {
    const r = await lancer([
      { prenom: "Carl", nom: "Petit", email: "alice@societe-fictive.fr" },
      { prenom: "Dora", nom: "Roux", email: "destinataire@societe-fictive.fr" },
    ]);
    expect(r.collaborateursAjoutes).toBe(2);
    expect(r.adressesNonReprises).toBe(2);
    expect(r.motifs.dirigeant_ou_destinataire).toBe(2);
    expect(r.adressesProposees).toBe(0);
    expect(b.contacts.find((c) => c.nom === "Carl Petit")?.adresses).toEqual([]);
    expect(b.contacts.find((c) => c.nom === "Dora Roux")?.adresses).toEqual([]);
  });

  it("adresse au registre d'opposition (e-mail, CRM) : personne créée SANS adresse, jamais proposée", async () => {
    b.oppositions.add(hashEmailForLookup("eve@societe-fictive.fr") ?? "");
    b.registre.push({ type: "email", valueNormalized: "fred@societe-fictive.fr" });
    const r = await lancer([
      { prenom: "Eve", nom: "Blanc", email: "eve@societe-fictive.fr" },
      { prenom: "Fred", nom: "Noir", email: "fred@societe-fictive.fr" },
    ]);
    expect(r.motifs.opposition).toBe(2);
    expect(r.adressesProposees).toBe(0);
    expect(
      b.contacts.filter((c) => c.origine === "mention").every((c) => c.adresses.length === 0),
    ).toBe(true);
  });

  it("adresse générique : personne créée SANS adresse", async () => {
    expect(adresseGenerique("contact@societe-fictive.fr")).toBe(true);
    expect(adresseGenerique("info.paris@societe-fictive.fr")).toBe(true);
    expect(adresseGenerique("bob@societe-fictive.fr")).toBe(false);
    const r = await lancer([
      { prenom: "Gil", nom: "Vert", email: "contact@societe-fictive.fr" },
      { prenom: "Hana", nom: "Gris", email: "info@societe-fictive.fr" },
    ]);
    expect(r.motifs.generique).toBe(2);
    expect(r.collaborateursAjoutes).toBe(2);
  });

  it("webmail ou domaine différent : PROPOSÉE à Will, jamais reprise d'office", async () => {
    const r = await lancer([
      { prenom: "Ida", nom: "Bleu", email: "ida@gmail.com" },
      { prenom: "Jo", nom: "Rose", email: "jo@autre-societe.fr" },
    ]);
    expect(r.collaborateursAjoutes).toBe(2);
    expect(r.adressesNonReprises).toBe(2);
    expect(r.adressesProposees).toBe(2);
    expect(r.motifs.hors_domaine).toBe(2);
    expect(b.contacts.find((c) => c.nom === "Ida Bleu")?.adresses).toEqual([]);
    expect(b.contacts.find((c) => c.nom === "Jo Rose")?.adresses).toEqual([]);
  });

  it("sans adresse : comparaison par nom, aucun doublon créé", async () => {
    ajouterExistante(b, "Kim Lenoir", null);
    const r = await lancer([{ prenom: "Kim", nom: "Lenoir", role: "Assistante" }]);
    expect(r.collaborateursAjoutes).toBe(0);
    expect(b.contacts.filter((c) => c.nom === "Kim Lenoir")).toHaveLength(1);
  });

  it("60 collaborateurs : tous convertis, un seul passage", async () => {
    const liste = Array.from({ length: 60 }, (_, i) => ({
      prenom: `Prénom${i}`,
      nom: `Nom${i}`,
      email: `p${i}@societe-fictive.fr`,
    }));
    const r = await lancer(liste);
    expect(r.collaborateursAjoutes).toBe(60);
    expect(b.contacts).toHaveLength(61);
    expect(b.contacts.filter((c) => c.adresses.length > 0)).toHaveLength(61);
  });

  it("deuxième complétion identique : rien de nouveau (adresses reprises ET non reprises)", async () => {
    const liste: Saisie[] = [
      { prenom: "Bob", nom: "Durand", email: "bob@societe-fictive.fr" },
      { prenom: "Ida", nom: "Bleu", email: "ida@gmail.com" },
      { prenom: "Kim", nom: "Lenoir" },
    ];
    const premiere = await lancer(liste);
    expect(premiere.collaborateursAjoutes).toBe(3);
    const apres1 = lignes(b);
    const seconde = await lancer(liste);
    expect(seconde.collaborateursAjoutes).toBe(0);
    expect(seconde.adressesNonReprises).toBe(0);
    expect(lignes(b)).toEqual(apres1);
  });

  it("aucune suppression : toutes les lignes d'avant sont là, aucune méthode de suppression n'existe", async () => {
    const avant = b.contacts.map((c) => ({ id: c.id, nom: c.nom, adresses: c.adresses.length }));
    await lancer([
      { prenom: "Bob", nom: "Durand", email: "bob@societe-fictive.fr" },
      { prenom: "Alice", nom: "Martin" },
    ]);
    for (const a of avant) {
      const c = b.contacts.find((x) => x.id === a.id);
      expect(c?.nom).toBe(a.nom);
      expect(c?.adresses.length).toBeGreaterThanOrEqual(a.adresses);
    }
    for (const delegue of [b.tx.clientContact, b.tx.clientContactAdresse]) {
      expect(Object.keys(delegue).some((k) => /delete|deleteMany/i.test(k))).toBe(false);
    }
  });

  it("aucun envoi : la base ne porte aucune file d'e-mails, la conversion aboutit sans y toucher", async () => {
    const garde = new Proxy(b.tx, {
      get(cible, nom, r) {
        if (typeof nom === "string" && /outbox|queue|email(Manuel|Suivi)/i.test(nom)) {
          throw new Error(`accès interdit : ${nom}`);
        }
        return Reflect.get(cible, nom, r);
      },
    });
    const r = await collaborateursAContacts(
      garde as never,
      FICHE,
      equipe([{ prenom: "Bob", nom: "Durand", email: "bob@societe-fictive.fr" }]),
      contexte(),
    );
    expect(r.collaborateursAjoutes).toBe(1);
  });

  it("équipe vide : aucune lecture, aucune écriture", async () => {
    const spy = vi.spyOn(b.tx.clientContact, "findMany");
    const r = await collaborateursAContacts(b.tx as never, FICHE, [], contexte());
    expect(r.collaborateursAjoutes).toBe(0);
    expect(spy).not.toHaveBeenCalled();
  });
});
