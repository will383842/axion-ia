/**
 * Relevé des e-mails « non rangés » (PR 2) sur un VRAI Postgres, client Zoho SIMULÉ, données fictives.
 * `pnpm test:integration tests/integration/emails-manuels/emails-non-ranges-releve.spec.ts`. Aucun réseau.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
});

import { PrismaClient } from "../../../prisma/generated/client";
import { REMETTRE_A_TRAITER, ROUVRIR } from "../../../src/features/emails-non-ranges/categories";
import { exclusionsTrenteJours } from "../../../src/features/emails-non-ranges/compte-rendu";
import { chargerCompteRendu } from "../../../src/features/emails-non-ranges/compte-rendu-lecture";
import { conditionOnglet } from "../../../src/features/emails-non-ranges/onglets";
import {
  CLES_ETAT,
  passerEmailsNonRanges,
  type ClientReleve,
} from "../../../src/features/emails-non-ranges/releve";
import { ADRESSE_EFFACEE } from "../../../src/features/emails-non-ranges/valeurs";
import { decryptPii, encryptPii } from "../../../src/lib/pii-crypto";
import {
  ecarterEmailsNonRangesPour,
  effacerCibleParAdresses,
  rejouerEffacements,
} from "../../../src/lib/rgpd-erase";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import type { MessageZoho } from "../../../src/server/zoho-mail/client";

const db = new PrismaClient();
const P = `r-${randomUUID().slice(0, 8)}`;
const T0 = new Date("2026-12-28T10:00:00Z");
const plus = (d: Date, min: number): Date => new Date(d.getTime() + min * 60_000);
const adresse = (qui: string): string => `${P}-${qui}@exemple-fictif.fr`;
const hash = (a: string): string => hashEmailForLookup(a) as string;
const ENV = { EMAILS_NON_RANGES_ENABLED: "true" };
const CLES = Object.values(CLES_ETAT);

type Msg = MessageZoho & { entetes?: Record<string, readonly string[]> | "panne" };
let n = 0;
const msg = (qui: string, p: Partial<Msg> = {}): Msg => ({
  messageId: `${P}-${++n}`,
  folderId: "9",
  fromAddress: adresse(qui),
  toAddress: "contact@axion-ia.com",
  subject: "Question",
  summary: "Un message fictif.",
  receivedAt: new Date("2026-12-20T10:00:00Z"),
  ...p,
});

function boite(reception: Msg[], spam: Msg[] = [], plafondListe = 2000) {
  const lus: string[] = [];
  /** Relectures de 30 jours : la seule lecture demandée du plus récent au plus ancien. */
  const relectures: Date[] = [];
  const lister =
    (l: Msg[]) => async (depuis: Date, options?: { readonly plusAnciensDabord?: boolean }) => {
      const sens = options?.plusAnciensDabord ? 1 : -1;
      if (sens === -1) relectures.push(depuis);
      const f = l
        .filter((m) => m.receivedAt >= depuis)
        .sort((a, b) => sens * (a.receivedAt.getTime() - b.receivedAt.getTime()));
      return { messages: f.slice(0, plafondListe), complet: f.length <= plafondListe };
    };
  const client: ClientReleve = {
    listerMessagesRecus: lister(reception),
    listerMessagesIndesirables: lister(spam),
    lireEntetes: async (_d, id) => {
      lus.push(id);
      const e = [...reception, ...spam].find((m) => m.messageId === id)?.entetes;
      if (e === "panne") throw new Error("illisible");
      return e ?? {};
    },
  };
  return { client, lus, relectures };
}
const passer = (client: ClientReleve, maintenant = T0, env: Record<string, string> = ENV) =>
  passerEmailsNonRanges({ client, maintenant, env });
const lignes = () =>
  db.emailNonRange.findMany({
    where: { zohoMessageId: { startsWith: P } },
    orderBy: { recuLe: "asc" },
  });
const curseur = async (): Promise<string | undefined> =>
  (
    (await db.setting.findUnique({ where: { key: CLES_ETAT.reception } }))?.value as {
      depuis?: string;
    } | null
  )?.depuis;

const nettoyer = async (): Promise<void> => {
  await db.emailNonRange.deleteMany({ where: { zohoMessageId: { startsWith: P } } });
  await db.setting.deleteMany({ where: { key: { in: CLES } } });
};
const demandes: string[] = [];
const demande = async (qui: string): Promise<string> => {
  const s = await db.submission.create({
    data: {
      type: "contact",
      contactEmail: encryptPii(adresse(qui)),
      contactEmailHash: hash(adresse(qui)),
      contactName: encryptPii("Personne Fictive"),
      companyName: "Entreprise fictive",
      details: {},
    },
  });
  demandes.push(s.id);
  return s.id;
};

const effacees: string[] = [];
/** Demande d'effacement normale : la marque de `email_oppositions`. */
const marquer = async (qui: string, le: Date): Promise<void> => {
  effacees.push(hash(adresse(qui)));
  await db.emailOpposition.create({
    data: { emailHash: hash(adresse(qui)), effacementDemandeLe: le },
  });
};
/** Effacement ciblé par adresse, le vrai geste ; sa trace est ensuite datée. */
const effacerCible = async (qui: string, le: Date): Promise<void> => {
  effacees.push(hash(adresse(qui)));
  await effacerCibleParAdresses([adresse(qui)]);
  const r = await db.empreinteInterdite.updateMany({
    where: { empreinte: hash(adresse(qui)) },
    data: { creeLe: le },
  });
  expect(r.count).toBe(1);
};

beforeAll(async () => {
  if (!/@(localhost|127\.0\.0\.1|postgres)[:/]/.test(process.env["DATABASE_URL"] ?? "")) {
    throw new Error("base non locale : ce test écrit des lignes");
  }
});
beforeEach(async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  await nettoyer();
});
afterAll(async () => {
  await nettoyer();
  await db.submission.deleteMany({ where: { id: { in: demandes } } });
  await db.emailOpposition.deleteMany({
    where: { emailHash: { in: [hash(adresse("ecartee")), hash(adresse("pendant")), ...effacees] } },
  });
  await db.empreinteInterdite.deleteMany({ where: { empreinte: { in: effacees } } });
  await db.$disconnect();
});

