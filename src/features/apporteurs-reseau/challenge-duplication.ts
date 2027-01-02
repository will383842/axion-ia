/**
 * Challenges d'apporteurs — DUPLIQUER (un challenge, ou une année) et EXPORTER le calendrier (lot 5-D3).
 *
 * Une copie est un BROUILLON : dates décalées, règlement REGÉNÉRÉ pour les nouvelles dates (le texte
 * d'origine porte les anciennes, il n'est jamais recopié) et donc à relire. L'export a le schéma de
 * l'import : le rejouer ne crée rien.
 */
import { prisma } from "@/lib/prisma";

import {
  controlerContenu,
  creerBrouillonImporte,
  lireSituations,
  placer,
  type ChallengeImporte,
  type LigneImport,
} from "./challenge-import";
import { niveauDe } from "./challenge-paliers";
import { demarragePublie, type Reservation } from "./challenge-periode-personne";
import { genererReglement, type TypeRecompense } from "./challenge-reglement-genere";
import { jourParisDe } from "./challenge-regles";

const enJour = (d: Date): string => d.toISOString().slice(0, 10);

/** Décale de `mois` mois ; un dernier jour de mois reste un dernier jour de mois. */
export function decalerDeMois(j: string, mois: number): string {
  const [a, m, d] = j.split("-").map(Number) as [number, number, number];
  const dernier = (an: number, mo: number) => new Date(Date.UTC(an, mo, 0)).getUTCDate();
  const cible = new Date(Date.UTC(a, m - 1 + mois, 1));
  const max = dernier(cible.getUTCFullYear(), cible.getUTCMonth() + 1);
  cible.setUTCDate(d === dernier(a, m) ? max : Math.min(d, max));
  return enJour(cible);
}

const ecart = (a: string, b: string): number =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const plusJours = (j: string, n: number): string =>
  enJour(new Date(Date.parse(`${j}T00:00:00Z`) + n * 86_400_000));

const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

/** Le titre suit les dates : le mois (mot entier, avec « de » ou « d' ») et l'année ; le reste est à relire. */
function titreDecale(titre: string, avant: string, apres: string): string {
  const ancien = MOIS[Number(avant.slice(5, 7)) - 1]!;
  const nouveau = MOIS[Number(apres.slice(5, 7)) - 1]!;
  return titre
    .replace(
      new RegExp(`(?<!\\p{L})(de |d['’])?(${ancien})(?!\\p{L})`, "giu"),
      (_t, lien: string | undefined, m: string) =>
        (lien ? (/^[ao]/.test(nouveau) ? "d’" : "de ") : "") +
        (m[0] === m[0]!.toUpperCase() ? nouveau[0]!.toUpperCase() + nouveau.slice(1) : nouveau),
    )
    .replaceAll(avant.slice(0, 4), apres.slice(0, 4))
    .slice(0, 120);
}

/** Tous les challenges, sauf les brouillons mis à l'écart, avec leurs niveaux en cours. */
async function lireSources() {
  const challenges = await prisma.challengeApporteur.findMany({
    orderBy: [{ debutLe: "asc" }, { creeAt: "asc" }],
  });
  const paliers = await prisma.challengePalier.findMany({
    where: { challengeId: { in: challenges.map((c) => c.id) } },
    orderBy: { rang: "asc" },
  });
  return challenges
    .filter(
      (c) =>
        c.statut !== "archive" ||
        (c.publieAt !== null &&
          c.archiveAt !== null &&
          jourParisDe(c.archiveAt) >= enJour(c.debutLe)),
    )
    .map((c) => {
      const siens = paliers.filter(
        (p) => p.challengeId === c.id && p.versionReglement === (c.version ?? 1),
      );
      return {
        c,
        paliers: siens.length
          ? siens.map((p) => ({
              seuil: p.seuilJournees,
              montantHtCents: p.montantHtCents,
              typeRecompense: p.typeRecompense as TypeRecompense,
              libelleRecompense: p.libelleRecompense,
              libelle: p.libelle,
            }))
          : // Challenge à un seuil (avant les niveaux) : un niveau égal à sa règle.
            [
              {
                seuil: c.seuil,
                montantHtCents: c.primeHtCents,
                typeRecompense: "argent" as const,
                libelleRecompense: null,
                libelle: "Niveau 1",
              },
            ],
      };
    });
}

type Source = Awaited<ReturnType<typeof lireSources>>[number];

function copie(
  { c, paliers }: Source,
  mois: number,
  reserve: Reservation | null,
): ChallengeImporte {
  const debutLe = decalerDeMois(enJour(c.debutLe), mois);
  const finLe = decalerDeMois(enJour(c.finLe), mois);
  const paiementJusquAu = c.paiementJusquAu
    ? plusJours(finLe, ecart(enJour(c.finLe), enJour(c.paiementJusquAu)))
    : null;
  return {
    niveau: niveauDe(c),
    titre: titreDecale(c.titre, enJour(c.debutLe), debutLe),
    debutLe,
    finLe,
    paiementJusquAu,
    reglement: genererReglement({
      debutLe,
      finLe,
      paiementJusquAu: paiementJusquAu ?? "",
      marches: paliers,
      prixNetMinimumCents: c.prixNetMinimumCents,
      carenceJours: c.carenceJours,
      reserve,
    }),
    ...(reserve ? { reserve } : {}),
    prixNetMinimumCents: c.prixNetMinimumCents,
    carenceJours: c.carenceJours,
    dureeIndividuelleJours: c.dureeIndividuelleJours,
    departAuPlusTotLe: c.departAuPlusTotLe
      ? decalerDeMois(enJour(c.departAuPlusTotLe), mois)
      : null,
    entrantsJusquAu: c.entrantsJusquAu ? decalerDeMois(enJour(c.entrantsJusquAu), mois) : null,
    fenetreMois: c.fenetreMois,
    plafondBeneficiaires: c.plafondBeneficiaires,
    paliers,
  };
}

