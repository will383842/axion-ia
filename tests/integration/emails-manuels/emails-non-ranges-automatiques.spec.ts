/**
 * Messages automatiques visibles et sonde d'arrêt du relevé, sur un VRAI Postgres, client Zoho SIMULÉ, données
 * fictives. `pnpm test:integration tests/integration/emails-manuels/emails-non-ranges-automatiques.spec.ts`.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
});
const notify = vi.hoisted(() => vi.fn());
vi.mock("@/server/notifications", () => ({ notify }));

import { PrismaClient } from "../../../prisma/generated/client";
import { chargerCompteRendu } from "../../../src/features/emails-non-ranges/compte-rendu-lecture";
import { exclusionsTrenteJours } from "../../../src/features/emails-non-ranges/compte-rendu";
import { conditionOnglet } from "../../../src/features/emails-non-ranges/onglets";
import {
  CLES_ETAT,
  passerEmailsNonRanges,
  type ClientReleve,
} from "../../../src/features/emails-non-ranges/releve";
import { decryptPii } from "../../../src/lib/pii-crypto";
import { ecarterEmailsNonRangesPour } from "../../../src/lib/rgpd-erase";
import {
  CLE_SONDE,
  surveillerReleveNonRanges,
} from "../../../src/server/email/sonde-releve-non-ranges";
import type { MessageZoho } from "../../../src/server/zoho-mail/client";

const db = new PrismaClient();
const P = `a-${randomUUID().slice(0, 8)}`;
const T0 = new Date("2026-12-28T10:00:00Z");
const plus = (min: number): Date => new Date(T0.getTime() + min * 60_000);
const ENV = { EMAILS_NON_RANGES_ENABLED: "true" };
const CLES = [...Object.values(CLES_ETAT), CLE_SONDE];

type Msg = MessageZoho & { entetes?: Record<string, readonly string[]> };
let n = 0;
const msg = (de: string, p: Partial<Msg> = {}): Msg => ({
  messageId: `${P}-${++n}`,
  folderId: "9",
  fromAddress: de,
  toAddress: "contact@axion-ia.com",
  subject: "Question",
  summary: "Un message fictif.",
  receivedAt: new Date(Date.parse("2026-12-20T10:00:00Z") + n * 1000),
  ...p,
});

function boite(reception: Msg[], spam: Msg[] = []): ClientReleve {
  const lister = (l: Msg[]) => async (depuis: Date) => ({
    messages: l.filter((m) => m.receivedAt >= depuis),
    complet: true,
  });
  return {
    listerMessagesRecus: lister(reception),
    listerMessagesIndesirables: lister(spam),
    lireEntetes: async (_d, id) =>
      [...reception, ...spam].find((m) => m.messageId === id)?.entetes ?? {},
  };
}
const passer = (client: ClientReleve, maintenant = T0) =>
  passerEmailsNonRanges({ client, maintenant, env: ENV });
const lignes = () =>
  db.emailNonRange.findMany({
    where: { zohoMessageId: { startsWith: P } },
    orderBy: { recuLe: "asc" },
  });
const compter = (onglet: "a-traiter" | "ranges" | "spam") =>
  db.emailNonRange.count({
    where: { zohoMessageId: { startsWith: P }, ...conditionOnglet(onglet) },
  });
const nettoyer = async (): Promise<void> => {
  await db.emailNonRange.deleteMany({ where: { zohoMessageId: { startsWith: P } } });
  await db.setting.deleteMany({ where: { key: { in: CLES } } });
};

beforeAll(() => {
  if (!/@(localhost|127\.0\.0\.1|postgres)[:/]/.test(process.env["DATABASE_URL"] ?? "")) {
    throw new Error("base non locale : ce test écrit des lignes");
  }
});
beforeEach(async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  notify.mockReset();
  notify.mockResolvedValue({ ok: true, channels: { telegram: "sent" } });
  await nettoyer();
});
afterAll(async () => {
  await nettoyer();
  await db.$disconnect();
});

const robot = `noreply@${P}-boutique.exemple-fictif.fr`;

describe("le relevé range les messages automatiques", () => {
  it("un avis « noreply » se retrouve en console, hors « À traiter »", async () => {
    await passer(
      boite(
        [
          msg(robot, { subject: "Votre facture fictive" }),
          msg(robot, { subject: "Votre code de connexion : 482913" }),
          msg(`lettre@${P}.exemple-fictif.fr`, {
            entetes: { "list-unsubscribe": ["<https://exemple-fictif.fr/d>"] },
          }),
          msg("noreply@urssaf.fr", { subject: "Avis fictif de cotisation" }),
        ],
        [msg(robot), msg("noreply@urssaf.fr", { subject: "Avis fictif dans le spam" })],
      ),
    );
    expect([await compter("ranges"), await compter("a-traiter"), await compter("spam")]).toEqual([
      3, 1, 1,
    ]);
    const l = await lignes();
    expect(l.map((x) => x.rangeMotif)).toEqual([
      "message-automatique",
      "code-connexion",
      "lettre-information",
      null,
      null,
    ]);
    expect(decryptPii(l[0]!.objetChiffre)).toBe("Votre facture fictive");
    expect([l[0]!.extraitChiffre, l[1]!.objetChiffre, l[1]!.extraitChiffre]).toEqual([
      null,
      null,
      null,
    ]);
    expect(exclusionsTrenteJours(await chargerCompteRendu(), "reception", T0)).toEqual({});
    expect(exclusionsTrenteJours(await chargerCompteRendu(), "spam", T0)).toEqual({ robot: 1 });
  });

  it("codes : texte jamais écrit en base, ligne visible, avis d'administration à traiter", async () => {
    await passer(
      boite([
        msg(`p@${P}.exemple-fictif.fr`, { subject: "482913", summary: "" }),
        msg("conseiller@qonto.com", { summary: "Saisissez 482913 pour valider." }),
        msg(robot, { subject: "KZQWPT" }),
        msg("noreply@urssaf.fr", { subject: "Code de validation du dossier manquant" }),
      ]),
    );
    const l = await lignes();
    expect([l.length, await compter("a-traiter"), await compter("ranges")]).toEqual([4, 3, 1]);
    expect(l.slice(0, 3).map((x) => [x.objetChiffre, x.extraitChiffre])).toEqual(
      Array(3).fill([null, null]),
    );
  });

  it("effacement d'une personne : ses lignes rangées sont écartées, et rien n'est réinscrit", async () => {
    const avant = msg(robot);
    await passer(boite([avant]));
    await ecarterEmailsNonRangesPour(robot, plus(1));
    expect((await lignes())[0]!.ecarteLe).not.toBeNull();
    await db.emailOpposition.create({
      data: {
        emailHash: (await lignes())[0]!.fromEmailHash,
        effacementDemandeLe: plus(1),
      },
    });
    await passer(boite([avant, msg(robot, { receivedAt: plus(2) })]), plus(120));
    expect(await lignes()).toHaveLength(1);
    await db.emailOpposition.deleteMany({
      where: { emailHash: (await lignes())[0]!.fromEmailHash },
    });
  });

  it("une copie réservée d'un message déjà rangé le fait revenir, sans texte", async () => {
    const entetes = { "message-id": [`<${P}@exemple-fictif.fr>`] };
    const premier = msg(robot, { entetes, receivedAt: plus(-60) });
    await passer(boite([premier]));
    await passer(
      boite([
        premier,
        msg(robot, { entetes, toAddress: "dpo@axion-ia.com", receivedAt: premier.receivedAt }),
      ]),
      plus(30),
    );
    const l = await lignes();
    expect(l).toHaveLength(1);
    expect([l[0]!.categorie, l[0]!.rangeLe, l[0]!.objetChiffre]).toEqual([
      "dpo-handicap",
      null,
      null,
    ]);
  });

  it("volume : 1 000 messages fictifs, tous retrouvés en quelques passages", async () => {
    // 700 automatiques, 150 lettres, 100 personnes, 40 avis, 10 codes.
    const tous = Array.from({ length: 1000 }, (_, i) =>
      i < 700
        ? msg(robot)
        : i < 850
          ? msg(`lettre@${P}.exemple-fictif.fr`, {
              entetes: { "list-id": ["<l.exemple-fictif.fr>"] },
            })
          : i < 950
            ? msg(`p${i}@${P}.exemple-fictif.fr`)
            : i < 990
              ? msg("noreply@urssaf.fr")
              : msg(robot, { subject: "Votre code : 482913" }),
    );
    const client = boite(tous);
    const debut = Date.now();
    let passages = 0;
    while ((await lignes()).length < 1000 && passages < 10) {
      await passer(client, plus(15 * passages++));
    }
    console.info(`[volume] ${passages} passages, ${Date.now() - debut} ms`);
    expect(passages).toBe(5);
    expect([await compter("ranges"), await compter("a-traiter")]).toEqual([860, 140]);
  }, 120_000);
});

describe("sonde d'arrêt du relevé", () => {
  it("un message après 3 h d'arrêt, un au retour, mémoire en base", async () => {
    await passer(boite([]));
    const sonder = (min: number) => surveillerReleveNonRanges(plus(min), ENV);
    for (const min of [0, 60, 120, 180]) await sonder(min);
    expect(notify).not.toHaveBeenCalled();
    for (const min of [240, 300, 360]) await sonder(min);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0]![0].payload.kind).toBe("releve_emails_arrete");
    await passer(boite([]), plus(400));
    await sonder(420);
    await sonder(480);
    expect(notify).toHaveBeenCalledTimes(2);
    expect(notify.mock.calls[1]![0].payload.kind).toBe("releve_emails_repris");
  });

  it("envoi raté : retenté, puis retenu", async () => {
    notify.mockResolvedValueOnce({ ok: false, channels: { telegram: "failed" } });
    for (const min of [0, 240, 300, 360]) await surveillerReleveNonRanges(plus(min), ENV);
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it("relevé éteint ou à l'essai : rien, et la mémoire est oubliée", async () => {
    await surveillerReleveNonRanges(plus(0), ENV);
    await surveillerReleveNonRanges(plus(240), { EMAILS_NON_RANGES_ENABLED: "essai" });
    await surveillerReleveNonRanges(plus(300), {});
    await surveillerReleveNonRanges(plus(360), ENV);
    expect(notify).not.toHaveBeenCalled();
  });
});

describe("publicité d'administration dans le Spam", () => {
  it("seulement comptée ; un avis qui n'en est pas une est gardé", async () => {
    const pub = msg("noreply@qonto.com", { subject: "Offre exclusive fictive" });
    const avis = msg("noreply@urssaf.fr", { subject: "Avis fictif" });
    await passer(boite([], [pub, avis]));
    expect((await lignes()).map((l) => l.zohoMessageId)).toEqual([avis.messageId]);
    expect(exclusionsTrenteJours(await chargerCompteRendu(), "spam", T0)).toEqual({
      "spam-autre": 1,
    });
  });
});
