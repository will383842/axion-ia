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
  lireEntrepriseParSiren,
  lireEtablissementParSiret,
  type ResultatRegistre,
} from "@/server/registre-entreprises/annuaire";

import { lireEtablissements } from "./etablissement-presentation";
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

/** Note le constat d'une présentation (remplace le précédent). Ne lève JAMAIS ; rend true si écrit. */
export async function enregistrerConstat(
  presentationId: string,
  constat: ConstatRegistre,
  maintenant: Date,
): Promise<boolean> {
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
    return true;
  } catch (err) {
    if (tableAbsente(err)) return false;
    signalerErreurReseau(
      `registre-presentation:ecriture presentation=${presentationId}`,
      new Error(`échec d'écriture${codeDe(err)}`),
    );
    return false;
  }
}

/** Constats connus pour ces présentations, par identifiant. Table absente ou base en panne : Map vide. */
export async function lireRegistres(ids: readonly string[]): Promise<Map<string, ConstatRegistre>> {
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

/** Plan T2, PR3 : au plus 30 présentations par passage. */
export const LIMITE_COMPLETION = 30;
const DELAI_RETENTE_MS = 24 * 3600 * 1000;

/** Table absente côté SQL brut : Prisma le dit P2010 (code Postgres 42P01) ou P2021. */
const tableAbsenteBrut = (err: unknown): boolean =>
  tableAbsente(err) ||
  ((err as { code?: unknown } | null)?.code === "P2010" &&
    JSON.stringify((err as { meta?: unknown }).meta ?? "").includes("42P01"));

interface ACompleter {
  id: string;
  siren: string;
  /** Date de référence pour « la plus ancienne d'abord ». */
  depuis: Date;
}

/**
 * Complète les présentations ANCIENNES : sans constat du registre, ou dont le constat est `indisponible` depuis plus
 * de 24 h. La plus ancienne d'abord, 30 au plus. Une erreur sur une ligne ne coupe pas les suivantes.
 * Rend le nombre de présentations traitées (table absente : 0).
 */
export async function completerRegistresManquants(maintenant: Date): Promise<number> {
  let lignes: ACompleter[];
  try {
    const sans = await prisma.$queryRaw<Array<{ id: string; siren: string; cree_at: Date }>>`
      SELECT p.id, p.siren, p.cree_at
      FROM presentations_entreprise p
      LEFT JOIN presentations_registre r ON r.presentation_id = p.id
      WHERE r.presentation_id IS NULL
      ORDER BY p.cree_at ASC
      LIMIT ${LIMITE_COMPLETION}`;
    const anciens = await prisma.presentationRegistre.findMany({
      where: {
        etat: "indisponible",
        controleAt: { lt: new Date(maintenant.getTime() - DELAI_RETENTE_MS) },
      },
      orderBy: { controleAt: "asc" },
      take: LIMITE_COMPLETION,
      select: { presentationId: true, controleAt: true },
    });
    const sirens = anciens.length
      ? await prisma.presentationEntreprise.findMany({
          where: { id: { in: anciens.map((a) => a.presentationId) } },
          select: { id: true, siren: true },
        })
      : [];
    const sirenDe = new Map(sirens.map((x) => [x.id, x.siren] as const));
    lignes = sans.map((l) => ({ id: l.id, siren: l.siren, depuis: new Date(l.cree_at) }));
    for (const a of anciens) {
      const siren = sirenDe.get(a.presentationId);
      if (siren) lignes.push({ id: a.presentationId, siren, depuis: a.controleAt });
    }
    lignes.sort((a, b) => a.depuis.getTime() - b.depuis.getTime());
    lignes = lignes.slice(0, LIMITE_COMPLETION);
  } catch (err) {
    if (tableAbsenteBrut(err)) return 0;
    signalerErreurReseau(
      "registre-presentation:completion-lecture",
      new Error(`échec de lecture${codeDe(err)}`),
    );
    return 0;
  }
  if (lignes.length === 0) return 0;

  let etablissements: Awaited<ReturnType<typeof lireEtablissements>>;
  try {
    etablissements = await lireEtablissements(lignes.map((l) => l.id));
  } catch (err) {
    signalerErreurReseau(
      "registre-presentation:completion-siret",
      new Error(`échec de lecture${codeDe(err)}`),
    );
    return 0;
  }

  // Ni `constaterRegistre` ni `enregistrerConstat` ne lèvent : un échec de lecture du registre (SIRET ou SIREN)
  // devient un constat « indisponible » daté de `maintenant`, qui sort la ligne de la tête de file pour 24 h.
  let traitees = 0;
  for (const l of lignes) {
    const siret = etablissements.get(l.id)?.siret ?? null;
    const constat = siret
      ? await constaterRegistre(siret)
      : await constaterRegistre(l.siren, lireEntrepriseParSiren);
    // Lu par SIREN, un « introuvable » porte le SIREN (9 chiffres) : pas de SIRET à noter.
    if (constat.siret && constat.siret.length !== 14) constat.siret = null;
    if (await enregistrerConstat(l.id, constat, maintenant)) traitees += 1;
  }
  return traitees;
}
