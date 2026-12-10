/**
 * « Ma page web » (lot 7) : enregistrer une demande de modification d'une page EN LIGNE et la confier au chef.
 *
 * - interrupteur `equipe.modification_page` éteint : rien n'est écrit, rien n'est posé ;
 * - la fiche est cherchée par le dossier de l'apporteur (jamais par un identifiant venu du formulaire) : une personne ne
 *   peut pas modifier la page d'une autre ;
 * - la page reste EN LIGNE pendant tout le traitement : le statut de la fiche n'est jamais touché ;
 * - 3 demandes par mois (mois de Paris) et 10 minutes entre deux demandes, comme « Redemander une mise en forme » ;
 * - le TEXTE de la demande n'est écrit que dans `team_member_textes` (section `demande_modification`, version
 *   `personne`, statut `proposition`) : jamais dans un journal, un événement, une erreur ou une alerte ;
 * - une demande de PHOTO ne passe pas par le chef : elle passe par la validation de photo existante.
 */
import { createHash } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import {
  ATTENTE_ENTRE_DEMANDES_MIN,
  REDEMANDES_MA_PAGE_PAR_MOIS,
  debutDuMoisParis,
} from "@/server/equipe/textes/plafonds";
import { equipeTextesQueue } from "@/server/queue/queues";

import {
  DEMANDE_MAX_CARACTERES,
  DEMANDE_MIN_CARACTERES,
  ORIGINE_MODIFICATION_PAGE,
  SECTIONS_VISEES_MAX,
  SECTION_DEMANDE_MODIFICATION,
  estNatureModification,
  type NatureModification,
} from "./bornes";

export type MotifRefusModification =
  | "eteint"
  | "fiche_absente"
  | "pas_en_ligne"
  | "demande_invalide"
  | "limite"
  | "attente"
  | "deja_en_cours"
  | "indisponible";

export type ResultatModification =
  { ok: true; id: string | null; photo: boolean } | { ok: false; motif: MotifRefusModification };

export interface DepsModification {
  db?: typeof prisma;
  actif?: () => Promise<boolean>;
  queue?: Pick<NonNullable<typeof equipeTextesQueue>, "add"> | null;
  maintenant?: () => Date;
  /** Sections qu'une demande peut viser (liste fermée). */
  sectionsPermises?: () => ReadonlySet<string>;
}

const FENETRE_DEJA_EN_COURS_MS = 30 * 60 * 1000;

function isStubDatabase(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") ?? false;
}

async function sectionsParDefaut(): Promise<ReadonlySet<string>> {
  const { questionsEnvoyeesAuModele } =
    await import("@/server/content-gen/pages-collaborateurs/questions-envoyees");
  return new Set(questionsEnvoyeesAuModele().map((q) => q.id));
}

/** Pur : le texte nettoyé (retours à la ligne unifiés, espaces) ou `null` s'il est trop court ou trop long. */
export function nettoyerDemande(brut: string): string | null {
  const t = brut.replace(/\r\n/g, "\n").trim();
  if (t.length < DEMANDE_MIN_CARACTERES || t.length > DEMANDE_MAX_CARACTERES) return null;
  return t;
}

