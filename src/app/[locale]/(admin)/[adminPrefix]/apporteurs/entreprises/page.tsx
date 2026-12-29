// Réseau d'apporteurs (démarrage manuel, 2026-10-05) — les ENTREPRISES PRÉSENTÉES.
// Onglets « À traiter » (réponse à donner), « Protégées », « Toutes », et le formulaire
// de saisie à la réception de l'e-mail de l'apporteur.

import { MOTS_RESEAU } from "@/features/apporteurs-reseau/mots-reseau";
import type { Metadata } from "next";
import Link from "next/link";

import { AdminBadge, AdminButton, AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AdminBloc } from "@/components/admin/ui/AdminBloc";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminFilterTabs } from "@/components/admin/ui/AdminFilterTabs";
import { SuiteDeLaListe } from "@/components/admin/ui/SuiteDeLaListe";
import { demanderPageConsole } from "@/lib/admin/curseur-console";
import { EmailsEnvoyesDeLaFiche } from "@/components/admin/emails/EmailsEnvoyesDeLaFiche";
import { ActionsPresentation } from "@/components/admin/apporteurs/entreprises/ActionsPresentation";
import {
  FournisseurConfirmation,
  ZoneConfirmation,
} from "@/components/admin/apporteurs/entreprises/ConfirmationReponse";
import { ConfirmerAttribution } from "@/components/admin/apporteurs/entreprises/ConfirmerAttribution";
import {
  ActionsProposition,
  SaisirRendezVous,
} from "@/components/admin/apporteurs/entreprises/ValidationRendezVous";
import { EtendreALEntreprise } from "@/components/admin/apporteurs/entreprises/EtendreALEntreprise";
import { NouvellePresentationForm } from "@/components/admin/apporteurs/entreprises/NouvellePresentationForm";
import { PrestationFiche } from "@/components/admin/apporteurs/entreprises/PrestationFiche";
import { ReponsePresentation } from "@/components/admin/apporteurs/entreprises/ReponsePresentation";
import {
  lireCommissionsDesPresentations,
  type CommissionDeLaPresentation,
} from "@/features/apporteurs-reseau/prestation-presentation";
import { peutVoirEmailsDesFiches } from "@/features/admin-emails/emails-de-la-personne";
import {
  lireEmailsDesEntites,
  type EmailsDEntite,
} from "@/features/admin-emails/emails-des-entites";
import { lireSirenFiltre } from "@/features/apporteurs-reseau/filtre-siren";
import { lireFenetrePage } from "@/features/apporteurs-reseau/fenetre-page";
import { lireReceptionAppel } from "@/features/apporteurs-reseau/reception-appel";
import { libelleGabaritApporteur } from "@/features/apporteurs-reseau/libelle-gabarit";
import {
  compterParOnglet,
  dateCourte,
  libelleSignalement,
  lireApporteursSignes,
  lirePresentationsPage,
  lireSignalements,
  nomFamilleDe,
  type OngletPresentations,
  type PresentationVue,
} from "@/features/apporteurs-reseau/presentations";
import {
  lireComplementsATraiter,
  lireComplementsNonTransmis,
} from "@/features/apporteurs-reseau/completer/complements";
import { completerActif } from "@/features/apporteurs-reseau/interrupteur-completer";
import { SectionComplements } from "./_completer/SectionComplements";
import { presentationsOpposees } from "@/features/apporteurs-reseau/opposition-adresse";
import { presentationsRetablissables } from "@/features/apporteurs-reseau/contact-auto";
import { LIBELLE_ORIGINE_ADRESSE } from "@/features/apporteurs-reseau/origines-adresse";
import { LIBELLE_PROLONGATION, type MotifProlongation } from "@/features/apporteurs-reseau/regles";
import { validationParRendezVousActive } from "@/features/apporteurs-reseau/interrupteur-rendez-vous";
import { heureConsole } from "@/features/apporteurs-reseau/statut-rendez-vous";
import {
  LIBELLE_RESERVATION_ECHUE,
  LIMITE_PROPOSITIONS,
  lirePropositionsATraiter,
  lireReservationsOuvertes,
  type PropositionVue,
  type ReservationOuverteVue,
} from "@/features/apporteurs-reseau/requetes-console";
import {
  lireReservations,
  suitLaRegleRendezVous,
} from "@/features/apporteurs-reseau/reservation-presentation";
import { dayKeyInParis, toParisLocalInput } from "@/lib/calendar-grid";
import {
  EnteteEntreprisesV10,
  TiroirRepondreV10,
} from "@/components/admin/apporteurs/v10/EntreprisesOngletsV10";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { gardePage } from "@/server/auth/garde-page";
import {
  peutAgirSurLesApporteurs,
  peutEngager,
  peutOuvrirDossierApporteur,
} from "@/server/auth/habilitations";
import { coordonneesAffichables } from "@/features/apporteurs-reseau/coordonnees-presentees";

