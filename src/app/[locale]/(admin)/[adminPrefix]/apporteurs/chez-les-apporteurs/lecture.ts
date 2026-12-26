// Console apporteurs > « Chez les apporteurs » : LECTURE SEULE.
//
// Une ligne par apporteur SIGNÉ (statut `signe`, dossier non neutralisé, non retiré du réseau). Aucune image, aucun rendu de
// support, aucune génération : seulement des dates et des états en texte, lus dans les tables existantes.
// Requêtes bornées (TAILLE_PAGE lignes par page, 3 lectures « in » sur ces seuls identifiants).
// Table absente (migration pas jouée, P2021) : la colonne concernée reste vide et on le dit.

import { idsRetires } from "@/features/apporteurs-reseau/retrait";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

export const TAILLE_PAGE = 50;

export type EtatPhoto = "aucune" | "a_valider" | "validee" | "a_refaire" | "inconnu";

export interface LigneApporteur {
  id: string;
  prenom: string;
  nom: string;
  /** Date de création du code du QR (posé par le passage quotidien : ce n'est PAS la date d'un support produit). */
  premierQrLe: Date | null;
  /** QR désactivé le (le QR imprimé mène alors à l'accueil). */
  qrDesactiveLe: Date | null;
  photo: EtatPhoto;
  derniereVisite: Date | null;
}

export interface LectureChezLesApporteurs {
  etat: "ok" | "indisponible";
  lignes: LigneApporteur[];
  page: number;
  pageSuivante: boolean;
  /** Colonnes dont la table est absente (P2021). */
  absents: ReadonlyArray<"qr" | "photo" | "visite">;
}

const ETATS_PHOTO: ReadonlyArray<EtatPhoto> = ["aucune", "a_valider", "validee", "a_refaire"];

export const LIBELLE_PHOTO: Record<EtatPhoto, string> = {
  aucune: "Pas de photo",
  a_valider: "Photo à valider",
  validee: "Photo validée",
  a_refaire: "Photo à refaire",
  inconnu: "État inconnu",
};

const estP2021 = (err: unknown): boolean => (err as { code?: unknown } | null)?.code === "P2021";

async function tolerant<T>(lecture: () => Promise<T>, repli: T, signaler: () => void): Promise<T> {
  try {
    return await lecture();
  } catch (err) {
    if (!estP2021(err)) throw err;
    signaler();
    return repli;
  }
}

export function pageDemandee(brut: string | string[] | undefined): number {
  const v = Array.isArray(brut) ? brut[0] : brut;
  const n = Number.parseInt(v ?? "1", 10);
  return Number.isInteger(n) && n >= 1 && n <= 1000 ? n : 1;
}

export async function lireChezLesApporteurs(page: number): Promise<LectureChezLesApporteurs> {
  const absents: Array<"qr" | "photo" | "visite"> = [];
  let apporteurs: Array<{ id: string; prenom: string; nom: string }>;
  const retires = [...(await idsRetires())];
  try {
    apporteurs = await prisma.apporteurReseau.findMany({
      where: { statut: "signe", effaceLe: null, id: { notIn: retires } },
      orderBy: [{ signeParSocieteAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * TAILLE_PAGE,
      take: TAILLE_PAGE + 1,
      select: { id: true, prenom: true, nom: true },
    });
  } catch (err) {
    if (!estP2021(err)) throw err;
    return { etat: "indisponible", lignes: [], page, pageSuivante: false, absents };
  }
  const pageSuivante = apporteurs.length > TAILLE_PAGE;
  const visibles = apporteurs.slice(0, TAILLE_PAGE);
  if (visibles.length === 0) {
    return { etat: "ok", lignes: [], page, pageSuivante: false, absents };
  }
  const ids = visibles.map((a) => a.id);

  const [codes, membres, visites] = await Promise.all([
    tolerant(
      () =>
        prisma.apporteurCarteCode.findMany({
          where: { apporteurId: { in: ids } },
          select: { apporteurId: true, creeLe: true, desactiveLe: true },
        }),
      [],
      () => absents.push("qr"),
    ),
    tolerant(
      () =>
        prisma.teamMember.findMany({
          where: { apporteurReseauId: { in: ids } },
          select: { apporteurReseauId: true, photoEtat: true },
        }),
      [],
      () => absents.push("photo"),
    ),
    tolerant(
      () =>
        prisma.apporteurConnexion.groupBy({
          by: ["apporteurId"],
          where: { apporteurId: { in: ids }, evenement: "ouverture", automatique: false },
          _max: { debutAt: true },
        }),
      [],
      () => absents.push("visite"),
    ),
  ]);

  const codeDe = new Map(codes.map((c) => [c.apporteurId, c]));
  const photoDe = new Map(
    membres.flatMap((m) =>
      m.apporteurReseauId ? [[m.apporteurReseauId, m.photoEtat] as const] : [],
    ),
  );
  const visiteDe = new Map(visites.map((v) => [v.apporteurId, v._max.debutAt]));

  const lignes = visibles.map((a): LigneApporteur => {
    const brute = photoDe.get(a.id);
    return {
      id: a.id,
      prenom: decryptPii(a.prenom) ?? "",
      nom: decryptPii(a.nom) ?? "",
      premierQrLe: codeDe.get(a.id)?.creeLe ?? null,
      qrDesactiveLe: codeDe.get(a.id)?.desactiveLe ?? null,
      photo:
        brute === undefined
          ? "aucune"
          : (ETATS_PHOTO as ReadonlyArray<string>).includes(brute)
            ? (brute as EtatPhoto)
            : "inconnu",
      derniereVisite: visiteDe.get(a.id) ?? null,
    };
  });
  return { etat: "ok", lignes, page, pageSuivante, absents };
}