describe("enregistrement", () => {
  it("inconnu : une ligne chiffrée ; second passage : aucune de plus, aucun en-tête relu", async () => {
    const { client, lus } = boite([msg("alice", { sender: "Alice Fictive", aPieceJointe: true })]);
    expect((await passer(client)).reception).toMatchObject({ enregistres: 1 });
    const [l, ...reste] = await lignes();
    expect(reste).toEqual([]);
    expect(l).toMatchObject({
      dossier: "reception",
      situation: "inconnu",
      categorie: "autre",
      destinataire: "contact@axion-ia.com",
      aPieceJointe: true,
      fromEmailHash: hash(adresse("alice")),
    });
    expect(decryptPii(l!.adresseChiffree)).toBe(adresse("alice"));
    expect(decryptPii(l!.nomChiffre!)).toBe("Alice Fictive");
    expect(decryptPii(l!.objetChiffre!)).toBe("Question");
    expect((await passer(client, plus(T0, 15))).reception).toMatchObject({ enregistres: 0 });
    expect(await lignes()).toHaveLength(1);
    expect(lus).toHaveLength(1);
  });

  it("un message de moins de 45 minutes attend le passage suivant", async () => {
    const { client } = boite([msg("tot", { receivedAt: plus(T0, -30) })]);
    expect((await passer(client)).reception).toMatchObject({ enregistres: 0, enAttente: 1 });
    await passer(client, plus(T0, 30));
    expect(await lignes()).toHaveLength(1);
  });

  it("expéditeur connu, message absent de sa fiche : visible, et pas retiré pour ce seul motif", async () => {
    await demande("connue");
    const { client } = boite([msg("connue")]);
    await passer(client);
    await passer(client, plus(T0, 15));
    expect(await lignes()).toMatchObject([{ situation: "connu", rangeLe: null }]);
  });

  it("message déjà dans chacune des quatre tables : aucune ligne", async () => {
    const ms = [1, 2, 3, 4].map((i) => msg(`range-${i}`));
    const base = (m: Msg) => ({ zohoMessageId: m.messageId, fromEmailHash: hash(m.fromAddress) });
    const submissionId = await demande("fiche");
    await db.submissionInboundReply.create({
      data: { ...base(ms[0]!), submissionId, receivedAt: T0, subject: "x" },
    });
    // Les trois autres tables exigent des fiches complètes : contraintes suspendues le temps de l'écriture.
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
      await tx.jobApplicationInboundReply.create({
        data: { ...base(ms[1]!), applicationId: randomUUID(), receivedAt: T0, subject: "x" },
      });
      await tx.apporteurMessageRecu.create({
        data: {
          ...base(ms[2]!),
          apporteurId: randomUUID(),
          source: "email",
          receivedAt: T0,
          subject: "x",
        },
      });
      await tx.reponseEntranteFormateur.create({
        data: { zohoMessageId: ms[3]!.messageId, source: "zoho", recuLe: T0 },
      });
    });
    try {
      const { client, lus } = boite([...ms, msg("temoin")]);
      expect((await passer(client)).reception).toMatchObject({ enregistres: 1, dejaRanges: 4 });
      expect(await lignes()).toHaveLength(1);
      expect(lus).toHaveLength(1);
    } finally {
      const where = { zohoMessageId: { startsWith: P } };
      await db.submissionInboundReply.deleteMany({ where });
      await db.jobApplicationInboundReply.deleteMany({ where });
      await db.apporteurMessageRecu.deleteMany({ where });
      await db.reponseEntranteFormateur.deleteMany({ where });
    }
  });

  it("code de connexion et boîte dpo : ni objet ni extrait en base ; rien de personnel aux journaux", async () => {
    const { client } = boite([
      msg("code", { subject: "Code 482913", summary: "Votre code : 482913" }),
      msg("sante", { toAddress: "dpo@axion-ia.com", subject: "Dossier médical fictif" }),
    ]);
    await passer(client);
    for (const l of await lignes()) {
      expect([l.objetChiffre, l.extraitChiffre]).toEqual([null, null]);
    }
    const journal = JSON.stringify(vi.mocked(console.warn).mock.calls);
    expect(journal).not.toMatch(/482913|médical|exemple-fictif/);
  });

  it("un objet ou une adresse qui imite un texte chiffré est chiffré quand même ; sans objet : NULL", async () => {
    const imite = "enc:v1:00:11:22";
    const { client } = boite([
      msg("imite", { subject: imite, fromAddress: `${imite}-${P}@exemple-fictif.fr` }),
      msg("vide", { subject: "", receivedAt: plus(T0, -60) }),
    ]);
    await passer(client);
    const [l, vide] = await lignes();
    expect(l!.objetChiffre).not.toBe(imite);
    expect(decryptPii(l!.objetChiffre!).trim()).toBe(imite);
    expect(decryptPii(l!.adresseChiffree).trim()).toBe(`${imite}-${P}@exemple-fictif.fr`);
    expect(vide!.objetChiffre).toBeNull();
  });

  it("adresse mise à l'écart : rien n'est gardé, seulement compté", async () => {
    await db.emailOpposition.create({
      data: { emailHash: hash(adresse("ecartee")), effacementDemandeLe: T0 },
    });
    const { client } = boite([msg("ecartee")]);
    expect((await passer(client)).reception?.exclus).toEqual({ "mise-a-l-ecart": 1 });
    expect(await lignes()).toEqual([]);
  });

  it("newsletter comptée une seule fois malgré le recouvrement ; « Re : » avec List-Unsubscribe gardé", async () => {
    const entetes = { "list-unsubscribe": ["<x>"] };
    const receivedAt = plus(T0, -60);
    const { client, lus } = boite([
      msg("lettre", { entetes, receivedAt }),
      msg("re", { entetes, receivedAt, subject: "Re: notre échange" }),
    ]);
    await passer(client);
    await passer(client, plus(T0, 15));
    await passer(client, plus(T0, 30));
    expect((await lignes()).map((l) => l.rangeMotif).sort()).toEqual(["lettre-information", null]);
    expect(lus).toHaveLength(2);
    const cr = await chargerCompteRendu();
    expect(exclusionsTrenteJours(cr, "reception", T0)).toEqual({});
    expect(cr.reception?.passeLe).toBe(plus(T0, 30).toISOString());
  });

  it("mise à l'écart demandée pendant la lecture des en-têtes : rien n'est inscrit", async () => {
    const m = msg("pendant");
    const { client } = boite([m]);
    const lireEntetes: ClientReleve["lireEntetes"] = async (d, id) => {
      await db.emailOpposition.create({
        data: { emailHash: hash(adresse("pendant")), effacementDemandeLe: T0 },
      });
      return client.lireEntetes(d, id);
    };
    expect((await passer({ ...client, lireEntetes })).reception).toMatchObject({
      enregistres: 0,
      exclus: { "mise-a-l-ecart": 1 },
    });
    expect(await lignes()).toEqual([]);
  });

  it.each([
    ["adresse, NUL", { fromAddress: `${P}-nul\u0000@exemple-fictif.fr` }],
    ["adresse, demi-caractère", { fromAddress: `${P}-demi\ud800@exemple-fictif.fr` }],
    ["destinataire, NUL", { toAddress: "con\u0000tact@axion-ia.com" }],
    ["objet, résumé et nom", { subject: "a\u0000\ud800", summary: "\u0000b", sender: "c\u0000" }],
    ["Message-ID", { entetes: { "message-id": [`<\u0000${P}\ud800@x>`] } }],
  ] as Array<[string, Partial<Msg>]>)(
    "caractère invalide (%s) : ni le passage ni le curseur ne s'arrêtent",
    async (_cas, p) => {
      const { client } = boite(
        [msg("invalide", p), msg("suivant")],
        [msg("spam", { subject: "Ma candidature" })],
      );
      const r = await passer(client);
      expect(r.suspendu).toBeUndefined();
      expect(r).toMatchObject({
        reception: { enregistres: 2, illisibles: 0 },
        spam: { enregistres: 1 },
      });
      expect(await curseur()).toBe(plus(T0, -45).toISOString());
    },
  );

  it("un échec d'écriture reste isolé au message, et il est compté", async () => {
    // `folderId` trop long pour la colonne : la base refuse cette ligne, et elle seule.
    const { client } = boite([msg("refuse", { folderId: "9".repeat(65) }), msg("suivant")]);
    expect((await passer(client)).reception).toMatchObject({ enregistres: 1, illisibles: 1 });
    expect((await chargerCompteRendu()).reception).toMatchObject({ illisibles: 1 });
  });

  it("même Message-ID, contenu et date différents : les deux messages sont gardés", async () => {
    const entetes = { "message-id": [`<${P}-reutilise@exemple-fictif.fr>`] };
    const { client } = boite([
      msg("reutilise", { entetes, subject: "Premier" }),
      msg("reutilise", {
        entetes,
        subject: "Second",
        receivedAt: new Date("2026-12-21T10:00:00Z"),
      }),
    ]);
    expect((await passer(client)).reception).toMatchObject({ enregistres: 2 });
    expect(await lignes()).toHaveLength(2);
  });

  it("message déjà rangé puis déplacé (nouvel identifiant Zoho) : pas inscrit", async () => {
    const id = `<${P}-deplace@exemple-fictif.fr>`;
    const m = msg("deplace", { entetes: { "message-id": [id] } });
    const homonyme = msg("deplace", {
      entetes: { "message-id": [id] },
      receivedAt: plus(m.receivedAt, 60),
    });
    await db.submissionInboundReply.create({
      data: {
        submissionId: await demande("deplace"),
        zohoMessageId: `${P}-ancien-id`,
        internetMessageId: id,
        fromEmailHash: hash(m.fromAddress),
        receivedAt: m.receivedAt,
        subject: "x",
      },
    });
    try {
      const { client, lus } = boite([m, homonyme]);
      expect((await passer(client)).reception).toMatchObject({ enregistres: 1, dejaRanges: 1 });
      expect((await lignes()).map((l) => l.zohoMessageId)).toEqual([homonyme.messageId]);
      await passer(client, plus(T0, 15));
      expect(lus).toHaveLength(2);
    } finally {
      await db.submissionInboundReply.deleteMany({ where: { zohoMessageId: { startsWith: P } } });
    }
  });

  it("deux passages simultanés : ni ligne en double, ni exclusion comptée deux fois", async () => {
    const { client } = boite([
      ...Array.from({ length: 5 }, (_, i) =>
        msg(`simultane-${i}`, { fromAddress: `s${i}@axion-ia.com` }),
      ),
      msg("simultane-humain"),
    ]);
    for (let i = 0; i < 5; i++) {
      await nettoyer();
      let arrives = 0;
      const ensemble: ClientReleve = {
        ...client,
        // Chacun a lu son curseur : les deux passages sont bien en cours en même temps.
        listerMessagesRecus: async (...a) => {
          arrives += 1;
          while (arrives < 2) await new Promise((r) => setTimeout(r, 2));
          return client.listerMessagesRecus(...a);
        },
      };
      // Le second finit après que le premier a tout écrit : c'est là qu'il compterait deux fois.
      const lent: ClientReleve = {
        ...ensemble,
        lireEntetes: async (...a) => {
          await new Promise((r) => setTimeout(r, 25));
          return client.lireEntetes(...a);
        },
      };
      const [, second] = await Promise.all([passer(ensemble), passer(lent)]);
      expect(second.reception).toMatchObject({ devance: true });
      expect(await lignes()).toHaveLength(1);
      const cr = await chargerCompteRendu();
      expect(exclusionsTrenteJours(cr, "reception", T0)).toEqual({ "notre-domaine": 5 });
    }
  });

  it("même Message-ID et même expéditeur sous un autre identifiant : pas de doublon", async () => {
    const entetes = { "message-id": [`<${P}@exemple-fictif.fr>`] };
    const { client } = boite([msg("double", { entetes }), msg("double", { entetes })]);
    expect((await passer(client)).reception).toMatchObject({ enregistres: 1, dejaConnus: 1 });
  });
});

