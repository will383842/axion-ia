/**
 * Lecture de l'écran « E-mails non rangés » et de sa pastille. Lecture seule, aucun appel à Zoho.
 * Le rôle est vérifié ICI aussi, avant toute requête : la page n'est pas le seul rempart.
 */
import * as Sentry from "@sentry/nextjs";

import { estTableOuColonneAbsente } from "@/lib/commercial-application/reponse-entrante";
import { formatDateFrShort, formatTimeFr } from "@/lib/format-date-fr";
import { PII_DECRYPT_PLACEHOLDER, decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import {
  CATEGORIES,
  categoriesVisibles,
  conditionRole,
  peutVoirEmailsNonRanges,
  type CategorieEmail,
} from "./acces";
import { CLE_COMPTE_RENDU, lireCompteRendu, type EtatReleve } from "./compte-rendu";
import { ONGLETS, conditionOnglet, ordreOnglet, type Onglet } from "./onglets";

export const PAR_PAGE = 50;

type Role = string | null | undefined;

/** Une ligne prête à afficher : textes déchiffrés, dates déjà écrites à l'heure de Paris. */
export interface LigneEmail {
  readonly id: string;
  readonly spam: boolean;
  readonly recuLe: string;
  readonly adresse: string;
  readonly nom: string | null;
  readonly objet: string;
  readonly extrait: string | null;
  /** Ni objet ni extrait en base : retirés exprès au relevé, ou message sans texte. */
  readonly texteNonGarde: boolean;
  readonly categorie: string;
  readonly dejaConnu: boolean;
  readonly pieceJointe: boolean;
  readonly traiteLe: string | null;
  readonly rangement: { readonly le: string; readonly dansUneFiche: boolean } | null;
}

export interface ListeEmails {
  readonly etat: "ok";
  readonly lignes: ReadonlyArray<LigneEmail>;
  readonly total: number;
  readonly page: number;
  readonly pages: number;
  readonly parOnglet: Readonly<Record<Onglet, number>>;
  readonly parCategorie: ReadonlyArray<{
    readonly valeur: CategorieEmail;
    readonly libelle: string;
    readonly nombre: number;
  }>;
  readonly releve: EtatReleve;
}

export type ResultatLecture =
  ListeEmails | { readonly etat: "refuse" } | { readonly etat: "indisponible" };

/** `undefined` : la valeur existe mais ne se déchiffre pas. */
function lire(valeur: string | null): string | null | undefined {
  try {
    const clair = decryptPii(valeur);
    return clair === PII_DECRYPT_PLACEHOLDER ? undefined : clair;
  } catch {
    return undefined;
  }
}

const quand = (d: Date): string => `${formatDateFrShort(d)} à ${formatTimeFr(d)}`;

async function lireReleve(): Promise<EtatReleve> {
  try {
    const ligne = await prisma.setting.findUnique({
      where: { key: CLE_COMPTE_RENDU },
      select: { value: true },
    });
    return lireCompteRendu(ligne?.value ?? null, new Date());
  } catch (err) {
    Sentry.captureException(err, { tags: { ecran: "emails-non-ranges", etape: "compte-rendu" } });
    return { etat: "illisible" };
  }
}

export async function lireEmailsNonRanges(
  demande: {
    readonly onglet: Onglet;
    readonly categorie: CategorieEmail | null;
    readonly page: number;
  },
  role: Role,
): Promise<ResultatLecture> {
  if (!peutVoirEmailsNonRanges(role)) return { etat: "refuse" };
  const visibles = categoriesVisibles(role);
  const categorie =
    demande.categorie !== null && visibles.includes(demande.categorie) ? demande.categorie : null;
  const ou = (onglet: Onglet) => ({ ...conditionOnglet(onglet), ...conditionRole(role) });

  try {
    const onglets = Object.keys(ONGLETS) as Onglet[];
    const [comptes, groupes, releve] = await Promise.all([
      Promise.all(onglets.map((o) => prisma.emailNonRange.count({ where: ou(o) }))),
      prisma.emailNonRange.groupBy({
        by: ["categorie"],
        where: ou(demande.onglet),
        _count: { _all: true },
      }),
      lireReleve(),
    ]);
    const nombreDe = (c: string): number =>
      groupes.find((g) => g.categorie === c)?._count._all ?? 0;
    const total =
      categorie !== null
        ? nombreDe(categorie)
        : groupes.reduce((somme, g) => somme + g._count._all, 0);
    const pages = Math.max(1, Math.ceil(total / PAR_PAGE));
    const page = Math.min(Math.max(1, demande.page), pages);

    const lignes = await prisma.emailNonRange.findMany({
      where: { ...ou(demande.onglet), ...(categorie !== null ? { categorie } : {}) },
      orderBy: ordreOnglet(demande.onglet),
      take: PAR_PAGE,
      skip: (page - 1) * PAR_PAGE,
      select: {
        id: true,
        dossier: true,
        recuLe: true,
        adresseChiffree: true,
        nomChiffre: true,
        objetChiffre: true,
        extraitChiffre: true,
        categorie: true,
        situation: true,
        aPieceJointe: true,
        traiteLe: true,
        rangeLe: true,
        rangeMotif: true,
      },
    });

    return {
      etat: "ok",
      total,
      page,
      pages,
      releve,
      parOnglet: Object.fromEntries(onglets.map((o, i) => [o, comptes[i] ?? 0])) as Record<
        Onglet,
        number
      >,
      parCategorie: visibles.map((c) => ({
        valeur: c,
        libelle: CATEGORIES[c].filtre,
        nombre: nombreDe(c),
      })),
      lignes: lignes.map((l) => {
        const objet = lire(l.objetChiffre);
        const texteNonGarde = l.objetChiffre === null && l.extraitChiffre === null;
        const sansObjet = texteNonGarde ? "Objet non affiché" : "Sans objet";
        return {
          id: l.id,
          spam: l.dossier === "spam",
          recuLe: quand(l.recuLe),
          adresse: lire(l.adresseChiffree) ?? "Adresse illisible",
          nom: lire(l.nomChiffre) || null,
          objet: objet === undefined ? "Objet illisible" : objet || sansObjet,
          extrait: lire(l.extraitChiffre) || null,
          texteNonGarde,
          categorie: (CATEGORIES[l.categorie as CategorieEmail] ?? CATEGORIES.autre).une,
          dejaConnu: l.situation === "connu",
          pieceJointe: l.aPieceJointe,
          traiteLe: l.traiteLe ? quand(l.traiteLe) : null,
          rangement: l.rangeLe
            ? { le: quand(l.rangeLe), dansUneFiche: l.rangeMotif === "message-range" }
            : null,
        };
      }),
    };
  } catch (err) {
    // Fenêtre de mise en ligne : la migration n'est pas encore passée.
    if (estTableOuColonneAbsente(err)) return { etat: "indisponible" };
    throw err;
  }
}

/** La pastille du menu : le compte de l'onglet « À traiter » pour ce rôle. Ne lève jamais. */
export async function compterEmailsNonRanges(role: Role): Promise<number> {
  if (!peutVoirEmailsNonRanges(role)) return 0;
  try {
    return await prisma.emailNonRange.count({
      where: { ...conditionOnglet("a-traiter"), ...conditionRole(role) },
    });
  } catch {
    return 0;
  }
}
