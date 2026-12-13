// Lot L5c : l'alerte Telegram `CONTACT_REPLIED` du relevé des réponses des contacts — texte sans
// donnée personnelle, une alerte par réponse même après plusieurs passages, aucune alerte pour une
// réponse automatique, un message de plus de 24 h, une réponse du dossier « Spam » ou un message
// déjà rangé par le relevé des apporteurs ; rattrapage d'une alerte manquée ; interrupteur éteint.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { hashEmailForLookup } from "@/lib/security/email-hash";
import { formatNotificationPlain, lignesContactReplied } from "@/server/notifications/format";
import type { NotificationEvent } from "@/server/notifications/types";
import type { ClientZohoMailContact, MessageZoho } from "@/server/zoho-mail/client";

const h = vi.hoisted(() => ({ prisma: null as unknown, notify: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return h.prisma;
  },
}));
vi.mock("@/server/notifications", () => ({ notify: h.notify }));

import { ALERTES_MAX_PAR_PASSAGE, passerReponsesContacts } from "../reponses-entrantes-contact";

const CLE_PII = "ab".repeat(32);
const ALLUME = { CONTACTS_REPONSES_RECUES_ENABLED: "true" };
const ADRESSE = "camille.martin@exemple.fr";
const H = (a: string): string => hashEmailForLookup(a)!;
const t = (iso: string) => new Date(iso);
const MAINTENANT = t("2026-12-13T12:00:00Z");

interface Demande {
  id: string;
  type: string;
  contactEmailHash: string | null;
  details: unknown;
  submittedAt: Date;
  ficheClientId: string | null;
  deletedAt: Date | null;
}
interface Etat {
  demandes: Demande[];
  lignes: Array<Record<string, unknown>>;
  clients: Record<string, { statut: string }>;
}

