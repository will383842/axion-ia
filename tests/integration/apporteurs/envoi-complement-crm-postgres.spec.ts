/**
 * Envoi au CRM des compléments sur un vrai PostgreSQL : deux passages en même temps, effacement entre
 * deux. CRM simulé ; ne tourne que sur une base jetable ; données inventées.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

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
  process.env["APPORTEUR_COMPLETER_ENABLED"] = "true";
  process.env["APPORTEUR_COMPLETER_ENVOI_ENABLED"] = "true";
  process.env["CRM_SYNC_ENABLED"] = "true";
  process.env["CRM_SYNC_RESEAU_ENABLED"] = "true";
  process.env["CRM_RESEAU_URL"] =
    "https://crm.exemple.invalid/api/internal/partners/v1/reseau-apporteur-synchro";
  process.env["CRM_RESEAU_KID"] = "kid-1";
  process.env["CRM_RESEAU_SECRET"] = "y".repeat(40);
});
vi.mock("server-only", () => ({}));

import { lireComplementsNonTransmis } from "@/features/apporteurs-reseau/completer/complements";
import { prisma } from "@/lib/prisma";
import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { balayerComplementsReseau } from "@/server/crm-sync/reseau-complement";

const essai = randomUUID().slice(0, 8);
const corps: string[] = [];
const cles: string[] = [];
let presentationId: string;
let apporteurId: string;

const complement = (type: string, valeur: string) =>
  prisma.presentationComplement.create({
    data: {
      presentationId,
      apporteurId,
      type,
      valeur: encryptPii(valeur),
      statut: "valide",
      decideLe: new Date(),
    },
    select: { id: true },
  });

beforeAll(async () => {
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const c = String(init.body);
    if (c.includes(apporteurId)) {
      corps.push(c);
      cles.push((init.headers as Record<string, string>)["Idempotency-Key"]!);
    }
    return new Response(JSON.stringify({ ok: true, resultat: "entreprise_inconnue" }), {
      status: 200,
    });
  });
  const email = `envoi-${essai}@exemple.test`;
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Test")!,
      nom: encryptPii("Envoi")!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      signeParApporteurAt: new Date(),
      signeParSocieteAt: new Date(),
      contratSigneCle: `essai/${essai}.pdf`,
    },
    select: { id: true },
  });
  apporteurId = a.id;
  await prisma.crmReseauSynchro.create({
    data: { apporteurId, emisLe: new Date(), acquitteLe: new Date() },
  });
  const p = await prisma.presentationEntreprise.create({
    data: {
      apporteurId,
      siren: "987654321",
      denomination: `Société Envoi ${essai}`,
      personneNom: encryptPii("Camille Exemple")!,
      personneEmail: encryptPii(`p-${essai}@exemple.test`)!,
      personneEmailHash: hashEmailForLookup(`p-${essai}@exemple.test`)!,
      statut: "reservee",
      recueAt: new Date(),
    },
    select: { id: true },
  });
  presentationId = p.id;
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await prisma.$disconnect();
});

describe("envoi des compléments sur PostgreSQL", () => {
  it("deux passages en même temps : un seul envoi, la plus récente seulement", async () => {
    const ancienne = await complement("code_postal", "38000");
    await new Promise((r) => setTimeout(r, 5));
    const recente = await complement("code_postal", "69000");
    await Promise.all([balayerComplementsReseau(new Date()), balayerComplementsReseau(new Date())]);
    expect(corps).toHaveLength(1);
    expect(corps[0]).toContain("69000");
    const lire = (id: string) => prisma.presentationComplement.findUniqueOrThrow({ where: { id } });
    expect((await lire(recente.id)).acquitteLe).not.toBeNull();
    expect((await lire(ancienne.id)).emisLe).toBeNull();
  });

  it("effacée : ne part pas", async () => {
    const l = await complement("telephone", "+33123456789");
    await prisma.presentationComplement.update({ where: { id: l.id }, data: { valeur: null } });
    corps.length = 0;
    await balayerComplementsReseau(new Date());
    expect(corps).toHaveLength(0);
  });

  it("fiche inconnue : nouvel essai 7 jours après, clé neuve, toujours acquittée", async () => {
    const l = await complement("page_linkedin", "https://www.linkedin.com/company/exemple");
    cles.length = 0;
    const t = Date.now();
    await balayerComplementsReseau(new Date(t));
    await balayerComplementsReseau(new Date(t + 8 * 24 * 60 * 60 * 1000));
    // La ligne « code_postal » déjà acquittée et inconnue repart aussi.
    expect(cles.filter((c) => c.startsWith(`site-rc:${l.id}`))).toEqual([
      `site-rc:${l.id}`,
      `site-rc:${l.id}:2`,
    ]);
    const lue = await prisma.presentationComplement.findUniqueOrThrow({ where: { id: l.id } });
    expect(lue.resultat).toBe("entreprise_inconnue:2");
    expect(lue.acquitteLe).not.toBeNull();
  });

  it("établissement : part avec son siret ; invalide : reste au site, lu en console", async () => {
    await prisma.presentationEtablissement.create({
      data: { presentationId, siret: "98765432100015" },
    });
    const l = await complement("adresse", "12 rue des Fleurs");
    corps.length = 0;
    await balayerComplementsReseau(new Date());
    const parti = corps.filter((c) => c.includes(l.id));
    expect(parti).toHaveLength(1);
    expect(parti[0]).toContain(`"siren":"987654321","siret":"98765432100015","complements"`);

    await prisma.presentationEtablissement.update({
      where: { presentationId },
      data: { siret: "98765432100016" },
    });
    const reste = await complement("ville", "Grenoble");
    corps.length = 0;
    await balayerComplementsReseau(new Date());
    expect(corps.filter((c) => c.includes(reste.id))).toHaveLength(0);
    const lues = await lireComplementsNonTransmis();
    expect(lues.find((c) => c.id === reste.id)).toMatchObject({ motif: "etablissement" });
  });

  it("effacement demandé par la personne présentée : close, rien d'envoyé, valeur gardée", async () => {
    const hash = hashEmailForLookup(`efface-${essai}@exemple.test`)!;
    await prisma.presentationEntreprise.update({
      where: { id: presentationId },
      data: { personneEmailHash: hash },
    });
    await prisma.emailOpposition.create({
      data: { emailHash: hash, source: "essai", effacementDemandeLe: new Date() },
    });
    const l = await complement("page_linkedin", "https://www.linkedin.com/company/autre");
    const t = await complement("telephone", "01 23 45 67 89");
    corps.length = 0;
    await balayerComplementsReseau(new Date());
    expect(corps).toHaveLength(0);
    for (const { id } of [l, t]) {
      const lue = await prisma.presentationComplement.findUniqueOrThrow({ where: { id } });
      expect(lue).toMatchObject({ dernierCode: "effacement" });
      expect(lue.refuseLe).not.toBeNull();
      expect(lue.valeur).not.toBeNull();
    }
  });
});
