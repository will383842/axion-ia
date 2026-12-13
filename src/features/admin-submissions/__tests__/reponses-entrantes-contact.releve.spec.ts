// Lot L5b : le relevé des réponses des contacts — rattachement, exclusions, idempotence, troncature,
// interrupteur, fenêtre « DEUX conteneurs » (P2021 / P2022), journaux sans donnée personnelle.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { decryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import {
  ErreurZohoMail,
  type ClientZohoMailContact,
  type MessageZoho,
} from "@/server/zoho-mail/client";

const h = vi.hoisted(() => ({ prisma: null as unknown }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return h.prisma;
  },
}));

import {
  CLE_CURSEUR,
  CLE_ECHECS,
  ECHECS_DUREE_MIN_MS,
  ECHECS_MAX_PAR_MESSAGE,
  LECTURES_ENTETES_INCONNUS_MAX,
  passerReponsesContacts,
  reinitialiserJournalConfig,
} from "../reponses-entrantes-contact";

const CLE_PII = "ab".repeat(32);
const ALLUME = { CONTACTS_REPONSES_RECUES_ENABLED: "true" };
const H = (a: string): string => hashEmailForLookup(a)!;
const t = (iso: string) => new Date(iso);
const MAINTENANT = t("2026-12-13T12:00:00Z");

interface Etat {
  demandes: Array<{
    id: string;
    contactEmailHash: string | null;
    details: unknown;
    submittedAt: Date;
    deletedAt?: Date | null;
  }>;
  reponses: Array<{ id: string; submissionId: string }>;
  oppositions: string[];
  invitations: Array<{ entityId: string; createdAt: Date; sentAt: Date | null }>;
  lignes: Array<Record<string, unknown>>;
  curseur: { depuis: string } | null;
  /** Compteurs d'échecs par message (L5b2), autre clé de `settings` que le curseur. */
  echecs: { messages: Record<string, { n: number; a: string }> } | null;
  majDemandes: Array<Record<string, unknown>>;
  erreurCreation: unknown;
  erreurLecture: unknown;
}

function etatVierge(): Etat {
  return {
    demandes: [],
    reponses: [],
    oppositions: [],
    invitations: [],
    lignes: [],
    curseur: null,
    echecs: null,
    majDemandes: [],
    erreurCreation: null,
    erreurLecture: null,
  };
}

function creerPrisma(e: Etat) {
  return {
    setting: {
      findUnique: vi.fn(async (a: { where: { key: string } }) => {
        if (a.where.key === CLE_ECHECS) return e.echecs ? { value: e.echecs } : null;
        return e.curseur ? { value: e.curseur } : null;
      }),
      upsert: vi.fn(
        async (a: { where: { key: string }; update: { value: Record<string, unknown> } }) => {
          if (a.where.key === CLE_ECHECS) e.echecs = a.update.value as Etat["echecs"];
          else e.curseur = a.update.value as { depuis: string };
          return {};
        },
      ),
    },
    submission: {
      findMany: vi.fn(
        async (a: { where: { contactEmailHash?: { in: string[] }; id?: { in: string[] } } }) =>
          e.demandes.filter(
            (d) =>
              !d.deletedAt &&
              ((a.where.contactEmailHash &&
                d.contactEmailHash &&
                a.where.contactEmailHash.in.includes(d.contactEmailHash)) ||
                (a.where.id && a.where.id.in.includes(d.id))),
          ),
      ),
      updateMany: vi.fn(async (a: Record<string, unknown>) => {
        e.majDemandes.push(a);
        return { count: 1 };
      }),
    },
    submissionReply: {
      findMany: vi.fn(async (a: { where: { id: { in: string[] } } }) =>
        e.reponses.filter((r) => a.where.id.in.includes(r.id)),
      ),
    },
    emailOpposition: {
      findMany: vi.fn(async (a: { where: { emailHash: { in: string[] } } }) =>
        e.oppositions
          .filter((x) => a.where.emailHash.in.includes(x))
          .map((emailHash) => ({ emailHash })),
      ),
      findFirst: vi.fn(async (a: { where: { emailHash: string } }) =>
        e.oppositions.includes(a.where.emailHash) ? { id: "o" } : null,
      ),
    },
    emailLog: {
      findMany: vi.fn(async (a: { where: { entityId: { in: string[] } } }) =>
        e.invitations.filter((i) => a.where.entityId.in.includes(i.entityId)),
      ),
    },
    submissionInboundReply: {
      findMany: vi.fn(async (a: { where: { zohoMessageId: { in: string[] } } }) => {
        if (e.erreurLecture) throw e.erreurLecture;
        return e.lignes
          .filter((l) => a.where.zohoMessageId.in.includes(l["zohoMessageId"] as string))
          .map((l) => ({ zohoMessageId: l["zohoMessageId"] }));
      }),
      create: vi.fn(async (a: { data: Record<string, unknown> }) => {
        if (e.erreurCreation) throw e.erreurCreation;
        if (e.lignes.some((l) => l["zohoMessageId"] === a.data["zohoMessageId"])) {
          throw Object.assign(new Error("dup"), { code: "P2002" });
        }
        e.lignes.push(a.data);
        return a.data;
      }),
    },
  };
}

