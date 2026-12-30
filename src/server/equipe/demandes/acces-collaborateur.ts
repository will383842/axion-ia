/**
 * « Ma page » · demandes de contact : droit d'accès du COLLABORATEUR (RGPD art. 15 et 17).
 *
 *  · `lireAccesDemandesContact` : ce que la personne a reçu par sa page, et ses propres gestes ;
 *  · `demanderEffacementDemandesContact` : mise à l'écart + alerte à Axion-IA.com, JAMAIS de suppression
 *    (décision du 11/11/2026, `ecarterPourDemandeEffacement`). Aucune migration, aucune écriture ici hors
 *    de cette fonction unique.
 *
 * Jamais exportés : `verification*`, `derogation*`, SIREN/SIRET, empreintes (notes internes, données de tiers, art. 15.4),
 * ni, tant que le masque du régime de l'offre tient (`coordonneesMasquees`), le nom, les coordonnées et l'entreprise du client.
 * Interrupteur : `equipe.acces_demandes_contact` (éteint par défaut), relu par les appelants.
 */
import { demandeTerminee } from "@/lib/equipe/demande-terminee";
import { coordonneesMasquees } from "@/lib/equipe/masque-coordonnees";
import { decryptPii } from "@/lib/pii-crypto";
import { lireTelephone } from "@/server/equipe/demandes/telephone-lisible";
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { ecarterPourDemandeEffacement } from "@/server/rgpd/ecarter-au-lieu-d-effacer";

const MAX = 200;

/** Un champ illisible rend `null` (la ligne reste visible), jamais une liste entière en erreur. */
function lireChampLisible(v: string | null | undefined): string | null {
  if (!v) return null;
  try {
    return decryptPii(v);
  } catch {
    console.error("[acces-collaborateur] champ de contact illisible sur une ligne");
    return null;
  }
}

export async function accesDemandesContactAllume(): Promise<boolean> {
  try {
    return await interrupteurEquipeActif(CLES_EQUIPE.accesDemandesContact);
  } catch {
    return false;
  }
}

export interface DemandeContactAcces {
  readonly recueLe: string;
  /** Vrai : la personne a reçu les coordonnées de l'entreprise (et peut les relire ici). */
  readonly avecCoordonnees: boolean;
  /** Vrai : le masque de l'offre tient (offre non prise) ; l'écran n'affiche alors que la date et l'heure de réception. */
  readonly masquee: boolean;
  readonly entreprise: string | null;
  readonly contact: string | null;
  readonly telephone: string | null;
  readonly email: string | null;
  readonly ville: string | null;
  readonly message: string | null;
  readonly rappelSouhaite: boolean;
  /** Ses propres gestes. */
  readonly rappelPersonneLe: string | null;
  readonly rappelPersonneIssue: string | null;
  readonly secondEssaiLe: string | null;
  readonly secondEssaiIssue: string | null;
}

export interface AccesDemandesContact {
  readonly generePar: "Axion-IA.com";
  readonly genereLe: string;
  readonly demandes: readonly DemandeContactAcces[];
}

function txt(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}
function iso(d: Date | null): string | null {
  return d ? d.toISOString() : null;
}

