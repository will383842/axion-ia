/**
 * Console V10, liste des apporteurs : la lecture complète, triée et filtrée CÔTÉ SERVEUR.
 *
 * Toutes les fiches de l'onglet sont lues (aucun plafond, y compris pour la recherche par nom, qui
 * est chiffré en base), puis seule la page demandée (`PAR_PAGE` lignes) part au navigateur. Le
 * périmètre d'un onglet est le même que dans `requetes-console.ts`.
 */

import "server-only";

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import {
  LIBELLE_STATUT_APPORTEUR,
  PAR_PAGE,
  type LigneApporteur,
} from "@/features/apporteurs-reseau/requetes-console";
import { idsRetires } from "@/features/apporteurs-reseau/retrait";
import { WHERE_PIECE_A_JUGER } from "@/features/apporteurs-reseau/pieces-a-juger";
import { totauxCommissions } from "@/features/apporteurs-reseau/totaux-commissions";
import type { ApporteurReseauStatut } from "../../../../../../../prisma/generated/client";
import type { CriteresListe } from "@/components/admin/apporteurs/v10/criteres-liste";

export interface LectureListe {
  lignes: LigneApporteur[];
  total: number;
  page: number;
  pages: number;
}

const sansAccent = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const jourDeParis = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const ordreFr = new Intl.Collator("fr-FR", { sensitivity: "base" });

export async function lireListeApporteurs(o: {
  statuts?: readonly ApporteurReseauStatut[];
  retires?: boolean;
  criteres: CriteresListe;
  page: number;
  /** Export : toutes les lignes retenues, sans découpage en pages. */
  tout?: boolean;
  /** Rôle qui n'ouvre pas le dossier : la recherche ne porte que sur le nom et la dénomination. */
  identiteSeulement: boolean;
}): Promise<LectureListe> {
  if (process.env.DATABASE_URL?.includes("stub.invalid"))
    return { lignes: [], total: 0, page: 1, pages: 1 };
  const c = o.criteres;
  const restreint = o.identiteSeulement;
  const retires = [...(await idsRetires())];
  const fiches = await prisma.apporteurReseau.findMany({
    where: {
      effaceLe: null,
      ...(o.retires
        ? { id: { in: retires } }
        : {
            ...(o.statuts ? { statut: { in: [...o.statuts] } } : {}),
            ...(retires.length > 0 ? { id: { notIn: retires } } : {}),
          }),
      ...(restreint || !c.tva ? {} : { regimeTva: c.tva }),
      ...(restreint || !c.parrain
        ? {}
        : { parrainId: c.parrain === "avec" ? { not: null } : null }),
    },
    orderBy: [{ creeAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      prenom: true,
      nom: true,
      email: true,
      siren: true,
      adresse: true,
      statut: true,
      denomination: true,
      creeAt: true,
      signeParSocieteAt: true,
      _count: { select: { presentations: true } },
      commissions: {
        select: {
          statut: true,
          montantCents: true,
          activite: true,
          verseeAt: true,
          releveMois: true,
        },
      },
    },
  });

  const noms = new Map<string, string>();
  const nomDe = (f: (typeof fiches)[number]) => {
    let nom = noms.get(f.id);
    if (nom === undefined) {
      nom = `${decryptPii(f.prenom) ?? ""} ${decryptPii(f.nom) ?? ""}`.trim();
      noms.set(f.id, nom);
    }
    return nom;
  };

  const cherche = sansAccent(c.q);
  const chiffres = c.q.replace(/[\s.]/g, "");
  const ville = restreint ? "" : sansAccent(c.ville);
  const retenues = fiches.filter((f) => {
    if (ville && !sansAccent(f.adresse ?? "").includes(ville)) return false;
    if (c.du || c.au) {
      const entree = jourDeParis.format(f.creeAt);
      if ((c.du && entree < c.du) || (c.au && entree > c.au)) return false;
    }
    if (!cherche) return true;
    if (sansAccent(f.denomination ?? "").includes(cherche)) return true;
    if (!restreint) {
      if (/^\d{9}$/.test(chiffres) && f.siren === chiffres) return true;
      if (sansAccent(f.adresse ?? "").includes(cherche)) return true;
      if (sansAccent(decryptPii(f.email) ?? "").includes(cherche)) return true;
    }
    return sansAccent(nomDe(f)).includes(cherche);
  });

  // UNE requête groupée pour toutes les fiches retenues (pas de lecture par apporteur).
  const aJuger = retenues.length
    ? await prisma.pieceApporteur.groupBy({
        by: ["apporteurId"],
        where: {
          ...WHERE_PIECE_A_JUGER,
          apporteurId: { in: retenues.map((f) => f.id).filter((id) => !retires.includes(id)) },
        },
        _count: { _all: true },
      })
    : [];
  const pieces = new Map(aJuger.map((g) => [g.apporteurId, g._count._all]));
  const completes = retenues.map((f) => ({
    fiche: f,
    ...totauxCommissions(f.commissions),
    piecesAJuger: pieces.get(f.id) ?? 0,
    entreprises: f._count.presentations,
  }));

  type Complete = (typeof completes)[number];
  const comparer: Record<CriteresListe["tri"], (a: Complete, b: Complete) => number> = {
    entree: (a, b) => a.fiche.creeAt.getTime() - b.fiche.creeAt.getTime(),
    contrat: (a, b) =>
      (a.fiche.signeParSocieteAt ?? a.fiche.creeAt).getTime() -
      (b.fiche.signeParSocieteAt ?? b.fiche.creeAt).getTime(),
    nom: (a, b) => ordreFr.compare(nomDe(a.fiche), nomDe(b.fiche)),
    etat: (a, b) =>
      ordreFr.compare(
        LIBELLE_STATUT_APPORTEUR[a.fiche.statut],
        LIBELLE_STATUT_APPORTEUR[b.fiche.statut],
      ),
    pieces: (a, b) => a.piecesAJuger - b.piecesAJuger,
    entreprises: (a, b) => a.entreprises - b.entreprises,
    a_verser: (a, b) => a.commissionsDuesCents - b.commissionsDuesCents,
    verse: (a, b) => a.commissionsVerseesCents - b.commissionsVerseesCents,
  };
  const signe = c.sens === "asc" ? 1 : -1;
  // Tri stable : à égalité, l'ordre de lecture (plus récent d'abord, puis id) est gardé.
  completes.sort((a, b) => signe * comparer[c.tri](a, b));

  const total = completes.length;
  const pages = Math.max(1, Math.ceil(total / PAR_PAGE));
  const page = Math.min(pages, Math.max(1, Math.floor(o.page) || 1));
  return {
    total,
    pages,
    page,
    lignes: (o.tout ? completes : completes.slice((page - 1) * PAR_PAGE, page * PAR_PAGE)).map(
      (x) => ({
        id: x.fiche.id,
        nom: nomDe(x.fiche) || "(sans nom)",
        statut: x.fiche.statut,
        denomination: x.fiche.denomination,
        entreprises: x.entreprises,
        commissionsDuesCents: x.commissionsDuesCents,
        commissionsVerseesCents: x.commissionsVerseesCents,
        piecesAJuger: x.piecesAJuger,
        creeAt: x.fiche.creeAt,
        signeParSocieteAt: x.fiche.signeParSocieteAt,
      }),
    ),
  };
}
