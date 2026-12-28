"use server";
// Console « Adresses interdites » : interdire une adresse de réservation, la lever, lister.
//
// Règles de Will (2026-12-07) : l'interdiction vaut pour TOUS les types de rendez-vous ; seules
// les réservations faites APRÈS l'interdiction sont annulées ; aucun e-mail à la personne ; une
// interdiction se LÈVE (update), elle ne s'efface jamais ; le journal ne porte jamais l'adresse.
//
// L'adresse est gardée sous deux formes : une empreinte HMAC de l'adresse NORMALISÉE (la clé de
// recherche de `lireInterdiction`) et l'adresse chiffrée, pour l'affichage admin seulement.

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { adminPath } from "@/lib/admin-path";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { journaliser } from "@/server/journal/journaliser";
import { normaliserEmail } from "@/server/calendly/emails-bloques";
import { annulerRendezVousAVenir as annulerRendezVousAVenirDe } from "@/server/calendly/annuler-a-venir";
import { peutInterdireReservation, peutLireAdressesInterdites } from "./acces";
import {
  masquerAdresse,
  type ResultatAdresse,
  type ResultatInterdiction,
  type ResultatListe,
  type VueInterdictions,
} from "./interdictions-format";

const MOTIF_MIN = 3;
const MOTIF_MAX = 500;

/** Le journal ne porte jamais d'adresse : celles recopiées dans un motif y sont masquées. */
function masquerAdressesDuMotif(motif: string): string {
  return motif.replace(/[^\s@]+@[^\s@]+/g, "[adresse]");
}

const MSG_ECRITURE =
  "Droits insuffisants : seuls les administrateurs peuvent interdire une adresse.";
const MSG_SOUS_CONTRAT =
  "Cette personne est apporteur sous contrat : on n'interdit pas une adresse liée à un contrat.";
const MSG_LECTURE = "Droits insuffisants pour consulter les adresses interdites.";

/** Dossiers réseau qui engagent : tous sauf `refuse` et `resilie` (cf. la garde plus bas). */
const STATUTS_ENGAGES: Array<"dossier_en_cours" | "a_verifier" | "a_completer" | "signe"> = [
  "dossier_en_cours",
  "a_verifier",
  "a_completer",
  "signe",
];

type Session = { userId: string; role: string | null };

async function session(): Promise<Session | null> {
  const s = await auth();
  if (!s?.user?.id) return null;
  return { userId: s.user.id, role: (s.user as { role?: string | null }).role ?? null };
}

function revalider(): void {
  revalidatePath(adminPath("fr", "contacts/appels/interdits"));
}

const motifSchema = z
  .string()
  .trim()
  .min(MOTIF_MIN, `Le motif est obligatoire (au moins ${MOTIF_MIN} caractères).`)
  .max(MOTIF_MAX, `Le motif est trop long (${MOTIF_MAX} caractères au plus).`);

const emailSchema = z
  .string()
  .trim()
  .min(1, "L'adresse est obligatoire.")
  .max(255, "Adresse trop longue.")
  .email("Adresse e-mail invalide.");

