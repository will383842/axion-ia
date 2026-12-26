/**
 * Destinataires d'un e-mail écrit à la main (fiche F6a). Base simulée ; chiffrement et empreintes
 * réels.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const base = vi.hoisted(() => ({
  client: { findUnique: vi.fn() },
  clientContact: { findUnique: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
  calendlyEvent: { findUnique: vi.fn() },
  clientFusion: { findFirst: vi.fn() },
  apporteurReseau: { findUnique: vi.fn() },
  apporteurChangementEmail: { findMany: vi.fn() },
  submission: { findUnique: vi.fn() },
  trainer: { findUnique: vi.fn() },
  trainee: { findUnique: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: base }));

import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";

import {
  AVERTISSEMENT_CONTACT_PARTI,
  ORIGINE_MENTION,
  resoudreDestinataires,
  type ChoixDestinataire,
  type EntiteDestinataire,
  type ResultatDestinataires,
} from "../destinataires";

const ID = "11111111-1111-4111-8111-111111111111";
const CLIENT_ID = "22222222-2222-4222-8222-222222222222";
const RDV_ID = "cjld2cjxh0000qzrmn831i7rn";
const h = (adresse: string) => hashEmailForLookup(adresse) as string;

beforeAll(() => {
  process.env["PII_ENCRYPTION_KEY"] = "a".repeat(64);
});

beforeEach(() => {
  vi.resetAllMocks();
  base.client.findUnique.mockResolvedValue({ id: CLIENT_ID });
  base.clientContact.findMany.mockResolvedValue([]);
  base.apporteurChangementEmail.findMany.mockResolvedValue([]);
});

function adresse(email: string, extra: Record<string, unknown> = {}) {
  return { id: `adr-${email}`, email, emailHash: h(email), effaceLe: null, ...extra };
}

function contact(extra: Record<string, unknown> = {}) {
  return {
    id: ID,
    clientId: CLIENT_ID,
    nom: "Camille Dupont",
    civilite: null,
    prenom: "Camille",
    nomFamille: null,
    statut: "actif",
    partiLe: null,
    origine: "saisie",
    adresses: [adresse("camille@exemple.test")],
    ...extra,
  };
}

const apporteur = () => ({
  prenom: encryptPii("Camille"),
  nom: encryptPii("Dupont"),
  email: encryptPii("apporteur@exemple.test"),
  emailHash: h("apporteur@exemple.test"),
  effaceLe: null,
  submissionId: null as string | null,
});

/** La base simulée FILTRE vraiment sur les empreintes demandées. */
function fichesContacts(...fiches: string[][]) {
  base.clientContact.findMany.mockImplementation(
    async (q: { where: { adresses: { some: { emailHash: { in: string[] } } } } }) =>
      fiches
        .map((f) => ({ adresses: f.map((e) => ({ emailHash: h(e) })) }))
        .filter((c) =>
          c.adresses.some((a) => q.where.adresses.some.emailHash.in.includes(a.emailHash)),
        ),
  );
}

function choixDe(r: ResultatDestinataires): ReadonlyArray<ChoixDestinataire> {
  if (!r.ok) throw new Error(`refus inattendu : ${r.motif}`);
  return r.choix;
}

const resoudre = (entiteType: EntiteDestinataire, entiteId = ID) =>
  resoudreDestinataires({ entiteType, entiteId });