describe("boîtes réservées : jamais écartées ni seulement comptées", () => {
  const DPO = { toAddress: "dpo@axion-ia.com", subject: "Texte fictif réservé" };

  it.each([
    ["automate", { fromAddress: `ne-pas-repondre@${P}.exemple-fictif.fr` }],
    ["notre domaine", { fromAddress: "contact@axion-ia.com" }],
    ["expéditeur illisible", { fromAddress: "pas une adresse", sender: "" }],
  ] as Array<[string, Partial<Msg>]>)(
    "%s : inscrit sans texte, en réception et en Spam, destinataire visible ou en copie cachée",
    async (_cas, de) => {
      const cachee = {
        ...DPO,
        toAddress: "",
        entetes: { "delivered-to": ["handicap@axion-ia.com"] },
      };
      const { client } = boite(
        [msg("x", { ...DPO, ...de }), msg("x", { ...cachee, ...de })],
        [msg("x", { ...DPO, ...de }), msg("x", { ...cachee, ...de })],
      );
      expect(await passer(client)).toMatchObject({
        reception: { enregistres: 2, exclus: {} },
        spam: { enregistres: 2, exclus: {} },
      });
      for (const l of await lignes()) {
        expect(l).toMatchObject({
          categorie: "dpo-handicap",
          objetChiffre: null,
          extraitChiffre: null,
          ecarteLe: null,
        });
      }
    },
  );

  it("Spam : une copie cachée d'une personne est inscrite ; le reste est seulement compté", async () => {
    const { client } = boite(
      [],
      [
        msg("cci", {
          toAddress: "",
          entetes: { received: ["from a by b for <dpo@axion-ia.com>; Mon, 21 Dec 2026"] },
        }),
        msg("pub", { subject: "-50 % sur tout" }),
      ],
    );
    expect((await passer(client)).spam).toMatchObject({
      enregistres: 1,
      categories: { "dpo-handicap": 1 },
      exclus: { "spam-autre": 1 },
    });
  });

  it("en-têtes illisibles : un automate est rangé sans texte après 5 échecs et 24 h, le curseur repart", async () => {
    const { client } = boite([
      msg("x", { fromAddress: "noreply@exemple-fictif.fr", entetes: "panne" }),
    ]);
    for (let i = 0; i < 5; i++) {
      expect((await passer(client, plus(T0, 15 * i))).reception).toMatchObject({
        illisibles: 1,
        exclus: {},
      });
    }
    const t = plus(T0, 24 * 60 + 1);
    expect((await passer(client, t)).reception).toMatchObject({ enregistres: 1, exclus: {} });
    expect(await curseur()).toBe(plus(t, -45).toISOString());
    expect(await lignes()).toMatchObject([
      { rangeMotif: "message-automatique", objetChiffre: null, extraitChiffre: null },
    ]);
  });

  it.each([
    ["demande normale", marquer],
    ["effacement ciblé", effacerCible],
  ])(
    "personne effacée (%s) : tout message réservé est inscrit, sans texte ni nom ; d'avant, sans adresse",
    async (cas, effacer) => {
      const qui = `effacee-${cas.length}`;
      const le = new Date("2026-12-20T12:00:00Z");
      await effacer(qui, le);
      const avant = plus(le, -60);
      const apres = plus(le, 60);
      const cci = { toAddress: "", entetes: { "delivered-to": ["dpo@axion-ia.com"] } };
      const garde = msg(qui, { ...DPO, receivedAt: apres, sender: "Personne Fictive" });
      const gardeCci = msg(qui, { ...cci, receivedAt: plus(apres, 1) });
      const anciens = [
        msg(qui, { ...DPO, receivedAt: avant, sender: "Personne Fictive" }),
        msg(qui, { ...cci, receivedAt: plus(avant, 1) }),
        msg(qui, { ...DPO, receivedAt: le }),
      ];
      const { client } = boite([
        ...anciens,
        msg(qui, { receivedAt: avant }),
        msg(qui, { receivedAt: apres }),
        garde,
        gardeCci,
      ]);
      expect((await passer(client)).reception).toMatchObject({
        enregistres: 5,
        exclus: { "mise-a-l-ecart": 2 },
      });
      const l = await lignes();
      expect(l.map((x) => x.zohoMessageId)).toEqual(
        [...anciens, garde, gardeCci].map((m) => m.messageId),
      );
      expect(l.map((x) => decryptPii(x.adresseChiffree))).toEqual([
        ADRESSE_EFFACEE,
        ADRESSE_EFFACEE,
        ADRESSE_EFFACEE,
        ADRESSE_EFFACEE,
        ADRESSE_EFFACEE,
      ]);
      for (const x of l) {
        expect(x).toMatchObject({
          categorie: "dpo-handicap",
          nomChiffre: null,
          objetChiffre: null,
          extraitChiffre: null,
          ecarteLe: null,
        });
      }
    },
  );
});

describe("un effacement n'est jamais annulé par le relevé", () => {
  it("effacement ciblé : un message d'avant, pas encore relevé, ne revient pas", async () => {
    await effacerCible("ciblee", T0);
    const { client } = boite([msg("ciblee")], [msg("ciblee", { subject: "Ma candidature" })]);
    const r = await passer(client);
    expect(r.reception?.exclus).toEqual({ "mise-a-l-ecart": 1 });
    expect(r.spam?.exclus).toEqual({ "mise-a-l-ecart": 1 });
    expect(await lignes()).toEqual([]);
  });

  it("une trace levée, ou d'un autre geste, n'écarte rien", async () => {
    for (const [qui, plusDe] of [
      ["levee", { origine: "cible_adresses", leveeLe: T0 }],
      ["autre-geste", { origine: "demandes_adresse" }],
    ] as const) {
      const empreinte = hash(adresse(qui));
      effacees.push(empreinte);
      await db.empreinteInterdite.create({
        data: { empreinte, nature: "effacement", cibleId: empreinte, ...plusDe },
      });
    }
    const { client } = boite([msg("levee"), msg("autre-geste")]);
    expect((await passer(client)).reception).toMatchObject({ enregistres: 2 });
  });

  it.each([
    [
      "demande normale",
      "INSERT INTO email_oppositions (id, email_hash, effacement_demande_le, updated_at) VALUES (gen_random_uuid(), NEW.from_email_hash, now(), now())",
    ],
    [
      "effacement ciblé",
      "INSERT INTO empreintes_interdites (id, empreinte, nature, origine, cible_id) VALUES (gen_random_uuid(), NEW.from_email_hash, 'effacement', 'cible_adresses', NEW.from_email_hash)",
    ],
  ])(
    "%s arrivé après le dernier contrôle : la ligne n'est pas laissée visible",
    async (cas, sql) => {
      const qui = `course-${cas.length}`;
      effacees.push(hash(adresse(qui)));
      await db.$executeRawUnsafe(
        `CREATE FUNCTION enr_course() RETURNS trigger AS $$ BEGIN ${sql}; RETURN NEW; END $$ LANGUAGE plpgsql`,
      );
      try {
        await db.$executeRawUnsafe(
          "CREATE TRIGGER enr_course BEFORE INSERT ON emails_non_ranges FOR EACH ROW EXECUTE FUNCTION enr_course()",
        );
        expect((await passer(boite([msg(qui)]).client)).reception).toMatchObject({
          enregistres: 0,
          exclus: { "mise-a-l-ecart": 1 },
        });
      } finally {
        await db.$executeRawUnsafe("DROP FUNCTION enr_course() CASCADE");
      }
      expect((await lignes()).filter((l) => l.ecarteLe === null)).toEqual([]);
    },
  );
});

describe("demande réservée ouverte et effacement", () => {
  const DPO = { toAddress: "dpo@axion-ia.com", sender: "Personne Fictive" };
  const visibles = async () =>
    (await lignes()).filter((l) => !l.ecarteLe && !l.traiteLe && !l.rangeLe);

  it.each([
    [
      "demande normale",
      async (qui: string) => void (await ecarterEmailsNonRangesPour(adresse(qui))),
    ],
    ["effacement ciblé", async (qui: string) => effacerCible(qui, T0)],
  ])(
    "%s : la ligne réservée ouverte reste à traiter, sans nom, adresse ni texte ; les autres sont écartées",
    async (cas, effacer) => {
      const qui = `ouverte-${cas.length}`;
      const traitee = msg(qui, { ...DPO, receivedAt: new Date("2026-12-19T10:00:00Z") });
      const ouverte = msg(qui, DPO);
      const ordinaire = msg(qui, { sender: "Personne Fictive", receivedAt: plus(T0, -300) });
      const { client } = boite([traitee, ouverte, ordinaire]);
      await passer(client);
      await db.emailNonRange.update({
        where: { zohoMessageId: traitee.messageId },
        data: { traiteLe: T0 },
      });

      await effacer(qui);

      const restantes = await visibles();
      expect(restantes.map((l) => l.zohoMessageId)).toEqual([ouverte.messageId]);
      expect(restantes[0]).toMatchObject({
        nomChiffre: null,
        objetChiffre: null,
        extraitChiffre: null,
        categorie: "dpo-handicap",
      });
      expect(decryptPii(restantes[0]!.adresseChiffree)).toBe(ADRESSE_EFFACEE);
      const toutes = await lignes();
      expect(toutes).toHaveLength(3);
      for (const id of [traitee.messageId, ordinaire.messageId]) {
        expect(toutes.find((l) => l.zohoMessageId === id)!.ecarteLe).toBeInstanceOf(Date);
      }
      // Le relevé suivant ne remet rien.
      await passer(client, plus(T0, 15));
      expect(await visibles()).toEqual(restantes);
    },
  );

  it("rejeu après restauration : la ligne réservée ouverte est de nouveau masquée, jamais écartée", async () => {
    const qui = "rejouee";
    const m = msg(qui, DPO);
    await passer(boite([m]).client);
    const restauree = (await lignes())[0]!;
    await marquer(qui, T0);
    await rejouerEffacements({ appliquer: true });
    const apres = (await lignes())[0]!;
    expect(apres).toMatchObject({ nomChiffre: null, ecarteLe: null });
    expect(decryptPii(apres.adresseChiffree)).toBe(ADRESSE_EFFACEE);
    expect(restauree.nomChiffre).not.toBeNull();
    expect((await rejouerEffacements()).reappliquees).toBe(0);
    await db.emailNonRange.update({ where: { id: apres.id }, data: { traiteLe: T0 } });
    expect((await rejouerEffacements()).reappliquees).toBe(0);
  });

  it.each([
    ["ouverte", {}],
    ["retirée pour fiche créée", { rangeLe: T0, rangeMotif: "fiche-creee" }],
  ])(
    "copie cachée réservée d'un message déjà inscrit (%s) : la ligne passe en réservée, sans texte",
    async (cas, etat) => {
      const entetes = { "message-id": [`<${P}-jumeau-${cas.length}@exemple-fictif.fr>`] };
      const qui = `jumeau-${cas.length}`;
      const receivedAt = plus(T0, -60);
      const premier = msg(qui, { entetes, receivedAt, sender: "Personne Fictive" });
      await passer(boite([premier]).client);
      await db.emailNonRange.update({ where: { zohoMessageId: premier.messageId }, data: etat });
      expect((await lignes())[0]!.objetChiffre).not.toBeNull();

      const copie = msg(qui, {
        receivedAt,
        toAddress: "",
        entetes: { ...entetes, "delivered-to": ["dpo@axion-ia.com"] },
      });
      const { client } = boite([premier, copie]);
      const essai = await passer(client, plus(T0, 15), { EMAILS_NON_RANGES_ENABLED: "essai" });
      expect(essai.reception).toMatchObject({ dejaConnus: 1 });
      expect((await lignes())[0]!.categorie).toBe("autre");

      await passer(client, plus(T0, 30));
      expect(await lignes()).toMatchObject([
        {
          categorie: "dpo-handicap",
          destinataire: "dpo@axion-ia.com",
          objetChiffre: null,
          extraitChiffre: null,
          rangeLe: null,
          rangeMotif: null,
          ecarteLe: null,
        },
      ]);
    },
  );

  it("copie cachée réservée après un effacement : la ligne écartée revient, sans rien de la personne", async () => {
    const entetes = { "message-id": [`<${P}-jumeau-efface@exemple-fictif.fr>`] };
    const qui = "jumeau-efface";
    const receivedAt = plus(T0, -60);
    const premier = msg(qui, { entetes, receivedAt, sender: "Personne Fictive" });
    await passer(boite([premier]).client);
    await effacerCible(qui, T0);
    const copie = msg(qui, {
      receivedAt,
      toAddress: "",
      entetes: { ...entetes, "delivered-to": ["dpo@axion-ia.com"] },
    });
    await passer(boite([premier, copie]).client, plus(T0, 15));
    const [l, ...reste] = await visibles();
    expect(reste).toEqual([]);
    expect(l).toMatchObject({ nomChiffre: null, objetChiffre: null, extraitChiffre: null });
    expect(decryptPii(l!.adresseChiffree)).toBe(ADRESSE_EFFACEE);
  });

  it("base coupée entre les deux écritures du passage en réservée : la demande reste visible", async () => {
    const entetes = { "message-id": [`<${P}-coupure@exemple-fictif.fr>`] };
    const qui = "coupure";
    const receivedAt = plus(T0, -60);
    const premier = msg(qui, { entetes, receivedAt, sender: "Personne Fictive" });
    await passer(boite([premier]).client);
    await effacerCible(qui, T0);
    const copie = msg(qui, {
      receivedAt,
      toAddress: "",
      entetes: { ...entetes, "delivered-to": ["dpo@axion-ia.com"] },
    });
    // La seconde écriture est la seule qui trouve la ligne déjà réservée : elle échoue.
    await db.$executeRawUnsafe(
      "CREATE FUNCTION enr_course() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'base coupée'; END $$ LANGUAGE plpgsql",
    );
    try {
      await db.$executeRawUnsafe(
        "CREATE TRIGGER enr_course BEFORE UPDATE ON emails_non_ranges FOR EACH ROW WHEN (OLD.categorie = 'dpo-handicap') EXECUTE FUNCTION enr_course()",
      );
      await passer(boite([premier, copie]).client, plus(T0, 15));
    } finally {
      await db.$executeRawUnsafe("DROP FUNCTION enr_course() CASCADE");
    }
    await passer(boite([premier, copie]).client, plus(T0, 30));
    const [l, ...reste] = await visibles();
    expect(reste).toEqual([]);
    expect(l).toMatchObject({ categorie: "dpo-handicap", nomChiffre: null, objetChiffre: null });
    expect(decryptPii(l!.adresseChiffree)).toBe(ADRESSE_EFFACEE);
  });

  it("rejeu : une ligne masquée reçue après la demande n'est pas comptée comme laissée visible", async () => {
    const qui = "masquee-apres-demande";
    const avant = (await rejouerEffacements()).emailsNonRangesAVerifier;
    // Demande du 10/12, message du 20/12 : inscrit masqué.
    await marquer(qui, new Date("2026-12-10T10:00:00Z"));
    await passer(boite([msg(qui, DPO)]).client);
    expect(decryptPii((await lignes())[0]!.adresseChiffree)).toBe(ADRESSE_EFFACEE);
    expect((await rejouerEffacements()).emailsNonRangesAVerifier).toBe(avant);
  });

  it("effacement arrivé après le dernier contrôle : la ligne réservée reste, masquée", async () => {
    const qui = "course-reservee";
    effacees.push(hash(adresse(qui)));
    await db.$executeRawUnsafe(
      "CREATE FUNCTION enr_course() RETURNS trigger AS $$ BEGIN INSERT INTO email_oppositions (id, email_hash, effacement_demande_le, updated_at) VALUES (gen_random_uuid(), NEW.from_email_hash, now(), now()); RETURN NEW; END $$ LANGUAGE plpgsql",
    );
    try {
      await db.$executeRawUnsafe(
        "CREATE TRIGGER enr_course BEFORE INSERT ON emails_non_ranges FOR EACH ROW EXECUTE FUNCTION enr_course()",
      );
      await passer(boite([msg(qui, DPO)]).client);
    } finally {
      await db.$executeRawUnsafe("DROP FUNCTION enr_course() CASCADE");
    }
    const [l] = await visibles();
    expect(l).toMatchObject({ nomChiffre: null });
    expect(decryptPii(l!.adresseChiffree)).toBe(ADRESSE_EFFACEE);
  });
});

