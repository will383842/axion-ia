// Fiche apporteur : cumul vers le seuil de vigilance (5 000 €), résiliation du contrat et
// enregistrement d'une reprise. RENDU SERVEUR, aucun JavaScript client : des formulaires qui
// appellent des actions serveur, la confirmation est une case à cocher obligatoire.

import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import { precisionDernierJour } from "@/features/apporteurs-reseau/preavis-textes";
import { AdminCard } from "@/components/admin/ui";
import {
  enregistrerRepriseAction,
  resilierApporteurAction,
} from "@/features/apporteurs-reseau/actions-commissions";
import { RenvoiNotificationResiliation } from "./RenvoiNotificationResiliation";
import { APPROCHE_VIGILANCE_CENTS } from "@/lib/vigilance";
import { euros } from "@/features/apporteurs-reseau/regles";
import type { SoldeNegatif } from "@/features/apporteurs-reseau/solde-negatif";

export interface VigilanceFiche {
  cumulCents: number;
  seuilCents: number;
  piecesConformes: boolean;
  piecesEnAttente: number;
}

export interface CommissionVerseeFiche {
  id: string;
  libelle: string;
  montantCents: number;
}

export function CumulVigilance({ v }: { v: VigilanceFiche }) {
  const pct = Math.min(100, Math.round((v.cumulCents / v.seuilCents) * 100));
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-2)] font-semibold">Commissions cumulées, TTC</h2>
      <p className="mb-[var(--space-admin-2)]">
        <strong>{euros(v.cumulCents)}</strong> sur {euros(v.seuilCents)} ({pct} %)
      </p>
      <p className="mb-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
        Pièces demandées à {euros(APPROCHE_VIGILANCE_CENTS)}, versement en attente à{" "}
        {euros(v.seuilCents)}.
      </p>
      <progress
        value={v.cumulCents}
        max={v.seuilCents}
        aria-label={`Cumul des commissions : ${pct} % du seuil de vigilance`}
        className="mb-[var(--space-admin-2)] h-2 w-full"
      />
      <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        {v.piecesConformes
          ? "Attestation URSSAF et extrait d'immatriculation conformes : aucun blocage."
          : v.cumulCents >= v.seuilCents
            ? "Seuil atteint : les commissions attendent l'attestation URSSAF et l'extrait d'immatriculation."
            : "Au-delà du seuil, l'attestation URSSAF et l'extrait d'immatriculation sont exigés."}
        {v.piecesEnAttente > 0
          ? ` ${v.piecesEnAttente} pièce(s) déposée(s), à vérifier ci-dessus.`
          : ""}
      </p>
    </AdminCard>
  );
}

const CARTE_SENSIBLE =
  "mb-[var(--space-admin-3)] rounded border-2 border-[color:var(--color-admin-accent)] p-[var(--space-admin-3)]";