function message(p: Partial<MessageZoho> & { messageId: string }): MessageZoho {
  return {
    folderId: "800",
    fromAddress: "Camille Martin <camille.martin@exemple.fr>",
    subject: "Re: Votre demande",
    summary: "Oui, jeudi me convient.",
    receivedAt: t("2026-12-10T09:00:00Z"),
    ...p,
  };
}

function client(
  opts: {
    inbox?: MessageZoho[];
    spam?: MessageZoho[];
    entetes?: Record<string, Record<string, string[]>>;
    contenu?: (id: string) => string | Error;
    complet?: boolean;
  } = {},
) {
  const listerMessagesRecus = vi.fn(async () => ({
    messages: opts.inbox ?? [],
    complet: opts.complet ?? true,
  }));
  const listerMessagesIndesirables = vi.fn(async () => ({
    messages: opts.spam ?? [],
    complet: true,
  }));
  const lireEntetes = vi.fn(async (_f: string, id: string) => opts.entetes?.[id] ?? {});
  const lireContenu = vi.fn(async (_f: string, id: string) => {
    const r = opts.contenu ? opts.contenu(id) : "<p>Oui, jeudi me convient.</p>";
    if (r instanceof Error) throw r;
    return r;
  });
  const c: ClientZohoMailContact = {
    listerMessagesRecus,
    listerMessagesIndesirables,
    lireEntetes,
    lireContenu,
  };
  return { c, listerMessagesRecus, listerMessagesIndesirables, lireEntetes, lireContenu };
}

const demandeContact = (
  id: string,
  adresse = "camille.martin@exemple.fr",
  quand = "2026-12-01T10:00:00Z",
) => ({
  id,
  contactEmailHash: H(adresse),
  details: { message: "Bonjour", unifiedType: "audit" },
  submittedAt: t(quand),
});

let etat: Etat;
let warn: ReturnType<typeof vi.spyOn>;
let erreur: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  etat = etatVierge();
  h.prisma = creerPrisma(etat);
  process.env["PII_ENCRYPTION_KEY"] = CLE_PII;
  process.env["DATABASE_URL"] = "postgresql://u:p@db.local/x";
  delete process.env["CONTACTS_REPONSES_RECUES_ENABLED"];
  reinitialiserJournalConfig();
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  erreur = vi.spyOn(console, "error").mockImplementation(() => {});
});

const prismaDouble = () => h.prisma as ReturnType<typeof creerPrisma>;

describe("🔴 interrupteur éteint = rien", () => {
  it("absent : aucun appel Zoho, aucune lecture de base, curseur intact", async () => {
    const { c, listerMessagesRecus, listerMessagesIndesirables, lireEntetes, lireContenu } = client(
      {
        inbox: [message({ messageId: "1" })],
      },
    );
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: {} });
    expect(r.suspendu).toBe("eteint");
    expect(listerMessagesRecus).not.toHaveBeenCalled();
    expect(listerMessagesIndesirables).not.toHaveBeenCalled();
    expect(lireEntetes).not.toHaveBeenCalled();
    expect(lireContenu).not.toHaveBeenCalled();
    const p = prismaDouble();
    expect(p.setting.findUnique).not.toHaveBeenCalled();
    expect(p.setting.upsert).not.toHaveBeenCalled();
    expect(p.submission.findMany).not.toHaveBeenCalled();
    expect(etat.lignes).toHaveLength(0);
  });

  it("« false », « TRUE » ou « 1 » ne l'allument pas : seule la valeur exacte « true »", async () => {
    for (const v of ["false", "TRUE", "1", " true", ""]) {
      const { c, listerMessagesRecus } = client();
      const r = await passerReponsesContacts({
        client: c,
        maintenant: MAINTENANT,
        env: { CONTACTS_REPONSES_RECUES_ENABLED: v },
      });
      expect(r.suspendu).toBe("eteint");
      expect(listerMessagesRecus).not.toHaveBeenCalled();
    }
  });

  it("allumé par l'environnement du processus quand `env` n'est pas donné", async () => {
    process.env["CONTACTS_REPONSES_RECUES_ENABLED"] = "true";
    const { c, listerMessagesRecus } = client();
    await passerReponsesContacts({ client: c, maintenant: MAINTENANT });
    expect(listerMessagesRecus).toHaveBeenCalledTimes(1);
  });
});