describe("aucune donnée effacée ne réapparaît", () => {
  const DPO = { toAddress: "dpo@axion-ia.com", sender: "Personne Fictive" };
  /** Toutes les lignes réservées : ni nom, ni adresse, ni texte. */
  const masquees = async () => {
    const l = await lignes();
    for (const x of l) {
      expect(x).toMatchObject({ nomChiffre: null, objetChiffre: null, extraitChiffre: null });
      expect(decryptPii(x.adresseChiffree)).toBe(ADRESSE_EFFACEE);
    }
    return l;
  };
  /** Déclencheur d'essai sur `emails_non_ranges`, retiré quoi qu'il arrive. */
  const avecDeclencheur = async (quand: string, corps: string, geste: () => Promise<unknown>) => {
    await db.$executeRawUnsafe(
      `CREATE FUNCTION enr_course() RETURNS trigger AS $$ BEGIN ${corps} END $$ LANGUAGE plpgsql`,
    );
    try {
      await db.$executeRawUnsafe(
        `CREATE TRIGGER enr_course ${quand} EXECUTE FUNCTION enr_course()`,
      );
      await geste();
    } finally {
      await db.$executeRawUnsafe("DROP FUNCTION enr_course() CASCADE");
    }
  };

  it("seconde demande : un message reçu entre les deux et pas encore relevé est inscrit masqué", async () => {
    const qui = "seconde-demande";
    // La marque garde la date du PREMIER effacement.
    await marquer(qui, new Date("2026-12-10T10:00:00Z"));
    await passer(boite([msg(qui, DPO)]).client);
    expect(await masquees()).toHaveLength(1);
  });

  it("« Traité » cliqué entre les deux écritures d'un effacement : rien ne reste en clair", async () => {
    const qui = "traite-entre-deux";
    await passer(boite([msg(qui, DPO)]).client);
    await avecDeclencheur(
      "AFTER UPDATE ON emails_non_ranges FOR EACH STATEMENT WHEN (pg_trigger_depth() = 0)",
      "UPDATE emails_non_ranges SET traite_le = now() WHERE traite_le IS NULL AND categorie = 'dpo-handicap'; RETURN NULL;",
      () => ecarterEmailsNonRangesPour(adresse(qui)),
    );
    expect(await masquees()).toHaveLength(1);
  });

  it("effacement au même instant qu'une copie réservée : la demande reste visible, masquée", async () => {
    const entetes = { "message-id": [`<${P}-course-copie@exemple-fictif.fr>`] };
    const qui = "course-copie";
    effacees.push(hash(adresse(qui)));
    const receivedAt = plus(T0, -60);
    const premier = msg(qui, { entetes, receivedAt, sender: "Personne Fictive" });
    await passer(boite([premier]).client);
    const copie = msg(qui, {
      receivedAt,
      toAddress: "",
      entetes: { ...entetes, "delivered-to": ["dpo@axion-ia.com"] },
    });
    // L'effacement a vu la ligne encore ordinaire : marque posée, ligne écartée.
    await avecDeclencheur(
      "BEFORE UPDATE ON emails_non_ranges FOR EACH ROW WHEN (OLD.categorie <> 'dpo-handicap' AND NEW.categorie = 'dpo-handicap')",
      "INSERT INTO email_oppositions (id, email_hash, effacement_demande_le, updated_at) VALUES (gen_random_uuid(), NEW.from_email_hash, now(), now()); NEW.ecarte_le := now(); RETURN NEW;",
      () => passer(boite([premier, copie]).client, plus(T0, 15)),
    );
    const l = await masquees();
    expect(l).toMatchObject([{ categorie: "dpo-handicap", ecarteLe: null }]);
  });

  it("ligne masquée traitée, identifiant vidé : le message déplacé n'est pas réinscrit", async () => {
    const entetes = { "message-id": [`<${P}-deplace@exemple-fictif.fr>`] };
    const qui = "deplace";
    const recu = { ...DPO, entetes, receivedAt: plus(T0, -60) };
    await passer(boite([msg(qui, recu)]).client);
    await ecarterEmailsNonRangesPour(adresse(qui));
    await marquer(qui, T0);
    // Ce que fait le clic « Traité » d'une ligne masquée.
    await db.emailNonRange.updateMany({
      where: { zohoMessageId: { startsWith: P } },
      data: { traiteLe: T0, internetMessageId: null },
    });
    await passer(boite([msg(qui, recu)]).client, plus(T0, 15));
    expect(await masquees()).toHaveLength(1);
  });

  it("réservée déjà rangée : écartée par l'effacement", async () => {
    const qui = "reservee-rangee";
    await passer(boite([msg(qui, DPO)]).client);
    await db.emailNonRange.updateMany({
      where: { zohoMessageId: { startsWith: P } },
      data: { rangeLe: T0, rangeMotif: "message-range" },
    });
    await ecarterEmailsNonRangesPour(adresse(qui));
    const l = await masquees();
    expect(l[0]!.ecarteLe).toBeInstanceOf(Date);
  });

  it("réservée déjà traitée, rejeu après restauration : écartée", async () => {
    const qui = "reservee-traitee-rejeu";
    await passer(boite([msg(qui, DPO)]).client);
    await db.emailNonRange.updateMany({
      where: { zohoMessageId: { startsWith: P } },
      data: { traiteLe: T0 },
    });
    await marquer(qui, T0);
    await rejouerEffacements({ appliquer: true });
    expect((await lignes())[0]!.ecarteLe).toBeInstanceOf(Date);
    expect((await rejouerEffacements()).reappliquees).toBe(0);
  });
});