export async function interdireAdresseAction(
  email: string,
  motif: string,
  annulerRendezVousAVenir: boolean = false,
): Promise<ResultatInterdiction> {
  const s = await session();
  if (!s || !peutInterdireReservation(s.role)) return { ok: false, error: MSG_ECRITURE };

  const e = emailSchema.safeParse(email);
  if (!e.success) return { ok: false, error: e.error.issues[0]?.message ?? "Adresse invalide." };
  const m = motifSchema.safeParse(motif);
  if (!m.success) return { ok: false, error: m.error.issues[0]?.message ?? "Motif invalide." };

  const empreinte = hashEmailForLookup(normaliserEmail(e.data));
  if (!empreinte) return { ok: false, error: "Adresse invalide." };

  const DEJA = "Cette adresse (ou une de ses écritures équivalentes) est déjà interdite.";
  try {
    // Garde serveur : une personne sous contrat (apporteur du réseau) ne s'interdit pas d'ici.
    // Les deux empreintes : celle de la saisie telle quelle (colonne du dossier) et la normalisée.
    const empreintesDossier = [
      ...new Set([hashEmailForLookup(e.data), empreinte].filter((h): h is string => !!h)),
    ];
    // Décision : seuls les dossiers ENGAGÉS bloquent (dossier_en_cours, a_verifier, a_completer,
    // signe). Un dossier `refuse` ou `resilie` ne lie plus personne : il pouvait déjà être interdit
    // depuis l'écran « Adresses interdites » avant cette garde, on ne le ferme pas. Le message reste
    // « sous contrat » pour tous les statuts engagés.
    const statutsEngages = STATUTS_ENGAGES;
    const sousContrat = await prisma.apporteurReseau.findFirst({
      where: { emailHash: { in: empreintesDossier }, statut: { in: statutsEngages } },
      select: { id: true },
    });
    if (sousContrat) return { ok: false, error: MSG_SOUS_CONTRAT };

    // Seconde vérification : `ApporteurReseau.emailHash` ne met qu'en minuscules et retire les
    // espaces (ni points gmail, ni +étiquette). On relit donc les adresses des dossiers engagés,
    // on les normalise comme l'interdiction, et on compare les empreintes. Une exception de lecture
    // ou de déchiffrement sort par le `catch` : refus, rien d'écrit.
    const dossiers = await prisma.apporteurReseau.findMany({
      where: { statut: { in: statutsEngages } },
      select: { email: true, statut: true },
    });
    for (const d of dossiers) {
      const clair = decryptPii(d.email);
      if (!clair) continue;
      if (hashEmailForLookup(normaliserEmail(clair)) === empreinte) {
        return { ok: false, error: MSG_SOUS_CONTRAT };
      }
    }

    const existante = await prisma.interdictionReservation.findFirst({
      where: { emailHash: empreinte, leveLe: null },
      select: { id: true },
    });
    if (existante) return { ok: false, error: DEJA };

    const ligne = await prisma.interdictionReservation.create({
      data: {
        emailHash: empreinte,
        emailChiffre: encryptPii(e.data.toLowerCase()),
        motif: m.data,
        creePar: s.userId,
      },
      select: { id: true },
    });
    await journaliser(prisma, {
      action: "calendly.interdiction.creer",
      targetType: "interdiction_reservation",
      targetId: ligne.id,
      // Le motif reste sur la ligne d'interdiction, jamais au journal.
      changes: { motifSaisi: true },
      session: { userId: s.userId },
    });
    revalider();
    if (!annulerRendezVousAVenir) return { ok: true, id: ligne.id };

    // L'interdiction est déjà enregistrée : rien ici ne peut plus la défaire.
    const annulation = await annulerRendezVousAVenirDe(empreinte);
    try {
      await journaliser(prisma, {
        action: "calendly.interdiction.annuler-rdv",
        targetType: "interdiction_reservation",
        targetId: ligne.id,
        changes: { trouves: annulation.trouves, annules: annulation.annules },
        session: { userId: s.userId },
      });
    } catch {
      // Le journal de l'annulation ne doit pas masquer le résultat.
    }
    return { ok: true, id: ligne.id, annulation };
  } catch (err) {
    // Index unique partiel : deux gestes simultanés sur la même adresse.
    if ((err as { code?: string } | null)?.code === "P2002") return { ok: false, error: DEJA };
    return { ok: false, error: "L'interdiction n'a pas pu être enregistrée. Réessayez." };
  }
}