describe("rattachement par adresse : la demande, puis le texte entier chiffré", () => {
  it("enregistre la réponse sur la dernière demande antérieure, texte entier chiffré, notifie_le NULL", async () => {
    etat.demandes.push(
      demandeContact("s-ancienne", undefined, "2026-11-01T10:00:00Z"),
      demandeContact("s1"),
    );
    const { c } = client({
      inbox: [message({ messageId: "m1" })],
      contenu: () =>
        "<p>Oui, jeudi me convient.</p><p>Le 5 déc. 2026, Axion a écrit :</p><blockquote>Notre message</blockquote>",
    });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.enregistrees).toEqual({ humaines: 1, automatiques: 0 });
    expect(etat.lignes).toHaveLength(1);
    const l = etat.lignes[0]!;
    expect(l["submissionId"]).toBe("s1");
    expect(l["origine"]).toBe("contact");
    expect(l["rattachement"]).toBe("adresse");
    expect(l["reponseAId"]).toBeNull();
    expect(l["notifieLe"]).toBeNull();
    expect(l["fromEmailHash"]).toBe(H("camille.martin@exemple.fr"));
    // Le texte entier est chiffré, et se relit en entier (citation comprise).
    expect(String(l["corpsChiffre"]).startsWith("enc:")).toBe(true);
    expect(String(l["corpsChiffre"])).not.toContain("jeudi");
    const clair = decryptPii(l["corpsChiffre"] as string);
    expect(clair).toContain("Oui, jeudi me convient.");
    expect(clair).toContain("> Notre message");
    expect(clair).not.toMatch(/<[a-z]/);
    // L'extrait ne garde que ce que la personne a écrit.
    expect(decryptPii(l["excerpt"] as string)).toBe("Oui, jeudi me convient.");
  });

  it("une réponse humaine remet la demande « à traiter » ; une demande archivée n'est pas rouverte", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c } = client({ inbox: [message({ messageId: "m1" })] });
    await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    const where = etat.majDemandes.map((a) => a["where"] as Record<string, unknown>);
    expect(where.every((w) => w["archivedAt"] === null && w["deletedAt"] === null)).toBe(true);
    const data = etat.majDemandes.map((a) => a["data"] as Record<string, unknown>);
    expect(data).toContainEqual({ status: "in_progress", needsAttention: true });
  });

  it("un message ANTÉRIEUR à la demande est laissé dans Zoho", async () => {
    etat.demandes.push(demandeContact("s1", undefined, "2026-12-11T10:00:00Z"));
    const { c, lireContenu } = client({ inbox: [message({ messageId: "m1" })] });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(etat.lignes).toHaveLength(0);
    expect(r.ecartes["demande-posterieure"]).toBe(1);
    expect(lireContenu).not.toHaveBeenCalled();
  });

  it("une demande d'apporteur n'est pas une cible", async () => {
    etat.demandes.push({
      ...demandeContact("sa"),
      details: { unifiedType: "recrutement", subType: "candidature-commerciale" },
    });
    const { c } = client({ inbox: [message({ messageId: "m1" })] });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(etat.lignes).toHaveLength(0);
    expect(r.ecartes["aucune-demande"]).toBe(1);
  });

  it("une personne invitée COMME apporteur avant le message : laissé au relevé des apporteurs", async () => {
    etat.demandes.push(demandeContact("s1"), {
      ...demandeContact("sa", undefined, "2026-12-02T10:00:00Z"),
      details: { unifiedType: "recrutement", subType: "candidature-commerciale" },
    });
    etat.invitations.push({
      entityId: "sa",
      createdAt: t("2026-12-03T10:00:00Z"),
      sentAt: t("2026-12-03T10:00:00Z"),
    });
    const { c } = client({ inbox: [message({ messageId: "m1" })] });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(etat.lignes).toHaveLength(0);
    expect(r.ecartes["laisse-aux-apporteurs"]).toBe(1);
  });

  it("adresse inconnue, objet sans « Re : » : ignoré sans lire ses en-têtes", async () => {
    const { c, lireEntetes } = client({
      inbox: [message({ messageId: "m1", fromAddress: "inconnu@exemple.fr", subject: "Bonjour" })],
    });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(lireEntetes).not.toHaveBeenCalled();
    expect(r.ecartes["inconnu"]).toBe(1);
  });
});

