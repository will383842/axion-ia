/**
 * Lecture de l'écran « E-mails non rangés » et de sa pastille. Lecture seule, aucun appel à Zoho.
 * Le rôle est vérifié ICI aussi, avant toute requête : la page n'est pas le seul rempart.
 */
import * as Sentry from "@sentry/nextjs";

import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { estTableOuColonneAbsente } from "@/lib/commercial-application/reponse-entrante";
import { formatDateFrShort, formatTimeFr } from "@/lib/format-date-fr";
import { PII_DECRYPT_PLACEHOLDER, decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { categoriesVisibles, conditionRole, peutVoirEmailsNonRanges } from "./acces";
import { estAdministration } from "./administration";
import {
  LIBELLES_CATEGORIES,
  LIBELLES_MOTIFS,
  MOTIFS_RANGEMENT,
  estCategorie,
  type Categorie,
} from "./categories";
import type { CompteRendu } from "./compte-rendu";
import { ADRESSE_ILLISIBLE } from "./classer";
import { chargerCompteRendu } from "./compte-rendu-lecture";
import { ONGLETS, conditionOnglet, ordreOnglet, type Onglet } from "./onglets";
import { ADRESSE_EFFACEE } from "./valeurs";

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
  readonly rangement: { readonly le: string; readonly motif: string } | null;
}

export interface ListeEmails {
  readonly etat: "ok";
  readonly lignes: ReadonlyArray<LigneEmail>;
  readonly total: number;
  readonly page: number;
  readonly pages: number;
  readonly parOnglet: Readonly<Record<Onglet, number>>;
  readonly parCategorie: ReadonlyArray<{
    readonly valeur: Categorie;
    readonly libelle: string;
    readonly nombre: number;
  }>;
  /** Compte rendu du relevé ; `null` : la lecture a échoué. */
  readonly releve: CompteRendu | null;
}

export type ResultatLecture =
  ListeEmails | { readonly etat: "refuse" } | { readonly etat: "indisponible" };

/** Adresses de remplacement : la colonne est obligatoire, elles ne sont les adresses de personne. */
const ADRESSES_FICTIVES: ReadonlyMap<string, string> = new Map([
  [ADRESSE_EFFACEE, "Adresse effacée"],
  [ADRESSE_ILLISIBLE, "Adresse illisible"],
]);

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

/** Une panne se signale sans contenu : le nom de l'erreur et des nombres, jamais un message ni une adresse. */
function signaler(quoi: string, etape: string, extra: Record<string, unknown>): void {
  Sentry.captureMessage(`[emails-non-ranges] ${quoi}`, {
    level: "error",
    tags: { ecran: "emails-non-ranges", etape },
    extra,
  });
}

async function lireReleve(): Promise<CompteRendu | null> {
  try {
    return await chargerCompteRendu();
  } catch (err) {
    signaler("compte rendu illisible", "compte-rendu", { erreur: nomErreurNeutre(err) });
    return null;
  }
}

const libelleMotif = (motif: string | null): string => {
  const connu = MOTIFS_RANGEMENT.find((m) => m === motif);
  return connu ? LIBELLES_MOTIFS[connu] : "Raison non précisée";
};

export async function lireEmailsNonRanges(
  demande: {
    readonly onglet: Onglet;
    readonly categorie: Categorie | null;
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

    let illisibles = 0;
    /** `siIllisible` s'affiche à la place : une valeur illisible ne disparaît jamais sans mention. */
    const texte = (valeur: string | null, siIllisible: string): string | null => {
      const clair = lire(valeur);
      if (clair !== undefined) return clair || null;
      illisibles += 1;
      return siIllisible;
    };
    const adresseAffichee = (valeur: string): string => {
      const clair = texte(valeur, "Adresse illisible") ?? "Adresse illisible";
      return ADRESSES_FICTIVES.get(clair) ?? clair;
    };
    const affichees = lignes.map((l) => {
      const texteNonGarde = l.objetChiffre === null && l.extraitChiffre === null;
      const adresse = adresseAffichee(l.adresseChiffree);
      const categorie = estCategorie(l.categorie) ? l.categorie : "autre";
      return {
        id: l.id,
        spam: l.dossier === "spam",
        recuLe: quand(l.recuLe),
        adresse,
        nom: texte(l.nomChiffre, "Nom illisible"),
        objet:
          texte(l.objetChiffre, "Objet illisible") ??
          (texteNonGarde ? "Objet non affiché" : "Sans objet"),
        extrait: texte(l.extraitChiffre, "Extrait illisible"),
        texteNonGarde,
        // Jamais dans le Spam : l'expéditeur y est trop souvent imité.
        categorie:
          categorie === "autre" && l.dossier !== "spam" && estAdministration(adresse)
            ? "Administration"
            : LIBELLES_CATEGORIES[categorie],
        dejaConnu: l.situation === "connu",
        pieceJointe: l.aPieceJointe,
        traiteLe: l.traiteLe ? quand(l.traiteLe) : null,
        rangement: l.rangeLe ? { le: quand(l.rangeLe), motif: libelleMotif(l.rangeMotif) } : null,
      };
    });
    if (illisibles > 0) signaler("textes indéchiffrables", "dechiffrement", { nombre: illisibles });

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
        libelle: LIBELLES_CATEGORIES[c],
        nombre: nombreDe(c),
      })),
      lignes: affichees,
    };
  } catch (err) {
    // Fenêtre de mise en ligne : la migration n'est pas encore passée.
    if (estTableOuColonneAbsente(err)) return { etat: "indisponible" };
    throw err;
  }
}

/**
 * La pastille du menu : le compte de l'onglet « À traiter » pour ce rôle. Ne lève jamais : une panne rend 0,
 * comme « rien à traiter », donc elle est signalée (sauf table absente, normal pendant une mise en ligne).
 */
export async function compterEmailsNonRanges(role: Role): Promise<number> {
  if (!peutVoirEmailsNonRanges(role)) return 0;
  try {
    return await prisma.emailNonRange.count({
      where: { ...conditionOnglet("a-traiter"), ...conditionRole(role) },
    });
  } catch (err) {
    if (!estTableOuColonneAbsente(err)) {
      signaler("pastille illisible", "pastille", { erreur: nomErreurNeutre(err) });
    }
    return 0;
  }
}
