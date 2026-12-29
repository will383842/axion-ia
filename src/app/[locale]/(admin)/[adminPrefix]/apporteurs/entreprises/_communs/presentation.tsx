// Blocs d'une présentation, partagés par l'écran actuel et le nouveau dessin : un seul endroit
// pour ce qu'on montre d'une entreprise présentée et les gestes qu'on peut y faire.

import { AdminBadge } from "@/components/admin/ui";
import { ActionsPresentation } from "@/components/admin/apporteurs/entreprises/ActionsPresentation";
import { ConfirmerAttribution } from "@/components/admin/apporteurs/entreprises/ConfirmerAttribution";
import { EtendreALEntreprise } from "@/components/admin/apporteurs/entreprises/EtendreALEntreprise";
import { coordonneesAffichables } from "@/features/apporteurs-reseau/coordonnees-presentees";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { MOTS_RESEAU } from "@/features/apporteurs-reseau/mots-reseau";
import { LIBELLE_ORIGINE_ADRESSE } from "@/features/apporteurs-reseau/origines-adresse";
import { dateCourte, type PresentationVue } from "@/features/apporteurs-reseau/presentations";
import { LIBELLE_PROLONGATION, type MotifProlongation } from "@/features/apporteurs-reseau/regles";

/** Console V10 : les mots de l'espace, et un onglet qui dit ce qu'il contient. */
const STATUT_V10 = { reservee: MOTS_RESEAU.reservee, confirmee: MOTS_RESEAU.confirmee } as Readonly<
  Record<string, string>
>;

const STATUT: Record<
  string,
  { libelle: string; ton: "neutral" | "success" | "warning" | "destructive" }
> = {
  reservee: { libelle: "En attente de l'entreprise", ton: "neutral" },
  confirmee: { libelle: "Protégée", ton: "success" },
  deja_connue: { libelle: "Déjà connue", ton: "neutral" },
  hors_champ: { libelle: "Hors champ", ton: "neutral" },
  dementie: { libelle: "Démentie", ton: "destructive" },
  terminee: { libelle: "Terminée", ton: "neutral" },
};

export function statutDeLaPresentation(p: PresentationVue) {
  const statut = p.aTraiter
    ? { libelle: "À traiter", ton: "warning" as const }
    : (STATUT[p.statut] ?? STATUT.terminee!);
  const libelle =
    consoleV10Active() && !p.aTraiter ? (STATUT_V10[p.statut] ?? statut.libelle) : statut.libelle;
  return { libelle, ton: statut.ton };
}