describe("rattachement par en-tête : même depuis une autre adresse", () => {
  it("In-Reply-To = <reponse-<id>@axion-ia.com> : rangé sur la demande de cette réponse", async () => {
    etat.demandes.push(demandeContact("s1"));
    etat.reponses.push({ id: "clxreponse0001", submissionId: "s1" });
    const { c } = client({
      inbox: [message({ messageId: "m1", fromAddress: "camille.perso@autre.fr" })],
      entetes: {
        m1: {
          "in-reply-to": ["<reponse-clxreponse0001@axion-ia.com>"],
          "message-id": ["<abc@autre.fr>"],
        },
      },
    });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.enregistrees.humaines).toBe(1);
    const l = etat.lignes[0]!;
    expect(l["submissionId"]).toBe("s1");
    expect(l["rattachement"]).toBe("entete");
    expect(l["reponseAId"]).toBe("clxreponse0001");
    expect(l["inReplyTo"]).toBe("<reponse-clxreponse0001@axion-ia.com>");
    expect(l["internetMessageId"]).toBe("<abc@autre.fr>");
    // L'adresse de l'expéditeur est celle d'AUTRE chose que la demande : « autre expéditeur » se lit par l'empreinte.
    expect(l["fromEmailHash"]).toBe(H("camille.perso@autre.fr"));
    expect(l["fromEmailHash"]).not.toBe(etat.demandes[0]!.contactEmailHash);
  });

  it("le plafond de lectures d'en-têtes pour les « Re : » inconnus tient", async () => {
    const inbox = Array.from({ length: LECTURES_ENTETES_INCONNUS_MAX + 7 }, (_, i) =>
      message({ messageId: `u${i}`, fromAddress: `inconnu${i}@exemple.fr` }),
    );
    const { c, lireEntetes } = client({ inbox });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(lireEntetes).toHaveBeenCalledTimes(LECTURES_ENTETES_INCONNUS_MAX);
    expect(r.ecartes["plafond-entetes"]).toBe(7);
  });
});

describe("🔴 notre domaine, la sonde, l'adresse mise à l'écart", () => {
  it("un expéditeur de notre domaine (dont la sonde) n'est jamais lu ni enregistré", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c, lireEntetes, lireContenu } = client({
      inbox: [
        message({ messageId: "m1", fromAddress: "Williams <contact@axion-ia.com>" }),
        message({ messageId: "m2", fromAddress: "sonde-livraison@axion-ia.com" }),
        message({ messageId: "m3", fromAddress: "x@mail.axion-ia.com" }),
      ],
    });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.ecartes["domaine-axion"]).toBe(3);
    expect(lireEntetes).not.toHaveBeenCalled();
    expect(lireContenu).not.toHaveBeenCalled();
    expect(etat.lignes).toHaveLength(0);
    // …et n'a pas même demandé à la base qui ils sont.
    expect(prismaDouble().submission.findMany).not.toHaveBeenCalled();
  });

  it("une adresse mise à l'écart : rien n'est gardé de ses messages", async () => {
    etat.demandes.push(demandeContact("s1"));
    etat.oppositions.push(H("camille.martin@exemple.fr"));
    const { c, lireContenu } = client({ inbox: [message({ messageId: "m1" })] });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(etat.lignes).toHaveLength(0);
    expect(r.ecartes["ecartee"]).toBe(1);
    expect(lireContenu).not.toHaveBeenCalled();
  });

  it("un message d'une autre adresse qui désigne la demande d'une adresse mise à l'écart : rien non plus", async () => {
    etat.demandes.push(demandeContact("s1"));
    etat.reponses.push({ id: "clxreponse0001", submissionId: "s1" });
    etat.oppositions.push(H("camille.martin@exemple.fr"));
    const { c } = client({
      inbox: [message({ messageId: "m1", fromAddress: "collegue@autre.fr" })],
      entetes: { m1: { "in-reply-to": ["<reponse-clxreponse0001@axion-ia.com>"] } },
    });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(etat.lignes).toHaveLength(0);
    expect(r.ecartes["ecartee"]).toBe(1);
  });
});

describe("dossier « Spam » : seulement les expéditeurs reconnus", () => {
  it("lit le spam d'un expéditeur reconnu, ignore celui d'un inconnu", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c } = client({
      spam: [
        message({ messageId: "sp1" }),
        message({ messageId: "sp2", fromAddress: "pub@inconnu.fr", subject: "Re: promo" }),
      ],
    });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(etat.lignes.map((l) => l["zohoMessageId"])).toEqual(["sp1"]);
    expect(r.ecartes["indesirable-inconnu"]).toBe(1);
  });

  it("un dossier « Spam » illisible ne bloque pas le relevé", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c, listerMessagesIndesirables } = client({ inbox: [message({ messageId: "m1" })] });
    listerMessagesIndesirables.mockRejectedValueOnce(new ErreurZohoMail("x", 500));
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.enregistrees.humaines).toBe(1);
    expect(etat.curseur).not.toBeNull();
  });
});

