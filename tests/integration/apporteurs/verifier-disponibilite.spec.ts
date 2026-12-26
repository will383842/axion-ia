/**
 * « Vérifier une entreprise » contre un VRAI Postgres (V3-01) : un cas par réponse, à deux
 * apporteurs. Données inventées. Base jetable seulement ; sans `DATABASE_URL`, ce fichier échoue.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const u = new URL(process.env["DATABASE_URL"] ?? "");
  const base = u.pathname.slice(1);
  if (
    !["localhost", "127.0.0.1", "postgres"].includes(u.hostname) ||
    !(/test/i.test(base) || base === "axion_ia_ci")
  )
    throw new Error("REFUS : ce test ne tourne que sur une base jetable.");
  process.env["PII_ENCRYPTION_KEY"] ||= "a".repeat(64);
});
vi.mock("server-only", () => ({}));

import { PrismaClient } from "../../../prisma/generated/client";
import { encryptPii } from "../../../src/lib/pii-crypto";
import { verifierDisponibilite } from "../../../src/features/apporteurs-reseau/verifier-disponibilite";

const prisma = new PrismaClient();
const JOUR = 86_400_000;
const apporteurs: string[] = [];

/** SIRET à clé de Luhn valide sur un SIREN tiré au sort. */
function siretNeuf(): string {
  const luhn = (base: string) => {
    for (let c = 0; c < 10; c += 1) {
      const n = `${base}${c}`;
      let somme = 0;
      for (let i = 0; i < n.length; i += 1) {
        let x = Number(n[n.length - 1 - i]);
        if (i % 2 === 1) x = x * 2 > 9 ? x * 2 - 9 : x * 2;
        somme += x;
      }
      if (somme % 10 === 0) return n;
    }
    throw new Error("Luhn");
  };
  const siren = luhn(String(10_000_000 + (parseInt(randomUUID().slice(0, 7), 16) % 80_000_000)));
  return luhn(`${siren}0001`);
}

async function apporteur(siren?: string): Promise<string> {
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Essai")!,
      nom: encryptPii("Verifier")!,
      email: encryptPii(`${randomUUID()}@exemple.invalid`)!,
      emailHash: randomUUID(),
      statut: "signe",
      denomination: `Verifier-10B-${randomUUID()}`,
      signatureApporteur: { version: "2.11" },
      ...(siren ? { siren } : {}),
    },
    select: { id: true },
  });
  apporteurs.push(a.id);
  return a.id;
}

async function declarer(
  apporteurId: string,
  siret: string,
  o: {
    statut?: "reservee" | "confirmee" | "terminee";
    reserveeJusquAt?: Date;
    echueAt?: Date;
  } = {},
) {
  const p = await prisma.presentationEntreprise.create({
    data: {
      apporteurId,
      siren: siret.slice(0, 9),
      statut: o.statut ?? "reservee",
      denomination: "Entreprise Inventée",
      personneNom: encryptPii("Personne")!,
      personneEmail: encryptPii("personne@exemple.invalid")!,
      recueAt: new Date(Date.now() - 100 * JOUR),
    },
    select: { id: true },
  });
  await prisma.presentationEtablissement.create({
    data: { presentationId: p.id, siret, entreprise: false },
  });
  await prisma.presentationReservation.create({
    data: {
      presentationId: p.id,
      regle: "reservation",
      reserveeJusquAt: o.reserveeJusquAt ?? new Date(Date.now() + 20 * JOUR),
      ...(o.echueAt ? { echueAt: o.echueAt } : {}),
    },
  });
}

let A = "";
let B = "";
beforeAll(async () => {
  A = await apporteur();
  B = await apporteur();
});
afterAll(async () => {
  const ids = (
    await prisma.presentationEntreprise.findMany({
      where: { apporteurId: { in: apporteurs } },
      select: { id: true },
    })
  ).map((p) => p.id);
  await prisma.presentationReservation.deleteMany({ where: { presentationId: { in: ids } } });
  await prisma.presentationEtablissement.deleteMany({ where: { presentationId: { in: ids } } });
  await prisma.presentationEntreprise.deleteMany({ where: { id: { in: ids } } });
  await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
  await prisma.$disconnect();
});

