/**
 * Les e-mails écrits à la main dans Zoho (2026-12) sont FUSIONNÉS au journal dans l'historique
 * d'une fiche : triés par date, limite appliquée après fusion, adresse de la fiche reconstruite
 * depuis l'empreinte, table absente tolérée, option pour les éteindre.
 *
 * Aucune adresse réelle : domaine `.test` (RFC 2606).
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- double de base en mémoire */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, any>;
const bd = vi.hoisted(() => ({
  logs: [] as Ligne[],
  zoho: [] as Ligne[],
  zohoErreur: null as unknown,
  zohoAppels: 0,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: { findMany: async (arg: any) => bd.logs.slice(0, arg.take) },
    emailZohoEnvoye: {
      findMany: async (arg: any) => {
        bd.zohoAppels += 1;
        if (bd.zohoErreur) throw bd.zohoErreur;
        return bd.zoho
          .filter((l) => arg.where.destinataireHash.in.includes(l.destinataireHash))
          .sort((a, b) => b.envoyeLe.getTime() - a.envoyeLe.getTime())
          .slice(0, arg.take);
      },
    },
  },
}));

import { hashEmailForLookup } from "@/lib/security/email-hash";
import { lireEmailsAdressesA } from "../emails-de-la-personne";

const ADRESSE = "camille@exemple.test";
const log = (id: string, minutes: number): Ligne => ({
  id,
  template: "apporteur-lien-espace",
  recipient: ADRESSE,
  status: "sent",
  bounceType: null,
  createdAt: new Date(Date.UTC(2026, 11, 1, 10, minutes)),
  sentAt: null,
  dueAt: null,
  error: null,
  entityType: null,
  entityId: null,
  jobId: null,
  contenu: { subject: `site ${id}`, attachmentNames: [] },
});
const zoho = (id: string, minutes: number, extra: Ligne = {}): Ligne => ({
  id,
  zohoMessageId: `Z${id}`,
  destinataireHash: hashEmailForLookup(ADRESSE),
  envoyeLe: new Date(Date.UTC(2026, 11, 1, 10, minutes)),
  objet: `main ${id}`,
  effaceLe: null,
  ...extra,
});

beforeEach(() => {
  bd.logs = [];
  bd.zoho = [];
  bd.zohoErreur = null;
  bd.zohoAppels = 0;
});

describe("lireEmailsAdressesA × envois Zoho", () => {
  it("fusionne, trie par date décroissante, marque l'origine et reconstruit l'adresse de la fiche", async () => {
    bd.logs = [log("a", 10), log("c", 30)];
    bd.zoho = [zoho("b", 20)];
    const { emails, tronque } = await lireEmailsAdressesA([ADRESSE.toUpperCase()]);
    expect(emails.map((e) => e.objet)).toEqual(["site c", "main b", "site a"]);
    expect(tronque).toBe(false);
    const z = emails[1]!;
    expect(z).toMatchObject({
      id: "zoho:b",
      template: "zoho-manuel",
      origine: "zoho-manuel",
      destinataire: ADRESSE,
      status: "sent",
      piecesJointes: [],
      error: null,
      jobId: null,
      entityType: null,
    });
    expect(z.lienZoho).toContain("/folder/sent/p/Zb");
    expect(emails[0]!.origine).toBe("site");
  });

  it("la limite s'applique APRÈS la fusion et `tronque` le dit", async () => {
    bd.logs = [log("a", 10), log("b", 11)];
    bd.zoho = [zoho("c", 12), zoho("d", 13)];
    const r = await lireEmailsAdressesA([ADRESSE], 3);
    expect(r.emails.map((e) => e.objet)).toEqual(["main d", "main c", "site b"]);
    expect(r.tronque).toBe(true);
  });

  it("une ligne effacée (RGPD) a un objet `null`", async () => {
    bd.zoho = [zoho("x", 1, { objet: "", effaceLe: new Date() })];
    expect((await lireEmailsAdressesA([ADRESSE])).emails[0]!.objet).toBeNull();
  });

  it("table absente (P2021) : seulement les lignes du journal, sans erreur", async () => {
    bd.logs = [log("a", 10)];
    bd.zohoErreur = Object.assign(new Error("absente"), { code: "P2021" });
    const r = await lireEmailsAdressesA([ADRESSE]);
    expect(r.emails.map((e) => e.objet)).toEqual(["site a"]);
  });

  it("une autre panne de la nouvelle table ne cache pas le journal", async () => {
    bd.logs = [log("a", 10)];
    bd.zohoErreur = new Error("base lente");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await lireEmailsAdressesA([ADRESSE])).emails).toHaveLength(1);
  });

  it("`inclureEnvoisZoho: false` : aucune requête sur la nouvelle table", async () => {
    bd.logs = [log("a", 10)];
    bd.zoho = [zoho("b", 20)];
    const r = await lireEmailsAdressesA([ADRESSE], 50, { inclureEnvoisZoho: false });
    expect(bd.zohoAppels).toBe(0);
    expect(r.emails).toHaveLength(1);
  });

  it("l'empreinte d'une AUTRE personne n'est pas montrée", async () => {
    bd.zoho = [zoho("b", 20, { destinataireHash: hashEmailForLookup("autre@exemple.test") })];
    expect((await lireEmailsAdressesA([ADRESSE])).emails).toEqual([]);
  });
});
