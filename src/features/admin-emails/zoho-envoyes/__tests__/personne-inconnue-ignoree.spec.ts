import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clientDouble,
  creerPrisma,
  empreinte,
  etatVierge,
  message,
  type EtatBase,
} from "./doublures";

const h = vi.hoisted(() => ({ prisma: null as unknown }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return h.prisma;
  },
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));

import { passerEnvoyesZoho, reinitialiserJournaux } from "../passage";

let etat: EtatBase;
beforeEach(() => {
  etat = etatVierge();
  h.prisma = creerPrisma(etat);
  process.env["ZOHO_ENVOYES_SYNC"] = "true";
  process.env["DATABASE_URL"] = "postgresql://u:p@db.local/x";
  reinitialiserJournaux();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("🔴 aucun rattachement en cas de doute", () => {
  it("destinataire inconnu : zéro écriture et zéro lecture d'en-têtes", async () => {
    const { client, lireEntetes } = clientDouble([
      message({ messageId: "1", toAddress: "inconnu@ailleurs.fr" }),
    ]);
    const r = await passerEnvoyesZoho({ client });
    expect(r.rattaches).toBe(0);
    expect(lireEntetes).not.toHaveBeenCalled();
    const prisma = h.prisma as ReturnType<typeof creerPrisma>;
    expect(prisma.emailZohoEnvoye.createMany).not.toHaveBeenCalled();
    expect(etat.lignes).toEqual([]);
  });

  it("deux destinataires dont un seul connu : une seule ligne, pour le connu", async () => {
    etat.connus.apporteur.push(empreinte("connu@exemple.fr"));
    const { client } = clientDouble([
      message({ messageId: "1", toAddress: "inconnu@ailleurs.fr, connu@exemple.fr" }),
    ]);
    await passerEnvoyesZoho({ client });
    expect(etat.lignes).toHaveLength(1);
    expect(etat.lignes[0]!["destinataireHash"]).toBe(empreinte("connu@exemple.fr"));
  });

  it("un e-mail adressé seulement à Axion (interne) ne va sur aucune fiche", async () => {
    etat.connus.apporteur.push(empreinte("contact@axion-ia.com"));
    const { client } = clientDouble([
      message({ messageId: "1", toAddress: "contact@axion-ia.com" }),
    ]);
    await passerEnvoyesZoho({ client });
    expect(etat.lignes).toEqual([]);
  });

  it("une adresse seulement SIMILAIRE (autre casse de domaine, sous-chaîne) n'est pas rattachée", async () => {
    etat.connus.apporteur.push(empreinte("camille@exemple.fr"));
    const { client } = clientDouble([
      message({ messageId: "1", toAddress: "camille@exemple.fr.evil.com, xcamille@exemple.fr" }),
    ]);
    await passerEnvoyesZoho({ client });
    expect(etat.lignes).toEqual([]);
  });
});