export const metadata: Metadata = { title: "Entreprises présentées | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

const ONGLETS: ReadonlyArray<{ cle: OngletPresentations; libelle: string }> = [
  { cle: "a-traiter", libelle: "À traiter" },
  { cle: "protegees", libelle: "Protégées" },
  { cle: "toutes", libelle: "Toutes" },
];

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

// Même formatage que le message de refus de la validation (`heureConsole`) : on retrouve la ligne.
const heure = heureConsole;

export default async function EntreprisesPresenteesPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  const sp = await searchParams;
  // CRM5 : `?siren=` valide seulement ; l'onglet par défaut devient « Toutes ».
  const siren = lireSirenFiltre(sp.siren);
  const filtre = siren ? { siren } : undefined;
  const onglet = ONGLETS.find((o) => o.cle === sp.onglet)?.cle ?? (siren ? "toutes" : "a-traiter");
  const gardeFiltre = siren ? `&siren=${siren}` : "";
  const base = `/fr/${adminPrefix}/apporteurs/entreprises`;
  const rattrapage = sp.rattrapage === "1";
  /** Préfixe de la console : c'est lui qui porte le journal (`/emails-envoyes`). */
  const baseAdmin = `/fr/${adminPrefix}`;
  const maintenant = new Date();
  const voitPii = peutOuvrirDossierApporteur(acces.role);
  // R5 : répondre, noter, rattraper sont refusés par le serveur hors administrateurs.
  const peutAgir = acces.peutEcrire && peutAgirSurLesApporteurs(acces.role);

  // Lot 6 : la section n'existe que si l'interrupteur est allumé (sinon rien ne change à l'écran).
  const validationActive = validationParRendezVousActive();
  const administrateur = acces.role === "super_admin" || acces.role === "admin";
  const { requete, curseurRefuse } = demanderPageConsole(sp.curseur);
  const [comptes, pagePresentations, apporteurs, propositions, reservationsOuvertes] =
    await Promise.all([
      compterParOnglet(filtre),
      lirePresentationsPage(onglet, requete, filtre),
      lireApporteursSignes(),
      validationActive ? lirePropositionsATraiter(maintenant) : Promise.resolve([]),
      validationActive && administrateur ? lireReservationsOuvertes() : Promise.resolve([]),
    ]);
  const lignes = pagePresentations.lignes;
  // « Compléter » : éteint ou rôle non administrateur, aucune requête et rien à l'écran.
  const complements = completerActif() && peutAgir ? await lireComplementsATraiter() : null;
  const opposees = await presentationsOpposees(lignes);
  const nonTransmis = complements ? await lireComplementsNonTransmis() : [];
  const commissions = await lireCommissionsDesPresentations(lignes.map((p) => p.id));
  // B4 : « Rendre disponible » seulement pour l'écartement automatique, sans ligne de file vivante.
  const retablissables = await presentationsRetablissables(
    lignes.filter((p) => p.statut === "deja_connue").map((p) => p.id),
  ).catch(() => new Set<string>());
  const reservations = await lireReservations(lignes.map((p) => p.id));
  // Règle par rendez-vous : la ligne de réservation fait foi (pas de « Confirmer maintenant »).
  const parRendezVous = new Set(
    [...reservations.entries()].filter(([, r]) => suitLaRegleRendezVous(r)).map(([id]) => id),
  );
  // E-mails envoyés à l'entreprise présentée : rattachés à SA présentation, et
  // adressés au contact de l'entreprise (adresse déchiffrée par `lirePresentations`).
  // Réservé aux administrateurs — les objets citent des montants et des tiers — et
  // jamais fatal : une panne du journal se dit dans le bloc, elle ne casse pas la page.
  const emailsDesPresentations = peutVoirEmailsDesFiches(acces.role)
    ? await lireEmailsDesEntites(
        "PresentationEntreprise",
        lignes.map((p) => ({ id: p.id, adresse: p.personneEmail })),
      )
    : null;
  const peutMarquer = peutEngager(acces.role, "facturer");
  const retourPrestation =
    typeof sp.prestation === "string"
      ? { ok: true, message: sp.prestation }
      : typeof sp.prestationErreur === "string"
        ? { ok: false, message: sp.prestationErreur }
        : null;
  const signalements = new Map(
    await Promise.all(
      lignes
        .filter((p) => p.aTraiter)
        .map(async (p) => {
          // E9b : devis et factures émis après la transmission de la demande sont signalés inopposables.
          const fenetre = await lireFenetrePage(p.id);
          // Née d'un contact `appel_v4` déclaré à temps : ce qui suit la réception est montré à part, daté.
          const reception = await lireReceptionAppel(p.id);
          return [
            p.id,
            (
              await lireSignalements(
                p.siren,
                maintenant,
                p.id,
                p.etablissement,
                fenetre ?? undefined,
                reception ? { recueAt: reception } : undefined,
                { avecDejaCliente: true },
              )
            ).map(libelleSignalement),
          ] as const;
        }),
    ),
  );

  return (
    <FournisseurConfirmation onglet={onglet} className="flex flex-col gap-[var(--space-admin-5)]">
      {consoleV10Active() ? (
        <EnteteEntreprisesV10
          base={base}
          onglet={onglet}
          rattrapage={rattrapage}
          peutEcrire={peutAgir}
        />
      ) : (
        <>
          <Link
            href={`/fr/${adminPrefix}/apporteurs`}
            className="text-[length:var(--text-admin-sm)] font-medium text-[color:var(--color-admin-accent)] underline"
          >
            ← Apporteurs
          </Link>

          <AdminPageHeader
            title="Entreprises présentées"
            description="Les entreprises déclarées par les apporteurs avec leur formulaire."
            actions={
              <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
                <AdminButton variant="secondary" href={`${base}/file-attente`}>
                  File d&apos;attente
                </AdminButton>
                <AdminButton variant="secondary" href={`${base}/annulations`}>
                  Annulations
                </AdminButton>
                {peutAgir ? (
                  rattrapage ? (
                    <AdminButton variant="secondary" href={`${base}?onglet=${onglet}`}>
                      Fermer le rattrapage
                    </AdminButton>
                  ) : (
                    <AdminButton href={`${base}?onglet=${onglet}&rattrapage=1`}>
                      Rattraper une déclaration
                    </AdminButton>
                  )
                ) : null}
              </div>
            }
          />
        </>
      )}

      {retourPrestation ? (
        <p
          role={retourPrestation.ok ? "status" : "alert"}
          className={
            retourPrestation.ok
              ? "admin-alert admin-alert-success"
              : "admin-alert admin-alert-error"
          }
        >
          {retourPrestation.message.slice(0, 300)}
        </p>
      ) : null}

      {peutAgir && rattrapage ? (
        <AdminBloc teinte="gris" titre="Rattraper une déclaration (formulaire non enregistré)">
          <NouvellePresentationForm apporteurs={apporteurs} />
        </AdminBloc>
      ) : null}

      {validationActive ? (
        <SectionRendezVous
          propositions={propositions}
          reservations={reservationsOuvertes}
          peutValider={administrateur}
          aujourdhuiLocal={toParisLocalInput(maintenant)}
        />
      ) : null}

      {complements ? <SectionComplements aTraiter={complements} nonTransmis={nonTransmis} /> : null}

      <ZoneConfirmation />

      <AdminFilterTabs
        current={onglet}
        options={ONGLETS.map((o) => ({
          value: o.cle,
          label:
            consoleV10Active() && o.cle === "protegees"
              ? MOTS_RESEAU.reserveesEtConfirmees
              : o.libelle,
          href: `${base}?onglet=${o.cle}${gardeFiltre}`,
          count: comptes[o.cle],
        }))}
      />

      {curseurRefuse ? (
        <p role="status" className="text-[color:var(--color-admin-fg-muted)]">
          Le lien de page n&apos;est plus valable : la liste repart du début.
        </p>
      ) : null}

      {siren ? (
        <p className="flex flex-wrap items-center gap-[var(--space-admin-3)] text-[length:var(--text-admin-sm)]">
          <span>Entreprise filtrée : SIREN {siren.replace(/(\d{3})(?=\d)/g, "$1 ")}</span>
          <Link href={`${base}?onglet=${onglet}`} className="underline">
            Voir toutes les entreprises
          </Link>
        </p>
      ) : null}

      {lignes.length === 0 ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          {siren ? "Aucune présentation pour ce SIREN dans cet onglet." : "Rien ici."}
        </p>
      ) : (
        <div className="grid gap-[var(--space-admin-3)] lg:grid-cols-2">
          {lignes.map((p) => (
            <Carte
              key={p.id}
              p={p}
              opposee={opposees.has(p.id)}
              signalements={signalements.get(p.id) ?? []}
              peutEcrire={peutAgir}
              voitPii={voitPii}
              aujourdhui={dayKeyInParis(maintenant)}
              commissions={commissions.get(p.id) ?? []}
              peutRendreDisponible={retablissables.has(p.id)}
              peutMarquer={peutMarquer}
              onglet={onglet}
              parRendezVous={parRendezVous.has(p.id)}
              reserveeJusquAt={reservations.get(p.id)?.reserveeJusquAt ?? null}
              emails={emailsDesPresentations?.get(p.id) ?? null}
              baseAdmin={baseAdmin}
            />
          ))}
        </div>
      )}
      {pagePresentations.suite || sp.curseur ? (
        <SuiteDeLaListe
          affichees={lignes.length}
          total={comptes[onglet]}
          suite={pagePresentations.suite}
          hrefSuite={
            pagePresentations.curseurSuivant
              ? `${base}?onglet=${onglet}${gardeFiltre}&curseur=${encodeURIComponent(pagePresentations.curseurSuivant)}`
              : null
          }
          hrefDebut={sp.curseur ? `${base}?onglet=${onglet}${gardeFiltre}` : undefined}
        />
      ) : null}
    </FournisseurConfirmation>
  );
}

