// Quelles lignes affichées portent une adresse INTERDITE de réservation (interdiction active).
//
// UNE seule requête groupée sur les empreintes des adresses affichées, jamais une par ligne.
// L'empreinte est celle de l'adresse NORMALISÉE, comme à l'écriture et dans `lireInterdiction`.
// Module serveur NON `"use server"` : lecture appelée par la liste.

import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { normaliserEmail } from "@/server/calendly/emails-bloques";

/** Clé = identifiant de la ligne, valeur = identifiant de l'interdiction active. */
export async function lireInterdictionsActivesListe(
  lignes: ReadonlyArray<{ readonly id: string; readonly email: string | null | undefined }>,
): Promise<Map<string, string>> {
  const resultat = new Map<string, string>();
  const empreinteDe = new Map<string, string>();
  for (const l of lignes) {
    if (!l.email) continue;
    const h = hashEmailForLookup(normaliserEmail(l.email));
    if (h) empreinteDe.set(l.id, h);
  }
  if (empreinteDe.size === 0) return resultat;

  const actives = await prisma.interdictionReservation.findMany({
    where: { emailHash: { in: [...new Set(empreinteDe.values())] }, leveLe: null },
    select: { id: true, emailHash: true },
    orderBy: { creeLe: "asc" },
  });
  const parEmpreinte = new Map<string, string>();
  for (const a of actives) if (!parEmpreinte.has(a.emailHash)) parEmpreinte.set(a.emailHash, a.id);
  for (const [ligne, h] of empreinteDe) {
    const id = parEmpreinte.get(h);
    if (id) resultat.set(ligne, id);
  }
  return resultat;
}
