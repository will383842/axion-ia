/**
 * « Transmettre à Axion-IA.com » (lot 10-E2) sur un vrai PostgreSQL : copie figée, accord exigé,
 * 50 par jour, deux apporteurs, envoi signé et rejoué à l'identique, opposition, effacement. Rien ne
 * part si un réglage est éteint ou si les retours du CRM ne peuvent pas être reçus. CRM simulé ; ne
 * tourne que sur une base jetable ; données inventées.
 */
// @vitest-environment node

import { createHmac, randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  if (
    !["localhost", "127.0.0.1", "postgres"].includes(u.hostname) ||
    !/test|axion_ia_ci/i.test(u.pathname)
  )
    throw new Error("REFUS : ce test ne tourne que sur une base jetable.");
  process.env["PII_ENCRYPTION_KEY"] ||= "0123456789abcdef".repeat(4);
  process.env["EMAIL_HASH_SECRET"] ||= "secret-jetable-de-test-0123456789abcdef";
  process.env["CRM_RESEAU_URL"] =
    "https://crm.exemple.invalid/api/internal/partners/v1/reseau-apporteur-synchro";
  process.env["CRM_RESEAU_KID"] = "kid-1";
  process.env["CRM_RESEAU_SECRET"] = "y".repeat(40);
});
vi.mock("server-only", () => ({}));
vi.mock("@/server/crm-sync/alerts", () => ({ alertCrmSync: vi.fn(async () => {}) }));

import {
  ajouterEntreprise,
  ajouterPersonne,
  effacerPersonne,
  modifierPersonne,
} from "@/features/apporteurs-reseau/carnet/service";
import { lireSujetTransmission } from "@/features/apporteurs-reseau/carnet/retours-crm";
import {
  PLAFOND_PAR_JOUR,
  transmettreContact,
} from "@/features/apporteurs-reseau/carnet/transmission";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { parseInboundPayload } from "@/server/crm-sync/inbound";
import { balayerTransmissionsReseau } from "@/server/crm-sync/reseau-transmission";

const essai = randomUUID().slice(0, 8);
const REGLAGES = {
  APPORTEUR_CARNET_ENABLED: "true",
  APPORTEUR_CARNET_TRANSMISSION_ENABLED: "true",
  CRM_SYNC_ENABLED: "true",
  CRM_SYNC_RESEAU_ENABLED: "true",
  SITE_SYNC_HMAC_SECRET: "z".repeat(40),
} as const;

interface Envoi {
  url: string;
  corps: string;
  entetes: Record<string, string>;
}
let envois: Envoi[] = [];
let reponse: () => Response;
const recu = (status: string) => () => new Response(JSON.stringify({ status }), { status: 200 });
let a: string;
let b: string;

async function apporteur(nom: string): Promise<string> {
  const email = `tr-${nom}-${essai}@exemple.test`;
  const { id } = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Camille")!,
      nom: encryptPii(nom)!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      signeParApporteurAt: new Date(),
      signeParSocieteAt: new Date(),
      contratSigneCle: `essai/${essai}-${nom}.pdf`,
    },
    select: { id: true },
  });
  return id;
}

/** Une entreprise et une personne dans le carnet de cet apporteur. */
async function contact(
  apporteurId: string,
  saisie: { nom: string; email?: string; telephone?: string },
): Promise<string> {
  const e = await ajouterEntreprise(apporteurId, {
    entreprise: `Atelier ${randomUUID().slice(0, 8)}`,
    ville: "Lyon",
  });
  if (!e.ok) throw new Error(e.refus);
  const p = await ajouterPersonne(apporteurId, e.id, saisie);
  if (!p.ok) throw new Error(p.refus);
  return p.id;
}

const lignes = (interlocuteurId: string) =>
  prisma.apporteurTransmission.findMany({ where: { interlocuteurId } });

const passer = () => balayerTransmissionsReseau(new Date());

beforeAll(async () => {
  a = await apporteur("Alpha");
  b = await apporteur("Beta");
});

beforeEach(async () => {
  for (const [k, v] of Object.entries(REGLAGES)) process.env[k] = v;
  envois = [];
  reponse = recu("queued");
  // Les lignes d'un test précédent ne doivent pas partir dans le suivant.
  await prisma.apporteurTransmission.updateMany({
    where: { apporteurId: { in: [a, b] }, etat: "a_envoyer" },
    data: { etat: "retiree" },
  });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const corps = String(init.body);
    if (corps.includes(a) || corps.includes(b)) {
      envois.push({ url, corps, entetes: init.headers as Record<string, string> });
      return reponse();
    }
    return recu("queued")();
  });
});

afterAll(async () => {
  for (const k of Object.keys(REGLAGES)) delete process.env[k];
  vi.unstubAllGlobals();
  await prisma.$disconnect();
});

