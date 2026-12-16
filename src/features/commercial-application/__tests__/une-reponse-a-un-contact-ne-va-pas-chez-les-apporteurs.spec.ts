// Lot L5b (critiques C18, C28, C47, C48) : le relevé des apporteurs LAISSE PASSER un message qui
// répond à une de nos réponses « contact » ; il ne change rien d'autre.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { normaliserEntetes } from "@/lib/commercial-application/reponse-entrante";

const h = vi.hoisted(() => ({
  reponses: [] as Array<{ id: string; submission: { details: unknown; deletedAt: Date | null } }>,
  findMany: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { submissionReply: { findMany: h.findMany } } }));

import { reponseRevientAuxContacts } from "../reponse-laissee-aux-contacts";

const ALLUME = { CONTACTS_REPONSES_RECUES_ENABLED: "true" };
const entetes = (id: string) =>
  normaliserEntetes({ "in-reply-to": `<reponse-${id}@axion-ia.com>` });
const APPORTEUR = { unifiedType: "recrutement", subType: "candidature-commerciale" };

beforeEach(() => {
  h.reponses = [];
  h.findMany.mockReset();
  h.findMany.mockImplementation(async (a: { where: { id: { in: string[] } } }) =>
    h.reponses.filter((r) => a.where.id.in.includes(r.id)),
  );
});

describe("reponseRevientAuxContacts", () => {
  it("🔴 interrupteur éteint : `false`, sans lire la base — le relevé des apporteurs est comme avant", async () => {
    h.reponses.push({ id: "clxreponse0001", submission: { details: {}, deletedAt: null } });
    expect(await reponseRevientAuxContacts(entetes("clxreponse0001"), {})).toBe(false);
    expect(
      await reponseRevientAuxContacts(entetes("clxreponse0001"), {
        CONTACTS_REPONSES_RECUES_ENABLED: "false",
      }),
    ).toBe(false);
    expect(h.findMany).not.toHaveBeenCalled();
  });

  it("allumé : une réponse d'une demande qui n'est PAS celle d'un apporteur revient aux contacts", async () => {
    h.reponses.push({
      id: "clxreponse0001",
      submission: { details: { unifiedType: "audit" }, deletedAt: null },
    });
    expect(await reponseRevientAuxContacts(entetes("clxreponse0001"), ALLUME)).toBe(true);
  });

  it("allumé : une réponse envoyée à un apporteur reste au relevé des apporteurs", async () => {
    h.reponses.push({ id: "clxreponse0002", submission: { details: APPORTEUR, deletedAt: null } });
    expect(await reponseRevientAuxContacts(entetes("clxreponse0002"), ALLUME)).toBe(false);
  });

  it("une demande supprimée, un identifiant inconnu, ou pas d'en-tête : `false`", async () => {
    h.reponses.push({ id: "clxreponse0003", submission: { details: {}, deletedAt: new Date() } });
    expect(await reponseRevientAuxContacts(entetes("clxreponse0003"), ALLUME)).toBe(false);
    expect(await reponseRevientAuxContacts(entetes("clxinconnu0004"), ALLUME)).toBe(false);
    expect(await reponseRevientAuxContacts(null, ALLUME)).toBe(false);
    expect(
      await reponseRevientAuxContacts(normaliserEntetes({ "in-reply-to": "<x@y.fr>" }), ALLUME),
    ).toBe(false);
  });

  it("un doute (la base ne répond pas) : `false`, le relevé des apporteurs garde son comportement d'avant", async () => {
    h.findMany.mockRejectedValueOnce(new Error("panne"));
    expect(await reponseRevientAuxContacts(entetes("clxreponse0001"), ALLUME)).toBe(false);
  });
});