function Carte({
  p,
  opposee,
  signalements,
  peutEcrire,
  voitPii,
  aujourdhui,
  commissions,
  peutRendreDisponible,
  peutMarquer,
  onglet,
  parRendezVous,
  reserveeJusquAt,
  emails,
  baseAdmin,
}: {
  p: PresentationVue;
  /** La personne présentée est au registre d'opposition (l'apporteur ne reçoit que la catégorie du refus). */
  opposee: boolean;
  signalements: string[];
  peutEcrire: boolean;
  /** Les coordonnées des personnes présentées sont réservées aux rôles autorisés. */
  voitPii: boolean;
  aujourdhui: string;
  commissions: ReadonlyArray<CommissionDeLaPresentation>;
  /** Écartée « déjà cliente » par l'envoi automatique, sans ligne de file vivante. */
  peutRendreDisponible: boolean;
  peutMarquer: boolean;
  onglet: string;
  /** La présentation suit la règle par rendez-vous : pas de confirmation manuelle. */
  parRendezVous: boolean;
  /** Fin de la réservation, telle que l'espace la compte ; `null` sans ligne. */
  reserveeJusquAt: Date | null;
  /** Les e-mails envoyés à cette entreprise ; `null` quand le rôle n'y a pas droit. */
  emails: EmailsDEntite | null;
  /** `/fr/<adminPrefix>` — préfixe du journal, que la carte ne connaît pas. */
  baseAdmin: string;
}) {
  const statut = p.aTraiter
    ? { libelle: "À traiter", ton: "warning" as const }
    : (STATUT[p.statut] ?? STATUT.terminee!);
  const libelleStatut =
    consoleV10Active() && !p.aTraiter ? (STATUT_V10[p.statut] ?? statut.libelle) : statut.libelle;
  return (
    <AdminCard as="article">
      <div className="flex flex-col gap-[var(--space-admin-3)]">
        <div className="flex flex-wrap items-start justify-between gap-[var(--space-admin-2)]">
          <div>
            <h2 className="text-[length:var(--text-admin-lg)] font-semibold">{p.denomination}</h2>
            <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
              {p.siren} · par {p.apporteur} · reçu le {heure(p.recueAt)}
            </p>
          </div>
          <AdminBadge tone={statut.ton} dot>
            {libelleStatut}
          </AdminBadge>
        </div>

        {opposee ? (
          <p className="flex flex-wrap items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
            <AdminBadge tone="destructive">Personne opposée</AdminBadge>
            Aucun e-mail vers l&apos;entreprise. À l&apos;apporteur, dites seulement la catégorie du
            refus : le registre d&apos;opposition.
          </p>
        ) : null}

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

        {p.aTraiter ? (
          <div className="flex flex-wrap gap-[var(--space-admin-2)]">
            {signalements.length === 0 ? (
              <AdminBadge tone="success">Rien de connu sur cet établissement</AdminBadge>
            ) : (
              signalements.map((s) => (
                <AdminBadge key={s} tone="warning">
                  {s}
                </AdminBadge>
              ))
            )}
          </div>
        ) : null}

        <PrestationFiche
          commissions={commissions}
          peutMarquer={peutMarquer}
          onglet={onglet}
          aujourdhui={aujourdhui}
        />

        {!peutEcrire && p.note ? (
          <p className="text-[length:var(--text-admin-sm)]">Note : {p.note}</p>
        ) : null}

        {/* Les courriers partis à l'entreprise : même tableau que les fiches d'une
            personne, et même contrat de panne (le journal illisible se dit). */}
        {emails ? (
          <EmailsEnvoyesDeLaFiche
            titre="E-mails envoyés"
            emails={emails.emails}
            base={baseAdmin}
            adresses={emails.adresses}
            tronque={emails.tronque}
            panne={emails.panne}
            libelleGabarit={libelleGabaritApporteur}
          />
        ) : null}
        {/* Pied de carte : toutes les actions, toujours au même endroit. */}
        <div className="flex flex-col gap-[var(--space-admin-3)] border-t border-[color:var(--color-admin-border)] pt-[var(--space-admin-3)] empty:hidden">
          {peutEcrire && p.aTraiter ? (
            consoleV10Active() ? (
              <TiroirRepondreV10
                id={p.id}
                nomFamilleSuggere={p.personneNomFamille ?? nomFamilleDe(p.personneNom)}
                entreprise={p.denomination}
                opposee={opposee}
              />
            ) : (
              <ReponsePresentation
                id={p.id}
                nomFamilleSuggere={p.personneNomFamille ?? nomFamilleDe(p.personneNom)}
                entreprise={p.denomination}
                opposee={opposee}
              />
            )
          ) : null}

          {peutEcrire && !p.aTraiter ? (
            <details>
              <summary className="admin-button-secondary cursor-pointer">
                Actions sur cette présentation
              </summary>
              <div className="flex flex-col gap-[var(--space-admin-3)] pt-[var(--space-admin-3)]">
                {p.statut === "reservee" && !parRendezVous ? (
                  <ConfirmerAttribution id={p.id} />
                ) : null}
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
                />
              </div>
            </details>
          ) : null}
        </div>
      </div>
    </AdminCard>
  );
}

