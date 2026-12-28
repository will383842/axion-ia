// Challenges d'apporteurs — valider PLUSIEURS primes en un geste.
//
// Aucune règle d'argent ici : chaque prime passe par `validerPrime`, l'une après l'autre, avec toutes les
// gardes d'une validation seule. Une prime refusée n'arrête pas les suivantes. Ne valide jamais un
// complément, ne passe jamais outre un lien avec un client, ne touche jamais au virement.
//
// Derrière `APPORTEUR_CHALLENGES_PALIERS_ENABLED`, en plus des réglages des primes : éteint.

"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import { validerPrime, type CodeErreurPrime } from "./actions-primes-console";
import { challengesConsoleActifs } from "./interrupteur-challenges-console";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { challengesPrimesActifs } from "./interrupteur-challenges-primes";
import { erreurNeutre } from "./nom-erreur-neutre";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Chaque prime interroge le registre public : au-delà, le geste dépasserait la durée d'une requête. */
const MAXIMUM = 30;

type CodeRefusLot = "eteint" | "session" | "role" | "inconnu" | "lot_vide" | "lot_trop_grand";

/** `compte_change` : le nombre de Journées affiché n'est plus celui de la prime, l'attestation ne vaut plus. */
type CodeRefusPrime = CodeErreurPrime | "compte_change";

export interface PrimePartielle {
  id: string;
  verseCents: number;
  attendCents: number;
}

export interface RapportLot {
  validees: string[];
  /** Validées pour moins que la somme affichée. */
  partielles?: PrimePartielle[];
  refusees: Array<{ id: string; code: CodeRefusPrime }>;
}

/**
 * `ids` : les primes COCHÉES. Cocher une prime, c'est attester avoir contrôlé à la main l'origine de
 * chacune de ses Journées : la liste vaut l'attestation, prime par prime. `vues` : les Journées affichées
 * à côté de chaque case ; une page restée ouverte n'atteste pas des ventes arrivées depuis.
 */
export async function validerPrimesEnLot(
  challengeId: string,
  ids: readonly string[],
  vues?: Readonly<Record<string, number>>,
  montantsVus?: Readonly<Record<string, number>>,
): Promise<({ ok: true } & RapportLot) | { ok: false; code: CodeRefusLot }> {
  if (!challengesConsoleActifs() || !challengesPrimesActifs() || !challengesPaliersActifs())
    return { ok: false, code: "eteint" };
  const session = await auth();
  if (!session?.user?.id) return { ok: false, code: "session" };
  if (!peutEngager((session.user as { role?: string }).role, "valider_prime"))
    return { ok: false, code: "role" };
  if (!UUID.test(challengeId)) return { ok: false, code: "inconnu" };
  const coches = [...new Set(ids.filter((id) => UUID.test(id)))];
  if (coches.length === 0) return { ok: false, code: "lot_vide" };
  if (coches.length > MAXIMUM) return { ok: false, code: "lot_trop_grand" };

  // Seules les primes de CE challenge : un identifiant venu d'ailleurs n'est pas validé.
  const duChallenge = new Map(
    (
      await prisma.challengePrime.findMany({
        where: { challengeId, id: { in: coches } },
        select: { id: true, nbJournees: true },
      })
    ).map((p) => [p.id, p.nbJournees]),
  );
  const lot = randomUUID();
  const rapport: RapportLot = { validees: [], refusees: [] };
  // L'une après l'autre : la vigilance et les ventes déjà prises se lisent après la prime précédente.
  for (const id of coches) {
    let code: CodeRefusPrime | null = "inconnu";
    if (duChallenge.has(id) && vues && vues[id] !== duChallenge.get(id)) code = "compte_change";
    else if (duChallenge.has(id)) {
      try {
        // `null` : l'écran n'a montré aucun complément, aucun n'est décidé.
        const r = await validerPrime(
          id,
          true,
          "",
          null,
          ...(montantsVus ? [montantsVus[id] ?? -1] : []),
        );
        code = r.ok ? null : r.code;
        if (r.ok && r.verseCents !== undefined)
          (rapport.partielles ??= []).push({
            id,
            verseCents: r.verseCents,
            attendCents: r.attendCents!,
          });
      } catch (err) {
        Sentry.captureException(erreurNeutre(err, "apporteurs"), {
          tags: { action: "apporteurs-primes-lot" },
        });
        code = "technique";
      }
    }
    if (code === null) rapport.validees.push(id);
    else rapport.refusees.push({ id, code });
    // Trace par prime, refus compris.
    try {
      await prisma.activityLog.create({
        data: {
          adminUserId: session.user.id,
          action: "challenge_prime.validation_en_lot",
          targetType: "challenge_prime",
          targetId: id,
          changes: { lot, challengeId, resultat: code ?? "validee" },
        },
      });
    } catch (err) {
      Sentry.captureException(erreurNeutre(err, "apporteurs"), {
        tags: { action: "apporteurs-primes-lot-audit" },
      });
    }
  }
  return { ok: true, ...rapport };
}

export async function validerPrimesEnLotAction(fd: FormData): Promise<void> {
  const challengeId = String(fd.get("challengeId") ?? "");
  const page = adminPath(
    "fr",
    UUID.test(challengeId)
      ? `apporteurs/challenges/${challengeId}/primes`
      : "apporteurs/challenges",
  );
  // Chaque case vaut « identifiant:Journées affichées:somme affichée en centimes ».
  const cases = fd.getAll("prime").map((v) => String(v).split(":"));
  const r = await validerPrimesEnLot(
    challengeId,
    cases.map(([id = ""]) => id),
    Object.fromEntries(cases.map(([id = "", nb]) => [id, Number(nb)])),
    Object.fromEntries(cases.map(([id = "", , somme]) => [id, somme ? Number(somme) : -1])),
  );
  if (!r.ok) return redirect(`${page}?erreur=${r.code}`);
  revalidatePath(page);
  const q = new URLSearchParams({
    lot: String(r.validees.length),
    refus: r.refusees.map((x) => `${x.id}:${x.code}`).join(","),
  });
  if (r.partielles)
    q.set("partiel", r.partielles.map((x) => `${x.id}:${x.verseCents}:${x.attendCents}`).join(","));
  redirect(`${page}?${q.toString()}`);
}