describe("reprise et curseur", () => {
  it("part du 7 décembre (heure de Paris), sans rien prendre d'avant", async () => {
    const { client } = boite([
      msg("avant", { receivedAt: new Date("2026-12-06T22:59:00Z") }),
      msg("apres", { receivedAt: new Date("2026-12-06T23:01:00Z") }),
    ]);
    await passer(client);
    expect((await lignes()).map((l) => l.fromEmailHash)).toEqual([hash(adresse("apres"))]);
  });

  it("450 messages, liste tronquée à 300 : aucun perdu, aucun doublon, du plus ancien au plus récent", async () => {
    const debut = new Date("2026-12-10T00:00:00Z");
    const ms = Array.from({ length: 450 }, (_, i) =>
      msg(`masse-${i}`, {
        receivedAt: plus(debut, i * 5),
        ...(i % 9 === 0 ? { entetes: { "list-id": ["<x>"] } } : {}),
      }),
    );
    const { client, lus } = boite(ms, [], 300);
    const premier = await passer(client);
    expect(premier.reception).toMatchObject({ plafond: true, complet: false });
    expect(lus).toHaveLength(200);
    expect(lus).toEqual(ms.slice(0, 200).map((m) => m.messageId));
    expect(await curseur()).toBe(ms[200]!.receivedAt.toISOString());
    for (let i = 1; i <= 4; i++) await passer(client, plus(T0, 15 * i));
    const toutes = await lignes();
    expect(toutes).toHaveLength(450);
    expect(toutes.filter((l) => l.rangeMotif === "lettre-information")).toHaveLength(50);
    expect(new Set(lus).size).toBe(lus.length);
  });

  it("un curseur qui n'avance plus est dit", async () => {
    const receivedAt = plus(T0, -60);
    const ms = Array.from({ length: 6 }, (_, i) => msg(`dense-${i}`, { receivedAt }));
    const { client } = boite(ms, [], 3);
    await passer(client);
    expect((await passer(client, plus(T0, 15))).reception).toMatchObject({ bloque: true });
    expect((await chargerCompteRendu()).reception).toMatchObject({ bloque: true, complet: false });
  });

  it("message illisible : retient le curseur, puis est enregistré sans objet ni extrait après 5 échecs et 24 h", async () => {
    const illisible = msg("illisible", { entetes: "panne" });
    const suivant = msg("suivant", { receivedAt: plus(illisible.receivedAt, 60) });
    const { client } = boite([illisible, suivant]);
    for (let i = 0; i < 6; i++) await passer(client, plus(T0, 15 * i));
    expect((await lignes()).map((l) => l.zohoMessageId)).toEqual([suivant.messageId]);
    expect(await curseur()).toBe(illisible.receivedAt.toISOString());
    await passer(client, plus(T0, 24 * 60 + 1));
    const l = (await lignes()).find((x) => x.zohoMessageId === illisible.messageId);
    expect(l).toMatchObject({ objetChiffre: null, extraitChiffre: null });
    expect(await curseur()).toBe(plus(T0, 24 * 60 + 1 - 45).toISOString());
  });

  it("Zoho muet sur les en-têtes : le passage s'arrête après 10 échecs de suite", async () => {
    const ms = Array.from({ length: 30 }, (_, i) =>
      msg(`muet-${i}`, { entetes: "panne", receivedAt: plus(T0, -3000 + i) }),
    );
    const { client, lus } = boite(ms);
    await passer(client);
    expect(lus).toHaveLength(10);
    expect(await curseur()).toBe(ms[0]!.receivedAt.toISOString());
  });

  it("les messages déjà en échec n'arrêtent plus le passage", async () => {
    const enPanne = Array.from({ length: 10 }, (_, i) =>
      msg(`bloquant-${i}`, { entetes: "panne", receivedAt: plus(T0, -3000 + i) }),
    );
    const sains = Array.from({ length: 3 }, (_, i) =>
      msg(`sain-${i}`, { receivedAt: plus(T0, -2000 + i) }),
    );
    const { client } = boite([...enPanne, ...sains]);
    await passer(client);
    expect(await lignes()).toEqual([]);
    expect((await passer(client, plus(T0, 15))).reception).toMatchObject({
      enregistres: 3,
      illisibles: 10,
    });
  });

  it("panne durable des en-têtes : signalée comme bloquée tant qu'elle dure", async () => {
    const ms = Array.from({ length: 60 }, (_, i) =>
      msg(`durable-${i}`, { entetes: "panne", receivedAt: plus(T0, -3000 + i) }),
    );
    const { client } = boite(ms);
    await passer(client);
    // Au-delà, les 60 messages sont tous inscrits sans texte : il ne reste rien à lire.
    for (let h = 1; h <= 27; h += 1) {
      expect((await passer(client, plus(T0, 60 * h))).reception?.bloque).toBe(true);
      expect((await chargerCompteRendu()).reception?.bloque).toBe(true);
    }
    const retablie = boite(ms.map(({ entetes: _e, ...m }) => m)).client;
    expect((await passer(retablie, plus(T0, 60 * 28))).reception?.bloque).toBe(false);
  });

  it("boîte injoignable : curseur et compte rendu intacts", async () => {
    const { client } = boite([]);
    await passer(client);
    const avant = await curseur();
    const panne: ClientReleve = {
      ...client,
      listerMessagesRecus: async () => Promise.reject(new Error("alice@exemple-fictif.fr")),
    };
    const r = await passer(panne, plus(T0, 60));
    expect(r.reception).toMatchObject({ injoignable: true });
    expect(await curseur()).toBe(avant);
    expect((await chargerCompteRendu()).reception?.passeLe).toBe(T0.toISOString());
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain("alice@");
  });

  it("essai : compte comme un vrai passage, sans rien écrire", async () => {
    const { client } = boite([msg("essai", { subject: "Devis" }), msg("essai2")]);
    const total = await db.emailNonRange.count();
    const r = await passer(client, T0, { EMAILS_NON_RANGES_ENABLED: "essai" });
    expect(r).toMatchObject({
      mode: "essai",
      reception: { enregistres: 2, categories: { "client-prospect": 1, autre: 1 } },
    });
    expect(await db.emailNonRange.count()).toBe(total);
    expect(await db.setting.count({ where: { key: { in: CLES } } })).toBe(0);
  });

  it("essai : la réception laisse 50 lectures au Spam, même quand elle déborde", async () => {
    const receivedAt = plus(T0, -60);
    const ms = Array.from({ length: 210 }, (_, i) => msg(`plein-${i}`, { receivedAt }));
    const { client } = boite(ms, [msg("spam-vu", { subject: "Ma candidature" })]);
    const r = await passer(client, T0, { EMAILS_NON_RANGES_ENABLED: "essai" });
    expect(r).toMatchObject({
      reception: { lus: 210, enregistres: 150, plafond: true },
      spam: { enregistres: 1, plafond: false },
    });
    expect((await passer(client)).reception).toMatchObject({ enregistres: 200, plafond: true });
  });
});

describe("dossier Spam", () => {
  it("candidature, dpo/handicap et « Re : » gardés ; une publicité est comptée", async () => {
    const { client, lus } = boite(
      [],
      [
        msg("s1", { subject: "Ma candidature" }),
        msg("s2", { toAddress: "handicap@axion-ia.com" }),
        msg("s3", { subject: "RE: notre échange" }),
        msg("s4", { subject: "Vente flash" }),
      ],
    );
    expect((await passer(client)).spam).toMatchObject({
      enregistres: 3,
      exclus: { "spam-autre": 1 },
    });
    expect((await lignes()).every((l) => l.dossier === "spam")).toBe(true);
    // Les en-têtes du reste sont lus aussi : eux seuls disent une copie cachée à une boîte réservée.
    expect(lus).toHaveLength(4);
  });

  it("client, prospect, partenaire ou presse : inscrit dans « Spam à vérifier », jamais à traiter", async () => {
    const { client } = boite(
      [],
      [
        msg("p1", { subject: "Demande de devis" }),
        msg("p2", { subject: "Partenariat local" }),
        msg("p3", {
          subject: "Nos formations",
          entetes: { "list-unsubscribe": ["<mailto:x@exemple-fictif.fr>"] },
        }),
        msg("p4", { subject: "-50 % sur nos formations" }),
        msg("p5", { subject: "Votre passage de mardi" }),
        msg("p6", { fromAddress: "noreply@exemple-fictif.fr" }),
        msg("p7", { entetes: { "auto-submitted": ["auto-replied"] } }),
      ],
    );
    expect((await passer(client)).spam).toMatchObject({
      enregistres: 3,
      exclus: { newsletter: 1, "spam-autre": 1, robot: 2 },
    });
    expect((await lignes()).map((l) => [l.dossier, l.categorie]).sort()).toEqual([
      ["spam", "autre"],
      ["spam", "client-prospect"],
      ["spam", "partenaire-presse"],
    ]);
    const compter = (onglet: "a-traiter" | "spam") =>
      db.emailNonRange.count({
        where: { ...conditionOnglet(onglet), zohoMessageId: { startsWith: P } },
      });
    expect(await compter("a-traiter")).toBe(0);
    expect(await compter("spam")).toBe(3);
  });

  /** Un état laissé par l'ancienne règle : curseur avancé, « Autre » seulement compté. */
  const ancienneRegle = async (): Promise<void> => {
    await db.setting.create({
      data: {
        key: CLES_ETAT.spam,
        value: { depuis: plus(T0, -60).toISOString(), vus: [], echecs: {} },
        description: "essai",
      },
    });
    await db.setting.create({
      data: {
        key: CLES_ETAT.compteRendu,
        value: {
          exclusions: { "2026-12-20": { spam: { "spam-autre": 3 }, reception: { robot: 4 } } },
        },
        description: "essai",
      },
    });
  };
  const exclus = async (dossier: "reception" | "spam") =>
    exclusionsTrenteJours(await chargerCompteRendu(db), dossier, T0);

  it("le Spam compté avant le changement de règle est relu une fois, sans doublon", async () => {
    const deja = msg("deja", { subject: "Demande de devis" });
    const { client } = boite(
      [],
      [deja, msg("ancien", { subject: "Question libre" }), msg("pub", { subject: "Vente flash" })],
    );
    await passer(boite([], [deja]).client);
    await db.setting.deleteMany({ where: { key: { in: CLES } } });
    await ancienneRegle();

    expect((await passer(client)).spam).toMatchObject({ enregistres: 1, dejaConnus: 1 });
    expect(await lignes()).toHaveLength(2);
    // Sans le numéro de règle enregistré, le Spam serait relu à chaque passage.
    expect((await db.setting.findUnique({ where: { key: CLES_ETAT.spam } }))?.value).toMatchObject({
      regle: 3,
    });
    // Recompté, pas ajouté à ce qui l'était déjà ; la réception n'est pas touchée.
    expect(await exclus("spam")).toEqual({ "spam-autre": 1 });
    expect(await exclus("reception")).toEqual({ robot: 4 });

    expect((await passer(client, plus(T0, 15))).spam).toMatchObject({ enregistres: 0 });
    expect(await lignes()).toHaveLength(2);
    expect(await exclus("spam")).toEqual({ "spam-autre": 1 });
  });

  it("essai : la relecture du Spam est annoncée, rien n'est écrit", async () => {
    const { client } = boite([], [msg("ancien", { subject: "Question libre" })]);
    await ancienneRegle();
    const avant = await db.setting.findUnique({ where: { key: CLES_ETAT.spam } });
    const r = await passer(client, T0, { EMAILS_NON_RANGES_ENABLED: "essai" });
    expect(r.spam).toMatchObject({ enregistres: 1 });
    expect(await lignes()).toEqual([]);
    expect(await db.setting.findUnique({ where: { key: CLES_ETAT.spam } })).toEqual(avant);
  });

  it("relecture plus longue qu'un passage : elle se termine aux suivants, chaque message une fois", async () => {
    const receivedAt = new Date("2026-12-20T10:00:00Z");
    const spam = Array.from({ length: 230 }, (_, i) =>
      msg(`lot-${i}`, { subject: "Question libre", receivedAt: plus(receivedAt, i) }),
    );
    const { client } = boite([], spam);
    await ancienneRegle();
    expect((await passer(client)).spam).toMatchObject({ enregistres: 200, plafond: true });
    expect((await passer(client, plus(T0, 15))).spam).toMatchObject({ enregistres: 30 });
    expect(await lignes()).toHaveLength(230);
  });

  it("une panne du Spam ne bloque pas la réception, et inversement", async () => {
    const { client } = boite([msg("ok")], [msg("ok-spam", { subject: "Ma candidature" })]);
    const panne = async () => Promise.reject(new Error("x"));
    const r = await passer({ ...client, listerMessagesIndesirables: panne });
    expect(r).toMatchObject({ reception: { enregistres: 1 }, spam: { injoignable: true } });
    const s = await passer({ ...client, listerMessagesRecus: panne }, plus(T0, 15));
    expect(s).toMatchObject({ reception: { injoignable: true }, spam: { enregistres: 1 } });
  });

  it("un message sorti du Spam rejoint la réception, sans seconde ligne", async () => {
    const m = msg("sorti", { subject: "Ma candidature", receivedAt: plus(T0, -60) });
    await passer(boite([], [m]).client);
    await passer(boite([{ ...m, folderId: "10" }]).client, plus(T0, 15));
    expect(await lignes()).toMatchObject([{ dossier: "reception", zohoFolderId: "10" }]);
  });
});