function SectionRendezVous({
  propositions,
  reservations,
  peutValider,
  aujourdhuiLocal,
}: {
  propositions: ReadonlyArray<PropositionVue>;
  reservations: ReadonlyArray<ReservationOuverteVue>;
  peutValider: boolean;
  aujourdhuiLocal: string;
}) {
  return (
    <Enveloppe aTraiter={propositions.length > 0}>
      <div className="flex flex-col gap-[var(--space-admin-3)]">
        <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          L&apos;outil propose, vous validez : rien n&apos;est validé tant que vous n&apos;avez pas
          cliqué « Il a eu lieu ».
        </p>
        {propositions.length >= LIMITE_PROPOSITIONS ? (
          <p role="status" className="text-[length:var(--text-admin-sm)]">
            Liste tronquée à {LIMITE_PROPOSITIONS} propositions : traitez les plus anciennes pour
            voir les suivantes.
          </p>
        ) : null}
        {propositions.length === 0 ? (
          <p className="text-[color:var(--color-admin-fg-muted)]">Aucun rendez-vous à examiner.</p>
        ) : (
          <ul className="flex flex-col gap-[var(--space-admin-3)]">
            {propositions.map((r) => (
              <li
                key={r.id}
                className="flex flex-col gap-[var(--space-admin-2)] border-t border-[color:var(--color-admin-border)] pt-[var(--space-admin-3)] first:border-t-0 first:pt-0"
              >
                <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
                  <strong>{r.denomination}</strong>
                  <span className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
                    {r.siren} · saisie par {r.apporteur} le {heure(r.recueAt)}
                  </span>
                </div>
                <p className="text-[length:var(--text-admin-sm)]">
                  Rendez-vous pris le {heure(r.prisAt)}
                  {r.rendezVousAt
                    ? `, prévu le ${heure(r.rendezVousAt)}${r.tenuPasse ? "" : " (pas encore passé)"}`
                    : ", date non connue"}
                  . {r.motifLibelle}.
                  {r.apporteurCite ? " La personne a cité un apporteur d'affaires." : ""}
                </p>
                {peutValider ? (
                  <ActionsProposition
                    id={r.id}
                    dateTenueConnue={!!r.rendezVousAt}
                    nonTenu={r.nonTenu}
                    rencontre={r.rendezVousCle.startsWith("rencontre:")}
                    prisLocal={toParisLocalInput(r.prisAt)}
                    aujourdhuiLocal={aujourdhuiLocal}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {peutValider ? (
          <details>
            <summary className="cursor-pointer text-[length:var(--text-admin-sm)] font-medium">
              Saisir un rendez-vous à la main (téléphone, sur place, ou annulé par Axion-IA.com)
            </summary>
            <div className="pt-[var(--space-admin-3)]">
              <p className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
                L&apos;entreprise n&apos;est pas dans la liste parce qu&apos;elle est déjà
                confirmée&nbsp;? Si le rendez-vous a eu lieu avant la confirmation, créez la
                rencontre sur la fiche du client (avec son SIREN)&nbsp;: l&apos;équipe est alertée
                si la date de fin est à corriger. S&apos;il a été pris avant mais se tient après,
                prévenez l&apos;équipe technique.
              </p>
              <SaisirRendezVous
                aujourdhuiLocal={aujourdhuiLocal}
                entreprises={reservations.map((e) => ({
                  id: e.presentationId,
                  libelle: `${e.denomination} (${e.apporteur}, saisie du ${dateCourte(e.recueAt)})${
                    e.echueAt ? ` — ${LIBELLE_RESERVATION_ECHUE(dateCourte(e.echueAt))}` : ""
                  }`,
                }))}
              />
            </div>
          </details>
        ) : null}
      </div>
    </Enveloppe>
  );
}

/** Bloc terracotta en tête quand des rendez-vous attendent une décision, carte sobre sinon. */
function Enveloppe({ aTraiter, children }: { aTraiter: boolean; children: React.ReactNode }) {
  return aTraiter ? (
    <AdminBloc teinte="terracotta" titre="Rendez-vous proposés">
      {children}
    </AdminBloc>
  ) : (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-lg)] font-semibold">
        Rendez-vous proposés
      </h2>
      {children}
    </AdminCard>
  );
}
