import "server-only";

/**
 * Console « Photos des apporteurs » (lot 6-C1) : LECTURE seule de l'historique des photos.
 * Métadonnées seulement : jamais le jeton, le chemin, l'empreinte ni les octets. Le jeton est lu ICI pour
 * comparer la ligne à la photo de la fiche ; il n'en sort que deux booléens (`retirable`, `enPlace`).
 */
import { prisma } from "@/lib/prisma";
import { lirePii } from "@/lib/pii-lisible";
import { ficheBloquee } from "@/server/equipe/photo-auto/publier";
import { jetonDeUrl } from "@/server/equipe/photo-variantes";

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
  refusMotif: true,
  raisonNonPublication: true,
  jeton: true,
} as const;

const CHAMPS_FICHE = {
  id: true,
  status: true,
  photoKind: true,
  photoEtat: true,
  photoUrl256: true,
  photoEffaceeAt: true,
  erasureRequestedAt: true,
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
  refusMotif: string | null;
  raisonNonPublication: string | null;
  /** Le retrait a un sens : photo remplacée, ou photo que la fiche pointe encore. */
  retirable: boolean;
  /** La photo est réellement affichée aujourd'hui. */
  enPlace: boolean;
}

type Brute = Omit<LignePhoto, "nom" | "apporteurId" | "retirable" | "enPlace"> & {
  apporteurId: string | null;
  jeton: string | null;
};

interface Fiche {
  id: string;
  status: string;
  photoKind: string;
  photoEtat: string;
  photoUrl256: string | null;
  photoEffaceeAt: Date | null;
  erasureRequestedAt: Date | null;
}

async function lireFiches(ids: ReadonlyArray<string>): Promise<Map<string, Fiche>> {
  if (ids.length === 0) return new Map();
  const fiches = (await prisma.teamMember.findMany({
    where: { id: { in: [...new Set(ids)] } },
    select: CHAMPS_FICHE,
  })) as Fiche[];
  return new Map(fiches.map((f) => [f.id, f]));
}

/** La photo servie est celle que pointe la FICHE : l'état de la ligne ne suffit pas à le savoir. */
function situer(l: Brute, fiche: Fiche | undefined): { retirable: boolean; enPlace: boolean } {
  const retirable =
    fiche !== undefined &&
    !ficheBloquee(fiche) &&
    (l.etat === "precedente" ||
      (l.etat === "publiee" && l.jeton !== null && l.jeton === jetonDeUrl(fiche.photoUrl256)));
  const enPlace =
    retirable &&
    l.etat === "publiee" &&
    fiche?.photoKind === "reelle" &&
    fiche.photoEtat === "validee";
  return { retirable, enPlace };
}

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
  const fiches = await lireFiches(lignes.map((l) => l.memberId));
  return lignes.map((l) => {
    const { jeton: _jeton, ...reste } = l;
    return {
      ...reste,
      ...situer(l, fiches.get(l.memberId)),
      nom: noms.get(l.apporteurId) ?? NOM_ILLISIBLE,
    };
  });
}

/** Relecture avant un retrait : la photo de CET apporteur peut-elle être retirée aujourd'hui ? */
export async function estRetirable(apporteurId: string, photoId: string): Promise<boolean> {
  const l = (await prisma.teamMemberPhoto.findFirst({
    where: { id: photoId, apporteurId },
    select: CHAMPS,
  })) as Brute | null;
  if (l === null) return false;
  return situer(l, (await lireFiches([l.memberId])).get(l.memberId)).retirable;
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