describe("le geste", () => {
  it("accord exigé, moyen de contact exigé, contact d'un autre introuvable", async () => {
    const p = await contact(a, { nom: "Exemple", email: `p1-${essai}@exemple.test` });
    const sans = await contact(a, { nom: "Sans Moyen" });
    expect(await transmettreContact(a, p, false)).toBe("attestation");
    expect(await transmettreContact(a, sans, true)).toBe("sansMoyen");
    expect(await transmettreContact(b, p, true)).toBe("indisponible");
    expect(await lignes(p)).toHaveLength(0);
  });

  it("copie figée et chiffrée ; la fiche modifiée ensuite ne change pas ce qui part", async () => {
    const email = `p2-${essai}@exemple.test`;
    const p = await contact(a, { nom: "Figée", email, telephone: "06 11 22 33 44" });
    expect(await transmettreContact(a, p, true)).toBe("transmis");
    expect(await transmettreContact(a, p, true)).toBe("dejaTransmis");
    const [t] = await lignes(p);
    expect(t!.chargeChiffree).not.toContain(email);
    await modifierPersonne(a, p, { nom: "Autre", email: "autre@exemple.test" });
    await passer();
    expect(envois).toHaveLength(1);
    const corps = JSON.parse(envois[0]!.corps) as Record<string, unknown>;
    expect(envois[0]!.corps).toBe(decryptPii(t!.chargeChiffree));
    expect(Object.keys(corps)).toEqual([
      "event_id",
      "event_type",
      "schema_version",
      "occurred_at",
      "sequence",
      "subject_ref",
      "carnet_ref",
      "apporteur_ref",
      "entreprise",
      "personne",
      "attestation_art13",
      "information_art14",
    ]);
    expect(corps["personne"]).toEqual({
      prenom: null,
      nom: "Figée",
      fonction: null,
      email,
      telephone: "+33611223344",
    });
    expect(lireSujetTransmission(String(corps["subject_ref"]))).toBe(t!.id);
    expect((await lignes(p))[0]).toMatchObject({ etat: "envoyee", dernierCode: "queued" });
    // La fiche a changé : elle peut être transmise à nouveau.
    expect(await transmettreContact(a, p, true)).toBe("transmis");
  });

  it("le 51e envoi du jour est refusé, pour cet apporteur seulement", async () => {
    const x = await apporteur(`Plafond`);
    const p = await contact(x, { nom: "N0", email: `n0-${essai}@exemple.test` });
    for (let i = 0; i < PLAFOND_PAR_JOUR; i++) {
      await modifierPersonne(x, p, { nom: `N${i}`, email: `n-${essai}@exemple.test` });
      expect(await transmettreContact(x, p, true)).toBe("transmis");
    }
    await modifierPersonne(x, p, { nom: "De trop", email: `n-${essai}@exemple.test` });
    expect(await transmettreContact(x, p, true)).toBe("plafond");
    // Effacer la fiche ne rend pas de place.
    await effacerPersonne(x, p);
    const autre = await contact(x, { nom: "Encore", email: `e-${essai}@exemple.test` });
    expect(await transmettreContact(x, autre, true)).toBe("plafond");
    const deB = await contact(b, { nom: "B", email: `b1-${essai}@exemple.test` });
    expect(await transmettreContact(b, deB, true)).toBe("transmis");
    expect(await lignes(p)).toHaveLength(PLAFOND_PAR_JOUR);
  });

  it("personne bloquée par une opposition : refus sans motif", async () => {
    const p = await contact(a, { nom: "Bloquée", email: `bl-${essai}@exemple.test` });
    await prisma.apporteurListeInterlocuteur.update({
      where: { id: p },
      data: { bloqueLe: new Date() },
    });
    expect(await transmettreContact(a, p, true)).toBe("bloque");
    expect(await lignes(p)).toHaveLength(0);
  });
});

describe("rien ne part sans les réglages ni sans la réception des retours", () => {
  it.each([
    "APPORTEUR_CARNET_ENABLED",
    "APPORTEUR_CARNET_TRANSMISSION_ENABLED",
    "CRM_SYNC_ENABLED",
    "CRM_SYNC_RESEAU_ENABLED",
    // Sans ce secret, la réception (10-E1) refuse tout retour du CRM.
    "SITE_SYNC_HMAC_SECRET",
  ])("%s absent : aucun envoi", async (reglage) => {
    const p = await contact(a, { nom: "Éteint", email: `${reglage}-${essai}@exemple.test` });
    expect(await transmettreContact(a, p, true)).toBe("transmis");
    delete process.env[reglage];
    await passer();
    expect(envois).toHaveLength(0);
    expect((await lignes(p))[0]).toMatchObject({ etat: "a_envoyer", essais: 0 });
    if (!reglage.startsWith("CRM_")) {
      expect(await transmettreContact(a, p, true)).toBe("indisponible");
    }
  });

  it("la réception lit les retours qui désignent ce qui est envoyé", () => {
    const retour = {
      schema_version: 1,
      event_id: randomUUID(),
      event_type: "reseau_enrichissement_pris_en_compte",
      subject_ref: `site:transmission:${randomUUID()}`,
      origin: "crm",
      occurred_at: new Date().toISOString(),
    };
    expect(parseInboundPayload(retour)).not.toBeNull();
  });
});