export function DetailsDeLaPresentation({
  p,
  voitPii,
  reserveeJusquAt,
}: {
  p: PresentationVue;
  voitPii: boolean;
  reserveeJusquAt: Date | null;
}) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-[var(--space-admin-3)] gap-y-1 text-[length:var(--text-admin-sm)]">
      <dt className="text-[color:var(--color-admin-fg-muted)]">Contact</dt>
      <dd>
        {p.personneNom}
        {p.personneFonction ? `, ${p.personneFonction}` : ""}
      </dd>
      {p.adresse ? (
        <>
          <dt className="text-[color:var(--color-admin-fg-muted)]">Adresse</dt>
          <dd>
            {voitPii ? p.adresse : "Masquée"}
            {voitPii && p.adresseOrigine
              ? ` (${LIBELLE_ORIGINE_ADRESSE[p.adresseOrigine] ?? p.adresseOrigine})`
              : ""}
          </dd>
        </>
      ) : null}
      <dt className="text-[color:var(--color-admin-fg-muted)]">Coordonnées</dt>
      <dd>{coordonneesAffichables(p, voitPii)}</dd>
      {p.besoin ? (
        <>
          <dt className="text-[color:var(--color-admin-fg-muted)]">Besoin</dt>
          <dd>{p.besoin}</dd>
        </>
      ) : null}
      {p.dateEchange ? (
        <>
          <dt className="text-[color:var(--color-admin-fg-muted)]">Échange</dt>
          <dd>Échange le {dateCourte(p.dateEchange)}</dd>
        </>
      ) : null}
      {p.protegeeJusquAt && p.statut === "confirmee" ? (
        <>
          <dt className="text-[color:var(--color-admin-fg-muted)]">Protection</dt>
          <dd>
            Jusqu&apos;au {dateCourte(p.protegeeJusquAt)}
            {p.confirmationTacite ? " (sans réponse, 30 jours)" : ""}
            {p.motifProlongation
              ? ` · prolongée : ${LIBELLE_PROLONGATION[p.motifProlongation as MotifProlongation] ?? p.motifProlongation}`
              : ""}
          </dd>
        </>
      ) : null}
      {p.adresseACorriger ? (
        <>
          <dt className="text-[color:var(--color-admin-fg-muted)]">Adresse</dt>
          <dd>
            <AdminBadge tone="warning">Adresse à corriger</AdminBadge> le message de prise de
            contact est revenu en erreur : les 30 jours ne courent pas.
          </dd>
        </>
      ) : null}
      <>
        {/* Contrat 2.6 (art. 3.1) : l'attribution porte sur l'établissement déclaré. */}
        <dt className="text-[color:var(--color-admin-fg-muted)]">Attribution</dt>
        <dd>
          {p.etablissement.siret === null
            ? "Toute l'entreprise (déclaration d'avant le contrat 2.6)"
            : p.etablissement.entreprise && p.etablissement.etendue
              ? `Toute l'entreprise (étendue ; établissement déclaré : SIRET ${p.etablissement.siret}${p.etablissement.exclus.length ? ` ; exclus : ${p.etablissement.exclus.join(", ")}` : ""})`
              : p.etablissement.entreprise
                ? `Toute l'entreprise (contrat signé avant la 2.6 ; établissement visité : SIRET ${p.etablissement.siret})`
                : `Établissement SIRET ${p.etablissement.siret}`}
        </dd>
      </>
      {consoleV10Active() && p.statut === "reservee" && reserveeJusquAt ? (
        <>
          <dt className="text-[color:var(--color-admin-fg-muted)]">{MOTS_RESEAU.reservee}</dt>
          <dd>Jusqu&apos;au {dateCourte(reserveeJusquAt)}</dd>
        </>
      ) : null}
      {p.statut === "reservee" && p.contactEnvoyeAt ? (
        <>
          <dt className="text-[color:var(--color-admin-fg-muted)]">Prise de contact</dt>
          <dd>Contactée le {dateCourte(p.contactEnvoyeAt)}</dd>
        </>
      ) : null}
    </dl>
  );
}

export function GestesDeLaPresentation({
  p,
  parRendezVous,
  peutRendreDisponible,
  aujourdhui,
  separes,
}: {
  p: PresentationVue;
  parRendezVous: boolean;
  peutRendreDisponible: boolean;
  aujourdhui: string;
  /** Nouveau dessin : chaque geste dans son propre repli. */
  separes?: boolean;
}) {
  return (
    <>
      {p.statut === "reservee" && !parRendezVous ? <ConfirmerAttribution id={p.id} /> : null}
      {p.statut === "reservee" && parRendezVous ? (
        <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          Validation par rendez-vous ou par commande signée
        </p>
      ) : null}
      {(p.statut === "reservee" || p.statut === "confirmee") &&
      p.etablissement.siret !== null &&
      !p.etablissement.entreprise ? (
        <EtendreALEntreprise id={p.id} />
      ) : null}
      <ActionsPresentation
        id={p.id}
        peutConfirmer={p.statut === "reservee" && !parRendezVous}
        peutDementir={p.statut === "reservee" || p.statut === "confirmee"}
        peutRendreDisponible={p.statut === "deja_connue" && peutRendreDisponible}
        note={p.note}
        aujourdhui={aujourdhui}
        {...(separes ? { separes: true } : {})}
      />
    </>
  );
}
