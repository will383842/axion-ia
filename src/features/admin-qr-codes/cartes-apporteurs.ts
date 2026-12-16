import "server-only";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { urlCarte } from "@/features/apporteurs-reseau/carte-code";
import { cibleDuScan } from "@/features/apporteurs-reseau/carte-resolution";

/** Un QR de carte de visite d'apporteur, tel que la console le montre. */
export interface LigneCarteApporteur {
  code: string;
  url: string;
  apporteur: string;
  /** « en ligne » : le QR mène à la page de la personne ; « accueil » : à l'accueil du site. */
  etat: "en-ligne" | "accueil";
  desactive: boolean;
  creeLe: Date;
}

/** PURE : l'état affiché d'après la cible du scan. Un code désactivé mène toujours à l'accueil. */
export function etatAffiche(cible: string, desactive: boolean): "en-ligne" | "accueil" {
  return !desactive && cible !== "/fr" ? "en-ligne" : "accueil";
}

export async function listerCartesApporteurs(): Promise<LigneCarteApporteur[]> {
  const codes = await prisma.apporteurCarteCode.findMany({
    orderBy: { creeLe: "desc" },
    take: 500,
  });
  if (codes.length === 0) return [];
  const ids = codes.map((c) => c.apporteurId);
  const [apporteurs, membres] = await Promise.all([
    prisma.apporteurReseau.findMany({
      where: { id: { in: ids } },
      select: { id: true, prenom: true, nom: true, statut: true, effaceLe: true, resilieAt: true },
    }),
    prisma.teamMember.findMany({
      where: { apporteurReseauId: { in: ids } },
      select: { apporteurReseauId: true, slug: true, category: true, status: true },
    }),
  ]);
  const parId = new Map(apporteurs.map((a) => [a.id, a]));
  const membreDe = new Map(membres.map((m) => [m.apporteurReseauId, m]));
  return codes.map((c) => {
    const a = parId.get(c.apporteurId) ?? null;
    const m = membreDe.get(c.apporteurId) ?? null;
    const desactive = c.desactiveLe != null;
    const cible = cibleDuScan({
      desactive,
      apporteur: a ? { statut: a.statut, effaceLe: a.effaceLe, resilieAt: a.resilieAt } : null,
      retrait: null,
      slug: m?.slug ?? null,
      fiche:
        m && m.status === "publie" ? { type: "membre", slug: m.slug, category: m.category } : null,
    });
    return {
      code: c.code,
      url: urlCarte(c.code),
      apporteur: a
        ? `${decryptPii(a.prenom) ?? ""} ${decryptPii(a.nom) ?? ""}`.trim() || "—"
        : "Apporteur introuvable",
      etat: etatAffiche(cible, desactive),
      desactive,
      creeLe: c.creeLe,
    };
  });
}