describe("un cas par type de fiche", () => {
  it("client : une ligne par adresse non effacée de ses contacts", async () => {
    base.clientContact.findMany.mockResolvedValue([
      contact({
        adresses: [
          adresse("camille@exemple.test"),
          adresse("ancienne@exemple.test", { effaceLe: new Date() }),
        ],
      }),
    ]);

    const choix = choixDe(await resoudre("Client", CLIENT_ID));

    expect(choix).toHaveLength(1);
    expect(choix[0]).toMatchObject({
      adresseId: "adr-camille@exemple.test",
      adresse: "camille@exemple.test",
      empreinte: h("camille@exemple.test"),
      clientId: CLIENT_ID,
      contactId: ID,
      nomAffiche: "Camille Dupont",
      tutoiement: false,
      avertissement: null,
      origineInformation: null,
    });
    expect(base.clientContact.findMany.mock.calls[0]?.[0]).toMatchObject({
      where: { clientId: CLIENT_ID },
    });
  });

  it("contact client", async () => {
    base.clientContact.findUnique.mockResolvedValue(contact());
    const [c] = choixDe(await resoudre("ClientContact"));
    expect(c).toMatchObject({ contactId: ID, clientId: CLIENT_ID });
  });

  it("rendez-vous : « Bonjour, », sans adresseId, client relié", async () => {
    base.calendlyEvent.findUnique.mockResolvedValue({
      inviteeEmail: "invite@exemple.test",
      inviteeName: "Camille Dupont",
      rencontre: { clientId: CLIENT_ID },
      linkedSubmission: null,
    });
    const [c] = choixDe(await resoudre("CalendlyEvent", RDV_ID));
    expect(c).toMatchObject({
      adresseId: null,
      contactId: null,
      clientId: CLIENT_ID,
      salutation: "Bonjour,",
      nomAffiche: "Camille Dupont",
    });
  });

  it("apporteur : adresse et prénom déchiffrés, tutoiement", async () => {
    base.apporteurReseau.findUnique.mockResolvedValue(apporteur());
    const [c] = choixDe(await resoudre("ApporteurReseau"));
    expect(c).toMatchObject({
      adresse: "apporteur@exemple.test",
      adresseId: null,
      tutoiement: true,
      salutation: "Bonjour Camille,",
      nomAffiche: "Camille Dupont",
    });
  });

  it("formateur : vouvoiement, l'adresse remplacée compte pour l'opposition", async () => {
    base.trainer.findUnique.mockResolvedValue({
      prenom: "Camille",
      nom: "Dupont",
      email: "formateur@exemple.test",
      emailHash: null,
      emailRemplace: "avant@exemple.test",
      candidatureOrigine: null,
      candidatures: [],
    });
    const [c] = choixDe(await resoudre("Trainer"));
    expect(c).toMatchObject({ tutoiement: false, salutation: "Bonjour Camille," });
    expect(c?.empreintesDeLaPersonne).toEqual([
      h("formateur@exemple.test"),
      h("avant@exemple.test"),
    ]);
  });

  it("stagiaire : vouvoiement", async () => {
    base.trainee.findUnique.mockResolvedValue({
      prenom: "Camille",
      nom: "Dupont",
      email: "stagiaire@exemple.test",
      deletedAt: null,
    });
    const [c] = choixDe(await resoudre("Trainee"));
    expect(c).toMatchObject({
      adresse: "stagiaire@exemple.test",
      tutoiement: false,
      salutation: "Bonjour Camille,",
    });
  });
});

describe("refus", () => {
  it("stagiaire supprimé", async () => {
    base.trainee.findUnique.mockResolvedValue({
      prenom: "Camille",
      nom: "Dupont",
      email: "stagiaire@exemple.test",
      deletedAt: new Date(),
    });
    expect(await resoudre("Trainee")).toMatchObject({ ok: false, motif: "supprime" });
  });

  it("apporteur effacé", async () => {
    base.apporteurReseau.findUnique.mockResolvedValue({ ...apporteur(), effaceLe: new Date() });
    expect(await resoudre("ApporteurReseau")).toMatchObject({ ok: false, motif: "supprime" });
  });

  it.each([
    ["illisible (chiffré abîmé)", "enc:v1:00:11:22"],
    ["neutralisée", "erased:0123456789abcdef@erased.local"],
    ["anonymisée", `supprime-${ID}@anonymise.invalid`],
    ["vide de forme", "[supprime]"],
  ])("adresse %s", async (_cas, email) => {
    base.apporteurReseau.findUnique.mockResolvedValue({ ...apporteur(), email });
    expect(await resoudre("ApporteurReseau")).toMatchObject({
      ok: false,
      motif: "aucune_adresse",
    });
  });

  it("contact sans adresse exploitable", async () => {
    base.clientContact.findUnique.mockResolvedValue(
      contact({ adresses: [adresse("a@exemple.test", { effaceLe: new Date() })] }),
    );
    expect(await resoudre("ClientContact")).toMatchObject({ ok: false, motif: "aucune_adresse" });
  });

  it("identifiant inconnu", async () => {
    base.trainer.findUnique.mockResolvedValue(null);
    expect(await resoudre("Trainer")).toMatchObject({ ok: false, motif: "inconnu" });
  });

  it("identifiant mal formé ou type inconnu : refus sans lecture", async () => {
    expect(await resoudre("Trainee", "x@exemple.test")).toMatchObject({ motif: "inconnu" });
    expect(await resoudre("AdminUser" as EntiteDestinataire)).toMatchObject({ motif: "inconnu" });
    expect(base.trainee.findUnique).not.toHaveBeenCalled();
  });

  it("aucun refus ne porte d'adresse", async () => {
    base.apporteurReseau.findUnique.mockResolvedValue({
      ...apporteur(),
      email: "enc:v1:00:11:22",
    });
    base.trainee.findUnique.mockResolvedValue({
      prenom: "Camille",
      nom: "Dupont",
      email: "stagiaire@exemple.test",
      deletedAt: new Date(),
    });
    for (const r of [await resoudre("ApporteurReseau"), await resoudre("Trainee")]) {
      expect(r.ok).toBe(false);
      expect(JSON.stringify(r)).not.toMatch(/@|enc:v/);
    }
  });
});