export async function demanderModification(
  e: {
    /** Dossier de l'apporteur déjà vérifié par son lien. */
    apporteurId: string;
    nature: string;
    sections: readonly string[];
    texte: string;
  },
  deps: DepsModification = {},
): Promise<ResultatModification> {
  if (isStubDatabase()) return { ok: false, motif: "indisponible" };
  const db = deps.db ?? prisma;
  const actif = deps.actif ?? (() => interrupteurEquipeActif(CLES_EQUIPE.modificationPage));
  const queue = deps.queue === undefined ? equipeTextesQueue : deps.queue;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  try {
    if (!(await actif())) return { ok: false, motif: "eteint" };

    if (!estNatureModification(e.nature)) return { ok: false, motif: "demande_invalide" };
    const nature: NatureModification = e.nature;
    const texte = nettoyerDemande(e.texte);
    if (nature !== "photo" && texte === null) return { ok: false, motif: "demande_invalide" };

    // La fiche : cherchée par le dossier, jamais par un identifiant du formulaire.
    const m = await db.teamMember.findUnique({
      where: { apporteurReseauId: e.apporteurId },
      select: { id: true, status: true, erasureRequestedAt: true },
    });
    if (!m || m.erasureRequestedAt) return { ok: false, motif: "fiche_absente" };
    if (m.status !== "publie") return { ok: false, motif: "pas_en_ligne" };

    // Photo : la validation de photo existante s'en charge (rien à écrire ici).
    if (nature === "photo") return { ok: true, id: null, photo: true };

    const permises = deps.sectionsPermises ? deps.sectionsPermises() : await sectionsParDefaut();
    const sections = [...new Set(e.sections)].filter((s) => permises.has(s));
    if (sections.length === 0 || sections.length > SECTIONS_VISEES_MAX || texte === null) {
      return { ok: false, motif: "demande_invalide" };
    }

    // Limites tenues ICI, côté serveur : 3 par mois, 10 minutes d'écart.
    const ceMois = await db.teamMemberTexte.count({
      where: {
        memberId: m.id,
        section: SECTION_DEMANDE_MODIFICATION,
        creeLe: { gte: debutDuMoisParis(maintenant) },
      },
    });
    if (ceMois >= REDEMANDES_MA_PAGE_PAR_MOIS) return { ok: false, motif: "limite" };
    const derniere = await db.teamMemberTexte.findFirst({
      where: { memberId: m.id, section: SECTION_DEMANDE_MODIFICATION },
      orderBy: { creeLe: "desc" },
      select: { creeLe: true },
    });
    if (
      derniere &&
      maintenant.getTime() - derniere.creeLe.getTime() < ATTENTE_ENTRE_DEMANDES_MIN * 60_000
    ) {
      return { ok: false, motif: "attente" };
    }
    const enCours = await db.teamPageAmelioration.findFirst({
      where: {
        memberId: m.id,
        nature: "chef",
        origineDemande: ORIGINE_MODIFICATION_PAGE,
        etat: { in: ["en_attente", "en_cours"] },
        creeLe: { gte: new Date(maintenant.getTime() - FENETRE_DEJA_EN_COURS_MS) },
      },
      select: { id: true },
    });
    if (enCours) return { ok: false, motif: "deja_en_cours" };

    const id = await db.$transaction(async (tx) => {
      const demande = await tx.teamMemberTexte.create({
        data: {
          memberId: m.id,
          section: SECTION_DEMANDE_MODIFICATION,
          version: "personne",
          statut: "proposition",
          texte,
          auteur: "personne",
          empreinte: createHash("sha256").update(texte).digest("hex"),
          changeLeFond: false,
        },
        select: { id: true },
      });
      const ligne = await tx.teamPageAmelioration.create({
        data: {
          memberId: m.id,
          nature: "chef",
          etat: "en_attente",
          origineDemande: ORIGINE_MODIFICATION_PAGE,
          demandeePar: "personne",
          // Des identifiants et des codes : jamais le texte de la demande.
          constats: { demande: demande.id, nature, sections },
        },
        select: { id: true },
      });
      await tx.teamMemberEvent.create({
        data: {
          memberId: m.id,
          action: "modification_demandee",
          actor: "personne",
          details: { nature, sections, chef: ligne.id },
        },
      });
      return ligne.id;
    });

    const replier = async () => {
      try {
        await db.teamPageAmelioration.update({
          where: { id },
          data: { etat: "repli", motif: "file_absente", termineLe: new Date() },
        });
      } catch {
        // la ligne reste « en_attente » : la fenêtre de 30 minutes la libère
      }
    };
    if (!queue) {
      await replier();
      return { ok: false, motif: "indisponible" };
    }
    try {
      await queue.add(
        "chef",
        { tache: "chef", ameliorationId: id },
        { jobId: `equipe-chef-${id}` },
      );
    } catch {
      await replier();
      return { ok: false, motif: "indisponible" };
    }
    return { ok: true, id, photo: false };
  } catch {
    return { ok: false, motif: "indisponible" };
  }
}