function creerPrisma(e: Etat) {
  const demandeDe = (id: unknown) => e.demandes.find((d) => d.id === id);
  return {
    setting: {
      findUnique: vi.fn(async () => null),
      upsert: vi.fn(async () => ({})),
    },
    submission: {
      findMany: vi.fn(async (a: { where: { contactEmailHash?: { in: string[] } } }) =>
        e.demandes.filter(
          (d) =>
            !d.deletedAt &&
            d.contactEmailHash &&
            a.where.contactEmailHash?.in.includes(d.contactEmailHash),
        ),
      ),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    submissionReply: { findMany: vi.fn(async () => []) },
    emailOpposition: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    emailLog: { findMany: vi.fn(async () => []) },
    client: {
      findUnique: vi.fn(async (a: { where: { id: string } }) => e.clients[a.where.id] ?? null),
    },
    submissionInboundReply: {
      findMany: vi.fn(
        async (a: {
          where: {
            zohoMessageId?: { in: string[] };
            origine?: string;
            auto?: boolean;
            notifieLe?: null;
            receivedAt?: { gte: Date };
          };
        }) => {
          if (a.where.zohoMessageId) {
            return e.lignes
              .filter((l) => a.where.zohoMessageId!.in.includes(l["zohoMessageId"] as string))
              .map((l) => ({ zohoMessageId: l["zohoMessageId"] }));
          }
          // La requête d'alerte : mêmes filtres que la vraie.
          return e.lignes
            .filter(
              (l) =>
                l["origine"] === a.where.origine &&
                l["auto"] === a.where.auto &&
                l["notifieLe"] === null &&
                (l["receivedAt"] as Date).getTime() >= a.where.receivedAt!.gte.getTime() &&
                !String(l["rattachement"]).endsWith("+spam") &&
                !demandeDe(l["submissionId"])?.deletedAt,
            )
            .map((l) => ({
              id: l["id"],
              submissionId: l["submissionId"],
              receivedAt: l["receivedAt"],
              submission: demandeDe(l["submissionId"]),
            }));
        },
      ),
      create: vi.fn(async (a: { data: Record<string, unknown> }) => {
        if (e.lignes.some((l) => l["zohoMessageId"] === a.data["zohoMessageId"])) {
          throw Object.assign(new Error("dup"), { code: "P2002" });
        }
        const ligne = { id: `ir${e.lignes.length + 1}`, ...a.data };
        e.lignes.push(ligne);
        return ligne;
      }),
      updateMany: vi.fn(
        async (a: {
          where: { id: string; notifieLe?: null };
          data: { notifieLe: Date | null };
        }) => {
          const l = e.lignes.find((x) => x["id"] === a.where.id);
          if (!l) return { count: 0 };
          if ("notifieLe" in a.where && l["notifieLe"] !== null) return { count: 0 };
          l["notifieLe"] = a.data.notifieLe;
          return { count: 1 };
        },
      ),
    },
  };
}

function message(p: Partial<MessageZoho> & { messageId: string }): MessageZoho {
  return {
    folderId: "800",
    fromAddress: `Camille Martin <${ADRESSE}>`,
    subject: "Re: Votre demande ZORGLUB",
    summary: "Oui, jeudi me convient. Appelez-moi au 06 12 34 56 78.",
    receivedAt: t("2026-12-13T08:47:00Z"),
    ...p,
  };
}

function client(opts: {
  inbox?: MessageZoho[];
  spam?: MessageZoho[];
  entetes?: Record<string, Record<string, string[]>>;
}) {
  const c: ClientZohoMailContact = {
    listerMessagesRecus: vi.fn(async () => ({ messages: opts.inbox ?? [], complet: true })),
    listerMessagesIndesirables: vi.fn(async () => ({ messages: opts.spam ?? [], complet: true })),
    lireEntetes: vi.fn(async (_f: string, id: string) => opts.entetes?.[id] ?? {}),
    lireContenu: vi.fn(async () => "<p>Oui, jeudi me convient.</p>"),
  };
  return c;
}

const demande = (p: Partial<Demande> = {}): Demande => ({
  id: "s1",
  type: "contact",
  contactEmailHash: H(ADRESSE),
  details: { message: "Bonjour", unifiedType: "audit" },
  submittedAt: t("2026-12-09T08:00:00Z"),
  ficheClientId: null,
  deletedAt: null,
  ...p,
});

let etat: Etat;
beforeEach(() => {
  etat = { demandes: [], lignes: [], clients: {} };
  h.prisma = creerPrisma(etat);
  h.notify.mockReset();
  h.notify.mockResolvedValue({ ok: true, channels: { telegram: "sent" } });
  process.env["PII_ENCRYPTION_KEY"] = CLE_PII;
  process.env["DATABASE_URL"] = "postgresql://u:p@db.local/x";
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const passer = (c: ClientZohoMailContact, env: Record<string, string> = ALLUME) =>
  passerReponsesContacts({ client: c, maintenant: MAINTENANT, env });

describe("🔴 le texte : aucune donnée personnelle", () => {
  const payload = {
    submissionId: "s1",
    typeDemande: "Audit IA",
    recueLe: "2026-12-09T08:00:00.000Z",
    receivedAt: "2026-12-11T07:47:00.000Z",
    etat: "prospect" as const,
  };

  it("le message dit la demande, l'état, la date et l'heure de Paris, et le lien", () => {
    expect(lignesContactReplied(payload)).toEqual([
      "Demande : Audit IA, reçue le 09/12",
      "Prospect",
      "Réponse reçue le 11/12 à 08:47",
      expect.stringMatching(/^Ouvrir : https?:\/\/\S+\/contacts\/messages\/s1#echanges$/),
    ]);
    expect(lignesContactReplied({ ...payload, etat: "client" })[1]).toBe("Client");
  });

  it("le message complet porte le titre et rien de personnel", () => {
    const evenement = { category: "CONTACT_REPLIED", payload } as NotificationEvent;
    const { text } = formatNotificationPlain(evenement, "warn");
    expect(text).toContain("Nouvelle réponse d'une personne");
    expect(text).toContain("Audit IA");
    expect(text).not.toMatch(/@|camille|martin|ZORGLUB|jeudi|06 12/i);
  });

  it("le payload envoyé par le relevé ne contient que des clés sans donnée personnelle", async () => {
    etat.demandes.push(demande());
    await passer(client({ inbox: [message({ messageId: "m1" })] }));
    expect(h.notify).toHaveBeenCalledTimes(1);
    const envoi = h.notify.mock.calls[0]![0] as {
      category: string;
      payload: Record<string, unknown>;
    };
    expect(envoi.category).toBe("CONTACT_REPLIED");
    expect(Object.keys(envoi.payload).sort()).toEqual([
      "etat",
      "receivedAt",
      "recueLe",
      "submissionId",
      "typeDemande",
    ]);
    expect(envoi.payload["typeDemande"]).toBe("Audit IA");
    expect(JSON.stringify(envoi)).not.toMatch(/camille|martin|exemple\.fr|ZORGLUB|jeudi|06 12/i);
  });
});

describe("🔴 une alerte par réponse", () => {
  it("deux passages sur le même message : UNE alerte, `notifie_le` posé", async () => {
    etat.demandes.push(demande());
    const c = client({ inbox: [message({ messageId: "m1" })] });
    const premier = await passer(c);
    const second = await passer(c);
    expect(h.notify).toHaveBeenCalledTimes(1);
    expect(premier.alertes).toBe(1);
    expect(second.alertes).toBeUndefined();
    expect(etat.lignes[0]!["notifieLe"]).toEqual(MAINTENANT);
  });

  it("deux réponses distinctes : deux alertes", async () => {
    etat.demandes.push(demande());
    await passer(
      client({
        inbox: [
          message({ messageId: "m1" }),
          message({ messageId: "m2", receivedAt: t("2026-12-13T09:10:00Z") }),
        ],
      }),
    );
    expect(h.notify).toHaveBeenCalledTimes(2);
  });

  it("une fiche devenue cliente : « client » ; sans fiche : « prospect »", async () => {
    etat.demandes.push(demande({ ficheClientId: "c1" }));
    etat.clients["c1"] = { statut: "client_actif" };
    await passer(client({ inbox: [message({ messageId: "m1" })] }));
    expect((h.notify.mock.calls[0]![0] as { payload: { etat: string } }).payload.etat).toBe(
      "client",
    );
  });

  it("la clé de dédoublonnage est propre à la réponse", async () => {
    etat.demandes.push(demande());
    await passer(client({ inbox: [message({ messageId: "m1" })] }));
    expect((h.notify.mock.calls[0]![0] as { dedupKey: string }).dedupKey).toBe(
      `contact-replied:${etat.lignes[0]!["id"]}`,
    );
  });
});

describe("🔴 les cas où il n'y a PAS d'alerte", () => {
  it("une réponse automatique : gardée, sans alerte", async () => {
    etat.demandes.push(demande());
    const r = await passer(
      client({
        inbox: [message({ messageId: "m1" })],
        entetes: { m1: { "auto-submitted": ["auto-replied"] } },
      }),
    );
    expect(r.enregistrees.automatiques).toBe(1);
    expect(h.notify).not.toHaveBeenCalled();
  });

  it("un message de plus de 24 h : rangé, sans alerte", async () => {
    etat.demandes.push(demande());
    await passer(
      client({ inbox: [message({ messageId: "m1", receivedAt: t("2026-12-12T08:00:00Z") })] }),
    );
    expect(etat.lignes).toHaveLength(1);
    expect(h.notify).not.toHaveBeenCalled();
  });

  it("un message du dossier « Spam » : rangé, sans alerte", async () => {
    etat.demandes.push(demande());
    await passer(client({ spam: [message({ messageId: "sp1" })] }));
    expect(etat.lignes).toHaveLength(1);
    expect(h.notify).not.toHaveBeenCalled();
  });

  it("un message déjà rangé (et alerté) par le relevé des apporteurs : doublon, sans alerte", async () => {
    etat.demandes.push(demande());
    etat.lignes.push({
      id: "ir0",
      zohoMessageId: "m1",
      origine: "apporteur",
      auto: false,
      notifieLe: null,
      receivedAt: t("2026-12-13T08:47:00Z"),
      rattachement: null,
      submissionId: "s1",
    });
    const r = await passer(client({ inbox: [message({ messageId: "m1" })] }));
    expect(r.dejaConnues).toBe(1);
    expect(h.notify).not.toHaveBeenCalled();
  });

  it("une demande supprimée : sans alerte", async () => {
    etat.demandes.push(demande());
    await passer(client({ inbox: [message({ messageId: "m1" })] }));
    h.notify.mockClear();
    etat.lignes[0]!["notifieLe"] = null;
    etat.demandes[0]!.deletedAt = MAINTENANT;
    await passer(client({ inbox: [] }));
    expect(h.notify).not.toHaveBeenCalled();
  });

  it("interrupteur éteint : ni lecture ni alerte", async () => {
    etat.demandes.push(demande());
    await passer(client({ inbox: [message({ messageId: "m1" })] }), {});
    expect(h.notify).not.toHaveBeenCalled();
    expect(
      (h.prisma as ReturnType<typeof creerPrisma>).submissionInboundReply.findMany,
    ).not.toHaveBeenCalled();
  });
});

describe("rattrapage et pannes", () => {
  it("une alerte manquée par un passage précédent (moins de 24 h) est faite au passage suivant", async () => {
    etat.demandes.push(demande());
    etat.lignes.push({
      id: "ir0",
      zohoMessageId: "m0",
      origine: "contact",
      auto: false,
      notifieLe: null,
      receivedAt: t("2026-12-13T03:00:00Z"),
      rattachement: "adresse",
      submissionId: "s1",
    });
    const r = await passer(client({ inbox: [] }));
    expect(r.alertes).toBe(1);
    expect(h.notify).toHaveBeenCalledTimes(1);
    expect(etat.lignes[0]!["notifieLe"]).toEqual(MAINTENANT);
  });

  it("l'envoi échoue : la réservation est levée, le passage suivant réessaie", async () => {
    etat.demandes.push(demande());
    h.notify.mockRejectedValueOnce(new Error("telegram en panne"));
    const c = client({ inbox: [message({ messageId: "m1" })] });
    const premier = await passer(c);
    expect(premier.alertes).toBeUndefined();
    expect(etat.lignes[0]!["notifieLe"]).toBeNull();
    const second = await passer(c);
    expect(second.alertes).toBe(1);
    expect(etat.lignes[0]!["notifieLe"]).toEqual(MAINTENANT);
  });

  it("plafond horaire du hub (rateLimited) : alerte non partie, réservation levée, renvoyée ensuite", async () => {
    etat.demandes.push(demande());
    h.notify.mockResolvedValueOnce({ ok: true, rateLimited: true, channels: {} });
    const c = client({ inbox: [message({ messageId: "m1" })] });
    const premier = await passer(c);
    expect(premier.alertes).toBeUndefined();
    expect(etat.lignes[0]!["notifieLe"]).toBeNull();
    const second = await passer(c);
    expect(second.alertes).toBe(1);
    expect(etat.lignes[0]!["notifieLe"]).toEqual(MAINTENANT);
  });

  it("au plus ALERTES_MAX_PAR_PASSAGE alertes lues par passage (plafond horaire du hub)", async () => {
    etat.demandes.push(demande());
    await passer(client({ inbox: [message({ messageId: "m1" })] }));
    const appels = (h.prisma as ReturnType<typeof creerPrisma>).submissionInboundReply.findMany.mock
      .calls as unknown as Array<[{ take?: number }]>;
    expect(appels.some((x) => x[0].take === ALERTES_MAX_PAR_PASSAGE)).toBe(true);
    expect(ALERTES_MAX_PAR_PASSAGE).toBeLessThanOrEqual(15);
  });
});
