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
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (x: string) => `chiffre:${x}` }));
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

describe("🔴 un e-mail écrit à la main arrive sur la fiche", () => {
  it("message vers une adresse connue : une ligne, bons champs, extrait chiffré, objet tronqué à 500", async () => {
    etat.connus.apporteur.push(empreinte("camille@exemple.fr"));
    const long = "x".repeat(900);
    const { client } = clientDouble([
      message({
        messageId: "1",
        toAddress: "&quot;Camille&quot; &lt;Camille@Exemple.fr&gt;",
        subject: long,
      }),
    ]);
    const r = await passerEnvoyesZoho({ client });
    expect(r).toMatchObject({ lus: 1, rattaches: 1, enregistres: 1, erreurs: 0 });
    expect(etat.lignes).toHaveLength(1);
    const l = etat.lignes[0]!;
    expect(l).toMatchObject({
      zohoMessageId: "1",
      zohoFolderId: "800",
      zohoAccountId: "42",
      destinataireHash: empreinte("camille@exemple.fr"),
      champ: "to",
      expediteur: "contact@axion-ia.com",
    });
    expect((l["objet"] as string).length).toBeLessThanOrEqual(500);
    // L'extrait passe par `encryptPii` : jamais enregistré tel quel.
    expect(l["extraitChiffre"]).toBe("chiffre:Bonjour, voici le point.");
    // L'adresse du destinataire n'est jamais stockée en clair.
    expect(JSON.stringify(l)).not.toContain("camille@exemple.fr");
  });

  it("le curseur avance après un passage sans erreur", async () => {
    const { client } = clientDouble([]);
    const maintenant = new Date("2026-12-03T12:00:00Z");
    await passerEnvoyesZoho({ client, maintenant });
    expect(etat.curseur).toEqual({ depuis: maintenant.toISOString() });
  });
});