describe("🔴 idempotence sur le Message-ID Zoho", () => {
  it("deux passages sur les mêmes messages : UNE ligne, une seule remise « à traiter »", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c } = client({ inbox: [message({ messageId: "m1" })] });
    const a = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    const b = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(a.enregistrees.humaines).toBe(1);
    expect(b.enregistrees.humaines).toBe(0);
    expect(b.dejaConnues).toBe(1);
    expect(etat.lignes).toHaveLength(1);
  });

  it("un doublon d'écriture concurrent (P2002) se tait : pas d'erreur, curseur avancé", async () => {
    etat.demandes.push(demandeContact("s1"));
    etat.erreurCreation = Object.assign(new Error("dup"), { code: "P2002" });
    const { c } = client({ inbox: [message({ messageId: "m1" })] });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.erreurs).toBe(0);
    expect(r.dejaConnues).toBe(1);
    expect(etat.curseur).not.toBeNull();
  });

  it("le chevauchement de 2 h : le second passage relit le curseur moins 2 h", async () => {
    const { c, listerMessagesRecus } = client();
    await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(etat.curseur?.depuis).toBe(MAINTENANT.toISOString());
    const suivant = new Date(MAINTENANT.getTime() + 15 * 60_000);
    await passerReponsesContacts({ client: c, maintenant: suivant, env: ALLUME });
    const depuis = (listerMessagesRecus.mock.calls[1] as unknown as [Date])[0];
    expect(depuis.getTime()).toBe(MAINTENANT.getTime() - 2 * 3600_000);
  });

  it("premier passage : rattrapage de 30 jours", async () => {
    const { c, listerMessagesRecus } = client();
    await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    const depuis = (listerMessagesRecus.mock.calls[0] as unknown as [Date])[0];
    expect(depuis.getTime()).toBe(MAINTENANT.getTime() - 30 * 24 * 3600_000);
  });
  it("la clé du curseur est celle des contacts (pas celle des apporteurs ni des candidats)", () => {
    expect(CLE_CURSEUR).toBe("contacts.reponses-entrantes.curseur");
  });
});

describe("🔴 troncature à 20 000 caractères", () => {
  it("un texte de 30 000 caractères est gardé à 20 000 au plus, avant chiffrement", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c } = client({
      inbox: [message({ messageId: "m1" })],
      contenu: () => `<p>${"mot ".repeat(8000)}</p>`,
    });
    await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    const clair = decryptPii(etat.lignes[0]!["corpsChiffre"] as string);
    expect(clair.length).toBeLessThanOrEqual(20_000);
    expect(clair.length).toBeGreaterThan(19_000);
    expect(clair.endsWith("…")).toBe(true);
  });
});

describe("le contenu : routes refusées, pannes, absence de clé", () => {
  it("route « contenu » refusée (403) : l'extrait seul, le passage continue", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c } = client({
      inbox: [message({ messageId: "m1", summary: "Résumé de Zoho" })],
      contenu: () => new ErreurZohoMail("refusé", 403),
    });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.sansCorps).toBe(1);
    expect(r.enregistrees.humaines).toBe(1);
    expect(etat.lignes[0]!["corpsChiffre"]).toBeNull();
    expect(decryptPii(etat.lignes[0]!["excerpt"] as string)).toBe("Résumé de Zoho");
    expect(etat.curseur).not.toBeNull();
  });

  it("panne passagère du contenu (500) : le message n'est pas enregistré, le curseur n'avance pas", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c } = client({
      inbox: [message({ messageId: "m1" })],
      contenu: () => new ErreurZohoMail("panne", 500),
    });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.erreurs).toBe(1);
    expect(etat.lignes).toHaveLength(0);
    expect(etat.curseur).toBeNull();
  });

  it("🔴 sans clé de chiffrement, le texte n'est JAMAIS gardé en clair", async () => {
    delete process.env["PII_ENCRYPTION_KEY"];
    process.env["PII_EMPREINTE_SECRET"] = "secret-d-essai";
    try {
      etat.demandes.push(demandeContact("s1"));
      const { c } = client({ inbox: [message({ messageId: "m1" })] });
      const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
      expect(r.enregistrees.humaines).toBe(1);
      expect(etat.lignes[0]!["corpsChiffre"]).toBeNull();
      expect(r.sansCorps).toBe(1);
    } finally {
      delete process.env["PII_EMPREINTE_SECRET"];
    }
  });

  it("au plus 100 lectures de contenu par passage : le reste est repris, le curseur retenu", async () => {
    etat.demandes.push(demandeContact("s1"));
    const inbox = Array.from({ length: 103 }, (_, i) => message({ messageId: `m${i}` }));
    const { c, lireContenu } = client({ inbox });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(lireContenu).toHaveBeenCalledTimes(100);
    expect(r.reportes).toBe(3);
    expect(etat.curseur).toBeNull();
  });
});

describe("réponse automatique : gardée, grisée, sans effet", () => {
  it("Auto-Submitted : écrite `auto`, la demande n'est pas remise « à traiter »", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c } = client({
      inbox: [message({ messageId: "m1", subject: "Re: Votre demande" })],
      entetes: { m1: { "auto-submitted": ["auto-replied"] } },
    });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.enregistrees).toEqual({ humaines: 0, automatiques: 1 });
    expect(etat.lignes[0]!["auto"]).toBe(true);
    expect(etat.majDemandes).toHaveLength(0);
  });
});

