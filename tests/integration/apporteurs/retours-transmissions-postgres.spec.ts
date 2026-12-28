/**
 * Retours du CRM sur un contact transmis (lot 10-E1) sur un vrai PostgreSQL : opposition, effacement
 * colonne par colonne sans aucune suppression, accusé neutre. Ne tourne que sur une base jetable.
 */
// @vitest-environment node

import { createHash, randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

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
  process.env["APPORTEUR_CARNET_ENABLED"] = "true";
});
vi.mock("server-only", () => ({}));

import {
  ajouterEntreprise,
  ajouterPersonne,
  lireCarnet,
  modifierPersonne,
} from "@/features/apporteurs-reseau/carnet/service";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { parseInboundPayload, processInboundEvent } from "@/server/crm-sync/inbound";

let a: string;
let b: string;
const evenements: string[] = [];
const adresses: string[] = [];

const sha = (v: string) => createHash("sha256").update(v.toLowerCase()).digest("hex");

async function apporteur(): Promise<string> {
  const marque = randomUUID();
  const { id } = await prisma.apporteurReseau.create({
    data: {
      prenom: "Prénom",
      nom: "Nom",
      email: `inv-${marque}@exemple.invalid`,
      emailHash: createHash("sha256").update(marque).digest("hex"),
    },
    select: { id: true },
  });
  return id;
}

/** Une fiche et sa transmission, posée à la main : l'écriture des transmissions est le lot 10-E2. */
type Saisie = { nom?: string; prenom?: string; email?: string; telephone?: string };

/** Une fiche notée dans un carnet, jamais transmise. */
async function notee(apporteurId: string, saisie: Saisie) {
  const e = await ajouterEntreprise(apporteurId, { entreprise: `Atelier ${randomUUID()}` });
  if (!e.ok) throw new Error(e.refus);
  const p = await ajouterPersonne(apporteurId, e.id, { nom: "Dupuis", ...saisie });
  if (!p.ok) throw new Error(p.refus);
  return { entreprise: e.id, fiche: p.id };
}

async function transmise(apporteurId: string, saisie: Saisie) {
  const { entreprise, fiche } = await notee(apporteurId, saisie);
  const { id } = await prisma.apporteurTransmission.create({
    data: {
      apporteurId,
      listeId: entreprise,
      interlocuteurId: fiche,
      chargeChiffree: "copie",
      empreinte: "a".repeat(64),
      attesteInformationArt13: true,
      etat: "envoyee",
      eventId: randomUUID(),
    },
    select: { id: true },
  });
  return { transmission: id, fiche };
}

async function retour(type: string, transmission: string, emailHash?: string | null) {
  const event_id = randomUUID();
  evenements.push(event_id);
  const accuse = type === "reseau_enrichissement_pris_en_compte";
  const corps = parseInboundPayload({
    schema_version: 1,
    event_id,
    event_type: type,
    subject_ref: `site:transmission:${transmission}`,
    origin: "crm",
    occurred_at: "2026-12-22T05:00:00+00:00",
    ...(accuse ? {} : { person_key: null, email_hash: emailHash ?? null, scope: "business" }),
  });
  if (!corps) throw new Error("contrat refusé");
  return { corps, issue: (await processInboundEvent(corps)).outcome };
}

const fiche = (id: string) =>
  prisma.apporteurListeInterlocuteur.findUniqueOrThrow({ where: { id } });
const copie = (id: string) => prisma.apporteurTransmission.findUniqueOrThrow({ where: { id } });
const adresse = () => {
  const v = `contact-${randomUUID()}@exemple.invalid`;
  adresses.push(v);
  return v;
};

beforeAll(async () => {
  [a, b] = [await apporteur(), await apporteur()];
});

/** Les traces du carnet posées chez un apporteur, pour un geste. */
const traces = async (apporteurId: string, action: "opposition_crm" | "effacement_crm") =>
  (
    await prisma.activityLog.findMany({
      where: { targetId: apporteurId, action: `apporteur.carnet.${action}` },
      select: { changes: true },
    })
  ).map((l) => l.changes as { transmissionId?: string; personneId?: string });