describe("verifierDisponibilite", () => {
  it("entreprise inconnue : disponible", async () => {
    expect(await verifierDisponibilite(A, siretNeuf())).toBe("disponible");
  });

  it("réservée par soi : « déjà à vous » ; pour un autre : « non disponible »", async () => {
    const s = siretNeuf();
    await declarer(A, s);
    expect(await verifierDisponibilite(A, s)).toBe("deja_a_vous");
    expect(await verifierDisponibilite(B, s)).toBe("non_disponible");
  });

  it("attribution confirmée d'un autre : non disponible", async () => {
    const s = siretNeuf();
    await declarer(B, s, { statut: "confirmee" });
    expect(await verifierDisponibilite(A, s)).toBe("non_disponible");
  });

  it("repos de 30 jours après une réservation : bloque les autres, pas son titulaire", async () => {
    const s = siretNeuf();
    await declarer(B, s, {
      statut: "terminee",
      reserveeJusquAt: new Date(Date.now() - 5 * JOUR),
      echueAt: new Date(Date.now() - 5 * JOUR),
    });
    expect(await verifierDisponibilite(A, s)).toBe("non_disponible");
    expect(await verifierDisponibilite(B, s)).toBe("disponible");
  });

  it("réservation expirée et repos fini : disponible", async () => {
    const s = siretNeuf();
    await declarer(B, s, {
      statut: "terminee",
      reserveeJusquAt: new Date(Date.now() - 40 * JOUR),
      echueAt: new Date(Date.now() - 40 * JOUR),
    });
    expect(await verifierDisponibilite(A, s)).toBe("disponible");
  });

  it("option d'appel : « déjà à vous » pour son titulaire, « non disponible » pour un autre", async () => {
    const s = siretNeuf();
    const fiche = await prisma.teamMember.create({
      data: {
        slug: `verifier-${randomUUID()}`,
        category: "apporteur",
        status: "en_apercu",
        firstName: "Essai",
        jobTitle: "Apporteur",
        apporteurReseauId: B,
      },
      select: { id: true },
    });
    const d = await prisma.teamMemberDemande.create({
      data: {
        submissionId: randomUUID(),
        memberId: fiche.id,
        apporteurId: B,
        informe: "avec_coordonnees",
        regime: "appel_v4",
        appelEtat: "option",
        siren: s.slice(0, 9),
        siret: s,
      },
      select: { id: true },
    });
    try {
      expect(await verifierDisponibilite(B, s)).toBe("deja_a_vous");
      expect(await verifierDisponibilite(A, s)).toBe("non_disponible");
    } finally {
      await prisma.teamMemberDemande.delete({ where: { id: d.id } });
      await prisma.teamMember.delete({ where: { id: fiche.id } });
    }
  });

  it("sa propre entreprise : non disponible", async () => {
    const s = siretNeuf();
    const moi = await apporteur(s.slice(0, 9));
    expect(await verifierDisponibilite(moi, s)).toBe("non_disponible");
  });

  it("n'écrit rien : aucune présentation, aucune file d'attente", async () => {
    const s = siretNeuf();
    await declarer(B, s);
    const avant = await prisma.presentationEntreprise.count();
    const file = await prisma.declarationEnAttente.count();
    await verifierDisponibilite(A, s);
    expect(await prisma.presentationEntreprise.count()).toBe(avant);
    expect(await prisma.declarationEnAttente.count()).toBe(file);
  });

  it("SIRET invalide ou apporteur inconnu : aucune réponse", async () => {
    expect(await verifierDisponibilite(A, "12345")).toBeNull();
    expect(await verifierDisponibilite(randomUUID(), siretNeuf())).toBeNull();
  });
});
