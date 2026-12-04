// Doublures partagées des tests du passage « envoyés Zoho » : prisma en mémoire, client Zoho.
import { vi } from "vitest";

import { hashEmailForLookup } from "@/lib/security/email-hash";
import type { ClientZohoMailEnvoyes, MessageZoho } from "@/server/zoho-mail/client";

export interface EtatBase {
  /** Empreintes connues, par source. */
  connus: { submission: string[]; apporteur: string[] };
  lignes: Array<Record<string, unknown>>;
  curseur: { depuis: string } | null;
  emailManuelIds: string[];
  emailLogIds: string[];
}

export function etatVierge(): EtatBase {
  return {
    connus: { submission: [], apporteur: [] },
    lignes: [],
    curseur: null,
    emailManuelIds: [],
    emailLogIds: [],
  };
}

const interdit = (nom: string) => () => {
  throw new Error(`INTERDIT : ${nom} appelé par le passage`);
};

/** Un prisma en mémoire. Toute écriture hors `emails_zoho_envoyes` et `settings` LÈVE. */
export function creerPrisma(etat: EtatBase) {
  const vide = { findMany: vi.fn(async () => []) };
  return {
    setting: {
      findUnique: vi.fn(async () => (etat.curseur ? { value: etat.curseur } : null)),
      upsert: vi.fn(async (a: { update: { value: { depuis: string } } }) => {
        etat.curseur = a.update.value;
        return {};
      }),
    },
    submission: {
      findMany: vi.fn(async (a: { where: { contactEmailHash: { in: string[] } } }) =>
        etat.connus.submission
          .filter((h) => a.where.contactEmailHash.in.includes(h))
          .map((h) => ({ contactEmailHash: h })),
      ),
    },
    apporteurReseau: {
      findMany: vi.fn(async (a: { where: { emailHash: { in: string[] } } }) =>
        etat.connus.apporteur
          .filter((h) => a.where.emailHash.in.includes(h))
          .map((h) => ({ emailHash: h })),
      ),
    },
    clientContactAdresse: vide,
    jobApplication: vide,
    trainer: vide,
    presentationEntreprise: vide,
    client: vide,
    emailManuel: {
      findFirst: vi.fn(async (a: { where: { messageId: { in: string[] } } }) =>
        etat.emailManuelIds.some((i) => a.where.messageId.in.includes(i)) ? { id: "m" } : null,
      ),
      create: interdit("emailManuel.create"),
      update: interdit("emailManuel.update"),
      updateMany: interdit("emailManuel.updateMany"),
    },
    emailLog: {
      findFirst: vi.fn(async (a: { where: { providerMessageId: { in: string[] } } }) =>
        etat.emailLogIds.some((i) => a.where.providerMessageId.in.includes(i)) ? { id: "l" } : null,
      ),
      create: interdit("emailLog.create"),
      createMany: interdit("emailLog.createMany"),
      update: interdit("emailLog.update"),
      updateMany: interdit("emailLog.updateMany"),
      delete: interdit("emailLog.delete"),
      deleteMany: interdit("emailLog.deleteMany"),
    },
    emailZohoEnvoye: {
      findMany: vi.fn(
        async (a: {
          where: { zohoMessageId: { in: string[] }; destinataireHash: { in: string[] } };
        }) =>
          etat.lignes
            .filter(
              (l) =>
                a.where.zohoMessageId.in.includes(l["zohoMessageId"] as string) &&
                a.where.destinataireHash.in.includes(l["destinataireHash"] as string),
            )
            .map((l) => ({
              zohoMessageId: l["zohoMessageId"],
              destinataireHash: l["destinataireHash"],
            })),
      ),
      createMany: vi.fn(
        async (a: { data: Array<Record<string, unknown>>; skipDuplicates?: boolean }) => {
          let count = 0;
          for (const d of a.data) {
            const existe = etat.lignes.some(
              (l) =>
                l["zohoMessageId"] === d["zohoMessageId"] &&
                l["destinataireHash"] === d["destinataireHash"],
            );
            if (existe) {
              if (!a.skipDuplicates) throw Object.assign(new Error("P2002"), { code: "P2002" });
              continue;
            }
            etat.lignes.push(d);
            count += 1;
          }
          return { count };
        },
      ),
    },
  };
}

export const empreinte = (adresse: string): string => hashEmailForLookup(adresse)!;

export function message(p: Partial<MessageZoho> & { messageId: string }): MessageZoho {
  return {
    folderId: "800",
    fromAddress: "contact@axion-ia.com",
    subject: "Suite à notre échange",
    summary: "Bonjour, voici le point.",
    receivedAt: new Date("2026-12-03T10:00:00Z"),
    toAddress: "camille@exemple.fr",
    ccAddress: "",
    accountId: "42",
    ...p,
  };
}

export function clientDouble(
  messages: MessageZoho[],
  entetes: Record<string, string[]> = {},
  opts: { complet?: boolean } = {},
) {
  const lireEntetes = vi.fn(async () => entetes);
  const listerMessagesEnvoyes = vi.fn(async () => ({ messages, complet: opts.complet ?? true }));
  const client: ClientZohoMailEnvoyes = {
    listerMessagesRecus: vi.fn(async () => {
      throw new Error("la boîte de réception n'est pas lue ici");
    }),
    listerMessagesEnvoyes,
    lireEntetes,
  };
  return { client, lireEntetes, listerMessagesEnvoyes };
}
