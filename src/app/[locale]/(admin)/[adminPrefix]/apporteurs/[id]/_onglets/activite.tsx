// Fiche apporteur : onglet « Activité » (sorti tel quel de `page.tsx`).
import { ActiviteDessin } from "@/components/admin/apporteurs/v10/fiche/dessin/ActiviteDessin";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { libellePalierFormation } from "@/features/apporteurs-reseau/regles";
import {
  LIBELLE_ACTIVITE,
  MOTS_RESEAU,
  PREFIXE_PALIER_REPRISE_MOT,
} from "@/features/apporteurs-reseau/mots-reseau";
import { MOTIF_FACTURE_APPORTEUR } from "@/features/apporteurs-reseau/contrat-primes-reglement";
import Link from "next/link";
import { AdminCard } from "@/components/admin/ui";
import { EmailsEnvoyesApporteur } from "@/components/admin/apporteurs/fiche/EmailsEnvoyesApporteur";
import { lireEmailsEnvoyesDeLApporteur } from "@/features/admin-emails/emails-de-l-apporteur";
import { BlocPageEquipe } from "@/components/admin/apporteurs/fiche/BlocPageEquipe";
import {
  lireFichesEquipeALier,
  lirePageEquipeDeLApporteur,
} from "@/features/apporteurs-reseau/page-equipe-console";
import { RelevesMensuels } from "@/components/admin/apporteurs/fiche/RelevesMensuels";
import { lireRelevesDeLApporteur } from "@/features/apporteurs-reseau/releve-mensuel/statistiques";
import { euros } from "@/features/apporteurs-reseau/regles";
import {
  lireReservations,
  suitLaRegleRendezVous,
} from "@/features/apporteurs-reseau/reservation-presentation";
import { AffecterDeForce } from "@/components/admin/apporteurs/fiche/AffecterDeForce";
import { lireAffectationsDe } from "@/features/apporteurs-reseau/affectations-console";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { PourquoiMontantDeLaCommission } from "@/components/admin/apporteurs/v10/fiche/PourquoiMontantDeLaCommission";
import { peutEngager, peutVoirPhotoApporteur } from "@/server/auth/habilitations";
import { jour, jourHeure, type Fiche } from "./communs";

const LIBELLE_PRESENTATION: Record<string, string> = {
  reservee: "Réservée, en attente de réponse",
  confirmee: "Protégée",
  deja_connue: "Déjà connue",
  hors_champ: "Hors champ",
  dementie: "Démentie par l'entreprise",
  terminee: "Terminée",
};

const LIBELLE_COMMISSION: Record<string, string> = {
  a_qualifier: "À qualifier",
  due: "À verser",
  en_attente_vigilance: "En attente des pièces URSSAF",
  versee: "Versée",
  reprise: "Reprise",
  annulee: "Annulée",
  retenue: "Retenue (manquement, avoir émis)",
};

// ───────────────────────── Onglet « Activité » ─────────────────────────
/** Activité, parrainage ou reprise, palier et montant facturé : la même phrase aux deux dessins. */
function intituleCommission(c: Fiche["commissions"][number]): string {
  const activite = c.parrainage ? "Parrainage" : (LIBELLE_ACTIVITE[c.activite] ?? c.activite);
  const palier = c.palier?.startsWith(PREFIXE_PALIER_REPRISE_MOT)
    ? ` (${MOTS_RESEAU.repriseSurVersee})`
    : c.palier
      ? ` (${libellePalierFormation(c.palier) ?? c.palier})`
      : "";
  return `${activite}${palier} · facture ${euros(c.factureHtCents)} HT`;
}

/** Ce qui retient l'autofacture d'une commission à verser, ou `null`. */
function attenteAutofacture(c: Fiche["commissions"][number]): string | null {
  if (c.statut !== "due" || !c.autofactureAttenteMotif) return null;
  return c.autofactureAttenteMotif === MOTIF_FACTURE_APPORTEUR
    ? "Prime sans autofacture : demandez sa facture à la personne. Rien ne partira tout seul."
    : `Autofacture en attente : il manque ${c.autofactureAttenteMotif}. Elle partira d'elle-même dans l'heure une fois la fiche complétée.`;
}