describe("l'envoi", () => {
  it("chaque essai : même corps, même clé, horodatage et signature neufs", async () => {
    const p = await contact(a, { nom: "Rejouée", email: `r-${essai}@exemple.test` });
    await transmettreContact(a, p, true);
    reponse = () => new Response("{}", { status: 503 });
    expect((await passer()).arret).toBe("503");
    await new Promise((r) => setTimeout(r, 1100));
    reponse = recu("noop_idempotent");
    await passer();
    expect(envois).toHaveLength(2);
    const [un, deux] = envois as [Envoi, Envoi];
    expect(deux.corps).toBe(un.corps);
    expect(deux.entetes["Idempotency-Key"]).toBe(un.entetes["Idempotency-Key"]);
    expect(deux.entetes["X-Partners-Timestamp"]).not.toBe(un.entetes["X-Partners-Timestamp"]);
    expect(deux.url).toBe(
      "https://crm.exemple.invalid/api/internal/partners/v1/reseau-enrichissement-contact",
    );
    const attendue = createHmac("sha256", "y".repeat(40))
      .update(
        `${deux.entetes["X-Partners-Timestamp"]}.POST /api/internal/partners/v1/reseau-enrichissement-contact.${deux.entetes["Idempotency-Key"]}.${deux.corps}`,
      )
      .digest("hex");
    expect(deux.entetes["X-Partners-Signature"]).toBe(attendue);
    expect((await lignes(p))[0]).toMatchObject({ etat: "envoyee", essais: 2 });
  });

  it("deux passages en même temps : un seul envoi", async () => {
    const p = await contact(a, { nom: "Double", email: `d-${essai}@exemple.test` });
    await transmettreContact(a, p, true);
    await Promise.all([passer(), passer()]);
    expect(envois).toHaveLength(1);
  });

  it("refus du CRM : la ligne ne repart plus ; plafond : elle attend", async () => {
    const p = await contact(a, { nom: "Figée422", email: `f-${essai}@exemple.test` });
    await transmettreContact(a, p, true);
    reponse = () => new Response(JSON.stringify({ erreur: "corps_invalide" }), { status: 422 });
    await passer();
    await passer();
    expect(envois).toHaveLength(1);
    expect((await lignes(p))[0]).toMatchObject({ etat: "a_envoyer", dernierCode: "fige_422" });
    const q = await contact(b, { nom: "Attend", email: `q-${essai}@exemple.test` });
    await transmettreContact(b, q, true);
    reponse = () => new Response(JSON.stringify({ erreur: "plafond" }), { status: 429 });
    await passer();
    await passer();
    expect(envois).toHaveLength(2);
    expect((await lignes(q))[0]).toMatchObject({ etat: "a_envoyer", dernierCode: "429" });
  });

  it("opposition venue après le geste : rien ne part, la ligne se lit comme envoyée", async () => {
    const p = await contact(a, { nom: "Tardive", email: `t-${essai}@exemple.test` });
    await transmettreContact(a, p, true);
    await prisma.apporteurListeInterlocuteur.update({
      where: { id: p },
      data: { bloqueLe: new Date() },
    });
    await passer();
    expect(envois).toHaveLength(0);
    expect((await lignes(p))[0]).toMatchObject({ etat: "envoyee", dernierCode: "opposee" });
  });

  it("apporteur résilié, ou fiche effacée : rien ne part", async () => {
    const x = await apporteur("Sorti");
    const p = await contact(x, { nom: "Parti", email: `s-${essai}@exemple.test` });
    await transmettreContact(x, p, true);
    await prisma.apporteurReseau.update({ where: { id: x }, data: { resilieAt: new Date() } });
    const q = await contact(a, { nom: "Effacée", email: `ef-${essai}@exemple.test` });
    await transmettreContact(a, q, true);
    await effacerPersonne(a, q);
    let parti = 0;
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => {
      if (String(init.body).includes(x) || String(init.body).includes(q)) parti++;
      return recu("queued")();
    });
    await passer();
    expect(parti).toBe(0);
    expect((await lignes(q))[0]).toMatchObject({ chargeChiffree: "[effacé]", etat: "retiree" });
  });
});