describe("contact parti et information due", () => {
  it("contact parti : proposé, avec un avertissement", async () => {
    base.clientContact.findUnique.mockResolvedValue(
      contact({ statut: "parti", partiLe: new Date() }),
    );
    const [c] = choixDe(await resoudre("ClientContact"));
    expect(c?.avertissement).toBe(AVERTISSEMENT_CONTACT_PARTI);
  });

  it("contact d'origine « mention » : origine de l'adresse remplie", async () => {
    base.clientContact.findUnique.mockResolvedValue(contact({ origine: "mention" }));
    const [c] = choixDe(await resoudre("ClientContact"));
    expect(c?.origineInformation).toBe(ORIGINE_MENTION);
  });
});

describe("trois salutations, jamais le nom complet", () => {
  it.each([
    [{ civilite: "M.", nomFamille: "Dupont" }, "Bonjour Monsieur Dupont,"],
    [{ civilite: null, nomFamille: "Dupont" }, "Bonjour Camille,"],
    [{ prenom: null, nomFamille: null }, "Bonjour,"],
  ])("%o", async (champs, attendu) => {
    base.clientContact.findUnique.mockResolvedValue(contact(champs));
    const [c] = choixDe(await resoudre("ClientContact"));
    expect(c?.salutation).toBe(attendu);
    expect(c?.salutation).not.toContain("Camille Dupont");
  });
});

describe("toutes les empreintes de la personne", () => {
  it("contact à plusieurs adresses, effacées comprises", async () => {
    base.clientContact.findUnique.mockResolvedValue(
      contact({
        adresses: [
          adresse("un@exemple.test"),
          adresse("deux@exemple.test"),
          adresse("trois@exemple.test", {
            email: `erased:${h("trois@exemple.test")}@erased.local`,
            effaceLe: new Date(),
          }),
        ],
      }),
    );
    const choix = choixDe(await resoudre("ClientContact"));
    const toutes = ["un@exemple.test", "deux@exemple.test", "trois@exemple.test"].map(h);
    expect(choix).toHaveLength(2);
    for (const c of choix) expect(c.empreintesDeLaPersonne).toEqual(toutes);
  });

  it("hors fiche contact, les autres adresses du contact de même adresse comptent", async () => {
    base.trainee.findUnique.mockResolvedValue({
      prenom: "Camille",
      nom: "Dupont",
      email: "stagiaire@exemple.test",
      deletedAt: null,
    });
    base.clientContact.findMany.mockResolvedValue([
      {
        adresses: [
          { emailHash: h("stagiaire@exemple.test") },
          { emailHash: h("bureau@exemple.test") },
        ],
      },
    ]);
    const [c] = choixDe(await resoudre("Trainee"));
    expect(c?.empreintesDeLaPersonne).toEqual([
      h("stagiaire@exemple.test"),
      h("bureau@exemple.test"),
    ]);
  });
});

