/**
 * Déclarations d'entreprise vers le CRM : les filtres (dont la relation apporteur) et l'écriture
 * du suivi joués contre un vrai Postgres. Le réseau (`fetch`) est une doublure.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/partners-sync/reseau-declaration-postgres.spec.ts
 *
 * Sème ses propres lignes et les laisse en base jetable. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(base) || base === "axion_ia_ci") &&
      process.env["NODE_ENV"] !== "production"
    );
  } catch {
    return false;
  }
})();

describe.skipIf(!jetable)("déclarations vers le CRM sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let balayer: typeof import("@/server/crm-sync/reseau-declaration").balayerDeclarationsReseau;
  const apporteurId = randomUUID();
  const attendue = randomUUID();
  const ancienne = randomUUID();
  const nonPartie = randomUUID();
  const CONTACT = new Date("2027-01-05T10:00:00.000Z");
  const T0 = new Date("2027-01-05T12:00:00.000Z");
  const envoyes: string[] = [];

  beforeAll(async () => {
    vi.stubEnv("CRM_SYNC_ENABLED", "true");
    vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
    vi.stubEnv("CRM_SYNC_RESEAU_DECLARATIONS_ENABLED", "true");
    vi.stubEnv("CRM_RESEAU_DECLARATIONS_DEPUIS", "2027-01-01T00:00:00Z");
    vi.stubEnv(
      "CRM_RESEAU_URL",
      "https://crm.exemple.invalid/api/internal/partners/v1/reseau-apporteur-synchro",
    );
    vi.stubEnv("CRM_RESEAU_KID", "kid-1");
    vi.stubEnv("CRM_RESEAU_SECRET", "x".repeat(40));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        envoyes.push(init.body as string);
        return new Response(
          JSON.stringify({ ok: true, resultat: "entreprise_creee:contact_cree" }),
          {
            status: 200,
          },
        );
      }),
    );
    ({ prisma } = await import("@/lib/prisma"));
    ({ balayerDeclarationsReseau: balayer } = await import("@/server/crm-sync/reseau-declaration"));
    await prisma.apporteurReseau.create({
      data: {
        id: apporteurId,
        prenom: "Alex",
        nom: "Essai",
        email: `${apporteurId}@exemple.invalid`,
        emailHash: apporteurId,
        statut: "signe",
        statutJuridique: "sas",
        signeParApporteurAt: new Date("2026-03-01T10:00:00Z"),
        signeParSocieteAt: new Date("2026-03-02T10:00:00Z"),
        contratSigneCle: "essai/contrat.pdf",
      },
    });
    await prisma.crmReseauSynchro.create({
      data: { apporteurId, emisLe: CONTACT, acquitteLe: CONTACT },
    });
    for (const [id, contactEnvoyeAt, status] of [
      [attendue, CONTACT, "sent"],
      [ancienne, new Date("2026-06-01T10:00:00Z"), "sent"],
      [nonPartie, CONTACT, "pending"],
    ] as const) {
      await prisma.emailLog.create({
        data: {
          template: "entreprise-prise-de-contact-apporteur",
          recipient: `${id}@exemple.invalid`,
          entityType: "PresentationEntreprise",
          entityId: id,
          status,
          sentAt: status === "sent" ? contactEnvoyeAt : null,
        },
      });
      await prisma.presentationEntreprise.create({
        data: {
          id,
          apporteurId,
          siren: "732829320",
          denomination: "Société Exemple",
          personneNom: "Claude Essai",
          personneEmail: `${id}@exemple.invalid`,
          besoin: "SENTINELLE_BESOIN",
          recueAt: contactEnvoyeAt,
          contactEnvoyeAt,
        },
      });
    }
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    if (!prisma) return;
    const ids = [attendue, ancienne, nonPartie];
    await prisma.emailLog.deleteMany({ where: { entityId: { in: ids } } });
    await prisma.crmReseauDeclarationSynchro.deleteMany({
      where: { presentationId: { in: ids } },
    });
    await prisma.presentationEntreprise.deleteMany({ where: { id: { in: ids } } });
    await prisma.crmReseauSynchro.deleteMany({ where: { apporteurId } });
    await prisma.apporteurReseau.deleteMany({ where: { id: apporteurId } });
    await prisma.$disconnect();
  });

  it("envoie la seule déclaration postérieure à la date et partie, une seule fois", async () => {
    // Deux passages en même temps : la réservation n'en laisse envoyer qu'un.
    await Promise.all([balayer(T0), balayer(T0)]);
    await balayer(new Date(T0.getTime() + 3_600_000));
    const miennes = envoyes.filter((c) => c.includes(apporteurId));
    expect(miennes).toHaveLength(1);
    expect(miennes[0]).toContain(attendue);
    expect(miennes[0]).not.toContain("SENTINELLE");
    const suivi = await prisma.crmReseauDeclarationSynchro.findUnique({
      where: { presentationId: attendue },
    });
    expect(suivi).toMatchObject({ emisLe: T0, essais: 1, dernierCode: "200" });
    expect(suivi?.resultat).toBe("entreprise_creee:contact_cree");
    expect(suivi?.acquitteLe).toBeInstanceOf(Date);
  });

  it("rebonds lus par lot : la casse de l'adresse est ignorée (citext)", async () => {
    const { lireAdressesEnRebondDur } = await import("@/features/apporteurs-reseau/rebonds");
    const locale = randomUUID();
    await prisma.emailLog.create({
      data: {
        recipient: `${locale}@Exemple.invalid`.toUpperCase(),
        template: "rebond-consigne",
        status: "bounced",
        bounceType: "hard",
      },
    });
    const lues = await lireAdressesEnRebondDur([
      `${locale}@exemple.invalid`,
      `autre-${locale}@exemple.invalid`,
    ]);
    expect([...lues]).toEqual([`${locale}@exemple.invalid`]);
  });
});