afterAll(async () => {
  const ou = { apporteurId: { in: [a, b] } };
  await prisma.activityLog.deleteMany({ where: { targetId: { in: [a, b] } } });
  await prisma.apporteurTransmission.deleteMany({ where: ou });
  await prisma.apporteurListeInterlocuteur.deleteMany({ where: ou });
  await prisma.apporteurListe.deleteMany({ where: ou });
  await prisma.apporteurReseau.deleteMany({ where: { id: { in: [a, b] } } });
  await prisma.crmInboundEvent.deleteMany({ where: { eventId: { in: evenements } } });
  await prisma.emailOpposition.deleteMany({
    where: { emailHash: { in: adresses.map((x) => hashEmailForLookup(x)!) } },
  });
});

describe("retours du CRM sur un contact transmis", () => {
  it("opposition d'une personne connue par son seul téléphone : bloquée, rien de visible ne change", async () => {
    const t = await transmise(a, { telephone: "0600000001" });
    const autre = await transmise(b, { telephone: "0600000002" });
    const avant = await lireCarnet(a);

    const { corps, issue } = await retour("consent_optout", t.transmission);
    expect(issue).toBe("applied");
    expect((await fiche(t.fiche)).bloqueLe).not.toBeNull();
    expect((await fiche(autre.fiche)).bloqueLe).toBeNull();
    expect(await lireCarnet(a)).toEqual(avant);
    expect((await copie(t.transmission)).etat).toBe("envoyee");

    const journal = await prisma.crmInboundEvent.findUniqueOrThrow({
      where: { eventId: corps.event_id },
    });
    expect(journal).toMatchObject({ outcome: "applied", emailHash: "" });

    const date = (await fiche(t.fiche)).bloqueLe;
    expect((await processInboundEvent(corps)).outcome).toBe("duplicate");
    expect((await fiche(t.fiche)).bloqueLe).toEqual(date);
  });

  it("opposition avec adresse : l'adresse est opposée et chaque carnet qui la porte est bloqué", async () => {
    const email = adresse();
    const t = await transmise(a, { email });
    const chezB = await transmise(b, { email });
    await retour("consent_optout", t.transmission, sha(email));
    expect((await fiche(chezB.fiche)).bloqueLe).not.toBeNull();
    const opposee = await prisma.emailOpposition.findUnique({
      where: { emailHash: hashEmailForLookup(email)! },
    });
    expect(opposee).toMatchObject({ source: "crm-optout", crmEnAttenteDepuis: null });
  });

  it("effacement : champs vidés, lignes datées et gardées, l'autre personne intacte", async () => {
    const email = adresse();
    const t = await transmise(a, { email, telephone: "0600000003" });
    const chezB = await transmise(b, { email });
    const autre = await transmise(b, { email: adresse() });
    await retour("erasure", t.transmission, sha(email));
    for (const x of [t, chezB]) {
      const f = await fiche(x.fiche);
      expect(f).toMatchObject({
        nom: null,
        emailChiffre: null,
        telephoneChiffre: null,
        emailHash: null,
        phoneHash: null,
      });
      expect(f.effaceLe).not.toBeNull();
      expect(await copie(x.transmission)).toMatchObject({
        chargeChiffree: "[effacé]",
        etat: "retiree",
      });
    }
    expect((await fiche(autre.fiche)).effaceLe).toBeNull();
  });

  it("effacement sans adresse : la seule fiche désignée", async () => {
    const t = await transmise(a, { telephone: "0600000004" });
    expect((await retour("erasure", t.transmission)).issue).toBe("applied");
    expect((await fiche(t.fiche)).effaceLe).not.toBeNull();
  });

  it("accusé neutre : daté une fois ; une transmission effacée ne change pas", async () => {
    const t = await transmise(a, { telephone: "0600000005" });
    expect((await retour("reseau_enrichissement_pris_en_compte", t.transmission)).issue).toBe(
      "applied",
    );
    expect(await copie(t.transmission)).toMatchObject({
      etat: "prise_en_compte",
      priseEnCompteLe: new Date("2026-12-22T05:00:00Z"),
    });
    const u = await transmise(a, { telephone: "0600000006" });
    await retour("erasure", u.transmission);
    await retour("reseau_enrichissement_pris_en_compte", u.transmission);
    expect((await copie(u.transmission)).etat).toBe("retiree");
  });

  it("transmission inconnue : consignée sans correspondance, aucun carnet touché", async () => {
    const t = await transmise(a, { telephone: "0600000007" });
    const inconnue = randomUUID();
    expect((await retour("consent_optout", inconnue)).issue).toBe("no_match");
    expect((await retour("reseau_enrichissement_pris_en_compte", inconnue)).issue).toBe("no_match");
    expect((await fiche(t.fiche)).bloqueLe).toBeNull();
  });

  it("adresse partagée : effacer une personne n'efface pas son collègue", async () => {
    const email = adresse();
    const dupuis = await transmise(a, { email });
    const collegueA = await notee(a, { nom: "Martin", email });
    const collegueB = await transmise(b, { nom: "Martin", email });
    const prenomSeul = await notee(b, { prenom: "Claude", email });
    const memeB = await notee(b, { email });
    await retour("erasure", dupuis.transmission, sha(email));
    for (const x of [dupuis, memeB]) expect((await fiche(x.fiche)).effaceLe).not.toBeNull();
    for (const x of [collegueA, collegueB, prenomSeul])
      expect((await fiche(x.fiche)).effaceLe).toBeNull();
    expect((await copie(collegueB.transmission)).etat).toBe("envoyee");
  });

  it("même nom et même numéro chez un autre apporteur : bloquée puis vidée, pas le collègue", async () => {
    const telephone = "0611000001";
    const t = await transmise(a, { telephone });
    const meme = await notee(b, { telephone });
    const collegue = await notee(b, { nom: "Martin", telephone });
    await retour("consent_optout", t.transmission);
    expect((await fiche(meme.fiche)).bloqueLe).not.toBeNull();
    expect((await fiche(collegue.fiche)).bloqueLe).toBeNull();
    await retour("erasure", t.transmission);
    expect((await fiche(meme.fiche)).effaceLe).not.toBeNull();
    expect((await fiche(collegue.fiche)).effaceLe).toBeNull();
  });

  it("fiche renommée après l'envoi : le remplaçant noté ailleurs reste intact", async () => {
    const telephone = "0611000009";
    const t = await transmise(a, { telephone });
    const remplacant = await notee(b, { nom: "Martin", telephone });
    expect(await modifierPersonne(a, t.fiche, { nom: "Martin", telephone })).toMatchObject({
      ok: true,
    });
    await retour("consent_optout", t.transmission);
    await retour("erasure", t.transmission);
    expect(await fiche(remplacant.fiche)).toMatchObject({ bloqueLe: null, effaceLe: null });
    expect((await fiche(t.fiche)).effaceLe).not.toBeNull();
  });

  it("chaque fiche modifiée est tracée, chez l'apporteur qui la porte", async () => {
    const email = adresse();
    const t = await transmise(a, { email });
    const chezB = await notee(b, { email });
    await retour("consent_optout", t.transmission, sha(email));
    expect(await traces(a, "opposition_crm")).toContainEqual({ transmissionId: t.transmission });
    expect(await traces(b, "opposition_crm")).toContainEqual({ personneId: chezB.fiche });
    await retour("erasure", t.transmission, sha(email));
    expect(await traces(a, "effacement_crm")).toContainEqual({ transmissionId: t.transmission });
    expect(await traces(b, "effacement_crm")).toContainEqual({ personneId: chezB.fiche });
  });

  it("second refus, nouvel événement : la première date de blocage reste", async () => {
    const t = await transmise(a, { telephone: "0611000002" });
    await retour("consent_optout", t.transmission);
    const premiere = new Date("2026-01-02T00:00:00Z");
    await prisma.apporteurListeInterlocuteur.update({
      where: { id: t.fiche },
      data: { bloqueLe: premiere },
    });
    expect((await retour("consent_optout", t.transmission)).issue).toBe("applied");
    expect((await fiche(t.fiche)).bloqueLe).toEqual(premiere);
  });

  it("transmission sans fiche désignée : sa copie est vidée et gardée", async () => {
    const t = await transmise(a, { telephone: "0611000003" });
    await prisma.apporteurTransmission.update({
      where: { id: t.transmission },
      data: { interlocuteurId: null },
    });
    await retour("erasure", t.transmission);
    const c = await copie(t.transmission);
    expect(c).toMatchObject({ chargeChiffree: "[effacé]", etat: "retiree" });
    expect(c.effaceLe).not.toBeNull();
  });
});
