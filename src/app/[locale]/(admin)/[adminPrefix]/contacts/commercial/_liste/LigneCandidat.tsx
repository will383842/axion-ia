// Une ligne de la liste « Candidats apporteurs » (maquette du 2026-12-07) :
// les six cellules, rendues côté serveur. Seul le menu ⋯ est un composant client.
//
// Colonnes : case à cocher · Personne · Étape · Date utile · Message · Action.
// Hauteur fixe (CLS 0) : chaque cellule tient dans une boîte de `HAUTEUR_LIGNE`,
// le message se déplie dans un panneau fixe qui ne pousse pas les lignes.

import Link from "next/link";
import {
  Ban,
  CalendarCheck,
  Check,
  Circle,
  Clock,
  FilePen,
  FileSignature,
  PenLine,
  Send,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { AdminBadge } from "@/components/admin/ui";
import { BoutonNoterAppel } from "@/components/admin/contacts/BoutonNoterAppel";
import { BoutonContratLigne } from "@/components/admin/contacts/BoutonContratLigne";
import type { SubmissionListItem } from "@/features/admin-submissions/actions";
import { etapeEnUnMot, type IconeEtape } from "@/lib/commercial-application/etape-en-un-mot";
import {
  precisionEtapeSuivi,
  type DossierApporteurResume,
  type EtapeSuivi,
} from "@/lib/commercial-application/etape-suivi-apporteur";
import { ficheDeTestProbable } from "@/lib/commercial-application/fiche-de-test-probable";
import {
  dateUtile,
  prochaineAction,
  type OngletEtape,
} from "@/lib/commercial-application/onglets-candidats-apporteurs";
import type { SuiviInvitation } from "@/lib/commercial-application/relance-invitation";
import { formatDateFrShort, formatTimeFr } from "@/lib/format-date-fr";
import { splitNomPrenom } from "@/lib/nom-prenom";

import { dossierOuvert } from "@/lib/commercial-application/dossier-ouvert";
import { MenuLigneCandidat } from "./MenuLigneCandidat";
import { MessageCandidat } from "./MessageCandidat";

/** Hauteur fixe de la boîte de chaque cellule : aucune ligne ne change de taille. */
const HAUTEUR_LIGNE = "h-11";
const BOITE = `${HAUTEUR_LIGNE} flex flex-col justify-center overflow-hidden`;
const PETIT = "text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]";

const ICONES: Readonly<Record<IconeEtape, LucideIcon>> = {
  cercle: Circle,
  envoi: Send,
  horloge: Clock,
  calendrier: CalendarCheck,
  crayon: PenLine,
  contrat: FilePen,
  plume: FileSignature,
  coche: Check,
  barre: Ban,
};

export interface DonneesLigne {
  readonly adminPrefix: string;
  readonly item: SubmissionListItem;
  readonly etape: EtapeSuivi;
  readonly onglet: OngletEtape;
  readonly suivi: SuiviInvitation | null;
  readonly dossier: DossierApporteurResume | null;
  readonly maintenant: Date;
  readonly peutEnvoyerContrat: boolean;
  readonly peutEffacer: boolean;
  readonly corbeille: boolean;
  /** Ligne « À appeler » : texte de l'échéance, dossier et nombre d'appels déjà notés. */
  readonly aAppeler?: {
    readonly texte: string;
    readonly apporteurId: string;
    readonly nombre: number;
  };
  /** Droit d'interdire une adresse de réservation (super_admin, admin). */
  readonly peutInterdire?: boolean;
  /** Identifiant de l'interdiction active de l'adresse de la ligne, s'il y en a une. */
  readonly interditId?: string | null;
  /** Réponse par e-mail restée sans suite. */
  readonly aRepondu?: boolean;
}

/** Le nom pour les libellés : « Prénom Nom », sinon la partie avant @, sinon « ce candidat ». */
export function nomPourLibelle(
  s: Pick<SubmissionListItem, "contactName" | "contactEmail" | "prenomSeul">,
): string {
  const { prenom, nom } = splitNomPrenom(s.contactName, s.prenomSeul === true);
  return [prenom, nom].filter(Boolean).join(" ") || s.contactEmail.split("@")[0] || "ce candidat";
}

export function ligneCandidat(d: DonneesLigne): {
  readonly id: string;
  readonly cells: ReadonlyArray<React.ReactNode>;
} {
  const { item: s, adminPrefix } = d;
  const fiche = `/fr/${adminPrefix}/contacts/commercial/${s.id}`;
  const nomComplet = (s.contactName ?? "").trim();
  const libelle = nomPourLibelle(s);
  const test = ficheDeTestProbable({ nom: s.contactName, email: s.contactEmail });
  const mot = etapeEnUnMot(d.etape, d.onglet);
  const Icone = ICONES[mot.icone];
  const ctx = {
    suivi: d.suivi,
    dossier: d.dossier,
    submittedAt: s.submittedAt,
    maintenant: d.maintenant,
  };
  const date = dateUtile(d.etape, ctx);
  const echangeRetenuId = d.suivi?.echangeRetenuId ?? null;
  const action = d.corbeille
    ? null
    : prochaineAction(d.etape, ctx, {
        peutEngager: d.peutEnvoyerContrat,
        aUnEchange: echangeRetenuId !== null,
      });

  const contacts = [s.contactEmail, s.contactPhone].filter(Boolean).join(" · ");

  const boutonAction = ((): React.ReactNode => {
    if (d.aAppeler && d.peutEnvoyerContrat && !d.corbeille) {
      return (
        <BoutonNoterAppel
          apporteurId={d.aAppeler.apporteurId}
          nom={libelle}
          nombreAppels={d.aAppeler.nombre}
        />
      );
    }
    if (action?.type === "ouvrir-contrat" && echangeRetenuId) {
      return <BoutonContratLigne calendlyEventId={echangeRetenuId} nom={libelle} />;
    }
    if (action?.type === "fiche") {
      return (
        <Link href={`${fiche}${action.ancre}`} className="admin-button admin-button-sm">
          {action.libelle}
        </Link>
      );
    }
    if (action?.type === "dossier") {
      return (
        <Link
          href={d.dossier ? `/fr/${adminPrefix}/apporteurs/${d.dossier.id}` : fiche}
          className="admin-button admin-button-sm"
        >
          {action.libelle}
        </Link>
      );
    }
    if (d.etape.type === "retenu-sans-contrat" && !d.corbeille) {
      return <span className={PETIT}>Un administrateur doit l&apos;envoyer</span>;
    }
    return null;
  })();

  return {
    id: s.id,
    cells: [
      <div key="case" className={BOITE}>
        <input
          type="checkbox"
          data-selection-candidat={s.id}
          aria-label={`Sélectionner ${libelle}`}
          className="size-4"
        />
      </div>,
      <div key="personne" className={BOITE}>
        <span className="flex items-center gap-[var(--space-admin-2)]">
          {nomComplet ? (
            <Link href={fiche} className="admin-link truncate font-medium">
              {nomComplet}
            </Link>
          ) : (
            <Link
              href={fiche}
              className="admin-link truncate text-[color:var(--color-admin-fg-muted)]"
            >
              {s.contactEmail.split("@")[0] || "Sans nom"}
            </Link>
          )}
          {s.lignesDeLaPersonne > 1 ? (
            <AdminBadge tone="neutral">{s.lignesDeLaPersonne} fiches</AdminBadge>
          ) : null}
          {test ? <AdminBadge tone="outline">Test ?</AdminBadge> : null}
          {d.aRepondu ? <AdminBadge tone="warning">A répondu</AdminBadge> : null}
          {d.interditId ? (
            <AdminBadge tone="destructive">Interdit de réservation</AdminBadge>
          ) : null}
        </span>
        <span className={`${PETIT} truncate`}>{contacts || "—"}</span>
      </div>,
      <div key="etape" className={BOITE}>
        <span title={precisionEtapeSuivi(d.etape) ?? undefined}>
          <AdminBadge tone={mot.ton} className="gap-1">
            <Icone size={12} aria-hidden="true" className="shrink-0" />
            {mot.mot}
          </AdminBadge>
        </span>
      </div>,
      <div key="date" className={BOITE}>
        <time
          dateTime={s.submittedAt.toISOString()}
          title={`Candidature du ${formatDateFrShort(s.submittedAt)} à ${formatTimeFr(s.submittedAt)}`}
          className="text-[length:var(--text-admin-sm)] whitespace-nowrap"
        >
          {d.aAppeler ? d.aAppeler.texte : date.texte}
        </time>
      </div>,
      <div key="message" className={`${HAUTEUR_LIGNE} flex flex-col justify-center`}>
        {s.messageExtrait ? (
          <MessageCandidat extrait={s.messageExtrait} nom={libelle} fiche={fiche} />
        ) : (
          <span className={PETIT}>—</span>
        )}
      </div>,
      <div
        key="action"
        className={`${HAUTEUR_LIGNE} flex items-center justify-end gap-[var(--space-admin-2)]`}
      >
        {boutonAction}
        <MenuLigneCandidat
          id={s.id}
          nom={libelle}
          archive={s.archivedAt !== null}
          sansSuite={s.sansSuiteAt !== null}
          corbeille={d.corbeille}
          dossierOuvert={dossierOuvert(d.etape, d.dossier)}
          peutEffacer={d.peutEffacer}
          {...(d.peutInterdire
            ? { interdiction: { adresse: s.contactEmail, interditId: d.interditId ?? null } }
            : {})}
        />
      </div>,
    ],
  };
}