describe("🔴 fenêtre « DEUX conteneurs » : le worker atterrit avant la migration", () => {
  it("colonne absente (P2022) à l'écriture : rien d'écrit, curseur intact, passage « colonnes-absentes »", async () => {
    etat.demandes.push(demandeContact("s1"));
    etat.erreurCreation = Object.assign(new Error("colonne"), { code: "P2022" });
    const { c } = client({ inbox: [message({ messageId: "m1" })] });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.suspendu).toBe("colonnes-absentes");
    expect(etat.lignes).toHaveLength(0);
    expect(etat.curseur).toBeNull();
    expect(etat.majDemandes).toHaveLength(0);
  });

  it("table absente (P2021) à la lecture : passage reporté, curseur intact", async () => {
    etat.demandes.push(demandeContact("s1"));
    etat.erreurLecture = Object.assign(new Error("table"), { code: "P2021" });
    const { c } = client({ inbox: [message({ messageId: "m1" })] });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.suspendu).toBe("table-absente");
    expect(etat.curseur).toBeNull();
  });

  it("Zoho injoignable : rien, curseur intact", async () => {
    const { c, listerMessagesRecus } = client();
    listerMessagesRecus.mockRejectedValueOnce(new ErreurZohoMail("panne", 503));
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.suspendu).toBe("zoho-injoignable");
    expect(etat.curseur).toBeNull();
  });

  it("build (stub.invalid) : rien, sans un appel", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    const { c, listerMessagesRecus } = client();
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.suspendu).toBe("build");
    expect(listerMessagesRecus).not.toHaveBeenCalled();
  });
});

describe("🔴 aucune donnée personnelle dans les journaux", () => {
  it("ni adresse, ni nom, ni objet, ni texte, même quand tout échoue", async () => {
    etat.demandes.push(demandeContact("s1"));
    const secret = "ZORGLUB-CONFIDENTIEL";
    const { c, lireContenu } = client({
      inbox: [
        message({
          messageId: "m1",
          subject: `Re: ${secret}`,
          fromAddress: "Camille Martin <camille.martin@exemple.fr>",
        }),
        message({ messageId: "m2", subject: `Re: ${secret}` }),
      ],
    });
    lireContenu.mockRejectedValueOnce(
      Object.assign(new Error(`boom camille.martin@exemple.fr ${secret}`), {
        name: "ErreurBizarre",
      }),
    );
    etat.erreurCreation = Object.assign(new Error(`insert ${secret} camille.martin@exemple.fr`), {
      code: "P2003",
    });
    await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    const sortie = JSON.stringify([...warn.mock.calls, ...erreur.mock.calls]);
    expect(sortie).not.toMatch(/camille|martin|exemple\.fr|ZORGLUB|jeudi/i);
  });
});

describe("curseur et erreurs (relecture)", () => {
  it("🔴 plafond d'en-têtes : le curseur n'avance que jusqu'au premier message non lu", async () => {
    const inbox = Array.from({ length: LECTURES_ENTETES_INCONNUS_MAX + 2 }, (_, i) =>
      message({
        messageId: `u${i}`,
        fromAddress: `inconnu${i}@exemple.fr`,
        receivedAt: new Date(Date.parse("2026-12-10T00:00:00Z") + i * 60_000),
      }),
    );
    const { c } = client({ inbox });
    await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    const premierNonLu = new Date(
      Date.parse("2026-12-10T00:00:00Z") + LECTURES_ENTETES_INCONNUS_MAX * 60_000,
    );
    expect(etat.curseur?.depuis).toBe(premierNonLu.toISOString());
  });

  it("🔴 en-têtes illisibles pour un expéditeur connu : rien d'écrit, une erreur, curseur retenu", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c, lireEntetes } = client({ inbox: [message({ messageId: "m1" })] });
    lireEntetes.mockRejectedValueOnce(new ErreurZohoMail("panne", 503));
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.erreurs).toBe(1);
    expect(etat.lignes).toHaveLength(0);
    expect(etat.curseur).toBeNull();
  });

  it("🔴 vérification de la mise à l'écart impossible : rien d'écrit, une erreur, curseur retenu", async () => {
    etat.demandes.push(demandeContact("s1"));
    etat.reponses.push({ id: "clxreponse0001", submissionId: "s1" });
    (prismaDouble().emailOpposition.findFirst as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error("panne"),
    );
    const { c } = client({
      inbox: [message({ messageId: "m1", fromAddress: "collegue@autre.fr" })],
      entetes: { m1: { "in-reply-to": ["<reponse-clxreponse0001@axion-ia.com>"] } },
    });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.erreurs).toBe(1);
    expect(etat.lignes).toHaveLength(0);
    expect(etat.curseur).toBeNull();
  });

  it("🔴 lecture des invitations impossible : rien d'écrit, une erreur, curseur retenu", async () => {
    etat.demandes.push(demandeContact("s1"), {
      ...demandeContact("sa", undefined, "2026-12-02T10:00:00Z"),
      details: { unifiedType: "recrutement", subType: "candidature-commerciale" },
    });
    (prismaDouble().emailLog.findMany as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error("panne"),
    );
    const { c } = client({ inbox: [message({ messageId: "m1" })] });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.erreurs).toBe(1);
    expect(etat.lignes).toHaveLength(0);
    expect(etat.curseur).toBeNull();
  });

  it("dossier Spam : la réponse est rangée « +spam » et la demande n'est PAS remise « à traiter »", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c } = client({ spam: [message({ messageId: "sp1" })] });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.enregistrees.humaines).toBe(1);
    expect(etat.lignes[0]!["rattachement"]).toBe("adresse+spam");
    expect(String(etat.lignes[0]!["rattachement"]).length).toBeLessThanOrEqual(12);
    expect(etat.majDemandes).toHaveLength(0);
  });
});