async function dupliquer(sources: Source[], mois: number, auteur: string): Promise<LigneImport[]> {
  const lignes: LigneImport[] = [];
  for (const s of sources) {
    const base = { id: s.c.id, titre: s.c.titre };
    // Ses dates ne se décalent pas d'un bloc : dernière signature, départ, jour de la publication.
    if (!["mensuel", "temps_fort", "annuel"].includes(niveauDe(s.c)) || !s.c.paiementJusquAu) {
      const motif = s.c.paiementJusquAu
        ? "Ce type de challenge ne se duplique pas : créez-le depuis « Nouveau challenge »."
        : "Ce challenge n'a pas de date limite de paiement.";
      lignes.push({ ...base, etat: "refuse", motif });
      continue;
    }
    // Réservé : la copie se rattache au démarrage ouvert à SA date, jamais à celui de l'original.
    const reserve = s.c.reserveApresId
      ? await demarragePublie(decalerDeMois(enJour(s.c.debutLe), mois))
      : null;
    if (s.c.reserveApresId && !reserve) {
      const motif =
        "Aucun challenge « Premiers pas » publié n'est ouvert à la date de la copie : elle ne peut pas être réservée.";
      lignes.push({ ...base, etat: "refuse", motif });
      continue;
    }
    const v = copie(s, mois, reserve);
    base.titre = v.titre;
    const ecarts = controlerContenu(v);
    if (ecarts.length) {
      lignes.push({ ...base, etat: "refuse", motif: ecarts.join(" ") });
      continue;
    }
    const place = placer(v, await lireSituations());
    if (place !== "libre") {
      lignes.push(
        place === "deja_present"
          ? { ...base, etat: "deja_present", motif: null }
          : {
              ...base,
              etat: "refuse",
              motif: "Un challenge de même niveau couvre déjà une partie de cette période.",
            },
      );
      continue;
    }
    try {
      const id = await creerBrouillonImporte(v, auteur, "duplication");
      lignes.push({ ...base, etat: id ? "cree" : "deja_present", motif: null });
    } catch {
      lignes.push({ ...base, etat: "refuse", motif: "Écriture impossible : réessayez." });
    }
  }
  return lignes;
}

/** Un challenge, décalé de 1 à 24 mois. `null` : challenge inconnu ou décalage refusé. */
export async function dupliquerChallenge(
  id: string,
  mois: number,
  auteur: string,
): Promise<LigneImport[] | null> {
  if (!Number.isInteger(mois) || mois < 1 || mois > 24) return null;
  const source = (await lireSources()).find((s) => s.c.id === id);
  return source ? dupliquer([source], mois, auteur) : null;
}

/** Tous les challenges commençant en `annee`, en brouillons douze mois plus tard. */
export async function dupliquerAnnee(annee: number, auteur: string): Promise<LigneImport[] | null> {
  if (!Number.isInteger(annee) || annee < 2026 || annee > 2100) return null;
  const sources = (await lireSources()).filter((s) => enJour(s.c.debutLe).startsWith(`${annee}-`));
  return dupliquer(sources, 12, auteur);
}

/** Le calendrier au schéma de l'import (aucune donnée d'apporteur). */
export async function exporterCalendrier(): Promise<string> {
  const fiches = (await lireSources()).map(({ c, paliers }) => {
    const champs: Record<string, string | number | boolean> = {
      niveau: niveauDe(c),
      titre: c.titre,
      debutLe: enJour(c.debutLe),
      finLe: enJour(c.finLe),
      produit: c.produit,
      critere: c.critere,
      seuil: paliers[0]!.seuil,
      primeHtCents: paliers[0]!.montantHtCents,
    };
    const facultatifs = {
      paiementJusquAu: c.paiementJusquAu ? enJour(c.paiementJusquAu) : null,
      prixNetMinimumCents: c.prixNetMinimumCents,
      carenceJours: c.carenceJours,
      dureeIndividuelleJours: c.dureeIndividuelleJours,
      departAuPlusTotLe: c.departAuPlusTotLe ? enJour(c.departAuPlusTotLe) : null,
      entrantsJusquAu: c.entrantsJusquAu ? enJour(c.entrantsJusquAu) : null,
      fenetreMois: c.fenetreMois,
      plafondBeneficiaires: c.plafondBeneficiaires,
    };
    for (const [k, v] of Object.entries(facultatifs))
      if (v !== null && v !== undefined) champs[k] = v;
    if (c.reserveApresId) champs["reserve"] = true;
    return {
      id: c.id,
      importable_tel_quel: true,
      champs_import: champs,
      paliers: paliers.map((p, i) => ({
        rang: i + 1,
        seuil: p.seuil,
        type: p.typeRecompense,
        cumul_ht_cents: p.montantHtCents,
        libelle: p.libelle,
      })),
      reglement: c.reglement,
    };
  });
  return JSON.stringify({ challenges: fiches }, null, 2);
}
