#!/usr/bin/env tsx
/**
 * Reprise en base des adresses interdites de réservation.
 *
 * Les adresses viennent de la variable d'environnement `ADRESSES_A_INTERDIRE` (séparées par des
 * virgules) et le motif de `MOTIF` : rien n'est écrit dans le dépôt. N'insère jamais un doublon
 * actif (même empreinte normalisée). Affiche des COMPTEURS seulement, jamais une adresse.
 *
 * USAGE
 *   ADRESSES_A_INTERDIRE="a@example.com,b@example.com" MOTIF="…" tsx scripts/reprendre-reservations-interdites.ts
 *   … --ecrire    # écrit ; sans lui, à blanc (le défaut le plus sûr est l'inaction)
 */

import { PrismaClient } from "../prisma/generated/client";
import { encryptPii } from "../src/lib/pii-crypto";
import { hashEmailForLookup } from "../src/lib/security/email-hash";
import { normaliserEmail } from "../src/server/calendly/emails-bloques";

const ECRIRE = process.argv.includes("--ecrire");

async function main(): Promise<void> {
  const motif = (process.env.MOTIF ?? "").trim();
  const brutes = (process.env.ADRESSES_A_INTERDIRE ?? "")
    .split(",")
    .map((a) => a.trim())
    .filter((a) => a.length > 0);
  if (motif.length < 3) throw new Error("MOTIF obligatoire (au moins 3 caractères).");
  if (motif.length > 500) {
    throw new Error(
      `MOTIF trop long (${motif.length} caractères ; 500 au plus, colonne VarChar(500)).`,
    );
  }
  if (brutes.length === 0) throw new Error("ADRESSES_A_INTERDIRE est vide.");

  console.log(
    ECRIRE
      ? "[reprise-interdictions] MODE ÉCRITURE (--ecrire)"
      : "[reprise-interdictions] À BLANC — aucune écriture. Ajouter --ecrire pour écrire.",
  );

  const prisma = new PrismaClient();
  let invalides = 0;
  let doublons = 0;
  let aInserer = 0;
  const vues = new Set<string>();
  try {
    for (const adresse of brutes) {
      const empreinte = adresse.includes("@") ? hashEmailForLookup(normaliserEmail(adresse)) : null;
      if (!empreinte) {
        invalides++;
        continue;
      }
      // Même boîte écrite deux fois dans la liste : un seul passage.
      if (vues.has(empreinte)) {
        doublons++;
        continue;
      }
      vues.add(empreinte);
      const active = await prisma.interdictionReservation.findFirst({
        where: { emailHash: empreinte, leveLe: null },
        select: { id: true },
      });
      if (active) {
        doublons++;
        continue;
      }
      aInserer++;
      if (ECRIRE) {
        try {
          await prisma.interdictionReservation.create({
            data: { emailHash: empreinte, emailChiffre: encryptPii(adresse.toLowerCase()), motif },
          });
        } catch (err) {
          // Index unique partiel : une interdiction active est apparue entre la lecture et l'écriture.
          if ((err as { code?: string } | null)?.code !== "P2002") throw err;
          aInserer--;
          doublons++;
        }
      }
    }
  } finally {
    console.log(
      `[reprise-interdictions] reçues=${brutes.length} invalides=${invalides} déjà actives/doublons=${doublons} ` +
        `${ECRIRE ? "insérées" : "à insérer"}=${aInserer}`,
    );
    await prisma.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error("[reprise-interdictions] échec :", e instanceof Error ? e.message : "erreur");
  process.exit(1);
});
