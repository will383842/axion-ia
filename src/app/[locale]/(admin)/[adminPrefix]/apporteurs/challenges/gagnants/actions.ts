"use server";

// Gagnants et récompenses (lot 5-G2) : les gestes sur un lot. Le calcul et les refus sont ceux de
// `challenge-recompenses.ts` (lot 5-G1) ; ici, le rôle, le journal et le retour à l'écran.
// Rien n'est acheté ni payé : on enregistre une commande, une remise ou un refus.

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import {
  annulerRemiseLot,
  marquerLotCommande,
  marquerLotRemis,
  refuserLot,
  type ResultatLot,
} from "@/features/apporteurs-reseau/challenge-recompenses";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesNatureActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-nature";
import { challengesPrimesActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-primes";
import { erreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import { lireFiltres } from "./donnees";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const chemin = () => adminPath("fr", "apporteurs/challenges/gagnants");

function texte(fd: FormData, cle: string): string {
  const v = fd.get(cle);
  return typeof v === "string" ? v : "";
}

/** Saisie en euros, rendue en centimes ; `NaN` si illisible (refusé par le module). */
function centimes(brut: string): number {
  const s = brut.replace(/\s/g, "").replace(/€$/, "").replace(",", ".");
  return /^\d{1,7}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : Number.NaN;
}

async function geste(
  fd: FormData,
  action: string,
  faire: (id: string, adminId: string) => Promise<ResultatLot>,
): Promise<never> {
  if (!challengesNatureActifs() || !challengesConsoleActifs() || !challengesPrimesActifs())
    notFound();
  // Les filtres de la liste reviennent avec le résultat ; hors des listes fermées, ils sont ignorés.
  const filtres = lireFiltres(Object.fromEntries(new URLSearchParams(texte(fd, "filtres"))));
  const garde = new URLSearchParams(Object.entries(filtres).filter(([, v]) => v !== ""));
  const retour = (cle: "retour" | "erreur", code: string) =>
    `${chemin()}?${new URLSearchParams([[cle, code], ...garde]).toString()}`;
  const session = await auth();
  const adminId = session?.user?.id;
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!adminId || !peutEngager(role, "valider_prime")) return redirect(retour("erreur", "role"));
  const id = texte(fd, "lotId");
  if (!UUID.test(id)) return redirect(retour("erreur", "inconnu"));
  let r: ResultatLot | null = null;
  try {
    r = await faire(id, adminId);
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-lot" },
    });
  }
  if (!r) return redirect(retour("erreur", "technique"));
  if (!r.ok) return redirect(retour("erreur", r.code));
  try {
    // Jamais la preuve ni le motif : ce sont des textes libres.
    await prisma.activityLog.create({
      data: {
        adminUserId: adminId,
        action,
        targetType: "challenge_lot",
        targetId: id,
        changes: (r.avant ? { avant: r.avant } : {}) as object,
      },
    });
  } catch (err) {
    // La trace ne doit jamais faire échouer le geste, mais son échec doit être visible.
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-audit" },
    });
  }
  revalidatePath(chemin());
  return redirect(retour("retour", action.split(".")[1]!));
}

export async function commanderLotAction(fd: FormData): Promise<void> {
  await geste(fd, "challenge_lot.commande", (id, adminId) =>
    marquerLotCommande(id, adminId, {
      fournisseur: texte(fd, "fournisseur"),
      commandeLe: texte(fd, "commandeLe"),
      montantTtcCents: centimes(texte(fd, "montant")),
    }),
  );
}

export async function remettreLotAction(fd: FormData): Promise<void> {
  await geste(fd, "challenge_lot.remis", (id, adminId) =>
    marquerLotRemis(id, adminId, {
      remisLe: texte(fd, "remisLe"),
      preuve: texte(fd, "preuve"),
      factureNumero: texte(fd, "factureNumero"),
      factureAuNomDeLApporteur: texte(fd, "factureAuNom") === "on",
      coutReelTtcCents: centimes(texte(fd, "cout")),
    }),
  );
}

export async function annulerRemiseAction(fd: FormData): Promise<void> {
  await geste(fd, "challenge_lot.remise_annulee", (id, adminId) =>
    annulerRemiseLot(id, adminId, texte(fd, "motif")),
  );
}

export async function refuserRecompenseAction(fd: FormData): Promise<void> {
  await geste(fd, "challenge_lot.refuse", (id, adminId) =>
    refuserLot(id, adminId, texte(fd, "motif"), texte(fd, "commandeRemboursee") === "on"),
  );
}
