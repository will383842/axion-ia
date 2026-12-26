import "server-only";

/**
 * Console « Photos des apporteurs » (lot 6-C1) : LECTURE seule de l'historique des photos.
 * Métadonnées seulement : jamais le jeton, le chemin, l'empreinte ni les octets.
 */
import { prisma } from "@/lib/prisma";
import { lirePii } from "@/lib/pii-lisible";

export const PAR_PAGE = 30;
const PAR_APPORTEUR_MAX = 100;

const CHAMPS = {
  id: true,
  memberId: true,
  apporteurId: true,
  etat: true,
  origine: true,
  retraitOrigine: true,
  retraitMotif: true,
  creeAt: true,
  publieeAt: true,
  remplaceeAt: true,
  retireeAt: true,
} as const;

export interface LignePhoto {
  id: string;
  memberId: string;
  apporteurId: string;
  nom: string;
  etat: string;
  origine: string;
  retraitOrigine: string | null;
  retraitMotif: string | null;
  creeAt: Date;
  publieeAt: Date | null;
  remplaceeAt: Date | null;
  retireeAt: Date | null;
}

type Brute = Omit<LignePhoto, "nom" | "apporteurId"> & { apporteurId: string | null };

const NOM_ILLISIBLE = "Nom non lisible";

export async function lireNoms(ids: ReadonlyArray<string>): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const dossiers = await prisma.apporteurReseau.findMany({
    where: { id: { in: [...new Set(ids)] } },
    select: { id: true, prenom: true, nom: true },
  });
  return new Map(
    dossiers.map((d) => {
      const nom = [lirePii(d.prenom), lirePii(d.nom)].filter(Boolean).join(" ");
      return [d.id, nom || NOM_ILLISIBLE];
    }),
  );
}

async function nommer(brutes: ReadonlyArray<Brute>): Promise<LignePhoto[]> {
  const lignes = brutes.filter((l): l is Brute & { apporteurId: string } => l.apporteurId !== null);
  const noms = await lireNoms(lignes.map((l) => l.apporteurId));
  return lignes.map((l) => ({ ...l, nom: noms.get(l.apporteurId) ?? NOM_ILLISIBLE }));
}

/** Les photos les plus récentes, tous apporteurs, par pages. */
export async function lirePhotosRecentesConsole(
  page: number,
): Promise<{ lignes: LignePhoto[]; suite: boolean }> {
  const brutes = (await prisma.teamMemberPhoto.findMany({
    where: { apporteurId: { not: null } },
    orderBy: [{ creeAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * PAR_PAGE,
    take: PAR_PAGE + 1,
    select: CHAMPS,
  })) as Brute[];
  return { lignes: await nommer(brutes.slice(0, PAR_PAGE)), suite: brutes.length > PAR_PAGE };
}

/** L'historique d'UN apporteur (les plus récentes d'abord). */
export async function lireHistoriqueApporteur(apporteurId: string): Promise<LignePhoto[]> {
  const brutes = (await prisma.teamMemberPhoto.findMany({
    where: { apporteurId },
    orderBy: [{ creeAt: "desc" }, { id: "desc" }],
    take: PAR_APPORTEUR_MAX,
    select: CHAMPS,
  })) as Brute[];
  return nommer(brutes);
}

/** Trace de consultation d'un écran qui montre des photos de personnes. Jamais bloquante. */
export async function journaliserConsultation(
  adminUserId: string,
  apporteurId: string | null,
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId,
        action: "apporteur_reseau.photos_consultees",
        targetType: "apporteur_reseau",
        targetId: apporteurId,
      },
    });
  } catch (err) {
    console.error(
      "[photos-console] consultation non journalisée",
      err instanceof Error ? err.name : "",
    );
  }
}
