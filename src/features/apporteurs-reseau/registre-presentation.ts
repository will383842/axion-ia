/**
 * Réseau d'apporteurs — ce que le REGISTRE PUBLIC dit de l'entreprise présentée (plan T2, PR1).
 *
 * `constaterRegistre` lit l'établissement par SIRET ; `enregistrerConstat` le note (une ligne par présentation,
 * table `presentations_registre`) ; `lireRegistres` le relit pour plusieurs présentations.
 *
 * 🔑 Fenêtre app/worker : la table peut manquer (P2021). L'écriture ne fait alors rien, la lecture rend une Map vide.
 * ⚠️ Aucun `server-only` : le worker (tsx, hors Next) peut importer ce module.
 * ⚠️ Journaux et Sentry : l'identifiant de présentation seulement, JAMAIS la ville ni le SIRET (une erreur Prisma
 * peut citer les valeurs : on ne transmet que son code).
 */

import { prisma } from "@/lib/prisma";
import {
  lireEtablissementParSiret,
  type ResultatRegistre,
} from "@/server/registre-entreprises/annuaire";

import { signalerErreurReseau } from "./signaler";

export type EtatRegistre = "active" | "fermee" | "introuvable" | "indisponible";

export interface ConstatRegistre {
  etat: EtatRegistre;
  ville: string | null;
  codePostal: string | null;
  siret: string | null;
}

const tableAbsente = (err: unknown): boolean =>
  !!err && typeof err === "object" && (err as { code?: unknown }).code === "P2021";

const codeDe = (err: unknown): string => {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === "string" ? ` (${code})` : "";
};

/** Lit le registre pour un SIRET et en tire un constat. Ne lève pas. */
export async function constaterRegistre(
  siret: string,
  lire: (siret: string) => Promise<ResultatRegistre> = lireEtablissementParSiret,
): Promise<ConstatRegistre> {
  let r: ResultatRegistre;
  try {
    r = await lire(siret);
  } catch {
    return { etat: "indisponible", ville: null, codePostal: null, siret: null };
  }
  if (r.ok) {
    return {
      etat: r.entreprise.active ? "active" : "fermee",
      ville: r.entreprise.ville ?? null,
      codePostal: r.entreprise.codePostal ?? null,
      siret: r.entreprise.siret ?? siret,
    };
  }
  if (r.raison === "introuvable") {
    return { etat: "introuvable", ville: null, codePostal: null, siret };
  }
  if (r.raison === "siren_invalide") {
    return { etat: "introuvable", ville: null, codePostal: null, siret };
  }
  return { etat: "indisponible", ville: null, codePostal: null, siret: null };
}

const ETATS_VALIDES: readonly EtatRegistre[] = ["active", "fermee", "introuvable", "indisponible"];
const estEtatRegistre = (v: string): v is EtatRegistre =>
  (ETATS_VALIDES as readonly string[]).includes(v);

/** Note le constat d'une présentation (remplace le précédent). Ne lève JAMAIS. */
export async function enregistrerConstat(
  presentationId: string,
  constat: ConstatRegistre,
  maintenant: Date,
): Promise<void> {
  try {
    const donnees = {
      siret: constat.siret,
      ville: constat.ville,
      codePostal: constat.codePostal,
      etat: constat.etat,
      controleAt: maintenant,
    };
    let update: Record<string, unknown> = donnees;
    if (constat.etat === "indisponible") {
      // Un contrôle raté n'écrase jamais un bon constat (active/fermee) : on ne date que le contrôle.
      const existante = await prisma.presentationRegistre.findUnique({ where: { presentationId } });
      if (existante) {
        update =
          existante.etat === "active" || existante.etat === "fermee"
            ? { controleAt: maintenant }
            : { controleAt: maintenant, etat: constat.etat };
      }
    }
    await prisma.presentationRegistre.upsert({
      where: { presentationId },
      create: { presentationId, ...donnees },
      update,
    });
  } catch (err) {
    if (tableAbsente(err)) return;
    signalerErreurReseau(
      `registre-presentation:ecriture presentation=${presentationId}`,
      new Error(`échec d'écriture${codeDe(err)}`),
    );
  }
}

/** Constats connus pour ces présentations, par identifiant. Table absente ou base en panne : Map vide. */
export async function lireRegistres(
  ids: readonly string[],
): Promise<Map<string, ConstatRegistre>> {
  const out = new Map<string, ConstatRegistre>();
  if (ids.length === 0) return out;
  try {
    const lignes = await prisma.presentationRegistre.findMany({
      where: { presentationId: { in: [...ids] } },
    });
    for (const l of lignes) {
      if (!estEtatRegistre(l.etat)) continue;
      out.set(l.presentationId, {
        etat: l.etat,
        ville: l.ville,
        codePostal: l.codePostal,
        siret: l.siret,
      });
    }
  } catch (err) {
    if (!tableAbsente(err)) {
      signalerErreurReseau(
        "registre-presentation:lecture",
        new Error(`échec de lecture${codeDe(err)}`),
      );
    }
    return new Map();
  }
  return out;
}
