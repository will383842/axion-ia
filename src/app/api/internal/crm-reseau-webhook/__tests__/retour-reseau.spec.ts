/**
 * Retours du CRM pour le réseau d'apporteurs : l'opposition « réseau » coupe l'animation, rien
 * d'autre. Données fictives, base simulée.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;

const h = vi.hoisted(() => {
  const etat = {
    apporteurs: [] as Array<{ id: string; emailHash: string }>,
    oppositions: new Map<string, Ligne>(),
    journal: new Map<string, Ligne>(),
    panneOpposition: null as null | { code?: string },
    panneJournal: null as null | { code?: string },
    ecrituresAdresse: 0,
    alertes: [] as Ligne[],
  };
  const unique = () => Object.assign(new Error("unique"), { code: "P2002" });
  const lever = (p: { code?: string } | null) => {
    if (p) throw Object.assign(new Error("panne"), p);
  };
  const prisma = {
    apporteurReseau: {
      findUnique: vi.fn(async (a: { where: { id?: string; emailHash?: string } }) => {
        return (
          etat.apporteurs.find((x) => x.id === a.where.id || x.emailHash === a.where.emailHash) ??
          null
        );
      }),
    },
    apporteurReseauOpposition: {
      findUnique: vi.fn(async (a: { where: { apporteurId: string } }) => {
        lever(etat.panneOpposition);
        return etat.oppositions.get(a.where.apporteurId) ?? null;
      }),
      upsert: vi.fn(async (a: { where: { apporteurId: string }; create: Ligne; update: Ligne }) => {
        lever(etat.panneOpposition);
        // Comme Prisma émulé : lecture, puis création qui peut perdre la course.
        const deja = etat.oppositions.get(a.where.apporteurId);
        await Promise.resolve();
        if (deja) return deja;
        if (etat.oppositions.has(a.where.apporteurId)) throw unique();
        etat.oppositions.set(a.where.apporteurId, a.create);
        return a.create;
      }),
    },
    crmInboundEvent: {
      findUnique: vi.fn(async (a: { where: { eventId: string } }) => {
        return etat.journal.has(a.where.eventId) ? { id: "x" } : null;
      }),
      create: vi.fn(async (a: { data: Ligne }) => {
        lever(etat.panneJournal);
        const cle = String(a.data["eventId"]);
        if (etat.journal.has(cle)) throw unique();
        etat.journal.set(cle, a.data);
        return a.data;
      }),
    },
    emailOpposition: {
      findUnique: vi.fn(async () => null),
      findFirst: vi.fn(async () => null),
      upsert: vi.fn(async () => void etat.ecrituresAdresse++),
      create: vi.fn(async () => void etat.ecrituresAdresse++),
    },
    emailLog: { findFirst: vi.fn(async () => null) },
    apporteurTransmission: {
      findUnique: vi.fn(async () => ({ id: "t" })),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    newsletterSubscriber: { findUnique: vi.fn(async () => null) },
  };
  return { etat, prisma };
});

// Le débit a ses propres tests : ici, le compteur laisse passer.
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/server/crm-sync/alerts", () => ({
  alertCrmSync: async (a: Ligne) => void h.etat.alertes.push(a),
}));

import { POST as postConsentement } from "@/app/api/internal/crm-webhook/route";
import { POST as postReseau } from "@/app/api/internal/crm-reseau-webhook/route";
import { signInboundBody } from "@/server/crm-sync/inbound";
import { verdictAvantEnvoi } from "@/server/email/verdict-envoi";
import { hashEmailForLookup } from "@/lib/security/email-hash";

const SECRET = "s".repeat(64);
const APPORTEUR = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const ADRESSE = "camille@exemple.test";
const SHA = "a".repeat(64);
const ev = (n: number) => `eeeeeeee-1111-4111-8111-${String(n).padStart(12, "0")}`;

const optout = (surcharge: Ligne = {}): Ligne => ({
  event_id: ev(1),
  event_type: "consent_optout",
  person_key: null,
  email_hash: SHA,
  subject_ref: `site:apporteur:${APPORTEUR}`,
  scope: "reseau",
  origin: "crm",
  occurred_at: "2026-12-20T10:00:00Z",
  ...surcharge,
});
const changement = (newsletter: unknown, surcharge: Ligne = {}): Ligne => ({
  schema_version: 1,
  event_id: ev(2),
  event_type: "reseau_apporteur_changed",
  subject_ref: `site:apporteur:${APPORTEUR}`,
  newsletter_reseau: newsletter,
  origin: "crm",
  occurred_at: "2026-12-21T10:00:00Z",
  ...surcharge,
});

function requete(corps: unknown, signee = true): Request {
  const texte = typeof corps === "string" ? corps : JSON.stringify(corps);
  const t = String(Math.floor(Date.now() / 1000));
  return new Request("http://x/api/internal/webhook", {
    method: "POST",
    body: texte,
    headers: {
      "x-crm-timestamp": t,
      "x-crm-signature": signee ? signInboundBody(SECRET, t, texte) : "0".repeat(64),
    },
  });
}
const lire = async (r: Response): Promise<Ligne & { status: number }> => ({
  ...((await r.json()) as Ligne),
  status: r.status,
});
const consentir = async (c: unknown) => lire(await postConsentement(requete(c)));
const changer = async (c: unknown) => lire(await postReseau(requete(c)));

beforeEach(() => {
  vi.stubEnv("SITE_SYNC_HMAC_SECRET", SECRET);
  vi.stubEnv("CRM_INBOUND_RESEAU_ENABLED", "true");
  h.etat.apporteurs = [{ id: APPORTEUR, emailHash: hashEmailForLookup(ADRESSE)! }];
  h.etat.oppositions.clear();
  h.etat.journal.clear();
  h.etat.alertes.length = 0;
  h.etat.panneOpposition = null;
  h.etat.panneJournal = null;
  h.etat.ecrituresAdresse = 0;
});
afterEach(() => vi.unstubAllEnvs());

describe("effet", () => {
  it("opposition puis rejeu : une ligne, un journal, aucune adresse écrite", async () => {
    expect(await consentir(optout())).toMatchObject({ status: 200, outcome: "applied" });
    expect(await consentir(optout())).toMatchObject({ status: 200, outcome: "duplicate" });
    expect(h.etat.oppositions.get(APPORTEUR)).toMatchObject({
      source: "crm_optout",
      eventId: ev(1),
    });
    expect(h.etat.journal.size).toBe(1);
    expect(h.etat.journal.get(ev(1))).toMatchObject({ scope: "reseau", emailHash: SHA });
    expect(h.etat.journal.get(ev(1))!["payload"]).not.toHaveProperty("person_key");
    expect(h.etat.ecrituresAdresse).toBe(0);
    expect(JSON.stringify([...h.etat.journal.values()])).not.toContain("@");
  });

  it("deux envois simultanés : deux succès, une ligne", async () => {
    const [a, b] = await Promise.all([consentir(optout()), consentir(optout())]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect([a["outcome"], b["outcome"]].sort()).toEqual(["applied", "duplicate"]);
    expect(h.etat.oppositions.size).toBe(1);
  });

  it("deux event_id pour une opposition : la première date reste", async () => {
    await consentir(optout());
    expect(await changer(changement(false))).toMatchObject({ status: 200, outcome: "applied" });
    expect(h.etat.oppositions.get(APPORTEUR)).toMatchObject({
      source: "crm_optout",
      opposeeLe: new Date("2026-12-20T10:00:00Z"),
    });
    expect(h.etat.journal.get(ev(2))).toMatchObject({ emailHash: "" });
  });

  it("false puis true : l'opposition reste", async () => {
    await changer(changement(false));
    expect(await changer(changement(true, { event_id: ev(3) }))).toMatchObject({
      outcome: "ignored",
    });
    expect(await consentir(optout({ event_id: ev(4), event_type: "consent_optin" }))).toMatchObject(
      { status: 200, outcome: "ignored" },
    );
    expect(h.etat.oppositions.get(APPORTEUR)).toMatchObject({ source: "crm_newsletter" });
  });

  it("true puis false : l'opposition est posée", async () => {
    expect(await changer(changement(true))).toMatchObject({ outcome: "ignored" });
    expect(h.etat.oppositions.size).toBe(0);
    await changer(changement(false, { event_id: ev(3) }));
    expect(h.etat.oppositions.size).toBe(1);
  });

  it("panne entre effet et journal : 500, puis le rejeu aboutit", async () => {
    h.etat.panneJournal = {};
    expect((await consentir(optout())).status).toBe(500);
    expect(h.etat.oppositions.size).toBe(1);
    h.etat.panneJournal = null;
    expect(await consentir(optout())).toMatchObject({ status: 200, outcome: "applied" });
    expect(h.etat.journal.size).toBe(1);
  });

  it("apporteur introuvable : no_match et une alerte sans identifiant", async () => {
    h.etat.apporteurs = [];
    expect(await consentir(optout())).toMatchObject({ status: 200, outcome: "no_match" });
    expect(h.etat.oppositions.size).toBe(0);
    expect(h.etat.alertes).toHaveLength(1);
    expect(JSON.stringify(h.etat.alertes)).not.toContain(APPORTEUR);
  });
});

describe("réponses HTTP", () => {
  const accuse = (): Ligne => ({
    schema_version: 1,
    event_id: ev(9),
    event_type: "reseau_enrichissement_pris_en_compte",
    subject_ref: "site:transmission:bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb",
    origin: "crm",
    occurred_at: "2026-12-22T05:00:00+00:00",
  });

  it("accusé d'un contact transmis sur la route du réseau : 200 applied", async () => {
    expect(await changer(accuse())).toMatchObject({ status: 200, outcome: "applied" });
    expect(h.prisma.apporteurTransmission.updateMany).toHaveBeenCalledTimes(1);
  });

  it("accusé, réglage fermé : 503, rien d'écrit (le CRM réessaie)", async () => {
    vi.stubEnv("CRM_INBOUND_RESEAU_ENABLED", "false");
    h.prisma.apporteurTransmission.updateMany.mockClear();
    expect((await changer(accuse())).status).toBe(503);
    expect(h.prisma.apporteurTransmission.updateMany).not.toHaveBeenCalled();
    expect(h.etat.journal.size).toBe(0);
  });

  it("signature fausse : 401 sur les deux routes", async () => {
    expect((await postConsentement(requete(optout(), false))).status).toBe(401);
    expect((await postReseau(requete(changement(false), false))).status).toBe(401);
  });

  it("drapeau fermé : 503 et aucune écriture", async () => {
    vi.stubEnv("CRM_INBOUND_RESEAU_ENABLED", "false");
    expect((await consentir(optout())).status).toBe(503);
    expect((await changer(changement(false))).status).toBe(503);
    expect(h.etat.oppositions.size + h.etat.journal.size).toBe(0);
  });

  it.each([
    ["changement sans booléen", () => changer(changement(undefined))],
    ["changement à clé inconnue", () => changer(changement(false, { email_hash: SHA }))],
    ["changement au corps illisible", () => changer("{")],
    ["consentement sans subject_ref", () => consentir(optout({ subject_ref: undefined }))],
    ["consentement à event_id libre", () => consentir(optout({ event_id: "un texte brut" }))],
  ])("drapeau fermé, %s signé : 503, aucune lecture ni écriture en base", async (_nom, envoyer) => {
    vi.stubEnv("CRM_INBOUND_RESEAU_ENABLED", "false");
    const appels = Object.values(h.prisma).flatMap((modele) => Object.values(modele));
    appels.forEach((f) => f.mockClear());
    expect((await envoyer()).status).toBe(503);
    for (const f of appels) expect(f).not.toHaveBeenCalled();
  });

  it("secret absent : 500", async () => {
    vi.stubEnv("SITE_SYNC_HMAC_SECRET", "");
    expect((await postReseau(requete(changement(false)))).status).toBe(500);
  });

  it("table absente : 503 ; autre panne : 500", async () => {
    h.etat.panneOpposition = { code: "P2021" };
    expect((await consentir(optout())).status).toBe(503);
    expect((await changer(changement(false))).status).toBe(503);
    expect(h.etat.journal.size).toBe(0);
    h.etat.panneOpposition = { code: "P1001" };
    expect((await changer(changement(false))).status).toBe(500);
  });

  it.each([
    ["booléen absent", changement(undefined)],
    ["booléen en texte", changement("false")],
    ["clé inconnue", changement(false, { email_hash: SHA })],
    ["version inconnue", changement(false, { schema_version: 2 })],
    ["event_id libre", changement(false, { event_id: "bonjour" })],
    ["sujet inconnu", changement(false, { subject_ref: "site:client:1" })],
    ["origine", changement(false, { origin: "site" })],
    ["date", changement(false, { occurred_at: "hier" })],
    ["JSON", "{"],
  ])("changement : %s = 422", async (_nom, corps) => {
    expect((await changer(corps)).status).toBe(422);
    expect(h.etat.oppositions.size + h.etat.journal.size).toBe(0);
  });

  it.each([
    ["sans email_hash", optout({ email_hash: undefined })],
    ["sans subject_ref", optout({ subject_ref: undefined })],
    ["event_id libre", optout({ event_id: "un texte brut" })],
  ])("consentement : %s = 422", async (_nom, corps) => {
    expect((await consentir(corps)).status).toBe(422);
    expect(h.etat.oppositions.size + h.etat.journal.size).toBe(0);
  });

  it("un effacement de portée reseau reste refusé comme avant", async () => {
    expect((await consentir(optout({ event_type: "erasure" }))).status).toBe(422);
  });
});

describe("envois", () => {
  const annonce = { template: "apporteur-challenge-annonce", marketing: false };

  it("un job déjà en file est retenu au départ, drapeau refermé ou non", async () => {
    expect(await verdictAvantEnvoi(ADRESSE, annonce)).toEqual({ retenu: false });
    await consentir(optout());
    vi.stubEnv("CRM_INBOUND_RESEAU_ENABLED", "false");
    expect(await verdictAvantEnvoi(ADRESSE, { ...annonce, auDepart: true })).toEqual({
      retenu: true,
      motif: "oppose",
      depuis: new Date("2026-12-20T10:00:00Z"),
    });
  });

  it("l'adresse changée après l'opposition reste retenue", async () => {
    await consentir(optout());
    h.etat.apporteurs = [{ id: APPORTEUR, emailHash: hashEmailForLookup("neuve@exemple.test")! }];
    expect(await verdictAvantEnvoi("neuve@exemple.test", annonce)).toMatchObject({
      retenu: true,
    });
  });

  it.each(["apporteur-releve-mensuel", "apporteur-avenant-propose", "apporteur-contrat-signe"])(
    "contre-témoin : %s PART, et email_oppositions reste vide",
    async (template) => {
      await consentir(optout());
      expect(
        await verdictAvantEnvoi(ADRESSE, { template, marketing: false, auDepart: true }),
      ).toEqual({ retenu: false });
      expect(h.etat.ecrituresAdresse).toBe(0);
    },
  );

  it("table absente à la lecture : comme avant", async () => {
    h.etat.panneOpposition = { code: "P2021" };
    expect(await verdictAvantEnvoi(ADRESSE, { ...annonce, auDepart: true })).toEqual({
      retenu: false,
    });
  });

  it("autre panne : l'enfilage laisse passer, le départ relance", async () => {
    h.etat.panneOpposition = { code: "P1001" };
    expect(await verdictAvantEnvoi(ADRESSE, annonce)).toEqual({ retenu: false });
    await expect(verdictAvantEnvoi(ADRESSE, { ...annonce, auDepart: true })).rejects.toThrow();
  });
});