describe("opposition : aucune adresse connue de la personne n'est oubliée", () => {
  const [a, b, c, z] = ["a@exemple.test", "b@exemple.test", "c@exemple.test", "z@exemple.test"];
  const rendezVous = (extra: Record<string, unknown> = {}) => ({
    inviteeEmail: a,
    inviteeName: null,
    rencontre: null,
    linkedSubmission: null,
    ...extra,
  });
  const lire = async (type: EntiteDestinataire, id = ID) =>
    [...(choixDe(await resoudre(type, id))[0]?.empreintesDeLaPersonne ?? [])].sort();
  const attendu = (...adresses: string[]) => adresses.map(h).sort();

  it("contact : la même adresse sur une autre fiche contact, depuis ClientContact", async () => {
    base.clientContact.findUnique.mockResolvedValue(contact({ adresses: [adresse(a)] }));
    fichesContacts([a], [a, b], [z]);
    expect(await lire("ClientContact")).toEqual(attendu(a, b));
  });

  it("contact : pareil depuis Client, sans mélanger les personnes du client", async () => {
    const siens = [
      contact({ adresses: [adresse(a)] }),
      contact({ id: CLIENT_ID, adresses: [adresse(z)] }),
    ];
    fichesContacts([a], [a, b], [z]);
    const filtre = base.clientContact.findMany.getMockImplementation()!;
    base.clientContact.findMany.mockImplementation(async (q: { where: { clientId?: string } }) =>
      q.where.clientId ? siens : filtre(q),
    );
    const choix = choixDe(await resoudre("Client", CLIENT_ID));
    expect(choix.map((x) => [...x.empreintesDeLaPersonne].sort())).toEqual([
      attendu(a, b),
      attendu(z),
    ]);
  });

  it("de proche en proche", async () => {
    base.calendlyEvent.findUnique.mockResolvedValue(rendezVous());
    fichesContacts([a, b], [b, c], [z]);
    expect(await lire("CalendlyEvent", RDV_ID)).toEqual(attendu(a, b, c));
  });

  it("chaîne trop longue : refus, jamais une liste tronquée", async () => {
    base.calendlyEvent.findUnique.mockResolvedValue(rendezVous());
    const n = (i: number) => `n${i}@exemple.test`;
    const chaine = [[a, n(0)], ...Array.from({ length: 8 }, (_, i) => [n(i), n(i + 1)])];
    // La base simulée ne rend qu'un maillon de plus par pas.
    let pas = 0;
    base.clientContact.findMany.mockImplementation(async () =>
      chaine.slice(0, ++pas).map((f) => ({ adresses: f.map((e) => ({ emailHash: h(e) })) })),
    );
    expect(await resoudre("CalendlyEvent", RDV_ID)).toMatchObject({ motif: "a_verifier" });
  });

  it("rendez-vous : adresse de la demande liée, et son client à défaut de rencontre", async () => {
    base.calendlyEvent.findUnique.mockResolvedValue(
      rendezVous({ linkedSubmission: { ficheClientId: CLIENT_ID, contactEmailHash: h(b) } }),
    );
    const [x] = choixDe(await resoudre("CalendlyEvent", RDV_ID));
    expect(x?.clientId).toBe(CLIENT_ID);
    expect(x?.empreintesDeLaPersonne).toEqual([h(a), h(b)]);
  });

  it("apporteur : adresses quittées (changement confirmé) et candidature", async () => {
    base.apporteurReseau.findUnique.mockResolvedValue({
      ...apporteur(),
      email: encryptPii(a),
      emailHash: h(z),
      submissionId: CLIENT_ID,
    });
    base.apporteurChangementEmail.findMany.mockResolvedValue([{ ancienEmailHash: h(b) }]);
    base.submission.findUnique.mockResolvedValue({ contactEmailHash: h(c) });
    expect(await lire("ApporteurReseau")).toEqual(attendu(a, b, c, z));
    expect(base.apporteurChangementEmail.findMany.mock.calls[0]?.[0]).toMatchObject({
      where: { apporteurId: ID, statut: "confirmee" },
    });
  });

  it("apporteur : lecture des adresses quittées en panne, on lève", async () => {
    base.apporteurReseau.findUnique.mockResolvedValue(apporteur());
    base.apporteurChangementEmail.findMany.mockRejectedValue(new Error("base"));
    await expect(resoudre("ApporteurReseau")).rejects.toThrow("base");
  });

  it("empreinte en base différente de l'adresse, formateur, lignes neutralisées", async () => {
    base.clientContact.findUnique.mockResolvedValue(
      contact({
        adresses: [adresse(a, { emailHash: h(z) }), adresse(b, { emailHash: "erased:1" })],
      }),
    );
    expect(await lire("ClientContact")).toEqual(attendu(a, b, z));
    base.trainer.findUnique.mockResolvedValue({
      prenom: "Camille",
      nom: "Dupont",
      email: a,
      emailHash: h(c),
      emailRemplace: null,
      candidatureOrigine: null,
      candidatures: [],
    });
    expect(await lire("Trainer")).toEqual(attendu(a, c));
  });
});