describe("🔴 L5b2 : curseur et fenêtre tronquée", () => {
  it("(a) fenêtre Zoho tronquée : le curseur avance jusqu'au plus récent message LU, pas au-delà", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c, listerMessagesRecus } = client({
      inbox: [message({ messageId: "m1" })],
      complet: false,
    });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.tronque).toBe(true);
    expect(r.enregistrees.humaines).toBe(1); // les messages lus sont rangés
    expect(etat.curseur?.depuis).toBe("2026-12-10T09:00:00.000Z");
    // La boîte est demandée du plus ancien au plus récent.
    expect(listerMessagesRecus).toHaveBeenCalledWith(expect.any(Date), { plusAnciensDabord: true });
  });

  it("(a) fenêtre tronquée sans aucun message lu : le curseur n'avance pas", async () => {
    const { c } = client({ inbox: [], complet: false });
    await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(etat.curseur).toBeNull();
  });

  it("(a) fenêtre tronquée : le curseur ne recule jamais", async () => {
    etat.demandes.push(demandeContact("s1"));
    etat.curseur = { depuis: "2026-12-12T00:00:00.000Z" };
    const { c } = client({ inbox: [message({ messageId: "m1" })], complet: false });
    await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(etat.curseur?.depuis).toBe("2026-12-12T00:00:00.000Z");
  });

  it("🔴 L5b3 : boîte dense sur plusieurs passages — le relevé progresse, aucune perte, aucun doublon", async () => {
    etat.demandes.push(demandeContact("s1"));
    const HEURE = 3_600_000;
    const debutBoite = t("2026-12-10T00:00:00Z").getTime();
    // 5 messages espacés de 5 h ; la boîte n'en rend que 2 à la fois (les plus anciens).
    const boite = [1, 2, 3, 4, 5].map((n) =>
      message({ messageId: `m${n}`, receivedAt: new Date(debutBoite + n * 5 * HEURE) }),
    );
    const { c, listerMessagesRecus } = client();
    listerMessagesRecus.mockImplementation((async (depuis: Date) => {
      const dedans = boite.filter((m) => m.receivedAt >= depuis);
      return { messages: dedans.slice(0, 2), complet: dedans.length <= 2 };
    }) as never);
    const curseurs: Array<string | undefined> = [];
    for (let i = 0; i < 4; i++) {
      await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
      curseurs.push(etat.curseur?.depuis);
    }
    expect(etat.lignes.map((l) => l["zohoMessageId"]).sort()).toEqual([
      "m1",
      "m2",
      "m3",
      "m4",
      "m5",
    ]);
    // Le curseur monte à chaque passage tronqué, puis rejoint « maintenant » quand la boîte est lue.
    expect(curseurs[0]).toBe(boite[1]!.receivedAt.toISOString());
    expect(curseurs[1]).toBe(boite[2]!.receivedAt.toISOString());
    expect(curseurs[2]).toBe(boite[3]!.receivedAt.toISOString());
    expect(curseurs[3]).toBe(MAINTENANT.toISOString());
    // Un cinquième passage ne ré-enregistre rien (idempotence).
    await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(etat.lignes).toHaveLength(5);
  });

  it("(a) fenêtre complète : le curseur avance comme avant", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c } = client({ inbox: [message({ messageId: "m1" })] });
    await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(etat.curseur?.depuis).toBe(MAINTENANT.toISOString());
  });
});