describe("réception relue une fois (changement de règle)", () => {
  const AUTO = { "auto-submitted": ["auto-generated"] };
  const LETTRE = { "list-unsubscribe": ["<mailto:x@exemple-fictif.fr>"] };
  /** Un état laissé par l'ancienne règle : curseur avancé, automates et lettres seulement comptés. */
  const ancienEtat = async (): Promise<void> => {
    const value = { depuis: plus(T0, -60).toISOString(), vus: [], echecs: {} };
    await db.setting.upsert({
      where: { key: CLES_ETAT.reception },
      create: { key: CLES_ETAT.reception, value, description: "essai" },
      update: { value },
    });
    const cr = {
      exclusions: {
        "2026-12-20": { reception: { robot: 200, newsletter: 85 }, spam: { "spam-autre": 3 } },
      },
    };
    await db.setting.upsert({
      where: { key: CLES_ETAT.compteRendu },
      create: { key: CLES_ETAT.compteRendu, value: cr, description: "essai" },
      update: { value: cr },
    });
  };
  const exclus = async (dossier: "reception" | "spam") =>
    exclusionsTrenteJours(await chargerCompteRendu(db), dossier, T0);
  const etatReception = async () =>
    (await db.setting.findUnique({ where: { key: CLES_ETAT.reception } }))?.value;
  const aTraiter = () =>
    db.emailNonRange.count({
      where: { ...conditionOnglet("a-traiter"), zohoMessageId: { startsWith: P } },
    });

  it("les messages seulement comptés sont inscrits rangés, une seule fois, et les nombres deviennent justes", async () => {
    const { client, lus } = boite([
      msg("robot", { fromAddress: "noreply@exemple-fictif.fr" }),
      msg("auto", { entetes: AUTO }),
      msg("lettre", { entetes: LETTRE }),
      msg("maison", { fromAddress: "equipe@axion-ia.com" }),
    ]);
    await ancienEtat();
    expect((await passer(client)).reception).toMatchObject({
      enregistres: 3,
      exclus: { "notre-domaine": 1 },
    });
    expect((await lignes()).every((l) => l.rangeLe !== null)).toBe(true);
    expect(await aTraiter()).toBe(0);
    expect(await exclus("reception")).toEqual({ "notre-domaine": 1 });
    expect(await exclus("spam")).toEqual({ "spam-autre": 3 });
    expect(await etatReception()).toMatchObject({ regle: 2 });

    // Une seule fois : ni en-tête relu, ni ligne ni nombre de plus.
    const lusApres = lus.length;
    expect((await passer(client, plus(T0, 15))).reception).toMatchObject({ enregistres: 0 });
    await passer(client, plus(T0, 30));
    expect(lus).toHaveLength(lusApres);
    expect(await lignes()).toHaveLength(3);
    expect(await exclus("reception")).toEqual({ "notre-domaine": 1 });
  });

  it("aucune ligne traitée, rangée, reprise à la main ou écartée n'est touchée ni doublée", async () => {
    const ms = [
      msg("traitee"),
      msg("reprise", { entetes: AUTO }),
      msg("rangee", { entetes: LETTRE }),
      msg("relue-ecartee"),
      msg("demande"),
    ];
    const { client } = boite(ms);
    await passer(client);
    const de = async (i: number) =>
      (await db.emailNonRange.findUniqueOrThrow({ where: { zohoMessageId: ms[i]!.messageId } })).id;
    await db.emailNonRange.update({ where: { id: await de(0) }, data: { traiteLe: T0 } });
    await db.emailNonRange.update({ where: { id: await de(1) }, data: REMETTRE_A_TRAITER });
    await marquer("relue-ecartee", T0);
    await ecarterEmailsNonRangesPour(adresse("relue-ecartee"), T0);
    const avant = await lignes();

    await ancienEtat();
    expect((await passer(client, plus(T0, 15))).reception).toMatchObject({
      enregistres: 0,
      dejaConnus: 5,
    });
    expect(await lignes()).toEqual(avant);
  });

  it("personne effacée dont le message n'était que compté : rien n'est inscrit", async () => {
    await marquer("relue-effacee", T0);
    await ancienEtat();
    await passer(boite([msg("relue-effacee", { entetes: AUTO })]).client);
    expect(await lignes()).toEqual([]);
    expect(await exclus("reception")).toEqual({ "mise-a-l-ecart": 1 });
  });

  it("plus long qu'un passage : terminé aux suivants, chaque message une fois, sans blocage", async () => {
    const debut = new Date("2026-12-10T00:00:00Z");
    const ms = Array.from({ length: 450 }, (_, i) =>
      msg(`auto-${i}`, { entetes: AUTO, receivedAt: plus(debut, i) }),
    );
    const { client, lus } = boite(ms);
    await ancienEtat();
    expect((await passer(client)).reception).toMatchObject({ plafond: true, bloque: false });
    expect((await passer(client, plus(T0, 15))).reception).toMatchObject({ bloque: false });
    await passer(client, plus(T0, 30));
    expect(await lignes()).toHaveLength(450);
    expect(lus).toHaveLength(450);
    expect(await aTraiter()).toBe(0);
  });

  it("panne pendant la relecture : reprise au passage suivant, sans doublon", async () => {
    const ms = Array.from({ length: 30 }, (_, i) =>
      msg(`panne-${i}`, { entetes: AUTO, receivedAt: plus(new Date("2026-12-12T00:00:00Z"), i) }),
    );
    const { client } = boite(ms);
    await ancienEtat();
    const avant = await etatReception();
    const liste = async () => Promise.reject(new Error("x"));
    await passer({ ...client, listerMessagesRecus: liste });
    expect(await etatReception()).toEqual(avant);
    let lectures = 0;
    const coupe: ClientReleve = {
      ...client,
      lireEntetes: async (d, id) => {
        if (++lectures > 5) throw new Error("coupure");
        return client.lireEntetes(d, id);
      },
    };
    await passer(coupe, plus(T0, 15));
    expect(await lignes()).toHaveLength(5);
    await passer(client, plus(T0, 30));
    expect(await lignes()).toHaveLength(30);
    expect(await exclus("reception")).toEqual({});
  });

  it("essai : la relecture est annoncée, rien n'est écrit", async () => {
    const { client } = boite([msg("auto", { entetes: AUTO })]);
    await ancienEtat();
    const avant = await etatReception();
    const r = await passer(client, T0, { EMAILS_NON_RANGES_ENABLED: "essai" });
    expect(r.reception).toMatchObject({ enregistres: 1 });
    expect(await lignes()).toEqual([]);
    expect(await etatReception()).toEqual(avant);
  });
});