export async function leverInterdictionAction(
  id: string,
  motifLevee: string,
): Promise<ResultatInterdiction> {
  const s = await session();
  if (!s || !peutInterdireReservation(s.role)) return { ok: false, error: MSG_ECRITURE };

  if (!z.string().uuid().safeParse(id).success) {
    return { ok: false, error: "Interdiction introuvable." };
  }
  const m = motifSchema.safeParse(motifLevee);
  if (!m.success) {
    return { ok: false, error: m.error.issues[0]?.message ?? "Motif de levée invalide." };
  }

  try {
    // Une interdiction se lève par mise à jour : la ligne reste, avec qui, quand et pourquoi.
    const { count } = await prisma.interdictionReservation.updateMany({
      where: { id, leveLe: null },
      data: { leveLe: new Date(), levePar: s.userId, motifLevee: m.data },
    });
    if (count === 0) return { ok: false, error: "Interdiction introuvable ou déjà levée." };
    await journaliser(prisma, {
      action: "calendly.interdiction.lever",
      targetType: "interdiction_reservation",
      targetId: id,
      changes: { motifLeveeSaisi: true },
      session: { userId: s.userId },
    });
    revalider();
    return { ok: true, id };
  } catch {
    return { ok: false, error: "La levée n'a pas pu être enregistrée. Réessayez." };
  }
}

function dechiffrer(valeur: string | null): string | null {
  if (!valeur) return null;
  try {
    return decryptPii(valeur);
  } catch {
    return null;
  }
}

export async function listerInterdictionsAction(vue: VueInterdictions): Promise<ResultatListe> {
  const s = await session();
  if (!s || !peutLireAdressesInterdites(s.role)) return { ok: false, error: MSG_LECTURE };
  try {
    const [lignes, actives, levees] = await Promise.all([
      prisma.interdictionReservation.findMany({
        where: vue === "levees" ? { leveLe: { not: null } } : { leveLe: null },
        orderBy: vue === "levees" ? { leveLe: "desc" } : { creeLe: "desc" },
        take: 500,
        include: {
          creeParAdmin: { select: { name: true } },
          leveParAdmin: { select: { name: true } },
        },
      }),
      prisma.interdictionReservation.count({ where: { leveLe: null } }),
      prisma.interdictionReservation.count({ where: { leveLe: { not: null } } }),
    ]);
    return {
      ok: true,
      actives,
      levees,
      lignes: lignes.map((l) => ({
        id: l.id,
        adresseMasquee: masquerAdresse(dechiffrer(l.emailChiffre)),
        motif: masquerAdressesDuMotif(l.motif),
        creeLe: l.creeLe.toISOString(),
        creePar: l.creeParAdmin?.name ?? null,
        leveLe: l.leveLe ? l.leveLe.toISOString() : null,
        levePar: l.leveParAdmin?.name ?? null,
        motifLevee: l.motifLevee === null ? null : masquerAdressesDuMotif(l.motifLevee),
      })),
    };
  } catch {
    return { ok: false, error: "La liste n'a pas pu être lue." };
  }
}

/** L'adresse en clair d'UNE interdiction (bouton « Afficher ») : jamais dans la liste. */
export async function afficherAdresseInterditeAction(id: string): Promise<ResultatAdresse> {
  const s = await session();
  if (!s || !peutLireAdressesInterdites(s.role)) return { ok: false, error: MSG_LECTURE };
  if (!z.string().uuid().safeParse(id).success) {
    return { ok: false, error: "Interdiction introuvable." };
  }
  try {
    const ligne = await prisma.interdictionReservation.findUnique({
      where: { id },
      select: { emailChiffre: true },
    });
    if (!ligne) return { ok: false, error: "Interdiction introuvable." };
    await journaliser(prisma, {
      action: "calendly.interdiction.afficher",
      targetType: "interdiction_reservation",
      targetId: id,
      session: { userId: s.userId },
    });
    return { ok: true, adresse: dechiffrer(ligne.emailChiffre) };
  } catch {
    return { ok: false, error: "L'adresse n'a pas pu être lue." };
  }
}