describe("le relevé des apporteurs, interrupteur allumé : comportement", () => {
  const ADRESSE = "camille.martin@exemple.fr";
  const APPORTEUR_FICHE = { unifiedType: "recrutement", subType: "candidature-commerciale" };

  async function jouer(env: string | undefined, detailsReponse: unknown) {
    vi.resetModules();
    if (env === undefined) delete process.env["CONTACTS_REPONSES_RECUES_ENABLED"];
    else process.env["CONTACTS_REPONSES_RECUES_ENABLED"] = env;
    process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
    process.env["DATABASE_URL"] = "postgresql://u:p@db.local/x";
    const { hashEmailForLookup } = await import("@/lib/security/email-hash");
    const empreinte = hashEmailForLookup(ADRESSE)!;
    const create = vi.fn(async (a: { data: unknown }) => a.data);
    vi.doMock("@/lib/prisma", () => ({
      prisma: {
        setting: { findUnique: async () => null, upsert: async () => ({}) },
        submission: {
          findMany: async () => [
            {
              id: "sa",
              contactEmailHash: empreinte,
              contactName: "x",
              details: APPORTEUR_FICHE,
              submittedAt: new Date("2026-12-01T10:00:00Z"),
            },
          ],
          updateMany: async () => ({ count: 0 }),
        },
        emailLog: {
          findMany: async () => [
            { entityId: "sa", createdAt: new Date("2026-12-02T10:00:00Z"), sentAt: null },
          ],
        },
        submissionReply: {
          findMany: async () => [{ submission: { details: detailsReponse, deletedAt: null } }],
        },
        submissionInboundReply: { findMany: async () => [], create },
        apporteurReseau: { findMany: async () => [] },
      },
    }));
    const { passerReponsesEntrantes } = await import("../reponses-entrantes-apporteur");
    const annuler = vi.fn(async () => ({}));
    const client = {
      listerMessagesRecus: async () => ({
        complet: true,
        messages: [
          {
            messageId: "m1",
            folderId: "8",
            fromAddress: ADRESSE,
            subject: "Re: bonjour",
            summary: "ok",
            receivedAt: new Date("2026-12-10T10:00:00Z"),
          },
        ],
      }),
      lireEntetes: async () =>
        normaliserEntetes({ "in-reply-to": "<reponse-clxreponse0001@axion-ia.com>" }),
    };
    await passerReponsesEntrantes({
      client,
      annulerRelances: annuler,
      maintenant: new Date("2026-12-13T12:00:00Z"),
    });
    return { create, annuler };
  }

  it("allumé, réponse d'une demande non apporteur : message sauté, aucune ligne créée, relances d'attente arrêtées", async () => {
    const { create, annuler } = await jouer("true", { unifiedType: "audit" });
    expect(create).not.toHaveBeenCalled();
    expect(annuler).toHaveBeenCalledTimes(1);
  });

  it("éteint : le relevé écrit la ligne comme avant", async () => {
    const { create } = await jouer(undefined, { unifiedType: "audit" });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("allumé, réponse envoyée à un apporteur : le relevé écrit la ligne", async () => {
    const { create } = await jouer("true", APPORTEUR_FICHE);
    expect(create).toHaveBeenCalledTimes(1);
  });
});

describe("🔴 C28 / C48 : les lecteurs par empreinte comptent TOUTE réponse, « contact » comprise", () => {
  it("`lireReponsesRecues` rend aussi une ligne d'une autre demande de la même empreinte", async () => {
    vi.resetModules();
    const lignes = [
      {
        id: "x",
        receivedAt: new Date(),
        subject: "Re: x",
        excerpt: null,
        auto: false,
        zohoMessageId: "z",
      },
    ];
    const findMany = vi.fn(async () => lignes);
    vi.doMock("@/lib/prisma", () => ({
      prisma: {
        submission: { findUnique: async () => ({ contactEmailHash: "h".repeat(64) }) },
        submissionInboundReply: { findMany },
      },
    }));
    const { lireReponsesRecues } = await import("../reponses-recues");
    expect(await lireReponsesRecues("s-apporteur")).toHaveLength(1);
    const where = (findMany.mock.calls[0] as unknown as [{ where: { OR: unknown[] } }])[0].where;
    expect(where.OR).toContainEqual({ fromEmailHash: "h".repeat(64) });
  });
});
