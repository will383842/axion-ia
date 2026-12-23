import "server-only";

// [E10b] Lectures de l'écran « affectation forcée » : liste des collaborateurs affectables et
// affectations déjà faites. Lecture seule, tolérante à une table absente (fenêtre app/worker).

import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

export interface CollaborateurAffectable {
  id: string;
  libelle: string;
}

export interface AffectationFaite {
  id: string;
  creeAt: Date;
  entreprise: string;
  siren: string;
  motif: string;
}

function tableAbsente(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

function lire(v: string | null | undefined): string {
  if (!v) return "";
  try {
    return decryptPii(v).trim();
  } catch {
    return "";
  }
}

/** Collaborateurs au contrat signé, par ordre alphabétique. Le cœur refuse ensuite un retrait ou une résiliation effective. */
export async function lireCollaborateursAffectables(): Promise<CollaborateurAffectable[]> {
  const lignes = await prisma.apporteurReseau.findMany({
    where: { statut: "signe" },
    select: { id: true, prenom: true, nom: true },
    take: 500,
  });
  return lignes
    .map((a) => ({
      id: a.id,
      libelle: `${lire(a.prenom)} ${lire(a.nom)}`.trim() || "Collaborateur",
    }))
    .sort((a, b) => a.libelle.localeCompare(b.libelle, "fr"));
}

async function avecEntreprise(
  lignes: Array<{
    id: string;
    creeAt: Date;
    siren: string;
    motif: string;
    presentationId: string;
  }>,
): Promise<AffectationFaite[]> {
  if (lignes.length === 0) return [];
  const presentations = await prisma.presentationEntreprise.findMany({
    where: { id: { in: lignes.map((l) => l.presentationId) } },
    select: { id: true, denomination: true },
  });
  const nom = new Map(presentations.map((p) => [p.id, p.denomination]));
  return lignes.map((l) => ({
    id: l.id,
    creeAt: l.creeAt,
    siren: l.siren,
    motif: l.motif,
    entreprise: nom.get(l.presentationId) ?? "entreprise non indiquée",
  }));
}

const SELECTION = {
  id: true,
  creeAt: true,
  siren: true,
  motif: true,
  presentationId: true,
} as const;

/** Affectations faites par l'administrateur pour ce collaborateur, les plus récentes d'abord. */
export async function lireAffectationsDe(apporteurId: string): Promise<AffectationFaite[]> {
  try {
    const l = await prisma.apporteurAffectationForcee.findMany({
      where: { apporteurId },
      select: SELECTION,
      orderBy: { creeAt: "desc" },
      take: 100,
    });
    return await avecEntreprise(l);
  } catch (e) {
    if (tableAbsente(e)) return [];
    throw e;
  }
}

/** Affectation née de cette demande, s'il y en a une (ligne au journal de la fiche d'une demande). */
export async function lireAffectationDeLaDemande(
  demandeId: string,
): Promise<AffectationFaite | null> {
  try {
    const l = await prisma.apporteurAffectationForcee.findFirst({
      where: { demandeId },
      select: SELECTION,
      orderBy: { creeAt: "desc" },
    });
    return l ? ((await avecEntreprise([l]))[0] ?? null) : null;
  } catch (e) {
    if (tableAbsente(e)) return null;
    throw e;
  }
}