describe("🔴 L5b2 : un message qui échoue toujours ne bloque pas le curseur", () => {
  const panne = () => new ErreurZohoMail("panne", 500);

  it("(b) les premiers échecs retiennent le curseur et sont comptés ; au plafond ET après 24 h, le curseur avance", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c } = client({
      inbox: [message({ messageId: "m1" })],
      contenu: () => panne(),
    });
    for (let i = 1; i < ECHECS_MAX_PAR_MESSAGE; i++) {
      const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
      expect(r.erreurs).toBe(1);
      expect(etat.curseur).toBeNull();
      expect(etat.echecs?.messages["m1"]?.n).toBe(i);
    }
    const plusTard = new Date(MAINTENANT.getTime() + ECHECS_DUREE_MIN_MS + 1000);
    const dernier = await passerReponsesContacts({ client: c, maintenant: plusTard, env: ALLUME });
    expect(dernier.erreurs).toBe(0);
    expect(dernier.abandonnes).toBe(1);
    expect(etat.lignes).toHaveLength(0);
    expect(etat.curseur?.depuis).toBe(plusTard.toISOString());
  });

  it("(b) 5 passages (et plus) en panne de Zoho en moins de 24 h : rien n'est abandonné", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c } = client({
      inbox: [message({ messageId: "m1" })],
      contenu: () => panne(),
    });
    for (let i = 1; i <= ECHECS_MAX_PAR_MESSAGE + 3; i++) {
      const r = await passerReponsesContacts({
        client: c,
        maintenant: new Date(MAINTENANT.getTime() + i * 15 * 60 * 1000),
        env: ALLUME,
      });
      expect(r.erreurs).toBe(1);
      expect(r.abandonnes).toBeUndefined();
      expect(etat.curseur).toBeNull();
    }
    expect(etat.echecs?.messages["m1"]?.n).toBe(ECHECS_MAX_PAR_MESSAGE + 3);
  });

  it("(b) même message en échec depuis plus de 24 h : abandonné et compté", async () => {
    etat.demandes.push(demandeContact("s1"));
    etat.echecs = {
      messages: {
        m1: {
          n: ECHECS_MAX_PAR_MESSAGE + 2,
          a: new Date(MAINTENANT.getTime() - ECHECS_DUREE_MIN_MS - 1000).toISOString(),
        },
      },
    };
    const { c } = client({
      inbox: [message({ messageId: "m1" })],
      contenu: () => panne(),
    });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.abandonnes).toBe(1);
    expect(r.erreurs).toBe(0);
    expect(etat.curseur?.depuis).toBe(MAINTENANT.toISOString());
  });

  it("(b) un message qui finit par réussir : son compteur est effacé", async () => {
    etat.demandes.push(demandeContact("s1"));
    let panneEncore = true;
    const { c } = client({
      inbox: [message({ messageId: "m1" })],
      contenu: () => (panneEncore ? panne() : "<p>Oui.</p>"),
    });
    await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(etat.echecs?.messages["m1"]?.n).toBe(1);
    panneEncore = false;
    await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(etat.lignes).toHaveLength(1);
    expect(etat.echecs?.messages["m1"]).toBeUndefined();
  });

  it("(b) un message qui échoue ne retient pas un autre : seul LUI compte ses échecs", async () => {
    etat.demandes.push(demandeContact("s1"));
    etat.echecs = {
      messages: {
        m1: {
          n: ECHECS_MAX_PAR_MESSAGE - 1,
          a: new Date(MAINTENANT.getTime() - ECHECS_DUREE_MIN_MS - 1000).toISOString(),
        },
      },
    };
    const { c } = client({
      inbox: [message({ messageId: "m1" }), message({ messageId: "m2" })],
      contenu: (id) => (id === "m1" ? panne() : "<p>Oui.</p>"),
    });
    const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(r.abandonnes).toBe(1);
    expect(r.erreurs).toBe(0);
    expect(etat.lignes.map((l) => l["zohoMessageId"])).toEqual(["m2"]);
    expect(etat.curseur?.depuis).toBe(MAINTENANT.toISOString());
  });

  it("(b) les compteurs plus vieux que la fenêtre de rattrapage sont oubliés", async () => {
    etat.demandes.push(demandeContact("s1"));
    etat.echecs = { messages: { vieux: { n: 4, a: "2026-01-01T00:00:00.000Z" } } };
    const { c } = client({ inbox: [message({ messageId: "m1" })] });
    await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(etat.echecs?.messages["vieux"]).toBeUndefined();
  });
});

describe("🔴 L5b2 : la garde de chiffrement vaut aussi pour l'extrait", () => {
  it("(c) sans clé de chiffrement : ni le corps NI l'extrait ne sont gardés en clair", async () => {
    delete process.env["PII_ENCRYPTION_KEY"];
    process.env["PII_EMPREINTE_SECRET"] = "secret-d-essai";
    try {
      etat.demandes.push(demandeContact("s1"));
      const { c } = client({ inbox: [message({ messageId: "m1" })] });
      const r = await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
      expect(r.enregistrees.humaines).toBe(1);
      expect(etat.lignes[0]!["corpsChiffre"]).toBeNull();
      expect(etat.lignes[0]!["excerpt"]).toBeNull();
      expect(JSON.stringify(etat.lignes)).not.toContain("jeudi");
    } finally {
      delete process.env["PII_EMPREINTE_SECRET"];
    }
  });

  it("(c) avec la clé : l'extrait est chiffré", async () => {
    etat.demandes.push(demandeContact("s1"));
    const { c } = client({ inbox: [message({ messageId: "m1" })] });
    await passerReponsesContacts({ client: c, maintenant: MAINTENANT, env: ALLUME });
    expect(String(etat.lignes[0]!["excerpt"]).startsWith("enc:")).toBe(true);
  });
});