describe("contacts : parti, ordre, introuvables, nom illisible", () => {
  it.each([{ statut: "parti" }, { partiLe: new Date() }])("parti si %o", async (champs) => {
    base.clientContact.findUnique.mockResolvedValue(contact(champs));
    const [x] = choixDe(await resoudre("ClientContact"));
    expect(x?.avertissement).toBe(AVERTISSEMENT_CONTACT_PARTI);
  });

  it("présents d'abord, facturation en tête", async () => {
    await resoudre("Client", CLIENT_ID);
    expect(base.clientContact.findMany.mock.calls[0]?.[0]).toMatchObject({
      orderBy: [{ statut: "asc" }, { estContactFacturation: "desc" }, { createdAt: "asc" }],
    });
  });

  it("client et rendez-vous introuvables", async () => {
    base.client.findUnique.mockResolvedValue(null);
    base.calendlyEvent.findUnique.mockResolvedValue(null);
    expect(await resoudre("Client", CLIENT_ID)).toMatchObject({ motif: "inconnu" });
    expect(await resoudre("CalendlyEvent", RDV_ID)).toMatchObject({ motif: "inconnu" });
  });

  it("nom entre crochets : ni affiché ni salué", async () => {
    base.apporteurReseau.findUnique.mockResolvedValue({
      ...apporteur(),
      prenom: "[encrypted — key missing]",
      nom: "[supprime]",
    });
    const [x] = choixDe(await resoudre("ApporteurReseau"));
    expect(x).toMatchObject({ nomAffiche: "", salutation: "Bonjour," });
  });
});

