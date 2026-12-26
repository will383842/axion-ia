/**
 * « POURQUOI CE MONTANT ? » CONTRE UN VRAI POSTGRES, À DEUX APPORTEURS.
 *
 * Chacun ne lit que sa date de paiement et ses montants ; le prix du client n'est jamais dans la vue.
 * Montants inventés. Sans `DATABASE_URL` jetable, ce fichier ÉCHOUE.
 */
// @vitest-environment node

import { randomInt, randomUUID } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
  const hoteAdmis = ["localhost", "127.0.0.1", "postgres"].includes(u.hostname);
  if (!hoteAdmis || !(/test/i.test(base) || base === "axion_ia_ci")) {
    throw new Error(`REFUS : base non jetable (hôte « ${u.hostname} », base « ${base} »).`);
  }
  return { ok: true };
});
void env;
process.env["PII_ENCRYPTION_KEY"] ??= "a".repeat(64);

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: () => undefined }));

import { encryptPii } from "../../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { prisma } from "../../../src/lib/prisma";
import { lireEspaceCommissions } from "../../../src/features/apporteurs-reseau/espace-commissions";

const PREFIXE = "Pourquoi-montant-";

async function semerApporteur(): Promise<string> {
  const court = randomUUID().slice(0, 8);
  const email = `${PREFIXE}${court}@example.test`;
  const maintenant = new Date();
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Test")!,
      nom: encryptPii(court)!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      telephone: encryptPii("0102030405")!,
      siren: "987654324",
      denomination: `${PREFIXE}${court}`,
      adresse: "1 rue de l'Essai, 75001 Paris",
      statutJuridique: "micro_entrepreneur",
      regimeTva: "franchise_293b",
      iban: encryptPii("FR7630006000011234567890189")!,
      signeParApporteurAt: maintenant,
      signeParSocieteAt: maintenant,
      signatureApporteur: { version: "2.6", nom: `Test ${court}` },
    },
    select: { id: true },
  });
  return a.id;
}

async function semerPresentation(apporteurId: string): Promise<string> {
  const p = await prisma.presentationEntreprise.create({
    data: {
      apporteurId,
      siren: "123456782",
      denomination: `${PREFIXE}societe`,
      personneNom: encryptPii("Personne")!,
      personneEmail: encryptPii("p@example.test")!,
      recueAt: new Date(),
    },
    select: { id: true },
  });
  return p.id;
}

async function semer(paidAt: Date, montant: number, prix: number) {
  const apporteurId = await semerApporteur();
  const presentationId = await semerPresentation(apporteurId);
  const facture = await prisma.factureFormation.create({
    data: {
      numero: `TEST-${randomInt(1_000_000, 99_999_999)}`,
      destinataire: "entreprise",
      destinataireNom: `${PREFIXE}societe`,
      montantHtCents: prix,
      statut: "payee",
      paidAt,
    },
    select: { id: true },
  });
  await prisma.commissionApporteur.create({
    data: {
      apporteurId,
      presentationId,
      factureId: facture.id,
      activite: "audit",
      factureHtCents: prix,
      montantCents: montant,
      statut: "due",
      regleAppliquee: "taux_ht",
    },
  });
  return apporteurId;
}

const vue = (id: string) => lireEspaceCommissions({ id, regimeTva: "franchise_293b" });

describe("« Pourquoi ce montant ? » : deux apporteurs", () => {
  it("chacun lit son explication, jamais celle de l'autre ni le prix du client", async () => {
    const un = await semer(new Date("2026-11-03T12:00:00Z"), 11_100, 7_654_321);
    const deux = await semer(new Date("2026-11-09T12:00:00Z"), 22_200, 8_765_432);
    for (const [id, payeLe, montant] of [
      [un, "2026-11-03T12:00:00.000Z", 11_100],
      [deux, "2026-11-09T12:00:00.000Z", 22_200],
    ] as const) {
      const v = await vue(id);
      const lignes = v.entreprises.flatMap((e) => e.commissions);
      expect(lignes).toHaveLength(1);
      expect(lignes[0]!.pourquoi?.montantCents).toBe(montant);
      expect(lignes[0]!.pourquoi?.paiementIntegralLe?.toISOString()).toBe(payeLe);
      expect(lignes[0]!.pourquoi?.regle).toBe("30 % du prix HT");
      expect(JSON.stringify(v)).not.toMatch(/7654321|8765432|prixHt|prixPublic|factureHt/);
    }
  });
});
