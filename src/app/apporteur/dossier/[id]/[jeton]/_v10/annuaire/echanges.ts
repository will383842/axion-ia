/**
 * « Mes échanges » (V4-09) : les déclarations et les informations proposées par UN apporteur, lues dans
 * le registre du site. Rien n'est demandé au CRM. La valeur d'une information (chiffrée), la personne
 * présentée et le résultat rendu par le CRM ne sont jamais lus. Module serveur.
 */

import "server-only";

import { lireDeclarationsDe } from "@/features/apporteurs-reseau/declaration-entreprise";
import {
  LIBELLE_TYPE_COMPLEMENT,
  type TypeComplement,
} from "@/features/apporteurs-reseau/completer/regles";
import { prisma } from "@/lib/prisma";

import { texteEtatAvecResteV10 } from "../textes-v10/etats";
import { TEXTES_ECHANGES as T } from "./textes-echanges";

export type GenreEchange = "declarations" | "informations";

export interface Echange {
  cle: string;
  genre: GenreEchange;
  le: Date;
  titre: string;
  entreprise: string;
  detail: string;
}

export const dateEchange = (d: Date) =>
  d
    .toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Europe/Paris",
    })
    .replace(/^1 /, "1ᵉʳ ");

/** Table pas encore migrée (fenêtre app/worker). */
const absente = (e: unknown) => ["P2021", "P2022"].includes((e as { code?: string })?.code ?? "");

async function lireInformations(apporteurId: string): Promise<Echange[]> {
  try {
    const lignes = await prisma.presentationComplement.findMany({
      where: { apporteurId },
      orderBy: { proposeLe: "desc" },
      take: 100,
      select: {
        id: true,
        presentationId: true,
        type: true,
        statut: true,
        proposeLe: true,
        decideLe: true,
      },
    });
    if (lignes.length === 0) return [];
    // Le nom n'est relu que sur les présentations de CET apporteur.
    const presentations = await prisma.presentationEntreprise.findMany({
      where: { apporteurId, id: { in: lignes.map((l) => l.presentationId) } },
      select: { id: true, denomination: true },
    });
    const noms = new Map(presentations.map((p) => [p.id, p.denomination]));
    return lignes.flatMap((l) => {
      const entreprise = noms.get(l.presentationId);
      const texte = T.informations[l.statut as keyof typeof T.informations];
      return entreprise && texte
        ? [
            {
              cle: l.id,
              genre: "informations" as const,
              le: l.decideLe ?? l.proposeLe,
              entreprise,
              titre: texte.titre,
              detail: `${LIBELLE_TYPE_COMPLEMENT[l.type as TypeComplement] ?? T.autre} : ${texte.detail}`,
            },
          ]
        : [];
    });
  } catch (e) {
    if (absente(e)) return [];
    throw e;
  }
}

/** `apporteurId` vient du lien vérifié, jamais d'un formulaire ni d'une adresse. Du plus récent. */
export async function lireEchanges(apporteurId: string): Promise<Echange[]> {
  const [declarations, informations] = await Promise.all([
    lireDeclarationsDe(apporteurId),
    lireInformations(apporteurId),
  ]);
  return [
    ...declarations.map((d) => ({
      cle: d.id,
      genre: "declarations" as const,
      le: d.recueAt,
      titre: T.declaration,
      entreprise: d.denomination,
      // Sans les jours restants : une date, jamais un décompte.
      detail: texteEtatAvecResteV10(d.etat, d.jusquAu, null, dateEchange),
    })),
    ...informations,
  ].sort((a, b) => b.le.getTime() - a.le.getTime());
}
