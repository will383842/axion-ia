/**
 * Espace client (ADR 0086, lot L7) : des vues vers les props des écrans. PUR.
 *
 * N'affirme que ce qu'une donnée prouve : pas d'étape chiffrée, pas de lien « envoyé » sans lien valide.
 */
import type { DocumentClient } from "@/components/espace-client/v2027/types";
import { dayKeyInParis } from "@/lib/calendar-grid";
import { lienTelechargement } from "@/lib/content-disposition";
import type { RoleEspaceClient } from "@/server/qualiopi/espace-client/acces-membre";
import { peutVoir, type FamillePiece } from "@/server/qualiopi/espace-client/pieces-visibles";
import type { PrestationVue } from "@/server/qualiopi/espace-client/vue-prestations";

import {
  cheminPiece,
  cheminPrestation,
  type DocumentsASigner,
  type FamilleDemandee,
  type FamillesVisibles,
  type FamilleVisible,
  type PieceVue,
  type StatutDePrestation,
  type TypePiece,
  type VersDocumentClient,
  type VersPrestationResumee,
} from "./types";

// ── Familles ─────────────────────────────────────────────────────────────────

const DROIT: Readonly<Record<FamilleVisible, FamillePiece>> = {
  devis: "devis_factures",
  factures: "devis_factures",
  conventions: "conventions",
  attestations: "certificats",
  livrables: "documents_projet",
};
const ORDRE: readonly FamilleVisible[] = [
  "devis",
  "factures",
  "conventions",
  "attestations",
  "livrables",
];

export const famillesVisibles: FamillesVisibles = (role: RoleEspaceClient) =>
  ORDRE.filter((f) => peutVoir(role, DROIT[f]));

export const familleDemandee: FamilleDemandee = (role, valeur) =>
  famillesVisibles(role).find((f) => f === valeur) ?? null;

/**
 * Ce rôle verrait des pièces de session, et l'une de ces sessions garde les siennes fermées, ou l'une des
 * pièces qu'il verrait reste hors de l'espace (`retenues` : déjà bornées à son rôle par la lecture).
 */
export const documentsRemisAutrement = (
  role: RoleEspaceClient,
  prestations: readonly Pick<PrestationVue, "sessions">[],
  retenues: readonly unknown[] = [],
): boolean =>
  retenues.length > 0 ||
  ((peutVoir(role, "conventions") || peutVoir(role, "certificats")) &&
    prestations.some((p) => p.sessions.some((s) => !s.nomsOuverts || s.piecesFermees === true)));

// ── Prestations ──────────────────────────────────────────────────────────────

export const documentsASigner: DocumentsASigner = (pieces) =>
  pieces.filter((p) => p.signature?.etat === "a_signer");

/** Ni pause ni séance entamée, et des dates toutes après aujourd'hui à Paris. Libellé d'écran seulement. */
function pasCommencee(p: PrestationVue, maintenant: Date): boolean {
  const retenues = [...p.sessions, ...p.missions].filter(
    (x) => x.statut !== "annulee" && x.statut !== "reportee",
  );
  if (p.etape === "en_pause" || retenues.some((x) => x.statut !== "planifiee")) return false;
  const dates = retenues.map((x) => dayKeyInParis(x.dateDebut));
  // Un coaching n'a pas de date : rien ne prouve qu'il n'a pas commencé.
  if (dates.length === 0 || p.contratsCoaching.length > 0) return false;
  const jour = dayKeyInParis(maintenant);
  return dates.every((d) => d > jour);
}

export const statutDePrestation: StatutDePrestation = (p, pieces, maintenant = new Date()) => {
  if (documentsASigner(pieces).some((x) => x.prestation?.cle === p.cle)) return "a_faire";
  if (p.etape === "terminee") return "terminee";
  return pasCommencee(p, maintenant) ? "a_venir" : "en_cours";
};

export const versPrestationResumee: VersPrestationResumee = (p, pieces, maintenant) => ({
  cle: p.cle,
  href: cheminPrestation(p.cle),
  type: p.type,
  libelle: p.libelle,
  numero:
    p.projet?.numero ??
    [...p.devis, ...p.sessions, ...p.missions, ...p.contratsCoaching][0]?.numero ??
    "",
  statut: statutDePrestation(p, pieces, maintenant),
});

// ── Documents ────────────────────────────────────────────────────────────────

const TITRES: Readonly<Record<TypePiece, { readonly nu: string; readonly article: string }>> = {
  devis: { nu: "Devis", article: "le devis" },
  facture: { nu: "Facture", article: "la facture" },
  avoir: { nu: "Avoir", article: "l’avoir" },
  convention: { nu: "Convention de formation", article: "la convention de formation" },
  convention_tripartite: { nu: "Convention tripartite", article: "la convention tripartite" },
  programme: { nu: "Programme de formation", article: "le programme de formation" },
  certificat_realisation: {
    nu: "Certificat de réalisation",
    article: "le certificat de réalisation",
  },
  document_projet: { nu: "Compte rendu", article: "le compte rendu" },
};

const JOUR = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

const A_REGLER = ["emise", "partiellement_payee", "en_retard"];

function etatDe(p: PieceVue): DocumentClient["etat"] {
  if (p.type === "devis" && p.statut === "refuse") return "refuse";
  if (p.signature?.etat === "a_signer") return "a_signer";
  if (p.signature?.etat === "signee") return p.type === "devis" ? "signe" : "signee";
  if (p.type !== "facture" || p.statut === null) return undefined;
  if (p.statut === "payee") return "reglee";
  return A_REGLER.includes(p.statut) ? "a_regler" : undefined;
}

export const versDocumentClient: VersDocumentClient = (p) => {
  const { nu, article } = TITRES[p.type];
  const annulee = p.type === "facture" && p.statut === "annulee" ? ", annulée" : "";
  const date = JOUR.format(p.date);
  // Un document de projet n'a pas de numéro : sa date d'envoi le distingue.
  const projet = p.type === "document_projet";
  const suite = projet ? `du ${date}` : `N°\u00a0${p.numero}${annulee}`;
  const etat = etatDe(p);
  const href = cheminPiece(p);
  return {
    cle: `${p.genre}:${p.id}`,
    famille: p.famille,
    titre: `${nu} ${suite}`,
    titreAvecArticle: `${article} ${suite}`,
    format: p.format,
    ...(projet ? {} : { date }),
    ...(p.prestation ? { prestation: p.prestation.libelle } : {}),
    ...(etat ? { etat } : {}),
    ...(p.servable ? { hrefLecture: href, hrefTelechargement: lienTelechargement(href) } : {}),
    // Le signataire n'est pas forcément la personne connectée.
    ...(p.signature?.etat === "a_signer" && p.signature.lienEnvoye
      ? { signature: "Le lien de signature a été envoyé par e-mail au signataire." }
      : {}),
  };
};
