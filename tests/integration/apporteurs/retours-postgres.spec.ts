/**
 * Retours des apporteurs (lot 6-E4) sur un vrai PostgreSQL, à DEUX apporteurs : un envoi répété donne
 * une ligne, l'export ne rend que les siens, l'effacement vide les siens sans rien supprimer.
 * Base jetable ; données inventées.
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
  process.env["PII_ENCRYPTION_KEY"] ||= "ab".repeat(32);
  process.env["EMAIL_HASH_SECRET"] ||= "secret-jetable-de-test-pour-les-retours";
});
vi.mock("server-only", () => ({}));

import { creerRetour } from "@/features/apporteurs-reseau/retours/creer";
import { SUJET_EFFACE } from "@/features/apporteurs-reseau/retours/modele";
import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { eraseReseauApporteurForEmail } from "@/lib/rgpd-erase";
import { exporterReseauApporteurPour } from "@/lib/rgpd-reseau-apporteur";
import { hashEmailForLookup } from "@/lib/security/email-hash";

const adresses = [`a-${randomUUID()}@exemple.invalid`, `b-${randomUUID()}@exemple.invalid`];
const ids: string[] = [];

beforeAll(async () => {
  for (const email of adresses) {
    const a = await prisma.apporteurReseau.create({
      data: {
        prenom: encryptPii("Essai"),
        nom: encryptPii("Fictif"),
        email: encryptPii(email),
        emailHash: hashEmailForLookup(email)!,
      },
    });
    ids.push(a.id);
    const retour = {
      apporteurId: a.id,
      type: "suggestion" as const,
      origine: "espace" as const,
      sujet: "Sujet inventé",
      texte: `Texte de ${email}`,
      maintenant: new Date("2026-12-29T10:00:00Z"),
    };
    expect((await creerRetour(retour)).cree).toBe(true);
    expect((await creerRetour(retour)).cree).toBe(false);
  }
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("retours : deux apporteurs", () => {
  it("l'export de l'un ne rend que les siens, déchiffrés", async () => {
    const s = JSON.stringify(await exporterReseauApporteurPour(adresses[0]!));
    expect(s).toContain(`Texte de ${adresses[0]}`);
    expect(s).not.toContain(`Texte de ${adresses[1]}`);
  });
  it("l'effacement vide les siens et garde la ligne ; l'autre est intact", async () => {
    const debut = Date.now();
    await eraseReseauApporteurForEmail(adresses[0]!);
    const [a, b] = await Promise.all(
      ids.map((apporteurId) => prisma.apporteurRetour.findMany({ where: { apporteurId } })),
    );
    expect(a).toHaveLength(1);
    expect(a![0]).toMatchObject({ texteChiffre: "", sujet: SUJET_EFFACE });
    expect(a![0]!.majAt.getTime()).toBeGreaterThanOrEqual(debut);
    expect(b![0]!.sujet).toBe("Sujet inventé");
    expect(b![0]!.texteChiffre).not.toBe("");
  });
});
