// @vitest-environment jsdom
/**
 * E-mail écrit à la main, lot 5 : l'historique de la fiche. Aucune adresse lue ni montrée, les
 * e-mails d'un contact arrivé par fusion y sont, « Réessayer » réservé à l'auteur d'un échec simple.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const b = vi.hoisted(() => ({
  findMany: vi.fn(),
  oppositions: vi.fn(),
  adresses: vi.fn(),
  contacts: vi.fn(),
}));
const findMany = b.findMany;
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailManuel: { findMany: b.findMany },
    emailOpposition: { findMany: b.oppositions },
    clientContactAdresse: { findMany: b.adresses },
    clientContact: { findMany: b.contacts },
    // Fiches non client : lues sur un vrai Postgres (tests d'intégration).
    ...Object.fromEntries(
      [
        "apporteurReseau",
        "apporteurChangementEmail",
        "trainer",
        "trainee",
        "calendlyEvent",
        "submission",
        "jobApplication",
        "documentRecipient",
        "teamMember",
        "rencontreParticipant",
        "emargementSignature",
        "empreinteInterdite",
      ].map((t) => [t, { findMany: async () => [] }]),
    ),
  },
}));
// En clair : la « colonne chiffrée » porte ici l'adresse elle-même.
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string) => v,
  isDecryptedEmailUsable: () => true,
  PII_DECRYPT_PLACEHOLDER: "illisible",
}));
// Effacement constaté sur d'autres e-mails : lu sur un vrai Postgres (tests d'intégration).
vi.mock("@/server/email-manuel/information", () => ({ empreintesEffacees: async () => new Set() }));
vi.mock("@/features/email-manuel/actions", () => ({ rejouerAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { MOTIF_MANUEL_TROP_ANCIEN } from "@/lib/email/reponse-manuelle-etat";
import { hashEmailForLookup } from "@/lib/security/email-hash";

import { HistoriqueEmailsManuels } from "../HistoriqueEmailsManuels";

const ADRESSE = "camille@exemple.example";
const HASH = hashEmailForLookup(ADRESSE)!;
const AUTRE_HASH = hashEmailForLookup("camille.perso@exemple.example")!;

const ligne = (v: Record<string, unknown>) => ({
  id: "e1",
  objet: "Devis",
  statut: "echec",
  destinataireNom: "Camille Test",
  ecritParId: "u1",
  ecritParNom: "Administrateur",
  creeLe: new Date("2026-12-20T10:00:00Z"),
  misEnFileLe: new Date("2026-12-20T10:00:00Z"),
  envoyeLe: null,
  contactId: "c1",
  entiteType: "Client",
  entiteId: "f1",
  destinataireHash: HASH,
  destinataireChiffre: ADRESSE,
  motif: "refus du relais pour camille@exemple.example",
  ...v,
});

beforeEach(() => {
  b.oppositions.mockResolvedValue([]);
  b.adresses.mockResolvedValue([]);
  b.contacts.mockResolvedValue([]);
});
afterEach(cleanup);

describe("historique des e-mails écrits", () => {
  it("lit par fiche OU par contact de la fiche, sans brouillon ni adresse", async () => {
    findMany.mockResolvedValue([]);
    render(await HistoriqueEmailsManuels({ clientId: "f1", acteurId: "u1" }));
    const q = findMany.mock.calls[0]![0];
    expect(q.where).toEqual({
      OR: [{ clientId: "f1" }, { contact: { clientId: "f1" } }],
      statut: { not: "brouillon" },
    });
    expect(Object.keys(q.select).filter((k) => /corps/i.test(k))).toEqual([]);
    expect(screen.getByText(/Aucun e-mail écrit depuis la console/)).toBeTruthy();
  });

  it("une adresse citée dans un nom, un motif ou un auteur est masquée", async () => {
    findMany.mockResolvedValue([
      ligne({
        destinataireNom: "camille@exemple.example",
        ecritParNom: "admin@exemple.example",
      }),
    ]);
    const { container } = render(await HistoriqueEmailsManuels({ clientId: "f1", acteurId: "u1" }));
    expect(container.textContent).not.toContain("@");
    expect(container.textContent).toContain("(adresse masquée)");
  });

  it.each([
    ["échec de l'auteur", {}, "u1", 1],
    ["échec d'un autre", {}, "u2", 0],
    ["envoyé", { statut: "envoye", motif: null }, "u1", 0],
    ["issue inconnue", { motif: "[issue-inconnue] coupure" }, "u1", 0],
  ])("%s : bouton « Réessayer » = %4$s", async (_nom, champs, acteurId, attendu) => {
    findMany.mockResolvedValue([ligne(champs)]);
    render(await HistoriqueEmailsManuels({ clientId: "f1", acteurId }));
    expect(screen.queryAllByRole("button", { name: /Réessayer/ })).toHaveLength(attendu);
    if ("motif" in champs && String(champs.motif).startsWith("[issue")) {
      expect(screen.getByText(/ZeptoMail/)).toBeTruthy();
    }
  });

  const rendre = async () =>
    render(await HistoriqueEmailsManuels({ clientId: "f1", acteurId: "u1" })).container.innerHTML;

  function toutMasque(html: string) {
    expect(html).toContain("Personne bloquée");
    expect(html).toContain("(objet masqué)");
    for (const secret of ["Camille", "Devis", "refus du relais", HASH, ADRESSE]) {
      expect(html).not.toContain(secret);
    }
    expect(screen.queryAllByRole("button", { name: /Réessayer/ })).toHaveLength(0);
  }

  const devis = () => findMany.mockResolvedValue([ligne({ objet: "Devis pour Camille" })]);

  it("sans demande d'effacement, rien n'est masqué et ni empreinte ni adresse ne sortent", async () => {
    devis();
    const html = await rendre();
    expect(html).toContain("Camille Test");
    expect(html).not.toContain(HASH);
    expect(html).not.toContain(ADRESSE);
  });

  it("effacement demandé : ni nom, ni objet, ni motif, ni « Réessayer »", async () => {
    devis();
    b.oppositions.mockImplementation(async (q) =>
      q.where.emailHash.in.includes(HASH) && q.where.effacementDemandeLe
        ? [{ emailHash: HASH }]
        : [],
    );
    toutMasque(await rendre());
  });

  it("effacement demandé sur une AUTRE adresse du contact : masqué aussi", async () => {
    devis();
    b.adresses.mockImplementation(async (q) =>
      q.where.contactId ? [{ contactId: "c1", emailHash: AUTRE_HASH }] : [],
    );
    b.oppositions.mockImplementation(async (q) =>
      q.where.emailHash.in.includes(AUTRE_HASH) ? [{ emailHash: AUTRE_HASH }] : [],
    );
    toutMasque(await rendre());
  });

  it("adresse A retirée de la fiche, effacement demandé sur A : l'e-mail écrit à B est masqué", async () => {
    // A n'est plus sur la fiche, et son e-mail est au-delà de la liste affichée : seule la lecture
    // des empreintes du contact la retrouve.
    findMany.mockImplementation(async (q) =>
      q.distinct
        ? [
            ligne({ destinataireHash: AUTRE_HASH, destinataireChiffre: "b@exemple.example" }),
            ligne({ destinataireHash: HASH }),
          ]
        : [
            ligne({
              objet: "Devis pour Camille",
              destinataireHash: AUTRE_HASH,
              destinataireChiffre: "camille.perso@exemple.example",
            }),
          ],
    );
    b.oppositions.mockImplementation(async (q) =>
      q.where.emailHash.in.includes(HASH) ? [{ emailHash: HASH }] : [],
    );
    toutMasque(await rendre());
    const lecture = findMany.mock.calls.find((c) => c[0].distinct)![0];
    expect(lecture.where.OR).toContainEqual({ contactId: { in: ["c1"] } });
  });

  it("lecture des autres e-mails du contact en panne : tout est masqué", async () => {
    findMany.mockImplementation(async (q) => {
      if (q.distinct) throw new Error("base coupée");
      return [ligne({ objet: "Devis pour Camille" })];
    });
    toutMasque(await rendre());
  });

  it("effacement demandé par un AUTRE contact qui partage l'adresse : masqué aussi", async () => {
    devis();
    b.contacts.mockResolvedValue([{ adresses: [{ emailHash: HASH }, { emailHash: AUTRE_HASH }] }]);
    b.oppositions.mockImplementation(async (q) =>
      q.where.emailHash.in.includes(AUTRE_HASH) ? [{ emailHash: AUTRE_HASH }] : [],
    );
    toutMasque(await rendre());
  });

  it("élargissement incomplet (trop de contacts) : tout est masqué, sans passer par une erreur", async () => {
    devis();
    b.contacts.mockResolvedValue(Array.from({ length: 200 }, () => ({ adresses: [] })));
    const erreurs = vi.spyOn(console, "error").mockImplementation(() => {});
    toutMasque(await rendre());
    expect(erreurs).not.toHaveBeenCalled();
    erreurs.mockRestore();
  });

  it("adresse effacée sur la fiche : masqué", async () => {
    devis();
    b.adresses.mockImplementation(async (q) => (q.where.effaceLe ? [{ emailHash: HASH }] : []));
    toutMasque(await rendre());
  });

  it("adresse effacée sur la ligne elle-même : masqué", async () => {
    findMany.mockResolvedValue([
      ligne({ objet: "Devis pour Camille", destinataireChiffre: `erased:${HASH}@erased.local` }),
    ]);
    toutMasque(await rendre());
  });

  it.each(["oppositions", "adresses", "contacts"] as const)(
    "lecture des %s en panne : tout est masqué",
    async (lecture) => {
      devis();
      b[lecture].mockRejectedValue(new Error("base coupée"));
      toutMasque(await rendre());
    },
  );

  it("une adresse écrite dans l'objet est masquée, sur la ligne et sur le bouton", async () => {
    findMany.mockResolvedValue([ligne({ objet: "Pour camille@exemple.example" })]);
    const html = await rendre();
    expect(html).not.toContain("@");
    expect(html).toContain("Pour (adresse masquée)");
  });

  it("daté et trié par la mise en file, pas par la création du brouillon", async () => {
    findMany.mockResolvedValue([ligne({ creeLe: new Date("2026-11-02T10:00:00Z") })]);
    const html = await rendre();
    expect(html).toContain("20/12/2026");
    const liste = findMany.mock.calls.filter((c) => c[0].orderBy).at(-1)![0];
    expect(liste.orderBy[0]).toEqual({
      misEnFileLe: { sort: "desc", nulls: "last" },
    });
  });
});

describe("motif d'une issue inconnue", () => {
  it("« resté trop longtemps » s'affiche, sans son préfixe", async () => {
    findMany.mockResolvedValue([ligne({ motif: MOTIF_MANUEL_TROP_ANCIEN })]);
    const { container } = render(await HistoriqueEmailsManuels({ clientId: "f1", acteurId: "u1" }));
    expect(container.textContent).toContain("Resté trop longtemps en attente");
    expect(container.textContent).not.toContain("[issue-inconnue]");
  });
});