export function FinDeVie({
  apporteurId,
  signe,
  resiliationNotifiee,
  versees,
  retour,
  erreur,
}: {
  apporteurId: string;
  signe: boolean;
  /** Résiliation déjà notifiée (dates formatées) : remplace le formulaire. */
  resiliationNotifiee?:
    | {
        notifieeLe: string;
        effetLe: string;
        dernierJourLe?: string;
        /** IMP-24 : dernier jour du contrat (JJ/MM/AAAA) et préavis de 30 jours (11.1). */
        dernierJourCourt?: string;
        preavis?: boolean;
        emailNotifEnvoye?: boolean;
        emailNotifEnAttente?: boolean;
      }
    | null
    | undefined;
  versees: readonly CommissionVerseeFiche[];
  retour?: string | undefined;
  erreur?: string | undefined;
}) {
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-3)] font-semibold">Fin de contrat et reprise</h2>
      {retour ? (
        <p
          id="retour-fin-de-vie"
          role="status"
          className="admin-alert admin-alert-success mb-[var(--space-admin-3)] scroll-mt-[var(--space-admin-6)]"
        >
          {retour}
        </p>
      ) : null}
      {erreur ? (
        <p
          id="retour-fin-de-vie"
          role="alert"
          className="admin-alert admin-alert-error mb-[var(--space-admin-3)] scroll-mt-[var(--space-admin-6)]"
        >
          {erreur}
        </p>
      ) : null}

      <p className="mb-[var(--space-admin-3)] font-medium text-[color:var(--color-admin-accent)]">
        Zone sensible : les deux actions ci-dessous engagent le contrat ou les montants.
      </p>

      {versees.length > 0 ? (
        <details className={CARTE_SENSIBLE} data-zone-sensible="reprise">
          <summary className="cursor-pointer font-medium">Enregistrer une reprise</summary>
          <p className="my-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
            Après un avoir ou un remboursement qui suit un versement (art. 4.5) : une ligne
            négative, déduite de la prochaine autofacture. La ligne d&apos;origine est conservée.
          </p>
          <form
            action={enregistrerRepriseAction}
            className="flex flex-col gap-[var(--space-admin-2)]"
          >
            <input type="hidden" name="apporteurId" value={apporteurId} />
            <label className="flex flex-col gap-1">
              Commission versée concernée
              <select name="commissionId" required className="admin-select" defaultValue="">
                <option value="" disabled>
                  Choisir…
                </option>
                {versees.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.libelle} : {euros(c.montantCents)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              Montant à reprendre (en euros)
              <input
                name="montant"
                required
                inputMode="decimal"
                placeholder="150,50"
                className="admin-input"
              />
            </label>
            <label className="flex flex-col gap-1">
              Date de l&apos;annulation (remboursement ou avoir)
              <input name="annulationLe" type="date" required className="admin-input" />
            </label>
            <label className="flex flex-col gap-1">
              Motif
              <input name="motif" required maxLength={500} className="admin-input" />
            </label>
            <label className="flex items-center gap-[var(--space-admin-2)]">
              <input type="checkbox" name="confirmer" value="oui" required />
              Je confirme : l&apos;encaissement a été restitué au client.
            </label>
            <div>
              <BoutonEnvoi className="admin-button-secondary">Enregistrer la reprise</BoutonEnvoi>
            </div>
          </form>
        </details>
      ) : null}

      {signe && resiliationNotifiee ? (
        <div id="resiliation" className={CARTE_SENSIBLE}>
          Résiliation notifiée le {resiliationNotifiee.notifieeLe}, effet le{" "}
          {resiliationNotifiee.effetLe}.{" "}
          {precisionDernierJour(resiliationNotifiee.dernierJourLe, resiliationNotifiee.effetLe)}
          {resiliationNotifiee.emailNotifEnvoye === false ? (
            resiliationNotifiee.emailNotifEnAttente ? (
              <span className="mt-[var(--space-admin-2)] block">
                <strong>L&apos;e-mail de notification attend une validation</strong> dans la
                corbeille des e-mails : l&apos;apporteur n&apos;est pas encore prévenu par e-mail
                tant qu&apos;elle n&apos;est pas approuvée. Rien à renvoyer.
              </span>
            ) : (
              <RenvoiNotificationResiliation apporteurId={apporteurId} />
            )
          ) : null}
        </div>
      ) : signe ? (
        <details id="resiliation" className={CARTE_SENSIBLE} data-zone-sensible="resiliation">
          <summary className="cursor-pointer font-medium">Résilier le contrat</summary>
          <p className="my-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
            La résiliation se fait en deux temps : on enregistre la notification écrite, puis le
            contrat prend fin à la date d&apos;effet (en 11.1, 30 jours après la notification, le
            jour de la notification n&apos;étant pas compté : notifiée le 1er décembre, effet le 1er
            janvier à 00 h ; tout de suite en 11.2 et 12.5, la mise en demeure devant dater de plus
            de 15 jours, son jour non compté). L&apos;apporteur reçoit un e-mail à chaque temps. À
            la prise d&apos;effet, les réservations et attributions en cours prennent fin, sauf si
            Axion-IA.com résilie en 11.1 et que le contrat est en 2.11 ou plus, ou que
            l&apos;avenant n° 2 a été proposé avant : elles vont alors jusqu&apos;à leur terme. Les
            commandes signées avant restent couvertes et les commissions acquises sont facturées et
            virées comme les autres.
          </p>
          <form
            action={resilierApporteurAction}
            className="flex flex-col gap-[var(--space-admin-2)]"
          >
            <input type="hidden" name="apporteurId" value={apporteurId} />
            <label className="flex flex-col gap-1">
              Qui résilie ?
              <select name="initiative" required defaultValue="societe" className="admin-select">
                <option value="societe">Axion-IA.com</option>
                <option value="apporteur">L&apos;apporteur, par écrit</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              Fondement
              <select name="fondement" required defaultValue="11.1" className="admin-select">
                <option value="11.1">
                  11.1 : résiliation avec préavis de 30 jours, sans motif
                </option>
                <option value="11.2">
                  11.2 : inexécution, après mise en demeure (effet immédiat, motif obligatoire)
                </option>
                <option value="12.5">
                  12.5 : fin de plein droit (radiation, décès…) (effet immédiat, motif obligatoire)
                </option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              Date de la notification écrite
              <input type="date" name="notifieeLe" required className="admin-input" />
            </label>
            <label className="flex flex-col gap-1">
              Date de la mise en demeure (11.2 seulement)
              <input type="date" name="miseEnDemeureLe" className="admin-input" />
            </label>
            <label className="flex flex-col gap-1">
              Motif (11.2 et 12.5 seulement, laisser vide en 11.1)
              <textarea name="motif" rows={3} maxLength={1000} className="admin-textarea" />
            </label>
            <label className="flex items-center gap-[var(--space-admin-2)]">
              <input type="checkbox" name="confirmer" value="oui" required />
              Je confirme la résiliation de ce contrat.
            </label>
            <div>
              <BoutonEnvoi className="admin-button-secondary">Notifier la résiliation</BoutonEnvoi>
            </div>
          </form>
        </details>
      ) : null}
    </AdminCard>
  );
}

/** Art. 12.4 : solde négatif de l'apporteur, et remboursement demandable après douze mois. */
export function SoldeNegatifFiche({ s }: { s: SoldeNegatif }) {
  const date = (d: Date) => d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-2)] font-semibold">Solde négatif (art. 12.4)</h2>
      <p className="mb-[var(--space-admin-2)]">
        <strong>{euros(s.soldeCents)}</strong> de reprises à imputer, depuis le {date(s.depuis)}. Il
        s&apos;impute de lui-même, par compensation, sur les prochaines commissions.
      </p>
      {s.remboursementDemandable ? (
        <p className="font-semibold" style={{ color: "var(--color-admin-warning)" }}>
          Plus de douze mois sans imputation : vous pouvez en demander le remboursement par écrit,
          avec l&apos;avoir et son décompte, dans la limite de {euros(s.demandableCents)} (plafond :{" "}
          {euros(s.plafondCents)} versés dans les 24 mois précédant la reprise). Rien n&apos;est
          envoyé automatiquement.
        </p>
      ) : (
        <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          Remboursement demandable à partir de douze mois sans imputation.
        </p>
      )}
    </AdminCard>
  );
}
