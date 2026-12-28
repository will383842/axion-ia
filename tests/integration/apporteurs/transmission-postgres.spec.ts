/**
 * « Transmettre à Axion-IA.com » (lot 10-E2) sur un vrai PostgreSQL : copie figée, accord exigé,
 * 50 par jour, deux apporteurs, envoi signé et rejoué à l'identique, opposition, effacement. Rien ne
 * part si un réglage est éteint ou si les retours du CRM ne peuvent pas être reçus. CRM simulé ; ne
 * tourne que sur une base jetable ; données inventées.
 */
// @vitest-environment node

import { createHash, createHmac, randomUUID } from "node:crypto";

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
  DOUBLE_CLIC_MS,
  PLAFOND_PAR_JOUR,
  suiviDesTransmissions,
  transmettreContact,
} from "@/features/apporteurs-reseau/carnet/transmission";
import { viderListeEtCarnet } from "@/lib/rgpd-erase";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { parseInboundPayload, processInboundEvent } from "@/server/crm-sync/inbound";
import { alertCrmSync } from "@/server/crm-sync/alerts";
import { balayerTransmissionsReseau } from "@/server/crm-sync/reseau-transmission";

const essai = randomUUID().slice(0, 8);
const REGLAGES = {
  APPORTEUR_CARNET_ENABLED: "true",
  APPORTEUR_CARNET_TRANSMISSION_ENABLED: "true",
  CRM_SYNC_ENABLED: "true",
  CRM_SYNC_RESEAU_ENABLED: "true",
  SITE_SYNC_HMAC_SECRET: "z".repeat(40),
  CRM_INBOUND_RESEAU_ENABLED: "true",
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
  saisie: { nom: string; prenom?: string; email?: string; telephone?: string },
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

/** Le même geste refait plus tard, hors de la fenêtre du double clic. */
const redemander = (apporteurId: string, personneId: string) =>
  transmettreContact(apporteurId, personneId, true, new Date(Date.now() + DOUBLE_CLIC_MS + 1000));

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
    // Double clic : même réponse, rien de plus ; plus tard : déjà transmis.
    expect(await transmettreContact(a, p, true)).toBe("transmis");
    expect(await redemander(a, p)).toBe("dejaTransmis");
    expect(await lignes(p)).toHaveLength(1);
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
    // L'écran ne dit pas « en attente » sans fin, ni que quelque chose est parti.
    expect((await suiviDesTransmissions(a, new Map())).get(p)).toMatchObject({
      etat: "echec",
      dejaParti: false,
    });
    const q = await contact(b, { nom: "Attend", email: `q-${essai}@exemple.test` });
    await transmettreContact(b, q, true);
    reponse = () => new Response(JSON.stringify({ erreur: "plafond" }), { status: 429 });
    await passer();
    await passer();
    expect(envois).toHaveLength(2);
    expect((await lignes(q))[0]).toMatchObject({ etat: "a_envoyer", dernierCode: "429" });
  });

  // D9 : le CRM ne connaît pas (encore) l'apporteur, ou ne le tient pas pour actif. Rien de définitif.
  it.each([
    ["apporteur_inconnu", "422_inconnu"],
    ["apporteur_inactif", "422_inactif"],
  ])("422 %s : réessayé plus tard à l'identique, espacé, puis signalé", async (motif, code) => {
    const p = await contact(a, { nom: "Absent", email: `${motif}-${essai}@exemple.test` });
    await transmettreContact(a, p, true);
    vi.mocked(alertCrmSync).mockClear();
    const signalements = () =>
      vi
        .mocked(alertCrmSync)
        .mock.calls.filter(([x]) => x.nature === "transmission_apporteur_absent").length;
    reponse = () => new Response(JSON.stringify({ erreur: motif }), { status: 422 });
    const t0 = Date.now();
    const a_ = (minutes: number) => balayerTransmissionsReseau(new Date(t0 + minutes * 60_000));
    await a_(0);
    expect((await lignes(p))[0]).toMatchObject({ etat: "a_envoyer", dernierCode: code });
    // Ni « échec » à l'écran, ni alerte dès le premier refus.
    expect((await suiviDesTransmissions(a, new Map())).get(p)?.etat).toBe("attente");
    expect(signalements()).toBe(0);
    await a_(14);
    expect(envois).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 1100));
    await a_(16);
    expect(envois).toHaveLength(2);
    const [un, deux] = envois as [Envoi, Envoi];
    expect(deux.corps).toBe(un.corps);
    expect(deux.entetes["Idempotency-Key"]).toBe(un.entetes["Idempotency-Key"]);
    expect(deux.entetes["X-Partners-Timestamp"]).not.toBe(un.entetes["X-Partners-Timestamp"]);
    expect(deux.entetes["X-Partners-Signature"]).not.toBe(un.entetes["X-Partners-Signature"]);
    // Le deuxième essai attend deux fois plus.
    await a_(25);
    expect(envois).toHaveLength(2);
    // Trois jours sans succès : l'équipe est prévenue, la ligne reste à envoyer.
    await prisma.apporteurTransmission.updateMany({
      where: { interlocuteurId: p },
      data: { creeLe: new Date(t0 - 4 * 86_400_000) },
    });
    await a_(2 * 24 * 60);
    expect(signalements()).toBe(1);
    expect((await lignes(p))[0]).toMatchObject({ etat: "a_envoyer", dernierCode: code });
    reponse = recu("queued");
    await a_(4 * 24 * 60);
    expect((await lignes(p))[0]).toMatchObject({ etat: "envoyee", dernierCode: "queued" });
  });

  // D13 : un 429 sans motif vise le canal, pour un instant seulement.
  it("429 sans motif : une minute d'attente, pas une heure", async () => {
    const p = await contact(a, { nom: "Pressé", email: `429-${essai}@exemple.test` });
    await transmettreContact(a, p, true);
    reponse = () => new Response("{}", { status: 429 });
    const t0 = Date.now();
    expect((await balayerTransmissionsReseau(new Date(t0))).arret).toBe("429");
    await balayerTransmissionsReseau(new Date(t0 + 30_000));
    expect(envois).toHaveLength(1);
    reponse = recu("queued");
    await balayerTransmissionsReseau(new Date(t0 + 90_000));
    expect(envois).toHaveLength(2);
    expect((await lignes(p))[0]).toMatchObject({ etat: "envoyee" });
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
    expect((await lignes(p))[0]).toMatchObject({
      etat: "envoyee",
      dernierCode: "retenue",
      chargeChiffree: "[effacé]",
    });
  });

  const close = { etat: "envoyee", dernierCode: "retenue" };
  const registre = (email: string, plus: { effacementDemandeLe?: Date } = {}) =>
    prisma.emailOpposition.create({
      data: { emailHash: hashEmailForLookup(email)!, source: "essai", ...plus },
    });
  /** Un numéro inventé, propre à ce passage. */
  const numero = (i: number) => `06${parseInt(essai, 16).toString().slice(-6)}${i}0`;

  it.each([
    ["opposition", {}],
    ["demande d'effacement", { effacementDemandeLe: new Date() }],
  ])("%s au registre après le geste, par l'adresse : rien ne part", async (cas, plus) => {
    const email = `reg-${cas.length}-${essai}@exemple.test`;
    const p = await contact(a, { nom: "Registre", email });
    await transmettreContact(a, p, true);
    await registre(email, plus);
    await passer();
    expect(envois).toHaveLength(0);
    expect((await lignes(p))[0]).toMatchObject(close);
  });

  it.each([
    ["opposition", {}],
    ["demande d'effacement", { effacementDemandeLe: new Date() }],
  ])(
    "%s par adresse, contact transmis avec le seul numéro : retrouvée, rien ne part",
    async (cas, plus) => {
      const email = `num-${cas.length}-${essai}@exemple.test`;
      const telephone = numero(cas.length % 10);
      await contact(b, { nom: `Numéro${cas.length}`, email, telephone });
      const p = await contact(a, { nom: `numero${cas.length}`, telephone });
      await transmettreContact(a, p, true);
      await registre(email, plus);
      await passer();
      expect(envois).toHaveLength(0);
      expect((await lignes(p))[0]).toMatchObject(close);
    },
  );

  it("fiche bloquée au même numéro chez un autre : retenue ; un collègue au standard part", async () => {
    const telephone = numero(7);
    const bloquee = await contact(b, { nom: "Standard", telephone });
    await prisma.apporteurListeInterlocuteur.update({
      where: { id: bloquee },
      data: { bloqueLe: new Date() },
    });
    // Saisies APRÈS l'opposition : ces fiches-là ne sont pas datées « bloquées ».
    const meme = await contact(a, { nom: "Standard", telephone });
    const collegue = await contact(a, { nom: "Collègue", telephone });
    await transmettreContact(a, meme, true);
    await transmettreContact(a, collegue, true);
    await passer();
    expect(envois).toHaveLength(1);
    expect((await lignes(meme))[0]).toMatchObject(close);
    expect((await lignes(collegue))[0]).toMatchObject({ dernierCode: "queued" });
  });

  const bloquer = (id: string) =>
    prisma.apporteurListeInterlocuteur.update({ where: { id }, data: { bloqueLe: new Date() } });

  it("effacement EXÉCUTÉ par l'adresse : l'autre fiche, au seul numéro, ne part pas ensuite", async () => {
    const email = `exec-${essai}@exemple.test`;
    const telephone = numero(3);
    await contact(b, { nom: "Exécutée", email, telephone });
    const p = await contact(a, { nom: "Exécutée", telephone });
    const collegue = await contact(a, { nom: "Voisine", telephone });
    await transmettreContact(a, p, true);
    await transmettreContact(a, collegue, true);
    await registre(email, { effacementDemandeLe: new Date() });
    await viderListeEtCarnet({ emailHash: hashEmailForLookup(email)! });
    await passer();
    expect((await lignes(p))[0]).toMatchObject(close);
    expect((await lignes(collegue))[0]).toMatchObject({ dernierCode: "queued" });
    // Datée seulement : la saisie de l'autre apporteur reste.
    const autre = await prisma.apporteurListeInterlocuteur.findUniqueOrThrow({ where: { id: p } });
    expect(autre).toMatchObject({ effaceLe: null });
    expect(decryptPii(autre.nom)).toBe("Exécutée");
  });

  it.each([
    ["d'un bloc", { nom: "Jean Dupond" }],
    ["inversé", { nom: "Jean", prenom: "Dupond" }],
    ["initiale", { nom: "Dupond", prenom: "J." }],
  ])("nom noté %s, même numéro : retenue, copies gardées", async (cas, saisie) => {
    const telephone = numero(cas.length % 10);
    const p = await contact(a, { ...saisie, telephone });
    await transmettreContact(a, p, true);
    const [avant] = await lignes(p);
    await bloquer(await contact(b, { nom: "Dupond", prenom: "Jean", telephone }));
    await passer();
    expect(envois).toHaveLength(0);
    expect((await lignes(p))[0]).toMatchObject({ ...close, chargeChiffree: avant!.chargeChiffree });
  });

  it("adresse corrigée après le geste, la nouvelle est au registre : rien ne part", async () => {
    const neuve = `neuve-${essai}@exemple.test`;
    const p = await contact(a, { nom: "Corrigée", email: `vieille-${essai}@exemple.test` });
    await transmettreContact(a, p, true);
    await modifierPersonne(a, p, { nom: "Corrigée", email: neuve });
    await registre(neuve);
    await passer();
    expect(envois).toHaveLength(0);
  });

  it("une fiche au nom illisible au même numéro n'arrête pas le passage", async () => {
    const telephone = numero(4);
    const abimee = await contact(b, { nom: "Abîmée", telephone });
    const { nom } = await prisma.apporteurListeInterlocuteur.findUniqueOrThrow({
      where: { id: abimee },
    });
    const ecrire = (v: string | null) =>
      prisma.apporteurListeInterlocuteur.update({ where: { id: abimee }, data: { nom: v } });
    await ecrire(nom!.slice(0, -4) + (nom!.endsWith("0000") ? "1111" : "0000"));
    const p = await contact(a, { nom: "Saine", telephone });
    await transmettreContact(a, p, true);
    const bilan = await passer();
    await ecrire(nom);
    expect(bilan.arret).toBeNull();
    expect((await lignes(p))[0]).toMatchObject({ etat: "envoyee", dernierCode: "queued" });
  });

  it("contrat terminé : close pour de bon, copie gardée ; une autre continue de partir", async () => {
    const x = await apporteur("Terminé");
    const p = await contact(x, { nom: "Gardé", email: `g-${essai}@exemple.test` });
    await transmettreContact(x, p, true);
    const q = await contact(a, { nom: "Autre", email: `au-${essai}@exemple.test` });
    await transmettreContact(a, q, true);
    const [avant] = await lignes(p);
    await prisma.apporteurReseau.update({
      where: { id: x },
      data: { statut: "resilie", resilieAt: new Date(Date.now() - 1000) },
    });
    vi.mocked(alertCrmSync).mockClear();
    const bilan = await passer();
    expect(bilan).toMatchObject({ terminees: 1, refus: 0 });
    expect((await lignes(p))[0]).toMatchObject({
      etat: "a_envoyer",
      dernierCode: "fige_contrat_termine",
      chargeChiffree: avant!.chargeChiffree,
      effaceLe: null,
    });
    expect((await lignes(q))[0]).toMatchObject({ etat: "envoyee" });
    expect(alertCrmSync).not.toHaveBeenCalled();
    // Contrat rouvert par mégarde : la ligne close ne repart pas.
    await prisma.apporteurReseau.update({
      where: { id: x },
      data: { statut: "signe", resilieAt: null },
    });
    await passer();
    expect(envois).toHaveLength(1);
  });

  it("contrat qui prend fin pendant le passage : la ligne suivante ne part pas", async () => {
    const x = await apporteur("Pendant");
    const y = await apporteur("Premier");
    const p = await contact(y, { nom: "Avant", email: `av-${essai}@exemple.test` });
    await transmettreContact(y, p, true);
    const q = await contact(x, { nom: "Après", email: `ap-${essai}@exemple.test` });
    await transmettreContact(x, q, true);
    const partis: string[] = [];
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => {
      partis.push(String(init.body));
      await prisma.apporteurReseau.update({ where: { id: x }, data: { resilieAt: new Date() } });
      return recu("queued")();
    });
    await passer();
    expect(partis.filter((c) => c.includes(x))).toHaveLength(0);
    expect((await lignes(q))[0]).toMatchObject({
      etat: "a_envoyer",
      dernierCode: "fige_contrat_termine",
    });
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

describe("relecture 5443-A", () => {
  const sha = (v: string) => createHash("sha256").update(v).digest("hex");

  it("huit clics en même temps : une seule copie, un seul envoi", async () => {
    const p = await contact(a, { nom: "Clics", email: `cl-${essai}@exemple.test` });
    const r = await Promise.all(Array.from({ length: 8 }, () => transmettreContact(a, p, true)));
    expect(r.filter((x) => x === "transmis")).toHaveLength(8);
    expect(await lignes(p)).toHaveLength(1);
    await passer();
    expect(envois).toHaveLength(1);
  });

  it("rafale : jamais plus de 50, même en parallèle", async () => {
    const x = await apporteur("Rafale");
    const ps = [];
    for (let i = 0; i < 55; i++)
      ps.push(await contact(x, { nom: `R${i}`, email: `ra${i}-${essai}@exemple.test` }));
    const r = await Promise.all(ps.map((p) => transmettreContact(x, p, true)));
    expect(r.filter((v) => v === "transmis")).toHaveLength(PLAFOND_PAR_JOUR);
    await prisma.apporteurTransmission.updateMany({
      where: { apporteurId: x },
      data: { etat: "retiree" },
    });
  });

  it("effacer pendant le geste : aucune copie ne survit", async () => {
    for (let i = 0; i < 100; i++) {
      const p = await contact(a, { nom: "Course", email: `co${i}-${essai}@exemple.test` });
      await prisma.apporteurTransmission.updateMany({
        where: { apporteurId: a },
        data: { creeLe: new Date(0) },
      });
      await Promise.all([
        transmettreContact(a, p, true),
        new Promise((r) => setTimeout(r, i % 12)).then(() => effacerPersonne(a, p)),
      ]);
      expect((await lignes(p)).filter((t) => t.effaceLe === null)).toHaveLength(0);
    }
  }, 60_000);

  it("correction annulée (A, B, puis A) : la dernière version repart", async () => {
    const [un, deux] = [`ab1-${essai}@exemple.test`, `ab2-${essai}@exemple.test`];
    const p = await contact(b, { nom: "Retour", email: un });
    expect(await transmettreContact(b, p, true)).toBe("transmis");
    await modifierPersonne(b, p, { nom: "Retour", email: deux });
    expect(await transmettreContact(b, p, true)).toBe("transmis");
    await modifierPersonne(b, p, { nom: "Retour", email: un });
    expect(await transmettreContact(b, p, true)).toBe("transmis");
    // Trois copies : sans ce compte, la fenêtre du double clic répondrait « transmis » sans rien figer.
    expect(await lignes(p)).toHaveLength(3);
    expect(await redemander(b, p)).toBe("dejaTransmis");
  });

  it("personne opposée : les copies déjà parties sont vidées aussi, l'écran ne change pas", async () => {
    const email = `op-${essai}@exemple.test`;
    const p = await contact(a, { nom: "Deux", email });
    await transmettreContact(a, p, true);
    await passer();
    await modifierPersonne(a, p, { nom: "Deux", email, telephone: "06 11 22 33 44" });
    await transmettreContact(a, p, true);
    reponse = recu("opposee");
    await passer();
    expect((await lignes(p)).map((t) => t.chargeChiffree)).toEqual(["[effacé]", "[effacé]"]);
    expect((await suiviDesTransmissions(a, new Map())).get(p)?.etat).toBe("transmis");
  });

  it("opposition connue pendant qu'une copie attend : les copies parties sont vidées, l'attente ne lit pas « échec »", async () => {
    const [un, deux] = [`rc1-${essai}@exemple.test`, `rc2-${essai}@exemple.test`];
    const p = await contact(a, { nom: "Avis", email: un });
    await transmettreContact(a, p, true);
    await passer();
    await modifierPersonne(a, p, { nom: "Avis", email: deux });
    await transmettreContact(a, p, true);
    await prisma.apporteurListeInterlocuteur.update({
      where: { id: p },
      data: { bloqueLe: new Date() },
    });
    envois = [];
    await passer();
    expect(envois).toHaveLength(0);
    expect((await suiviDesTransmissions(a, new Map())).get(p)?.etat).toBe("transmis");
    expect((await lignes(p)).map((t) => t.chargeChiffree)).toEqual(["[effacé]", "[effacé]"]);
  });

  it("réponse « opposee » : la copie est vidée, l'écran ne change pas", async () => {
    const p = await contact(a, { nom: "Refus", email: `re-${essai}@exemple.test` });
    await transmettreContact(a, p, true);
    reponse = recu("opposee");
    await passer();
    expect((await lignes(p))[0]).toMatchObject({ etat: "envoyee", chargeChiffree: "[effacé]" });
    expect((await suiviDesTransmissions(a, new Map())).get(p)?.etat).toBe("transmis");
  });

  it("retenue par le site (registre) : se lit « pris en compte » le lendemain, comme les autres", async () => {
    const email = `rg-${essai}@exemple.test`;
    const p = await contact(a, { nom: "Registre", email });
    await transmettreContact(a, p, true);
    await prisma.emailOpposition.create({
      data: { emailHash: hashEmailForLookup(email)!, source: "essai" } as never,
    });
    await passer();
    expect(envois).toHaveLength(0);
    const { envoyeeLe } = (await lignes(p))[0]!;
    const lire = async (le: Date) => (await suiviDesTransmissions(a, new Map(), le)).get(p)?.etat;
    expect(await lire(envoyeeLe!)).toBe("transmis");
    expect(await lire(new Date(envoyeeLe!.getTime() + 3 * 86_400_000))).toBe("pris");
  });

  it("adresse changée après l'envoi : le refus et l'effacement suivent la copie", async () => {
    const [avant, apres] = [`av-${essai}@exemple.test`, `ap-${essai}@exemple.test`];
    const p = await contact(a, { nom: "Change", email: avant });
    await transmettreContact(a, p, true);
    await passer();
    await modifierPersonne(a, p, { nom: "Change", email: apres });
    await processInboundEvent({
      event_id: randomUUID(),
      event_type: "consent_optout",
      email_hash: sha(avant),
      subject_ref: `site:transmission:${(await lignes(p))[0]!.id}`,
      scope: "business",
      origin: "crm",
      occurred_at: new Date().toISOString(),
    });
    expect(
      await prisma.emailOpposition.count({ where: { emailHash: hashEmailForLookup(avant)! } }),
    ).toBe(1);
    await viderListeEtCarnet({ emailHash: hashEmailForLookup(avant)! });
    expect((await lignes(p))[0]).toMatchObject({ chargeChiffree: "[effacé]", etat: "retiree" });
  });

  it("effacement demandé par l'apporteur : rien de lui ne part", async () => {
    const x = await apporteur("Ecarte");
    const p = await contact(x, { nom: "N", email: `ec-${essai}@exemple.test` });
    await transmettreContact(x, p, true);
    await prisma.emailOpposition.create({
      data: {
        emailHash: hashEmailForLookup(`tr-Ecarte-${essai}@exemple.test`)!,
        source: "essai",
        effacementDemandeLe: new Date(),
      } as never,
    });
    let parti = 0;
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => {
      if (String(init.body).includes(x)) parti++;
      return recu("queued")();
    });
    await passer();
    expect(parti).toBe(0);
    expect((await lignes(p))[0]).toMatchObject({ etat: "a_envoyer", essais: 0 });
  });

  it("non contresigné : rien ne part ; réception fermée : aucun geste", async () => {
    const x = await apporteur("Attente");
    const p = await contact(x, { nom: "N", email: `nc-${essai}@exemple.test` });
    await transmettreContact(x, p, true);
    await prisma.apporteurReseau.update({ where: { id: x }, data: { signeParSocieteAt: null } });
    await passer();
    expect((await lignes(p))[0]).toMatchObject({ etat: "a_envoyer", essais: 0 });
    delete process.env["CRM_INBOUND_RESEAU_ENABLED"];
    expect(await transmettreContact(x, p, true)).toBe("indisponible");
  });
});