describe("lignes rangées à tort par l'ancienne règle : remises à traiter une fois", () => {
  const noreply = (qui: string, p: Partial<Msg> = {}): Msg =>
    msg(qui, { fromAddress: `donotreply@${qui}.exemple-fictif.fr`, ...p });
  const CV = { subject: "Bonjour", summary: "Ma candidature.", aPieceJointe: true as const };
  const aTraiter = async (): Promise<string[]> =>
    (
      await db.emailNonRange.findMany({
        where: { ...conditionOnglet("a-traiter"), zohoMessageId: { startsWith: P } },
        select: { zohoMessageId: true },
      })
    ).map((l) => l.zohoMessageId);
  /** Ce que l'ancienne règle a laissé : la ligne inscrite, rangée d'office. */
  const commeAvant = async (m: Msg, data: object = {}): Promise<void> => {
    await db.emailNonRange.updateMany({
      where: { zohoMessageId: m.messageId },
      data: { rangeLe: T0, rangeMotif: "message-automatique", ...data },
    });
  };
  const oublierRepechage = () => db.setting.deleteMany({ where: { key: CLES_ETAT.repechage } });

  it("seules les lignes rangées d'office et jamais touchées reviennent, sans doublon", async () => {
    const vraie = noreply("vraie", CV);
    const traitee = noreply("traitee", CV);
    const reprise = noreply("reprise", CV);
    const ecartee = noreply("ecartee2", CV);
    const lettre = noreply("lettre", {
      ...CV,
      entetes: { "list-unsubscribe": ["<mailto:x@exemple-fictif.fr>"] },
    });
    const commande = noreply("commande", { subject: "Votre commande fictive" });
    const tous = [vraie, traitee, reprise, ecartee, lettre, commande];
    const { client } = boite(tous);
    await passer(client);
    for (const m of tous) await commeAvant(m);
    await commeAvant(traitee, { traiteLe: T0 });
    await commeAvant(reprise, { rangeMotif: "message-range" });
    await commeAvant(ecartee, { ecarteLe: T0 });
    await oublierRepechage();

    expect((await passer(client, plus(T0, 15))).repechees).toBe(1);
    expect(await aTraiter()).toEqual([vraie.messageId]);
    expect(await lignes()).toHaveLength(tous.length);
  });

  it("une seule fois : ce qui est rangé ensuite n'est plus repris", async () => {
    const vraie = noreply("une-fois", CV);
    const { client, lus } = boite([vraie]);
    await passer(client);
    await commeAvant(vraie);
    await oublierRepechage();
    await passer(client, plus(T0, 15));
    await commeAvant(vraie);
    const lusAvant = lus.length;
    expect((await passer(client, plus(T0, 30))).repechees).toBeUndefined();
    expect(await aTraiter()).toEqual([]);
    expect(lus).toHaveLength(lusAvant);
  });

  it("en-têtes illisibles au rattrapage : dans le doute la ligne revient", async () => {
    const vraie = noreply("panne", CV);
    await passer(boite([vraie]).client);
    await commeAvant(vraie);
    await oublierRepechage();
    await passer(boite([{ ...vraie, entetes: "panne" }]).client, plus(T0, 15));
    expect(await aTraiter()).toEqual([vraie.messageId]);
  });

  it("essai : rien n'est écrit", async () => {
    const vraie = noreply("essai2", CV);
    const { client } = boite([vraie]);
    await passer(client);
    await commeAvant(vraie);
    await oublierRepechage();
    await passer(client, plus(T0, 15), { EMAILS_NON_RANGES_ENABLED: "essai" });
    expect(await aTraiter()).toEqual([]);
    expect(await db.setting.findUnique({ where: { key: CLES_ETAT.repechage } })).toBeNull();
  });
});

describe("relecture quotidienne de la réception (30 jours)", () => {
  const JOUR = 24 * 60;
  const sortiTard = (plusDe: Partial<Msg> = {}) =>
    msg("sorti-tard", { subject: "Question", receivedAt: plus(T0, -JOUR), ...plusDe });

  it("remis du Spam à la réception plusieurs jours après : retrouvé, une seule fois", async () => {
    // Une publicité du Spam n'est que comptée : remise en réception, elle doit être retrouvée.
    const m = sortiTard({ subject: "Vente flash" });
    await passer(boite([], [m]).client);
    await passer(boite([], []).client, plus(T0, JOUR));
    const apres = boite([{ ...m, folderId: "10" }]);
    await passer(apres.client, plus(T0, JOUR + 15));
    expect(await lignes()).toEqual([]); // pas encore l'heure
    expect(apres.relectures).toEqual([]);
    await passer(apres.client, plus(T0, 2 * JOUR));
    expect(await lignes()).toMatchObject([{ dossier: "reception", zohoFolderId: "10" }]);
    await passer(apres.client, plus(T0, 3 * JOUR));
    expect(await lignes()).toHaveLength(1);
    expect(apres.relectures).toHaveLength(2);
    expect(apres.lus).toHaveLength(1);
  });

  it.each(["même identifiant", "nouvel identifiant"])(
    "candidature inscrite en Spam, sortie tard (%s) : passe en réception, sans seconde ligne",
    async (cas) => {
      const entetes = { "message-id": [`<${P}-tard@exemple-fictif.fr>`] };
      const m = sortiTard({ subject: "Ma candidature", entetes });
      await passer(boite([], [m]).client);
      const deplace = cas === "même identifiant" ? m : { ...m, messageId: `${m.messageId}-b` };
      await passer(boite([deplace]).client, plus(T0, JOUR));
      expect(await lignes()).toMatchObject([
        { dossier: "reception", zohoMessageId: deplace.messageId },
      ]);
    },
  );

  it("ce qui a déjà été examiné n'est ni relu ni recompté, même si sa fiche a disparu", async () => {
    const receivedAt = plus(T0, -JOUR);
    const range = msg("fiche-supprimee", { receivedAt });
    await db.submissionInboundReply.create({
      data: {
        submissionId: await demande("fiche-supprimee"),
        zohoMessageId: range.messageId,
        fromEmailHash: hash(range.fromAddress),
        receivedAt,
        subject: "x",
      },
    });
    const { client, lus, relectures } = boite([
      range,
      msg("lettre", { receivedAt, entetes: { "list-id": ["<x>"] } }),
      msg("robot", { receivedAt, fromAddress: "noreply@exemple-fictif.fr" }),
      msg("humain", { receivedAt }),
    ]);
    await passer(client);
    await db.submissionInboundReply.deleteMany({ where: { zohoMessageId: range.messageId } });
    for (let j = 1; j <= 3; j++) await passer(client, plus(T0, j * JOUR));
    expect(relectures).toHaveLength(3);
    expect(lus).toHaveLength(3);
    expect((await lignes()).map((l) => l.rangeMotif).sort()).toEqual([
      "lettre-information",
      "message-automatique",
      null,
    ]);
    expect(exclusionsTrenteJours(await chargerCompteRendu(), "reception", T0)).toEqual({});
  });

  it("coût borné : une liste par jour, 200 en-têtes par passage ; la suite au plus tôt une heure après", async () => {
    await passer(boite([]).client);
    const ms = Array.from({ length: 250 }, (_, i) =>
      msg(`retour-${i}`, { receivedAt: plus(T0, -JOUR + i) }),
    );
    const { client, lus, relectures } = boite(ms);
    const r = await passer(client, plus(T0, JOUR));
    expect(r.reception).toMatchObject({ bloque: false, relecture: { terminee: false } });
    expect(lus).toHaveLength(200);
    await passer(client, plus(T0, JOUR + 15));
    expect(relectures).toHaveLength(1);
    await passer(client, plus(T0, JOUR + 60));
    expect(await lignes()).toHaveLength(250);
    expect(new Set(lus).size).toBe(lus.length);
    for (let i = 5; i < 96; i++) await passer(client, plus(T0, JOUR + 15 * i));
    expect(relectures).toHaveLength(2);
  });

  it("la liste de 30 jours illisible ne retient pas le passage ordinaire ; retentée ensuite", async () => {
    const m = sortiTard();
    await passer(boite([]).client);
    const { client } = boite([m, msg("frais", { receivedAt: plus(T0, JOUR - 60) })]);
    const panne: ClientReleve = {
      ...client,
      listerMessagesRecus: async (d, o) =>
        o?.plusAnciensDabord ? client.listerMessagesRecus(d, o) : Promise.reject(new Error("x")),
    };
    const r = await passer(panne, plus(T0, JOUR));
    expect(r.reception).toMatchObject({ enregistres: 1, relecture: { terminee: false } });
    expect(await curseur()).toBe(plus(T0, JOUR - 45).toISOString());
    await passer(client, plus(T0, JOUR + 60));
    expect(await lignes()).toHaveLength(2);
  });

  it("un message retrouvé mais illisible ne retient pas le curseur ; inscrit sans texte après 24 h", async () => {
    await passer(boite([]).client);
    const { client } = boite([sortiTard({ entetes: "panne" })]);
    for (let h = 0; h <= 25; h++) {
      const t = plus(T0, JOUR + 60 * h);
      await passer(client, t);
      expect(await curseur()).toBe(plus(t, -45).toISOString());
    }
    expect(await lignes()).toMatchObject([{ objetChiffre: null, extraitChiffre: null }]);
  });

  it("essai : la relecture n'écrit rien", async () => {
    await passer(boite([]).client);
    const avant = await db.setting.findMany({ where: { key: { in: CLES } } });
    const { client } = boite([sortiTard()]);
    const r = await passer(client, plus(T0, JOUR), { EMAILS_NON_RANGES_ENABLED: "essai" });
    expect(r.reception).toMatchObject({ enregistres: 1 });
    expect(await lignes()).toEqual([]);
    expect(await db.setting.findMany({ where: { key: { in: CLES } } })).toEqual(avant);
  });
});