describe("candidature reliée, bornes et pannes", () => {
  const [a, b, c] = ["a@exemple.test", "b@exemple.test", "c@exemple.test"];
  const illisible = { email: "enc:v1:00:11:22", emailHash: null };
  const rendezVous = (extra: Record<string, unknown>) => ({
    inviteeEmail: a,
    inviteeName: null,
    rencontre: null,
    linkedSubmission: null,
    linkedJobApplication: null,
    ...extra,
  });
  const formateur = (extra: Record<string, unknown>) => ({
    prenom: "Camille",
    nom: "Dupont",
    email: a,
    emailHash: null,
    emailRemplace: null,
    candidatureOrigine: null,
    candidatures: [],
    ...extra,
  });
  const lire = async (type: EntiteDestinataire, id = ID) =>
    [...(choixDe(await resoudre(type, id))[0]?.empreintesDeLaPersonne ?? [])].sort();
  const attendu = (...adresses: string[]) => adresses.map(h).sort();

  it("rendez-vous relié à une candidature : son adresse compte", async () => {
    base.calendlyEvent.findUnique.mockResolvedValue(
      rendezVous({ linkedJobApplication: { email: encryptPii(b), emailHash: h(b) } }),
    );
    expect(await lire("CalendlyEvent", RDV_ID)).toEqual(attendu(a, b));
    expect(base.calendlyEvent.findUnique.mock.calls[0]?.[0]).toMatchObject({
      select: { linkedJobApplication: { select: { emailHash: true } } },
    });
  });

  it("formateur : candidature d'origine et candidatures rattachées comptent", async () => {
    base.trainer.findUnique.mockResolvedValue(
      formateur({
        candidatureOrigine: { email: encryptPii(b), emailHash: null },
        candidatures: [{ email: encryptPii(c), emailHash: h(c) }],
      }),
    );
    expect(await lire("Trainer")).toEqual(attendu(a, b, c));
    expect(base.trainer.findUnique.mock.calls[0]?.[0]).toMatchObject({
      select: {
        candidatureOrigine: { select: { emailHash: true } },
        candidatures: { select: { emailHash: true } },
      },
    });
  });

  it.each<[string, () => Promise<ResultatDestinataires>]>([
    [
      "candidature d'un rendez-vous",
      () => {
        base.calendlyEvent.findUnique.mockResolvedValue(
          rendezVous({ linkedJobApplication: illisible }),
        );
        return resoudre("CalendlyEvent", RDV_ID);
      },
    ],
    [
      "adresse remplacée d'un formateur",
      () => {
        base.trainer.findUnique.mockResolvedValue(formateur({ emailRemplace: illisible.email }));
        return resoudre("Trainer");
      },
    ],
    [
      "candidature d'un apporteur",
      () => {
        base.apporteurReseau.findUnique.mockResolvedValue({ ...apporteur(), submissionId: ID });
        base.submission.findUnique.mockResolvedValue({
          contactEmail: illisible.email,
          contactEmailHash: null,
        });
        return resoudre("ApporteurReseau");
      },
    ],
  ])("illisible et sans empreinte (%s) : refus", async (_cas, jouer) => {
    expect(await jouer()).toMatchObject({ ok: false, motif: "a_verifier" });
  });

  it("candidature d'un apporteur : lue par son identifiant, recalculée sans empreinte", async () => {
    base.apporteurReseau.findUnique.mockResolvedValue({
      ...apporteur(),
      submissionId: CLIENT_ID,
    });
    base.submission.findUnique.mockResolvedValue({
      contactEmail: encryptPii(b),
      contactEmailHash: null,
    });
    expect(await lire("ApporteurReseau")).toEqual(attendu("apporteur@exemple.test", b));
    expect(base.submission.findUnique.mock.calls[0]?.[0]).toMatchObject({
      where: { id: CLIENT_ID },
    });
  });

  it("panne de lecture de la candidature : on lève", async () => {
    base.apporteurReseau.findUnique.mockResolvedValue({ ...apporteur(), submissionId: ID });
    base.submission.findUnique.mockRejectedValue(new Error("base"));
    await expect(resoudre("ApporteurReseau")).rejects.toThrow("base");
  });

  it("panne de lecture des contacts : on lève", async () => {
    base.clientContact.findUnique.mockResolvedValue(contact());
    base.clientContact.findMany.mockRejectedValue(new Error("base"));
    await expect(resoudre("ClientContact")).rejects.toThrow("base");
  });

  it("200 fiches liées : refus, aussi depuis une fiche contact", async () => {
    base.clientContact.findUnique.mockResolvedValue(contact());
    base.clientContact.findMany.mockResolvedValue(
      Array.from({ length: 200 }, () => ({ adresses: [{ emailHash: h(a) }] })),
    );
    expect(await resoudre("ClientContact")).toMatchObject({ ok: false, motif: "a_verifier" });
  });

  it("fiches rendues dans le désordre : la chaîne est suivie jusqu'au bout", async () => {
    base.calendlyEvent.findUnique.mockResolvedValue(rendezVous({}));
    base.clientContact.findMany.mockResolvedValue(
      [
        [b, c],
        [a, b],
      ].map((f) => ({ adresses: f.map((e) => ({ emailHash: h(e) })) })),
    );
    expect(await lire("CalendlyEvent", RDV_ID)).toEqual(attendu(a, b, c));
  });
});

describe("fiche à une seule adresse : contact « mention » (lot 8)", () => {
  beforeEach(() => {
    base.trainee.findUnique.mockResolvedValue({
      prenom: "Camille",
      nom: "Dupont",
      email: "camille@exemple.test",
      deletedAt: null,
    });
  });

  it.each([
    ["un contact « mention » porte l'adresse", { id: ID }, ORIGINE_MENTION],
    ["aucun", null, null],
  ])("%s", async (_nom, trouve, attendu) => {
    base.clientContact.findFirst.mockResolvedValue(trouve);
    const r = await resoudreDestinataires({ entiteType: "Trainee", entiteId: ID });
    expect(r.ok && r.choix[0]?.origineInformation).toBe(attendu);
  });
});