export async function lireAccesDemandesContact(
  apporteurId: string,
  maintenant: Date = new Date(),
  /** Plafond d'affichage ; `null` pour l'export (art. 15 : aucune demande ne doit manquer). */
  plafond: number | null = MAX,
): Promise<AccesDemandesContact> {
  const lignes = await prisma.teamMemberDemande.findMany({
    where: { apporteurId, transmiseAt: { not: null } },
    orderBy: { creeAt: "desc" },
    ...(plafond === null ? {} : { take: plafond }),
    select: {
      submissionId: true,
      creeAt: true,
      informe: true,
      rappelSouhaite: true,
      rappelPersonneAt: true,
      rappelPersonneIssue: true,
      regime: true,
      repriseAt: true,
      repriseMotif: true,
      transmiseAt: true,
      fenetreRappelFinAt: true,
      rappelAxionAt: true,
      rappelAxionIssue: true,
      relance1At: true,
      relance2At: true,
      relancesMotif: true,
      calendlyEventId: true,
      issue: true,
      appelEtat: true,
      gardeJusquAt: true,
      appelPrisAt: true,
      appelJusquAt: true,
      appelContactId: true,
      secondEssaiAt: true,
      secondEssaiIssue: true,
    },
  });
  const avec = lignes.filter((l) => l.informe === "avec_coordonnees");
  const subs = avec.length
    ? await prisma.submission.findMany({
        where: { id: { in: avec.map((l) => l.submissionId) } },
        select: {
          id: true,
          companyName: true,
          contactName: true,
          contactPhone: true,
          contactEmail: true,
          details: true,
        },
      })
    : [];
  const parId = new Map(subs.map((s) => [s.id, s]));
  const demandes = lignes.map((l): DemandeContactAcces => {
    const avecCoordonnees = l.informe === "avec_coordonnees";
    const s = avecCoordonnees ? parId.get(l.submissionId) : undefined;
    const d = (s?.details ?? {}) as Record<string, unknown>;
    // Même masque que l'espace : un régime non prouvé pris, ou inconnu, ne livre aucune coordonnée du client (nom, entreprise, e-mail, téléphone, message).
    const masque = coordonneesMasquees(
      l.regime,
      l.rappelPersonneIssue,
      {
        appelPrisAt: l.appelPrisAt,
        repriseAt: l.repriseAt,
        appelJusquAt: l.appelJusquAt,
        appelContactId: l.appelContactId,
        // Même règle que l'espace : une demande terminée ne livre plus de coordonnées.
        terminee: demandeTerminee(l, maintenant),
      },
      maintenant,
    );
    return {
      recueLe: l.creeAt.toISOString(),
      avecCoordonnees,
      masquee: masque,
      // Autre règle : `demandes/lecture.ts` (écran) garde le nom de l'entreprise après la reprise. Écart voulu (décision de Will).
      entreprise: s && !masque ? txt(s.companyName) : null,
      contact: s && !masque ? txt(lireChampLisible(s.contactName)) : null,
      // Régime appel : le numéro n'est montré que si le client a accepté d'être rappelé (même règle que la carte d'appel).
      // Anciennes demandes (sans régime, `garde_v3`) : l'accord n'y est pas une condition de leur écran, comportement gardé.
      telephone:
        !masque && s?.contactPhone && (l.regime !== "appel_v4" || l.rappelSouhaite === true)
          ? txt(lireTelephone(s.contactPhone, "acces-collaborateur").telephone)
          : null,
      email: s && !masque ? txt(lireChampLisible(s.contactEmail)) : null,
      // Texte libre du client : ni affichée ni exportée avant la prise, comme le reste.
      ville: masque ? null : txt(d.ville),
      message: masque ? null : txt(d.message),
      rappelSouhaite: avecCoordonnees ? l.rappelSouhaite : false,
      rappelPersonneLe: iso(l.rappelPersonneAt),
      rappelPersonneIssue: l.rappelPersonneIssue,
      secondEssaiLe: iso(l.secondEssaiAt),
      secondEssaiIssue: l.secondEssaiIssue,
    };
  });
  return { generePar: "Axion-IA.com", genereLe: maintenant.toISOString(), demandes };
}

/** `ecartee_partielle` : au moins une étape de mise à l'écart a échoué (l'alerte à Axion-IA.com les nomme). */
export type ResultatEffacementDemandes = "ecartee" | "ecartee_partielle" | "adresse_illisible";

/** Mise à l'écart + alerte. L'adresse vient du dossier, jamais du formulaire. */
export async function demanderEffacementDemandesContact(
  apporteurId: string,
  ip: string | null,
  maintenant: Date = new Date(),
): Promise<ResultatEffacementDemandes> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { email: true },
  });
  const adresse = a ? decryptPii(a.email)?.trim() : null;
  if (!adresse) return "adresse_illisible";
  const r = await ecarterPourDemandeEffacement({
    email: adresse,
    origine: "libre-service",
    lieu: "l'espace de l'apporteur (« Ma page », demandes de contact)",
    motif: "espace collaborateur › Ma page › demandes de contact",
    cible: { type: "apporteur_reseau", id: apporteurId },
    ip,
    maintenant,
  });
  return r.etapesEnEchec.length > 0 ? "ecartee_partielle" : "ecartee";
}