describe("retrait automatique", () => {
  it("fiche créée ensuite : rangé ; « Remettre à traiter » tient au passage suivant", async () => {
    const { client } = boite([msg("future")]);
    await passer(client);
    await demande("future");
    expect((await passer(client, plus(T0, 15))).retires).toEqual({
      "fiche-creee": 1,
      "message-range": 0,
      "rapport-automatique": 0,
    });
    const [l] = await lignes();
    expect(l).toMatchObject({ rangeMotif: "fiche-creee", rangeLe: plus(T0, 15) });
    await db.emailNonRange.update({ where: { id: l!.id }, data: REMETTRE_A_TRAITER });
    await passer(client, plus(T0, 30));
    expect(await lignes()).toMatchObject([{ rangeLe: null, situation: "connu" }]);
  });

  it.each(["fiche créée", "message rangé"])(
    "rouvert à la main, puis %s : jamais rangé automatiquement",
    async (cas) => {
      const qui = cas === "fiche créée" ? "rouvert-fiche" : "rouvert-message";
      const m = msg(qui);
      const { client } = boite([m]);
      await passer(client);
      const where = { zohoMessageId: m.messageId };
      await db.emailNonRange.update({ where, data: { traiteLe: T0, traitePar: randomUUID() } });
      await db.emailNonRange.update({ where, data: ROUVRIR });
      const submissionId = await demande(qui);
      if (cas === "message rangé") {
        await db.submissionInboundReply.create({
          data: {
            submissionId,
            zohoMessageId: m.messageId,
            fromEmailHash: hash(m.fromAddress),
            receivedAt: T0,
            subject: "x",
          },
        });
      }
      expect((await passer(client, plus(T0, 15))).retires).toEqual({
        "fiche-creee": 0,
        "message-range": 0,
        "rapport-automatique": 0,
      });
      expect(await lignes()).toMatchObject([{ traiteLe: null, traitePar: null, rangeLe: null }]);
    },
  );

  it("dpo-handicap : une fiche créée ne range pas la ligne ; le message rangé lui-même, si", async () => {
    const m = msg("droits", { toAddress: "dpo@axion-ia.com" });
    const { client } = boite([m]);
    await passer(client);
    const submissionId = await demande("droits");
    expect((await passer(client, plus(T0, 15))).retires).toMatchObject({ "fiche-creee": 0 });
    expect(await lignes()).toMatchObject([
      { categorie: "dpo-handicap", situation: "inconnu", rangeLe: null },
    ]);
    await db.submissionInboundReply.create({
      data: {
        submissionId,
        zohoMessageId: m.messageId,
        fromEmailHash: hash(m.fromAddress),
        receivedAt: T0,
        subject: "x",
      },
    });
    expect((await passer(client, plus(T0, 30))).retires).toMatchObject({ "message-range": 1 });
  });

  it("le compte rendu enregistré ne dit rien des messages réservés", async () => {
    const m = msg("reserve", { toAddress: "handicap@axion-ia.com" });
    const spam = msg("reserve-spam", { toAddress: "dpo@axion-ia.com" });
    const { client } = boite([m, msg("banal")], [spam]);
    const r = await passer(client);
    expect(r.reception?.categories).toMatchObject({ "dpo-handicap": 1 });
    const cr = (await db.setting.findUniqueOrThrow({ where: { key: CLES_ETAT.compteRendu } }))
      .value as Record<string, unknown>;
    expect(JSON.stringify(cr)).not.toMatch(/dpo|handicap|categorie|enregistres/);
    expect(cr["exclusions"]).toEqual({});
  });

  it("message rangé ensuite par un autre relevé : retiré ; une ligne traitée ou écartée n'est pas touchée", async () => {
    const [a, b, c] = [msg("tard-a"), msg("tard-b"), msg("tard-c")];
    const { client } = boite([a, b, c]);
    await passer(client);
    await db.emailNonRange.update({
      where: { zohoMessageId: b.messageId },
      data: { traiteLe: T0 },
    });
    await ecarterEmailsNonRangesPour(adresse("tard-c"), T0);
    const total = await db.emailNonRange.count();
    const submissionId = await demande("autre-fiche");
    for (const m of [a, b, c])
      await db.submissionInboundReply.create({
        data: {
          submissionId,
          zohoMessageId: m.messageId,
          fromEmailHash: hash(m.fromAddress),
          receivedAt: T0,
          subject: "x",
        },
      });
    expect((await passer(client, plus(T0, 15))).retires).toMatchObject({ "message-range": 1 });
    expect(await db.emailNonRange.count()).toBe(total);
    const parId = new Map((await lignes()).map((l) => [l.zohoMessageId, l.rangeMotif]));
    expect([a, b, c].map((m) => parId.get(m.messageId))).toEqual(["message-range", null, null]);
    // Remise à traiter : elle tient aussi quand le message est rangé ailleurs.
    await db.emailNonRange.update({
      where: { zohoMessageId: a.messageId },
      data: REMETTRE_A_TRAITER,
    });
    expect((await passer(client, plus(T0, 30))).retires).toMatchObject({ "message-range": 0 });
  });
});

describe("rapports DMARC", () => {
  const OBJET =
    "Report Domain: axion-ia.com Submitter: exemple-fictif.fr Report-ID: <1234.5678@exemple-fictif.fr>";
  const rapport = (qui: string, p: Partial<Msg> = {}): Msg =>
    msg(qui, { toAddress: "dmarc@axion-ia.com", subject: OBJET, ...p });

  it("en-têtes illisibles plus de 24 h : inscrit sans texte, pas seulement compté", async () => {
    const { client } = boite([rapport("panne", { entetes: "panne" })]);
    for (const min of [0, 15, 30, 45]) await passer(client, plus(T0, min));
    await passer(client, plus(T0, 25 * 60));
    expect(await lignes()).toMatchObject([{ objetChiffre: null, extraitChiffre: null }]);
  });

  it("objet et boîte dmarc@ : rangé comme rapport ; dans le Spam, seulement compté", async () => {
    const { client } = boite(
      [rapport("dmarcreport"), rapport("fournisseur", { subject: `[Preview] ${OBJET}` })],
      [rapport("indesirable")],
    );
    const r = await passer(client);
    expect(r.reception).toMatchObject({ enregistres: 2, exclus: {} });
    expect(r.spam).toMatchObject({ enregistres: 0, exclus: { robot: 1 } });
    expect((await lignes()).map((l) => l.rangeMotif)).toEqual([
      "rapport-automatique",
      "rapport-automatique",
    ]);
  });

  it.each([
    ["TLS", { "tls-report-domain": ["axion-ia.com"] }],
    ["fichier compressé", { "content-type": ['application/gzip; name="r.xml.gz"'] }],
    ["multipart/report", { "content-type": ["multipart/report; report-type=feedback-report"] }],
  ])("objet et en-tête de rapport (%s), autre boîte : rangé", async (_cas, entetes) => {
    const { client } = boite([rapport("ailleurs", { toAddress: "contact@axion-ia.com", entetes })]);
    await passer(client);
    expect(await lignes()).toMatchObject([{ rangeMotif: "rapport-automatique" }]);
  });

  it("ni l'objet seul, ni la boîte dmarc@ seule, ni une réponse : un message humain reste inscrit", async () => {
    const { client } = boite([
      rapport("objet-seul", { toAddress: "contact@axion-ia.com" }),
      rapport("boite-seule", { subject: "Question sur vos rapports" }),
      rapport("reponse", { subject: `Re: ${OBJET}` }),
      rapport("transfert", { subject: `Fwd: ${OBJET}` }),
    ]);
    expect((await passer(client)).reception).toMatchObject({ enregistres: 4 });
    expect(await lignes()).toHaveLength(4);
  });

  it.each(["dpo", "handicap", "accessibilite"])(
    "une demande à %s@ reste toujours inscrite, en copie visible ou cachée",
    async (boiteReservee) => {
      const { client } = boite([
        rapport("visible", { ccAddress: `${boiteReservee}@axion-ia.com` }),
        rapport("cachee", { entetes: { "delivered-to": [`${boiteReservee}@axion-ia.com`] } }),
      ]);
      expect((await passer(client)).reception).toMatchObject({ enregistres: 2 });
      await passer(client, plus(T0, 15));
      expect(await lignes()).toMatchObject([
        { categorie: "dpo-handicap", rangeLe: null },
        { categorie: "dpo-handicap", rangeLe: null },
      ]);
    },
  );

  /** Lignes inscrites avant ce tri : créées par le relevé avec un objet neutre, puis réécrites. */
  const dejaInscrites = async (liste: ReadonlyArray<readonly [Msg, string]>): Promise<void> => {
    await passer(boite(liste.map(([m]) => ({ ...m, subject: "Question" }))).client);
    for (const [m, objet] of liste) {
      await db.emailNonRange.update({
        where: { zohoMessageId: m.messageId },
        data: { objetChiffre: encryptPii(objet) },
      });
    }
  };

  it("ligne déjà inscrite : rangée au passage suivant, jamais supprimée ; une reprise tient", async () => {
    await dejaInscrites([[rapport("ancien"), OBJET]]);
    const { client } = boite([]);
    expect((await passer(client, plus(T0, 15))).retires).toMatchObject({
      "rapport-automatique": 1,
    });
    const [l] = await lignes();
    expect(l).toMatchObject({
      rangeMotif: "rapport-automatique",
      rangeLe: plus(T0, 15),
      ecarteLe: null,
    });
    await db.emailNonRange.update({ where: { id: l!.id }, data: REMETTRE_A_TRAITER });
    await passer(client, plus(T0, 30));
    expect(await lignes()).toMatchObject([{ rangeLe: null }]);
  });

  it("lignes déjà inscrites hors règle : laissées à traiter", async () => {
    await dejaInscrites([
      [msg("vers-contact"), OBJET],
      [rapport("humain"), "Question sur vos rapports"],
      [rapport("reponse"), `Re: ${OBJET}`],
    ]);
    expect((await passer(boite([]).client, plus(T0, 15))).retires).toMatchObject({
      "rapport-automatique": 0,
    });
    expect((await lignes()).map((l) => l.rangeLe)).toEqual([null, null, null]);
  });

  it("ligne rangée comme rapport, puis copie cachée réservée : elle revient à traiter", async () => {
    const id = { "message-id": [`<${P}-copie@x>`] };
    const m = rapport("copie", { entetes: id });
    await dejaInscrites([[m, OBJET]]);
    await passer(boite([]).client, plus(T0, 15));
    expect(await lignes()).toMatchObject([{ rangeMotif: "rapport-automatique" }]);
    await db.setting.deleteMany({ where: { key: { in: CLES } } });
    const copie: Msg = {
      ...m,
      messageId: `${P}-bcc`,
      entetes: { ...id, "delivered-to": ["dpo@axion-ia.com"] },
    };
    await passer(boite([copie]).client, plus(T0, 30));
    expect(await lignes()).toMatchObject([
      { categorie: "dpo-handicap", rangeLe: null, rangeMotif: null, objetChiffre: null },
    ]);
  });
});
