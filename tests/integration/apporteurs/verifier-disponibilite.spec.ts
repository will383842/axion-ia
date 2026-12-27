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
import { siretValide } from "../../../src/features/apporteurs-reseau/etablissement-presentation";
import { encryptPii } from "../../../src/lib/pii-crypto";
import { verifierDisponibilite } from "../../../src/features/apporteurs-reseau/verifier-disponibilite";

const prisma = new PrismaClient();
const JOUR = 86_400_000;
const apporteurs: string[] = [];
const clients: string[] = [];
const factures: string[] = [];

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

async function apporteur(siren?: string, version = "2.11"): Promise<string> {
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Essai")!,
      nom: encryptPii("Verifier")!,
      email: encryptPii(`${randomUUID()}@exemple.invalid`)!,
      emailHash: randomUUID(),
      statut: "signe",
      denomination: `Verifier-10B-${randomUUID()}`,
      signatureApporteur: { version },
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
    recueAt?: Date;
    contactEnvoyeAt?: Date;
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
      recueAt: o.recueAt ?? new Date(Date.now() - 100 * JOUR),
      ...(o.contactEnvoyeAt ? { contactEnvoyeAt: o.contactEnvoyeAt } : {}),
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

/** Deux établissements (SIRET valides) d'une même entreprise. */
function deuxEtablissements(): [string, string] {
  const s1 = siretNeuf();
  for (let n = 2; n < 100; n += 1) {
    const base = `${s1.slice(0, 9)}${String(n).padStart(4, "0")}`;
    for (let c = 0; c < 10; c += 1) if (siretValide(`${base}${c}`)) return [s1, `${base}${c}`];
  }
  throw new Error("Luhn");
}

async function enFile(apporteurId: string, siret: string, statut: "en_attente" | "informee") {
  await prisma.declarationEnAttente.create({
    data: {
      presentationId: randomUUID(),
      apporteurId,
      siren: siret.slice(0, 9),
      siret,
      cleFile: siret,
      recueAt: new Date(Date.now() - 60 * JOUR),
      statut,
      ...(statut === "informee"
        ? {
            informeeAt: new Date(Date.now() - JOUR),
            fenetreFinAt: new Date(Date.now() + 14 * JOUR),
          }
        : {}),
    },
  });
}

/** A, premier ; B, second ; C, dehors. */
let A = "";
let B = "";
let C = "";
beforeAll(async () => {
  A = await apporteur();
  B = await apporteur();
  C = await apporteur();
});
afterAll(async () => {
  const ids = (
    await prisma.presentationEntreprise.findMany({
      where: { apporteurId: { in: apporteurs } },
      select: { id: true },
    })
  ).map((p) => p.id);
  await prisma.factureFormation.deleteMany({ where: { id: { in: factures } } });
  await prisma.client.deleteMany({ where: { id: { in: clients } } });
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

  it("second déclarant (le premier attend sa réponse) : « non disponible », pas « déjà à vous »", async () => {
    const s = siretNeuf();
    await declarer(A, s, { recueAt: new Date(Date.now() - 2 * JOUR) });
    await declarer(B, s, { recueAt: new Date(Date.now() - JOUR) });
    expect(await verifierDisponibilite(A, s)).toBe("deja_a_vous");
    expect(await verifierDisponibilite(B, s)).toBe("non_disponible");
    expect(await verifierDisponibilite(C, s)).toBe("non_disponible");
  });

  it("déjà reçue (« Bien reçu » parti) : reste « déjà à vous »", async () => {
    const s = siretNeuf();
    await declarer(B, s, { recueAt: new Date(Date.now() - 3 * JOUR) });
    await declarer(A, s, {
      recueAt: new Date(Date.now() - 2 * JOUR),
      contactEnvoyeAt: new Date(Date.now() - JOUR),
    });
    expect(await verifierDisponibilite(A, s)).toBe("deja_a_vous");
  });

  it("premier rang de la file pas encore prévenu : les autres lisent « non disponible »", async () => {
    const s = siretNeuf();
    await declarer(A, s, {
      statut: "terminee",
      reserveeJusquAt: new Date(Date.now() - 40 * JOUR),
      echueAt: new Date(Date.now() - 40 * JOUR),
    });
    await enFile(B, s, "en_attente");
    expect(await verifierDisponibilite(C, s)).toBe("non_disponible");
  });

  it("premier rang informé (quinze jours) : les autres lisent « non disponible »", async () => {
    const s = siretNeuf();
    await enFile(B, s, "informee");
    expect(await verifierDisponibilite(C, s)).toBe("non_disponible");
  });

  it("entreprise cliente (facture de moins de 24 mois) : « non disponible »", async () => {
    const s = siretNeuf();
    const client = await prisma.client.create({
      data: {
        numero: `TEST-${randomUUID().slice(0, 12)}`,
        raisonSociale: "Cliente Inventée",
        siren: s.slice(0, 9),
        siret: s,
        statut: "client_actif",
      },
      select: { id: true },
    });
    clients.push(client.id);
    const f = await prisma.factureFormation.create({
      data: {
        numero: `TEST-${randomUUID().slice(0, 12)}`,
        clientId: client.id,
        statut: "payee",
        montantHtCents: 100,
        montantTtcCents: 120,
        destinataire: "entreprise",
        destinataireNom: "Cliente Inventée",
        emiseAt: new Date(Date.now() - 200 * JOUR),
      },
      select: { id: true },
    });
    factures.push(f.id);
    expect(await verifierDisponibilite(C, s)).toBe("non_disponible");
  });

  it("prise en charge par la Société, sans SIRET : « non disponible »", async () => {
    const s = siretNeuf();
    const l = await prisma.priseEnChargeSociete.create({
      data: {
        siren: s.slice(0, 9),
        enregistreeAt: new Date(Date.now() - JOUR),
        reserveeJusquAt: new Date(Date.now() + 50 * JOUR),
        parId: "essai",
      },
      select: { id: true },
    });
    try {
      expect(await verifierDisponibilite(C, s)).toBe("non_disponible");
    } finally {
      await prisma.priseEnChargeSociete.delete({ where: { id: l.id } });
    }
  });

  it("nom de l'occupant illisible en base : la réponse reste « non disponible »", async () => {
    const s = siretNeuf();
    const abime = await apporteur();
    await declarer(abime, s, { statut: "confirmee" });
    await prisma.apporteurReseau.update({
      where: { id: abime },
      data: { nom: "enc:v1:aa:bb:cc" },
    });
    expect(await verifierDisponibilite(C, s)).toBe("non_disponible");
  });

  it("contrat signé avant la 2.6 : un autre établissement déjà pris bloque l'entreprise entière", async () => {
    const [s1, s2] = deuxEtablissements();
    const ancien = await apporteur(undefined, "2.5");
    await declarer(A, s1);
    expect(await verifierDisponibilite(C, s2)).toBe("disponible");
    expect(await verifierDisponibilite(ancien, s2)).toBe("non_disponible");
  });

  it("mon autre établissement de la même entreprise : « disponible »", async () => {
    const [s1, s2] = deuxEtablissements();
    await declarer(A, s1);
    expect(await verifierDisponibilite(A, s2)).toBe("disponible");
  });

  it("demande venue d'une page : ce qui est émis après la transmission n'est pas opposable", async () => {
    const s = siretNeuf();
    const fiche = await prisma.teamMember.create({
      data: {
        slug: `verifier-${randomUUID()}`,
        category: "apporteur",
        status: "en_apercu",
        firstName: "Essai",
        jobTitle: "Apporteur",
        apporteurReseauId: C,
      },
      select: { id: true },
    });
    const d = await prisma.teamMemberDemande.create({
      data: {
        submissionId: randomUUID(),
        memberId: fiche.id,
        apporteurId: C,
        informe: "avec_coordonnees",
        siren: s.slice(0, 9),
        siret: s,
        avenantPageId: randomUUID(),
        transmiseAt: new Date(Date.now() - 5 * JOUR),
        fenetreFinAt: new Date(Date.now() + 25 * JOUR),
      },
      select: { id: true },
    });
    const client = await prisma.client.create({
      data: {
        numero: `TEST-${randomUUID().slice(0, 12)}`,
        raisonSociale: "Cliente Inventée",
        siren: s.slice(0, 9),
        siret: s,
      },
      select: { id: true },
    });
    clients.push(client.id);
    const f = await prisma.factureFormation.create({
      data: {
        numero: `TEST-${randomUUID().slice(0, 12)}`,
        clientId: client.id,
        statut: "emise",
        montantHtCents: 100,
        montantTtcCents: 120,
        destinataire: "entreprise",
        destinataireNom: "Cliente Inventée",
        emiseAt: new Date(Date.now() - JOUR),
      },
      select: { id: true },
    });
    factures.push(f.id);
    try {
      expect(await verifierDisponibilite(C, s)).toBe("disponible");
      expect(await verifierDisponibilite(A, s)).toBe("non_disponible");
    } finally {
      await prisma.teamMemberDemande.delete({ where: { id: d.id } });
      await prisma.teamMember.delete({ where: { id: fiche.id } });
    }
  });
});