export async function OngletActivite({
  fiche,
  base,
  adminPrefix,
  voitPii,
  voitEmails,
  role,
  v10,
}: {
  fiche: Fiche;
  base: string;
  adminPrefix: string;
  voitPii: boolean;
  voitEmails: boolean;
  role: string | undefined;
  /** IMP-19 : console V10 allumée — relevés, page web et e-mails envoyés ont quitté cet onglet. */
  v10: boolean;
}) {
  const { dossier: d } = fiche;
  // Règle de chaque présentation : la ligne de réservation fait foi (règle calculée à la
  // déclaration) ; sans ligne, la présentation est d'avant la règle du rendez-vous.
  // [E10b] Affectations faites par l'administrateur ; le formulaire : super_admin seulement, contrat
  // signé, interrupteur `equipe.affectation_forcee` allumé. Une panne de lecture ne casse pas la fiche.
  const peutAffecter = peutEngager(role, "affecter_de_force") && d.statut === "signe";
  const [reservations, releves, pageEquipe, affectations, affectationAllumee] = await Promise.all([
    lireReservations(fiche.entreprises.map((e) => e.id)),
    // Relevés mensuels (lecture seule) : mêmes rôles que le dossier (montants par apporteur).
    voitPii && !v10 ? lireRelevesDeLApporteur(d.id) : Promise.resolve([]),
    // Page « Équipe » : une panne de lecture ne casse pas la fiche (le bloc dit « aucune page »).
    v10 ? Promise.resolve(null) : lirePageEquipeDeLApporteur(d.id).catch(() => null),
    lireAffectationsDe(d.id).catch(() => []),
    peutAffecter
      ? interrupteurEquipeActif(CLES_EQUIPE.affectationForcee).catch(() => false)
      : false,
  ]);
  // Fiches à relier : seulement pour les administrateurs, et seulement tant que le dossier n'a pas de fiche.
  const candidats =
    voitEmails && pageEquipe?.etat === "aucune"
      ? await lireFichesEquipeALier().catch(() => [])
      : [];
  // Section « E-mails envoyés » : administrateurs seulement ; une panne se dit, elle ne casse pas la fiche.
  const emailsEnvoyes = voitEmails && !v10 ? await lireEmailsEnvoyesDeLApporteur(d.id) : null;
  // Les mêmes totaux que la liste : lus au serveur, jamais resommés ici.
  const { commissionsDuesCents: totalDu, commissionsVerseesCents: totalVerse } = fiche;

  const tableEntreprises = (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[length:var(--text-admin-sm)]">
        <thead>
          <tr className="text-[color:var(--color-admin-fg-muted)]">
            <th className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">Ajoutée le</th>
            <th className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">Entreprise</th>
            <th className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">État</th>
            <th className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">Règle</th>
            <th className="py-[var(--space-admin-2)]">
              {v10 ? "Réservée ou confirmée jusqu'au" : "Protégée jusqu'au"}
            </th>
          </tr>
        </thead>
        <tbody>
          {fiche.entreprises.map((e) => (
            <tr key={e.id} className="border-t border-[color:var(--color-admin-border)]">
              <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                {jourHeure(e.recueAt)}
              </td>
              <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                <strong>{e.denomination}</strong>
                <div className="text-[color:var(--color-admin-fg-muted)]">{e.siren}</div>
              </td>
              <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                {(v10 && e.statut === "confirmee" ? MOTS_RESEAU.confirmee : undefined) ??
                  (v10 && e.statut === "reservee" ? MOTS_RESEAU.reservee : undefined) ??
                  LIBELLE_PRESENTATION[e.statut] ??
                  e.statut}
                {e.prolongeeAt ? " (prolongée)" : ""}
              </td>
              <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)] text-[color:var(--color-admin-fg-muted)]">
                {suitLaRegleRendezVous(reservations.get(e.id))
                  ? "règle du rendez-vous"
                  : "règle 2.6 (silence)"}
              </td>
              <td className="py-[var(--space-admin-2)]">
                {e.protegeeJusquAt
                  ? jour(e.protegeeJusquAt)
                  : v10 && e.statut === "reservee" && reservations.get(e.id)
                    ? jour(reservations.get(e.id)!.reserveeJusquAt)
                    : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const blocAffectations = (
    <>
      {affectations.length === 0 ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Aucune entreprise n&apos;a été attribuée à ce collaborateur par affectation.
        </p>
      ) : (
        <ul className="flex flex-col gap-[var(--space-admin-1)] text-[length:var(--text-admin-sm)]">
          {affectations.map((a) => (
            <li key={a.id}>
              {jourHeure(a.creeAt)} · <strong>{a.entreprise}</strong> ({a.siren}) : {a.motif}
            </li>
          ))}
        </ul>
      )}
      {peutAffecter && affectationAllumee ? (
        <AffecterDeForce
          collaborateurs={[
            { id: d.id, libelle: `${d.prenom} ${d.nom}`.trim() || "Ce collaborateur" },
          ]}
          collaborateurId={d.id}
        />
      ) : null}
    </>
  );

  if (consoleDessinActif()) {
    return (
      <ActiviteDessin
        fiche={fiche}
        base={base}
        libelleCommission={LIBELLE_COMMISSION}
        titreCommission={intituleCommission}
        attente={attenteAutofacture}
        jour={jour}
        tableEntreprises={tableEntreprises}
        affectations={blocAffectations}
        nombreAffectations={affectations.length}
      />
    );
  }

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <AdminCard as="section">
        <div className="mb-[var(--space-admin-3)] flex flex-wrap items-center justify-between gap-[var(--space-admin-2)]">
          <h2 className="font-semibold">Entreprises présentées ({fiche.entreprises.length})</h2>
          <Link href={`${base}/entreprises`} className="admin-button-secondary">
            Ajouter une entreprise présentée
          </Link>
        </div>
        {fiche.entreprises.length === 0 ? (
          <p className="text-[color:var(--color-admin-fg-muted)]">
            Aucune entreprise présentée pour l&apos;instant.
          </p>
        ) : (
          tableEntreprises
        )}
      </AdminCard>

      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-3)] font-semibold">
          Affectations faites par Williams ({affectations.length})
        </h2>
        {blocAffectations}
      </AdminCard>

      <div id="commissions" className="scroll-mt-[var(--space-admin-6)]">
        <AdminCard as="section">
          <div className="mb-[var(--space-admin-3)] flex flex-wrap items-center justify-between gap-[var(--space-admin-2)]">
            <h2 className="font-semibold">Commissions</h2>
            <Link href={`${base}/commissions`} className="admin-button-secondary">
              Toutes les commissions
            </Link>
          </div>
          <p className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
            À verser {euros(totalDu)} · versé {euros(totalVerse)}
          </p>
          {fiche.commissions.length === 0 ? (
            <p className="text-[color:var(--color-admin-fg-muted)]">
              Aucune commission pour l&apos;instant.
            </p>
          ) : (
            <ul className="flex flex-col gap-[var(--space-admin-1)] text-[length:var(--text-admin-sm)]">
              {fiche.commissions.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-wrap justify-between gap-[var(--space-admin-2)]"
                >
                  <span>
                    {jour(c.creeAt)} · {intituleCommission(c)}
                  </span>
                  <span className="font-semibold">
                    {c.montantCents !== null ? euros(c.montantCents) : "—"} ·{" "}
                    {LIBELLE_COMMISSION[c.statut] ?? c.statut}
                  </span>
                  {attenteAutofacture(c) ? (
                    <span className="w-full" style={{ color: "var(--color-admin-warning)" }}>
                      {attenteAutofacture(c)}
                    </span>
                  ) : null}
                  <PourquoiMontantDeLaCommission commissionId={c.id} apporteurId={d.id} />
                </li>
              ))}
            </ul>
          )}
        </AdminCard>
      </div>

      {voitPii && !v10 ? (
        <RelevesMensuels
          base={`/fr/${adminPrefix}`}
          releves={releves}
          peutVoirPdf={peutEngager(role, "facturer")}
          peutRectifier={peutEngager(role, "facturer")}
        />
      ) : null}
      {pageEquipe ? (
        <BlocPageEquipe
          page={pageEquipe}
          base={`/fr/${adminPrefix}`}
          peutOuvrir={voitEmails}
          peutPhoto={peutVoirPhotoApporteur(role)}
          apporteurId={d.id}
          candidats={candidats}
        />
      ) : null}
      {emailsEnvoyes ? (
        <EmailsEnvoyesApporteur
          emails={emailsEnvoyes.emails}
          tronque={emailsEnvoyes.tronque}
          panne={emailsEnvoyes.panne}
          apporteurId={d.id}
          base={`/fr/${adminPrefix}`}
        />
      ) : null}
    </div>
  );
}
