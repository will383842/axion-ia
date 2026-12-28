/**
 * « Compléter une entreprise » sur un vrai PostgreSQL : deux apporteurs, une seule décision, export et
 * effacement colonne par colonne (l'auteur est détaché, la valeur d'une personne est vidée, aucune ligne
 * ne disparaît). Ne tourne que sur une base jetable ; données inventées.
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
});
vi.mock("server-only", () => ({}));

import { prisma } from "@/lib/prisma";
import {
  lireComplementsATraiter,
  lireMesComplements,
  PLAFOND_COMPLEMENTS_PAR_JOUR,
  proposerComplement,
  refuserComplement,
  validerComplement,
} from "@/features/apporteurs-reseau/completer/complements";
import { encryptPii } from "@/lib/pii-crypto";
import { eraseReseauApporteurForEmail } from "@/lib/rgpd-erase";
import { exporterReseauApporteurPour } from "@/lib/rgpd-reseau-apporteur";
import { hashEmailForLookup } from "@/lib/security/email-hash";

const DETACHE = "00000000-0000-0000-0000-000000000000";
const essai = randomUUID().slice(0, 8);
const mailApporteur = (n: string) => `completer-${n}-${essai}@exemple.test`;
const mailPersonne = `completer-personne-${essai}@exemple.test`;
let adminId: string;
let a: string;
let b: string;
let entreprise: string;

async function apporteur(n: string): Promise<string> {
  const email = mailApporteur(n);
  const r = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Test")!,
      nom: encryptPii(n)!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      signeParApporteurAt: new Date(),
      signeParSocieteAt: new Date(),
      contratSigneCle: `essai/${essai}/${n}.pdf`,
    },
    select: { id: true },
  });
  return r.id;
}

const lignes = () =>
  prisma.presentationComplement.findMany({
    where: { presentationId: entreprise },
    orderBy: { type: "asc" },
  });

beforeAll(async () => {
  const admin = await prisma.adminUser.create({
    data: {
      email: `completer-${essai}@exemple.test`,
      passwordHash: "x",
      role: "admin",
      name: "Essai",
    },
    select: { id: true },
  });
  adminId = admin.id;
  await prisma.communeGeo.createMany({
    data: ["Grenoble", "Lyon"].map((nom, i) => ({
      codeInsee: `9900${i}`,
      nom,
      codesPostaux: [],
      latitude: 0,
      longitude: 0,
      departement: "99",
      majAt: new Date(),
    })),
    skipDuplicates: true,
  });
  a = await apporteur("a");
  b = await apporteur("b");
  const p = await prisma.presentationEntreprise.create({
    data: {
      apporteurId: a,
      siren: "123456789",
      denomination: `Société Exemple ${essai}`,
      personneNom: encryptPii("Camille Exemple")!,
      personneEmail: encryptPii(mailPersonne)!,
      personneEmailHash: hashEmailForLookup(mailPersonne)!,
      statut: "reservee",
      recueAt: new Date(),
    },
    select: { id: true },
  });
  entreprise = p.id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

const proposer = (apporteurId: string, type: string, valeur: string) =>
  proposerComplement({ apporteurId, presentationId: entreprise, type, valeur });

describe("« Compléter » sur PostgreSQL", () => {
  it("l'autre apporteur ne propose rien sur cette entreprise", async () => {
    expect((await proposer(b, "ville", "Grenoble")).ok).toBe(false);
    expect(await lignes()).toHaveLength(0);
  });

  it("valeur chiffrée ; une seule proposition en attente par type", async () => {
    await expect(proposer(a, "ville", "Grenoble")).resolves.toEqual({ ok: true });
    // Double clic : la même valeur répond comme un succès, sans seconde ligne.
    await expect(proposer(a, "ville", "Grenoble")).resolves.toEqual({ ok: true });
    await expect(proposer(a, "ville", "Lyon")).resolves.toMatchObject({ message: "Déjà proposé." });
    await proposer(a, "code_postal", "38000");
    await proposer(a, "telephone", "01 23 45 67 89");
    const l = await lignes();
    expect(l).toHaveLength(3);
    for (const x of l) expect(x.valeur).not.toMatch(/Grenoble|38000|123456789/);
  });

  it("deux décisions au même instant : une seule, une seule ligne de journal", async () => {
    const ville = (await lignes()).find((x) => x.type === "ville")!;
    const r = await Promise.all([
      validerComplement(ville.id, adminId),
      refuserComplement(ville.id, adminId),
    ]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(await prisma.activityLog.count({ where: { targetId: ville.id } })).toBe(1);
    const apres = (await lignes()).find((x) => x.type === "ville")!;
    expect(apres.decideParId).toBe(adminId);
    expect(apres.emisLe).toBeNull();
    expect((await lireComplementsATraiter()).lignes.map((c) => c.id)).not.toContain(ville.id);
  });

  it("espace : chacun ne lit que ses entreprises et ses propositions", async () => {
    const deA = (await lireMesComplements(a))!;
    expect([...deA.keys()]).toEqual([entreprise]);
    expect(
      deA
        .get(entreprise)!
        .map((c) => c.type)
        .sort(),
    ).toEqual(["code_postal", "telephone", "ville"].sort());
    expect([...(await lireMesComplements(b))!.keys()]).toEqual([]);
  });

  it("plafond du jour : des envois simultanés ne le dépassent pas", async () => {
    const c = await apporteur("c");
    const ids = await Promise.all(
      Array.from({ length: PLAFOND_COMPLEMENTS_PAR_JOUR + 4 }, async (_, i) => {
        const p = await prisma.presentationEntreprise.create({
          data: {
            apporteurId: c,
            siren: String(200000000 + i),
            denomination: `Plafond ${essai} ${i}`,
            personneNom: encryptPii("Camille Exemple")!,
            personneEmail: encryptPii(`p${i}-${essai}@exemple.test`)!,
            statut: "reservee",
            recueAt: new Date(),
          },
          select: { id: true },
        });
        return p.id;
      }),
    );
    const r = await Promise.all(
      ids.map((presentationId) =>
        proposerComplement({
          apporteurId: c,
          presentationId,
          type: "code_postal",
          valeur: "38000",
        }),
      ),
    );
    expect(r.filter((x) => x.ok)).toHaveLength(PLAFOND_COMPLEMENTS_PAR_JOUR);
    expect(await prisma.presentationComplement.count({ where: { apporteurId: c } })).toBe(
      PLAFOND_COMPLEMENTS_PAR_JOUR,
    );
  });

  it("export : l'auteur voit ses propositions, l'autre apporteur rien, la personne sans l'auteur", async () => {
    const deA = await exporterReseauApporteurPour(mailApporteur("a"));
    expect(deA.apporteur?.complementsProposes?.map((c) => c.valeur)).toContain("Grenoble");
    const deB = await exporterReseauApporteurPour(mailApporteur("b"));
    expect(deB.apporteur?.complementsProposes).toBeUndefined();
    const dePersonne = await exporterReseauApporteurPour(mailPersonne);
    const complements = dePersonne.presenteePar[0]!.complements!;
    expect(complements).toHaveLength(3);
    expect(Object.keys(complements[0]!).sort()).toEqual(
      ["decideLe", "proposeLe", "statut", "type", "valeur"].sort(),
    );
  });

  it("un nom de personne n'est pas une commune", async () => {
    expect((await proposer(a, "ville", "Camille Exemple")).ok).toBe(false);
  });

  it("effacement de la personne en cours : la proposition attend, puis est refusée", async () => {
    const p = await prisma.presentationEntreprise.create({
      data: {
        apporteurId: a,
        siren: "987654321",
        denomination: `Verrou ${essai}`,
        personneNom: encryptPii("Camille Exemple")!,
        personneEmail: encryptPii(`verrou-${essai}@exemple.test`)!,
        statut: "reservee",
        recueAt: new Date(),
      },
      select: { id: true },
    });
    let proposition: ReturnType<typeof proposerComplement> | undefined;
    await prisma.$transaction(
      async (tx) => {
        await tx.presentationEntreprise.update({
          where: { id: p.id },
          data: { personneNom: "[erased-rgpd-art17]" },
        });
        // Lancée pendant que l'effacement n'est pas validé : elle lit encore l'ancien nom.
        proposition = proposerComplement({
          apporteurId: a,
          presentationId: p.id,
          type: "code_postal",
          valeur: "38000",
        });
        await new Promise((r) => setTimeout(r, 1_000));
      },
      { timeout: 10_000 },
    );
    await expect(proposition).resolves.toMatchObject({ ok: false });
    expect(await prisma.presentationComplement.count({ where: { presentationId: p.id } })).toBe(0);
  });

  it("effacement de l'auteur : détaché, en attente close, tout le reste intact", async () => {
    const avant = await lignes();
    await eraseReseauApporteurForEmail(mailApporteur("a"));
    const apres = await lignes();
    expect(apres).toHaveLength(avant.length);
    for (const [i, x] of apres.entries()) {
      const y = avant[i]!;
      const enAttente = y.statut === "propose";
      expect(x).toEqual({
        ...y,
        apporteurId: DETACHE,
        statut: enAttente ? "refuse" : y.statut,
        decideLe: enAttente ? expect.any(Date) : y.decideLe,
        updatedAt: expect.any(Date),
      });
    }
  });

  it("effacement de la personne présentée : valeurs vidées, aucune ligne supprimée", async () => {
    const avant = await lignes();
    await eraseReseauApporteurForEmail(mailPersonne);
    const apres = await lignes();
    expect(apres).toHaveLength(avant.length);
    for (const [i, x] of apres.entries())
      expect(x).toEqual({ ...avant[i]!, valeur: null, updatedAt: expect.any(Date) });
  });

  it("personne présentée effacée : plus aucune proposition possible sur cette entreprise", async () => {
    await prisma.presentationEntreprise.update({
      where: { id: entreprise },
      data: { apporteurId: b },
    });
    const avant = (await lignes()).length;
    expect((await proposer(b, "adresse", "12 rue Haute")).ok).toBe(false);
    expect(await lignes()).toHaveLength(avant);
  });
});
