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
import {
  CLES_ETAT,
  passerEmailsNonRanges,
  type ClientReleve,
} from "../../../src/features/emails-non-ranges/releve";
import { decryptPii, encryptPii } from "../../../src/lib/pii-crypto";
import { ecarterEmailsNonRangesPour } from "../../../src/lib/rgpd-erase";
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
  const lister = (l: Msg[]) => async (depuis: Date) => {
    const f = l
      .filter((m) => m.receivedAt >= depuis)
      .sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime());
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
  return { client, lus };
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
  await db.emailOpposition.deleteMany({ where: { emailHash: hash(adresse("ecartee")) } });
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
    expect(await lignes()).toHaveLength(1);
    expect(lus).toHaveLength(2);
    const cr = await chargerCompteRendu();
    expect(exclusionsTrenteJours(cr, "reception", T0)).toEqual({ newsletter: 1 });
    expect(cr.reception?.passeLe).toBe(plus(T0, 30).toISOString());
  });

  it("même Message-ID et même expéditeur sous un autre identifiant : pas de doublon", async () => {
    const entetes = { "message-id": [`<${P}@exemple-fictif.fr>`] };
    const { client } = boite([msg("double", { entetes }), msg("double", { entetes })]);
    expect((await passer(client)).reception).toMatchObject({ enregistres: 1, dejaConnus: 1 });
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
    expect(await lignes()).toHaveLength(400);
    expect(new Set(lus).size).toBe(lus.length);
    expect(exclusionsTrenteJours(await chargerCompteRendu(), "reception", T0)).toEqual({
      newsletter: 50,
    });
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
});

describe("dossier Spam", () => {
  it("ne garde que candidature, dpo/handicap et « Re : » ; compte le reste sans lire ses en-têtes", async () => {
    const { client, lus } = boite(
      [],
      [
        msg("s1", { subject: "Ma candidature" }),
        msg("s2", { toAddress: "handicap@axion-ia.com" }),
        msg("s3", { subject: "RE: notre échange" }),
        msg("s4", { subject: "Gagnez un lot" }),
      ],
    );
    expect((await passer(client)).spam).toMatchObject({
      enregistres: 3,
      exclus: { "spam-autre": 1 },
    });
    expect((await lignes()).every((l) => l.dossier === "spam")).toBe(true);
    expect(lus).toHaveLength(3);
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

describe("retrait automatique", () => {
  it("fiche créée ensuite : rangé ; « Remettre à traiter » tient au passage suivant", async () => {
    const { client } = boite([msg("future")]);
    await passer(client);
    await demande("future");
    expect((await passer(client, plus(T0, 15))).retires).toEqual({
      "fiche-creee": 1,
      "message-range": 0,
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
