/**
 * Réseau d'apporteurs — étape du passage quotidien « code de carte » : l'apporteur n'a rien à ouvrir
 * pour que sa carte de visite existe, son code (`/c/<code>`) est créé ici.
 *
 * ⚠️ Atteint par le WORKER (tsx, hors Next) : aucun `server-only` ici ni dans `carte-code.ts`.
 * Sans migration : `assurerCodeCarte` est déjà idempotent (un code par apporteur, jamais réattribué).
 * Les dossiers d'essai gardent leur code (ce n'est pas un envoi).
 */
import { prisma } from "@/lib/prisma";

import { assurerCodeCarte } from "./carte-code";
import { carteVisiteActive } from "./interrupteur-carte-visite";
import { signalerErreurReseau } from "./signaler";
import { idsRetires } from "./retrait";

/** Apporteurs traités au plus par passage ; le reste est rattrapé aux passages suivants. */
export const CODES_CARTE_PAR_PASSAGE = 200;

export interface BilanCodesCarte {
  /** Apporteurs pour lesquels `assurerCodeCarte` a rendu un code. */
  crees: number;
  erreurs: number;
}

/** Une table pas encore migrée (P2021) n'est pas une erreur : rien à faire. */
function tableAbsente(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === "P2021";
}

export async function passerCodesCarte(): Promise<BilanCodesCarte> {
  const bilan: BilanCodesCarte = { crees: 0, erreurs: 0 };
  if (!carteVisiteActive()) return bilan;

  let dejaCodes: string[];
  try {
    dejaCodes = (await prisma.apporteurCarteCode.findMany({ select: { apporteurId: true } })).map(
      (l) => l.apporteurId,
    );
  } catch (err) {
    if (tableAbsente(err)) return bilan;
    throw err;
  }
  const retires = await idsRetires();
  // Contrat en cours, sans code, du plus ancien au plus récent. Les retirés sont écartés en base
  // pour que la borne de 200 ne soit pas mangée par eux. Le dossier d'essai n'est PAS exclu.
  const interdits = [...new Set([...dejaCodes, ...retires])];
  const lus = await prisma.apporteurReseau.findMany({
    where: {
      statut: "signe",
      signeParSocieteAt: { not: null },
      resilieAt: null,
      effaceLe: null,
      ...(interdits.length > 0 ? { id: { notIn: interdits } } : {}),
    },
    orderBy: [{ signeParSocieteAt: "asc" }, { id: "asc" }],
    take: CODES_CARTE_PAR_PASSAGE,
    select: { id: true },
  });

  for (const { id } of lus.slice(0, CODES_CARTE_PAR_PASSAGE)) {
    try {
      if ((await assurerCodeCarte(id)) !== null) bilan.crees += 1;
    } catch (err) {
      bilan.erreurs += 1;
      // Nom d'erreur seul (jamais d'identifiant) : une erreur n'arrête pas les suivants.
      signalerErreurReseau("passage quotidien : code de carte", err);
    }
  }
  return bilan;
}
