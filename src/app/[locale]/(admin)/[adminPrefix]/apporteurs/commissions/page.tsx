// Réseau d'apporteurs (démarrage manuel, 2026-10-05) — les COMMISSIONS.
// Virements à faire (autofactures émises dès l'encaissement : « Virement fait »), puis la liste
// par statut, avec « Qualifier » pour une formation. Export annuel des versements (DAS2).

import {
  LIBELLE_ACTIVITE,
  MOTS_RESEAU,
  PREFIXE_PALIER_REPRISE_MOT,
} from "@/features/apporteurs-reseau/mots-reseau";
import type { Metadata } from "next";
import { Fragment } from "react";
import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { FileText } from "lucide-react";

import { AdminBadge, AdminCard, AdminPageHeader, AdminStatCard } from "@/components/admin/ui";
import { AdminBloc } from "@/components/admin/ui/AdminBloc";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminFilterTabs } from "@/components/admin/ui/AdminFilterTabs";
import {
  QualifierForm,
  VerserForm,
  ZoneVirements,
} from "@/components/admin/apporteurs/commissions/FormulairesCommission";
import {
  AjusterForm,
  AnnulerRealisationForm,
  AutresDecisions,
  ClasserForm,
  HorsGrilleForm,
  LeverSuspensionForm,
  NonCommissionneForm,
  RealiserForm,
  SuspendreForm,
} from "@/components/admin/apporteurs/commissions/DecisionsCommission";
import {
  PREFIXE_MOTIF_NIVEAU_A_VERIFIER,
  PREFIXE_MOTIF_PRIME_A_REPRENDRE,
} from "@/features/apporteurs-reseau/challenge-regles";
import { estFactureRecue } from "@/features/apporteurs-reseau/facture-recue-regles";
import { MOTIF_FACTURE_APPORTEUR } from "@/features/apporteurs-reseau/contrat-primes-reglement";
import {
  etatHorsGrille,
  LIBELLE_HORS_GRILLE,
  libelleAQualifier,
  PALIER_HORS_GRILLE,
} from "@/features/apporteurs-reseau/hors-grille";
import {
  COMMISSIONS_PAR_PAGE,
  compterCommissions,
  lireCommissions,
} from "@/features/apporteurs-reseau/commissions";
import {
  encaissementRejeteActif,
  PREFIXE_MOTIF_ENCAISSEMENT_REJETE,
  lireEncaissementsRejetables,
  lireVirementsAFaire,
  PREFIXE_MOTIF_SOLDE_NEGATIF,
} from "@/features/apporteurs-reseau/facturation";
import { anneesDas2Proposees } from "@/features/apporteurs-reseau/annees-das2";
import { AttenteExamen } from "@/components/admin/apporteurs/commissions/AttenteExamen";
import { VersementDuMois } from "@/components/admin/apporteurs/commissions/VersementDuMois";
import { Avatar } from "@/components/admin/ui/console/Avatar";
import { ListeLignes } from "@/components/admin/ui/console/Listes";
import { LigneOuvrable } from "@/components/admin/apporteurs/commissions/LigneOuvrable";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { versementMensuelActif } from "@/features/apporteurs-reseau/interrupteur-versement-mensuel";
import { messageScelle } from "@/features/apporteurs-reseau/message-scelle";
import { dateFr, etatEcheances, jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import {
  euros,
  PALIER_CONFERENCE,
  FORFAIT_CONFERENCE_CENTS,
  PALIER_JOURNEE_IA,
  FORFAIT_JOURNEE_IA_CENTS,
  PALIERS_FORMATION,
  PALIERS_FORMATION_LONGUE,
  PLAFOND_FORMATION_LONGUE_CENTS,
  FORFAIT_JOURNEE_FORMATION_V2_CENTS,
  libellePalierFormation,
} from "@/features/apporteurs-reseau/regles";
import { primesSurFactureActives } from "@/features/apporteurs-reseau/interrupteur-primes-sur-facture";
import { CommandeAAttribuer } from "@/components/admin/apporteurs/CommandeAAttribuer";
import { lireCommandesAAttribuer } from "@/features/apporteurs-reseau/commandes-a-attribuer";
import { relanceAttributionDue } from "@/features/apporteurs-reseau/etablissement-presentation";
import { peutEngager } from "@/server/auth/habilitations";
import { ouvrirRibAVirerAction } from "@/features/apporteurs-reseau/actions-commissions";
import { changementIbanActif } from "@/features/apporteurs-reseau/interrupteur-changement-iban";
import {
  lireVersementsEnExamen,
  TEXTES_VERSEMENT_EN_EXAMEN as T_EXAMEN,
  type VersementEnExamen,
} from "@/features/apporteurs-reseau/versements-en-examen";
import { enrichirVirements } from "@/features/apporteurs-reseau/virement-compte";
import { gardePage } from "@/server/auth/garde-page";
import { cleDeFile } from "@/server/admin/apporteurs-compteurs-a-traiter";
import { BlocCommissionTest } from "@/components/admin/apporteurs/commissions/BlocCommissionTest";
import { lirePayesViaTelegram } from "@/features/apporteurs-reseau/paiement-telegram/suivi";
import { erreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import {
  challengeIdDuPalier,
  estPrimeADecider,
} from "@/features/apporteurs-reseau/prime-challenge";
import { lireApporteursSignes } from "@/features/apporteurs-reseau/commission-test";
import { commissionTestActive } from "@/features/apporteurs-reseau/interrupteur-commission-test";
import { OngletsCommissions } from "@/components/admin/apporteurs/v10/argent/OngletsCommissions";
import { statutDemande } from "@/components/admin/apporteurs/v10/argent/regroupement";
import { TiroirVerse } from "@/components/admin/apporteurs/v10/argent/TiroirVerse";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";

import { BlocEncaissementRejete } from "./BlocEncaissementRejete";
import { lireFichesDesFactures } from "./fiches-factures";
import type { StatutCommissionApporteur } from "../../../../../../../prisma/generated/client";

export const metadata: Metadata = { title: "Commissions apporteurs | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

const ONGLETS: ReadonlyArray<{ cle: StatutCommissionApporteur; libelle: string }> = [
  { cle: "a_qualifier", libelle: "À qualifier" },
  { cle: "due", libelle: "Dues (facturées)" },
  { cle: "en_attente_vigilance", libelle: "Attente vigilance" },
  { cle: "versee", libelle: "Versées" },
  { cle: "reprise", libelle: "Reprises" },
  { cle: "annulee", libelle: "Annulées" },
  { cle: "retenue", libelle: "Retenues (manquement)" },
];

/** Les quatre premiers statuts sont les cartes de chiffres ; les trois autres sont les onglets. */
const CARTES: ReadonlyArray<StatutCommissionApporteur> = [
  "a_qualifier",
  "due",
  "en_attente_vigilance",
  "versee",
];
const STATUTS_ACTIFS: ReadonlyArray<StatutCommissionApporteur> = [
  "due",
  "a_qualifier",
  "en_attente_vigilance",
];

/** Pourquoi une commission est gelée : l'outil le dit, un client n'a pas toujours contesté. */
function raisonDuGel(motif: string | null): string {
  if (motif?.startsWith(PREFIXE_MOTIF_PRIME_A_REPRENDRE))
    return "la prime est à reprendre (le recompte est passé sous le seuil), à décider sur la page des primes";
  if (motif?.startsWith(PREFIXE_MOTIF_NIVEAU_A_VERIFIER))
    return "le niveau atteint a baissé, à régler sur la page des primes";
  const raison = motif?.startsWith(PREFIXE_MOTIF_ENCAISSEMENT_REJETE)
    ? "paiement du client rejeté"
    : "contestation écrite du client";
  return motif ? `${raison} (${motif})` : raison;
}

/**
 * Objectif de virement (2 jours ouvrés, sans pénalité : ORANGE s'il est dépassé, jamais rouge) et
 * échéance ferme de 30 jours (ROUGE seulement une fois dépassée).
 */
function Echeances({
  emission,
  maintenant,
  paiementIntegral,
  echeanceFigee,
  mensuel = false,
}: {
  /** Versement mensuel : l'objectif sous deux jours ouvrés n'existe plus. */
  mensuel?: boolean;
  emission: Date;
  maintenant: Date;
  paiementIntegral?: Date | null;
  echeanceFigee?: Date | null;
}) {
  const e = etatEcheances(emission, maintenant, paiementIntegral, echeanceFigee);
  return (
    <p className="text-[length:var(--text-admin-sm)]">
      {mensuel ? null : (
        <>
          <span style={e.objectifDepasse ? { color: "var(--color-admin-warning)" } : undefined}>
            Objectif de virement : avant le {dateFr(e.objectif)}
            {e.objectifDepasse ? " (dépassé)" : ""}
          </span>
          {" · "}
        </>
      )}
      <span
        style={e.echeanceDepassee ? { color: "var(--color-admin-destructive)" } : undefined}
        className={e.echeanceDepassee ? "font-semibold" : undefined}
      >
        échéance : {dateFr(e.echeance)}
        {e.echeanceDepassee ? " (dépassée)" : ""}
      </span>
    </p>
  );
}

function GrilleCommissions({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-[var(--space-admin-3)] lg:grid-cols-2">{children}</div>;
}

function ListeCommissions({ children }: { children: React.ReactNode }) {
  return <ListeLignes nom="Commissions">{children}</ListeLignes>;
}

/**
 * Le PDF d'autofacture exige le droit « facturer » (la route répond 403 sinon) : sans lui, le numéro
 * seul est montré, jamais un lien qui aboutit à un refus.
 */
function LienPdf({ numero, base, actif }: { numero: string; base: string; actif: boolean }) {
  // Une facture REÇUE n'a pas de PDF de notre série : la référence seule.
  if (!actif || estFactureRecue(numero)) return <span>{numero}</span>;
  return (
    <a
      href={`${base}/autofacture?numero=${encodeURIComponent(numero)}`}
      target="_blank"
      rel="noopener noreferrer"
      className="underline"
    >
      {numero} (PDF)
    </a>
  );
}

const PALIERS = [
  ...PALIERS_FORMATION.map((p) => ({
    id: p.id,
    libelle: p.libelle,
    detail: `${euros(p.forfaitCents)} si ${euros(p.prixCents)} HT`,
  })),
  // Décision du 27/11 : 500 € par journée (contrats 2.3 à 2.6), 1 000 € par session (2.8 et suivants, ou avenant), au prorata ; quantité = total des journées (3 au moins par session).
  ...PALIERS_FORMATION_LONGUE.map((p) => ({
    id: p.id,
    libelle: p.libelle,
    detail: `${euros(FORFAIT_JOURNEE_FORMATION_V2_CENTS)} HT par journée (contrats 2.3 à 2.6), ${euros(PLAFOND_FORMATION_LONGUE_CENTS)} HT par session (2.8 et suivants, ou avenant), plein si ${euros(p.prixJourCents)} HT par journée ou plus, sinon au prorata (quantité = total des journées)`,
  })),
  {
    id: PALIER_JOURNEE_IA,
    libelle: "Journée IA, forfait par journée",
    detail: `${euros(FORFAIT_JOURNEE_IA_CENTS)} par journée, au prorata du prix payé (quantité = journées)`,
  },
];
const PALIERS_JOURNEE_IA = PALIERS.filter((p) => p.id === PALIER_JOURNEE_IA);
// Ligne de conférence « à qualifier » (nombre illisible au devis) : le palier conférence, sinon Journée IA.
const PALIERS_CONFERENCE = [
  {
    id: PALIER_CONFERENCE,
    libelle: "Conférence, forfait par conférence",
    detail: `${euros(FORFAIT_CONFERENCE_CENTS)} par conférence (contrats 2.3 à 2.6, ou commande signée avant le 26/11/2026), jamais plus que le HT (quantité = nombre de conférences)`,
  },
  ...PALIERS_JOURNEE_IA,
];

export default async function CommissionsApporteursPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  const peutPayer = peutEngager(acces.role, "facturer");
  const peutDeciderPrime = peutEngager(acces.role, "valider_prime");
  // Une lecture en panne est dite ; elle ne cache pas le reste de l'écran.
  const aAttribuer = await lireCommandesAAttribuer().catch((err: unknown) => {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "commissions-a-attribuer" },
    });
    return null;
  });
  const sp = await searchParams;
  // Recette 99, N2 : seul un message scellé par une action est affiché, jamais un texte d'adresse.
  const retour = messageScelle("retour", sp.retour, sp.sceau);
  const erreur = messageScelle("erreur", sp.erreur, sp.sceau);
  const base = `/fr/${adminPrefix}/apporteurs/commissions`;
  const maintenant = new Date();
  const jour = jourParis(maintenant);
  const comptes = await compterCommissions();
  const v10 = consoleV10Active();
  // Nouveau dessin (éteint par défaut) : même données, mêmes gestes, autre présentation.
  const dessin = consoleDessinActif();
  const ongletDefaut = comptes.a_qualifier > 0 ? "a_qualifier" : "due";
  // Lot IMP-17 : `?file=a-qualifier|a-verser` (lien de « À traiter ») ouvre l'onglet de sa file.
  const FILE_VERS_STATUT: Record<string, string | undefined> = {
    "a-qualifier": "a_qualifier",
    "a-verser": "due",
  };
  const statutDeFile = FILE_VERS_STATUT[cleDeFile(sp.file) ?? ""];
  const statutLu = statutDeFile ?? (v10 ? statutDemande(sp.statut, comptes) : sp.statut);
  const onglet = ONGLETS.find((o) => o.cle === statutLu)?.cle ?? ongletDefaut;
  const pages = Math.max(1, Math.ceil(comptes[onglet] / COMMISSIONS_PAR_PAGE));
  // Versement mensuel : la liste du mois remplace « Virements à faire ». Éteint : rien ne change.
  const mensuel = versementMensuelActif();
  // Au nouveau dessin, la liste du mois a sa page (« Versement du mois ») : rien n'est lu ici.
  const versement =
    mensuel && !dessin
      ? await import("@/features/apporteurs-reseau/versement-du-mois")
          .then((m) => m.lireVersementDuMois(maintenant))
          .catch((err: unknown) => {
            Sentry.captureException(erreurNeutre(err, "apporteurs"), {
              tags: { action: "commissions-versement-du-mois" },
            });
            return null;
          })
      : null;
  const page = Math.min(pages, Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1));
  const [lignes, virements, enExamen] = await Promise.all([
    lireCommissions(onglet, page),
    mensuel ? Promise.resolve([]) : lireVirementsAFaire(),
    // Lecture seule d'affichage : une panne ne casse jamais la page (elle s'affiche comme sans examen).
    lireVersementsEnExamen(maintenant).catch((err: unknown) => {
      Sentry.captureException(erreurNeutre(err, "apporteurs"), {
        tags: { action: "commissions-versements-en-examen" },
      });
      return [] as VersementEnExamen[];
    }),
  ]);
  // Recette 99, N1 : où enregistrer l'encaissement. Lecture seule, pour le lien ; aucun calcul.
  const fichesFactures = await lireFichesDesFactures([
    ...virements.flatMap((v) => v.facturesNonCouvertes ?? []),
    // Versement mensuel : la liste du mois a les siennes.
    ...[
      ...(versement?.personnes.flatMap((p) => p.autres) ?? []),
      ...(versement?.aPart.map((x) => x.piece) ?? []),
    ].flatMap((v) => v.facturesNonCouvertes ?? []),
  ]);
  const enExamenParNumero = new Map(enExamen.map((x) => [x.numero, x]));
  const numerosAffiches = new Set(
    versement
      ? [
          ...versement.personnes.flatMap((p) => [...p.groupees, ...p.autres]),
          ...versement.aPart.map((x) => x.piece),
        ].map((v) => v.numero)
      : virements.map((v) => v.numero),
  );
  // Autofactures dont TOUT le virement attend : absentes de la liste ci-dessus, elles ont leur propre ligne.
  const enExamenSeules = enExamen.filter((x) => !numerosAffiches.has(x.numero));
  // Lot 7 : gel (demande de changement de compte ouverte) et compte à virer masqué, par ligne.
  const enrichis = await enrichirVirements(virements, maintenant);
  const controleFin4 = changementIbanActif();
  const annee = maintenant.getUTCFullYear();
  // Chargé seulement interrupteur allumé : éteint, la page est celle d'avant.
  const BlocFacturesRecues = primesSurFactureActives()
    ? (await import("@/components/admin/apporteurs/commissions/BlocFacturesRecues"))
        .BlocFacturesRecues
    : null;
  // Outil d'essai : super administrateur seul ET interrupteur allumé (éteint par défaut).
  const apporteursDeTest =
    commissionTestActive() && peutEngager(acces.role, "valider_prime")
      ? await lireApporteursSignes().catch((err: unknown) => {
          Sentry.captureException(erreurNeutre(err, "apporteurs"), {
            tags: { action: "commissions-liste-test" },
          });
          return [];
        })
      : null;
  // 3-G3 : encaissement rejeté, super administrateur seul ET interrupteur allumé (éteint par défaut).
  const rejetables =
    encaissementRejeteActif() && peutEngager(acces.role, "valider_prime")
      ? await lireEncaissementsRejetables().catch((err: unknown) => {
          Sentry.captureException(erreurNeutre(err, "apporteurs"), {
            tags: { action: "commissions-liste-encaissements" },
          });
          return [];
        })
      : null;
  // Pastille « Payé via Telegram » : UNE requête groupée sur les numéros affichés, lecture seule.
  const payesViaTelegram = await lirePayesViaTelegram(
    lignes.flatMap((c) => (c.autofactureNumero ? [c.autofactureNumero] : [])),
  ).catch((err: unknown) => {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "commissions-pastille-telegram" },
    });
    return new Set<string>();
  });

  // Nouveau dessin : une liste de lignes qui s'ouvrent. Écran actuel : les cartes, inchangées.
  const Conteneur = dessin ? ListeCommissions : GrilleCommissions;
  const blocOutils = (
    <>
      {apporteursDeTest ? <BlocCommissionTest apporteurs={apporteursDeTest} /> : null}
      {rejetables ? (
        <BlocEncaissementRejete
          encaissements={rejetables.map((e) => ({
            paymentId: e.paymentId,
            libelle: `${e.factureNumero} · ${e.client} · ${euros(e.montantCents)}${e.paidAt ? ` · ${dateFr(e.paidAt)}` : ""}${e.mode === "cheque" ? " · chèque" : ""}`,
          }))}
        />
      ) : null}
    </>
  );
  const blocFactures = (
    <>
      {v10 && BlocFacturesRecues ? <span id="factures-recues" className="sr-only" /> : null}
      {BlocFacturesRecues ? <BlocFacturesRecues base={base} peutFacturer={peutPayer} /> : null}
    </>
  );

  return (
    <div
      className={
        dessin
          ? "flex flex-col gap-[var(--space-admin-5)]"
          : "flex flex-col gap-[var(--space-admin-5)]"
      }
    >
      <AdminPageHeader
        title={dessin ? "Commissions" : "Commissions apporteurs"}
        description="Nées des factures soldées des entreprises protégées."
        actions={
          <div className="flex flex-wrap gap-[var(--space-admin-2)]">
            {dessin && mensuel ? (
              <Link href={base.replace(/\/commissions$/, "/versement")} className="admin-button">
                Versement du mois
              </Link>
            ) : null}
            <Link href={`${base}/journal`} className="admin-button-secondary">
              Journal des autofactures
            </Link>
            {/* L'export DAS2 exige le droit « facturer » : sans lui, la route répond 403. */}
            {peutPayer
              ? anneesDas2Proposees(annee).map((a) => (
                  <a key={a} href={`${base}/export?annee=${a}`} className="admin-button-secondary">
                    Versements {a} (DAS2)
                  </a>
                ))
              : null}
          </div>
        }
      />
      {dessin ? null : blocOutils}
      {retour ? (
        <p role="status" className="admin-alert admin-alert-success">
          {retour.slice(0, 300)}
        </p>
      ) : null}
      {erreur ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {erreur.slice(0, 300)}
        </p>
      ) : null}

      {/* Quatre cartes = quatre statuts ; les trois autres statuts sont les onglets plus bas. */}
      {v10 ? null : (
        <div className="grid grid-cols-2 gap-[var(--space-admin-3)] md:grid-cols-4">
          {CARTES.map((cle) => {
            const o = ONGLETS.find((x) => x.cle === cle)!;
            return (
              <AdminStatCard
                key={cle}
                label={cle === "due" ? "Dues" : o.libelle}
                value={comptes[cle]}
                href={`${base}?statut=${cle}`}
                {...(onglet === cle
                  ? { className: "ring-2 ring-[color:var(--color-admin-accent)]" }
                  : {})}
              />
            );
          })}
        </div>
      )}

      {v10 && (aAttribuer === null || aAttribuer.length > 0) ? (
        // L'ancre de la ligne « Commandes à attribuer » de « À traiter ».
        <span id="a-attribuer" className="sr-only" />
      ) : null}
      {aAttribuer === null ? (
        <p role="alert" className="admin-alert admin-alert-error">
          Commandes à attribuer : lecture impossible.
        </p>
      ) : aAttribuer.length > 0 ? (
        // Contrat 2.6 (art. 3.1) : une commande sans attribution exacte n'est jamais perdue en
        // silence ; elle attend ce choix, sous 15 jours de l'encaissement.
        <AdminBloc teinte="terracotta" titre={`Commandes à attribuer (${aAttribuer.length})`}>
          <ul className="flex flex-col gap-[var(--space-admin-3)]">
            {aAttribuer.map((c) => (
              <li key={c.factureId} className="flex flex-col gap-[var(--space-admin-2)]">
                <p>
                  <strong>{c.denomination}</strong>
                  {c.numero ? ` · facture ${c.numero}` : ""}
                  {c.montantHtCents !== null ? ` (${euros(c.montantHtCents)} HT)` : ""} ·{" "}
                  {c.siret ? `établissement qui commande : ${c.siret}` : "sans SIRET"} · à décider
                  avant le {dateFr(new Date(c.creeAt.getTime() + 15 * 86_400_000))}{" "}
                  {relanceAttributionDue(c.creeAt, new Date()) === 15 ? (
                    <AdminBadge tone="warning">En retard</AdminBadge>
                  ) : relanceAttributionDue(c.creeAt, new Date()) === 10 ? (
                    <AdminBadge tone="warning">Moins de 5 jours</AdminBadge>
                  ) : null}
                </p>
                {peutPayer ? (
                  <CommandeAAttribuer factureId={c.factureId} candidats={c.candidats} />
                ) : null}
              </li>
            ))}
          </ul>
        </AdminBloc>
      ) : null}

      {dessin ? null : blocFactures}

      {mensuel && !dessin ? (
        <VersementDuMois
          lu={versement}
          fichesFactures={fichesFactures}
          examens={enExamen.length}
          adminPrefix={adminPrefix}
          peutPayer={peutPayer}
          v10={v10}
          controleFin4={controleFin4}
        />
      ) : null}
      {mensuel && !dessin && enExamenSeules.length > 0 ? (
        <AdminBloc teinte="terracotta" titre="Virements en attente d'un examen">
          <ul className="flex flex-col divide-y divide-[color:var(--color-admin-border)]">
            {enExamenSeules.map((x) => (
              <li
                key={x.numero}
                className="flex flex-col gap-[var(--space-admin-1)] py-[var(--space-admin-3)]"
              >
                <Link
                  href={`/fr/${adminPrefix}/apporteurs/${x.apporteurId}`}
                  className="font-medium"
                >
                  {x.apporteur}
                </Link>
                <AttenteExamen x={x} base={base} />
              </li>
            ))}
          </ul>
        </AdminBloc>
      ) : null}
      {mensuel ? null : (
        <AdminBloc
          teinte="terracotta"
          titre={`Virements à faire (${virements.length} · ${euros(virements.reduce((t, v) => t + v.totalCents, 0))})`}
        >
          <ZoneVirements>
            {enExamen.length > 0 ? (
              <p role="status" className="font-semibold">
                {T_EXAMEN.enTete(enExamen.length)}
              </p>
            ) : null}
            {enExamenSeules.length > 0 ? (
              <ul className="flex flex-col divide-y divide-[color:var(--color-admin-border)]">
                {enExamenSeules.map((x) => (
                  <li
                    key={x.numero}
                    className="flex flex-col gap-[var(--space-admin-1)] py-[var(--space-admin-3)]"
                  >
                    <Link
                      href={`/fr/${adminPrefix}/apporteurs/${x.apporteurId}`}
                      className="font-medium"
                    >
                      {x.apporteur}
                    </Link>
                    <AttenteExamen x={x} base={base} />
                  </li>
                ))}
              </ul>
            ) : null}
            {virements.length === 0 ? (
              enExamenSeules.length === 0 ? (
                <p className="text-[color:var(--color-admin-fg-muted)]">
                  Aucun virement en attente : chaque commission est facturée dès que le client a
                  payé.
                </p>
              ) : null
            ) : (
              <ul className="flex flex-col divide-y divide-[color:var(--color-admin-border)]">
                {virements.map((v) => {
                  const e = enrichis.get(v.numero);
                  const gel = e?.gel ?? null;
                  const verser = (
                    <VerserForm
                      apporteurId={v.apporteurId}
                      numero={v.numero}
                      montant={euros(v.totalCents)}
                      attenduCents={v.totalCents}
                      echeance={dateFr(
                        etatEcheances(
                          v.emissionAt,
                          maintenant,
                          v.paiementIntegralAt,
                          v.echeanceFigee,
                        ).echeance,
                      )}
                      echeanceDepassee={
                        etatEcheances(
                          v.emissionAt,
                          maintenant,
                          v.paiementIntegralAt,
                          v.echeanceFigee,
                        ).echeanceDepassee
                      }
                      {...(v.numeroPersonne
                        ? { origineEcheance: `facture n° ${v.numeroPersonne} de la personne` }
                        : v.echeanceDuContrat
                          ? { origineEcheance: "contrat 2.13 : le 10 du mois qui suit" }
                          : v.echeanceFigee
                            ? { origineEcheance: "date écrite sur la facture" }
                            : {})}
                      siren={v.siren}
                      fin4Exigee={controleFin4 || e?.precedentFin4 != null}
                      compteFin4={e?.compteFin4 ?? null}
                      precedentFin4={e?.precedentFin4 ?? null}
                    />
                  );
                  return (
                    <li
                      key={v.numero}
                      className="flex flex-wrap items-center justify-between gap-[var(--space-admin-3)] py-[var(--space-admin-3)]"
                    >
                      <div>
                        <Link
                          href={`/fr/${adminPrefix}/apporteurs/${v.apporteurId}`}
                          className="font-medium"
                        >
                          {v.apporteur}
                        </Link>{" "}
                        {gel ? <AdminBadge tone="warning">Gelée</AdminBadge> : null}
                        <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
                          {euros(v.totalCents)} · {v.lignes} ligne(s) ·{" "}
                          <LienPdf numero={v.numero} base={base} actif={peutPayer} />
                        </p>
                        <Echeances
                          emission={v.emissionAt}
                          maintenant={maintenant}
                          paiementIntegral={v.paiementIntegralAt}
                          echeanceFigee={v.echeanceFigee ?? null}
                        />
                        <AttenteExamen x={enExamenParNumero.get(v.numero)} base={base} />
                        {gel ? (
                          <p
                            role="status"
                            className={`text-[length:var(--text-admin-sm)] ${gel.rouge ? "font-semibold" : ""}`}
                            style={
                              gel.rouge ? { color: "var(--color-admin-destructive)" } : undefined
                            }
                          >
                            <strong>Virements gelés.</strong> Changement de compte demandé le{" "}
                            {dateFr(gel.demandeeAt)}. Aucun virement ne part pour cet apporteur tant
                            que le nouveau compte n&apos;est pas validé ou la demande refusée. Plus
                            proche échéance parmi les lignes gelées :{" "}
                            {dateFr(gel.plusProcheEcheance)}
                            {gel.rouge ? " (à 5 jours ou moins, ou dépassée)" : ""}.
                          </p>
                        ) : e?.compteFin4 ? (
                          <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
                            Compte de la fiche : se termine par {e.compteFin4}
                          </p>
                        ) : null}
                      </div>
                      {v.facturesNonCouvertes ? (
                        <p role="alert" className="font-semibold">
                          Ne pas virer : encaissement non enregistré (n°{" "}
                          {v.facturesNonCouvertes.map((n, i) => {
                            const id = fichesFactures.get(n);
                            return (
                              <Fragment key={n}>
                                {i > 0 ? ", " : ""}
                                {id ? (
                                  <Link
                                    href={`/fr/${adminPrefix}/qualiopi/facturation/${id}`}
                                    className="underline"
                                  >
                                    {n}
                                  </Link>
                                ) : (
                                  n
                                )}
                              </Fragment>
                            );
                          })}
                          ).
                        </p>
                      ) : null}
                      {peutPayer && !gel && !v.facturesNonCouvertes ? (
                        <div className="flex flex-col gap-[var(--space-admin-2)]">
                          <form action={ouvrirRibAVirerAction}>
                            <input type="hidden" name="apporteurId" value={v.apporteurId} />
                            <button type="submit" className="admin-button-secondary">
                              Ouvrir le RIB à virer
                            </button>
                            <p className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                              L&apos;IBAN n&apos;est jamais affiché dans cette page : lisez-le sur
                              le RIB. Cette ouverture est enregistrée.
                            </p>
                          </form>
                          {v10 ? (
                            <TiroirVerse montant={euros(v.totalCents)}>{verser}</TiroirVerse>
                          ) : (
                            verser
                          )}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </ZoneVirements>
        </AdminBloc>
      )}

      {v10 ? (
        <OngletsCommissions base={base} comptes={comptes} statutActif={onglet} dessin={dessin} />
      ) : (
        <AdminFilterTabs
          current={CARTES.includes(onglet) ? "" : onglet}
          options={ONGLETS.filter((o) => !CARTES.includes(o.cle)).map((o) => ({
            value: o.cle,
            label: o.libelle,
            href: `${base}?statut=${o.cle}`,
            count: comptes[o.cle],
          }))}
        />
      )}

      {lignes.length === 0 ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">Rien ici.</p>
      ) : (
        <Conteneur>
          {lignes.map((c) => {
            const actif = STATUTS_ACTIFS.includes(c.statut);
            const formation = c.activite === "formation";
            const qualifiable = c.statut === "a_qualifier" && !c.parrainage && peutPayer;
            // Une prime se décide depuis sa page ; ici, seule la suspension reste, au super administrateur.
            const prime = estPrimeADecider(c);
            const suspendable = !prime || peutDeciderPrime;
            const challengeId = prime ? challengeIdDuPalier(c.palier) : null;
            const realisable = peutPayer && actif && !prime && !c.prestationRealiseeAt;
            // Pied de carte, dans un ordre fixe : 1. action principale de l'état, 2. secondaires,
            // 3. « Autres décisions » (volet repliable). Mêmes conditions qu'avant la refonte.
            const paliersAutres =
              c.activite === "conference" ? PALIERS_CONFERENCE : PALIERS_JOURNEE_IA;
            const principale = qualifiable ? (
              <QualifierForm id={c.id} paliers={formation ? PALIERS : paliersAutres} />
            ) : realisable ? (
              <RealiserForm id={c.id} jour={jour} principal />
            ) : null;
            const secondaires = [
              qualifiable && realisable ? (
                <RealiserForm key="realiser" id={c.id} jour={jour} principal={false} />
              ) : null,
              peutPayer && actif && !prime && c.prestationRealiseeAt && !c.autofactureNumero ? (
                <AnnulerRealisationForm key="annuler" id={c.id} />
              ) : null,
              peutPayer && suspendable && c.litigeDepuis ? (
                <LeverSuspensionForm key="lever" id={c.id} />
              ) : null,
              peutPayer && suspendable && actif && !c.litigeDepuis ? (
                <SuspendreForm key="suspendre" id={c.id} />
              ) : null,
              peutPayer && !prime && !c.autofactureNumero && !c.parrainage && actif ? (
                <AjusterForm key="ajuster" id={c.id} />
              ) : null,
              prime && actif && challengeId && peutPayer ? (
                <Link
                  key="primes"
                  href={`/fr/${adminPrefix}/apporteurs/challenges/${challengeId}/primes`}
                  className="text-[length:var(--text-admin-sm)] underline"
                >
                  Voir cette prime sur la page des primes
                </Link>
              ) : null,
            ].filter((x) => x !== null);
            const autres = qualifiable
              ? formation
                ? c.palier === PALIER_HORS_GRILLE
                  ? [<NonCommissionneForm key="nc" id={c.id} />]
                  : [<HorsGrilleForm key="hg" id={c.id} />]
                : [<ClasserForm key="classer" id={c.id} />]
              : [];
            const faits = (
              <>
                {c.statut === "due" && c.autofactureNumero ? (
                  <>
                    <p className="text-[length:var(--text-admin-sm)]">
                      Facturée :{" "}
                      <LienPdf numero={c.autofactureNumero} base={base} actif={peutPayer} />
                    </p>
                    <Echeances
                      emission={c.emissionAt}
                      maintenant={maintenant}
                      paiementIntegral={c.paiementIntegralAt}
                      echeanceFigee={c.echeanceFigee ?? c.echeanceContrat ?? null}
                      mensuel={mensuel}
                    />
                  </>
                ) : null}
                {c.statut === "reprise" && c.avoirNumero ? (
                  <p className="text-[length:var(--text-admin-sm)]">
                    Avoir : <LienPdf numero={c.avoirNumero} base={base} actif={peutPayer} />
                  </p>
                ) : null}
                {c.statut === "due" &&
                !c.autofactureNumero &&
                c.autofactureAttenteMotif === MOTIF_FACTURE_APPORTEUR ? (
                  <p
                    className="text-[length:var(--text-admin-sm)]"
                    style={{ color: "var(--color-admin-warning)" }}
                  >
                    Prime sans autofacture : demandez sa facture à la personne. Rien ne partira tout
                    seul.
                  </p>
                ) : c.statut === "due" && !c.autofactureNumero && c.autofactureAttenteMotif ? (
                  <p
                    className="text-[length:var(--text-admin-sm)]"
                    style={{ color: "var(--color-admin-warning)" }}
                  >
                    {c.autofactureAttenteMotif.startsWith(PREFIXE_MOTIF_SOLDE_NEGATIF)
                      ? `Autofacture en attente — ${c.autofactureAttenteMotif} (art. 12.4) : elle partira quand les commissions dues le couvriront`
                      : `Autofacture en attente : il manque ${c.autofactureAttenteMotif}`}
                    {c.autofactureAttenteDepuis
                      ? ` (depuis le ${dateFr(c.autofactureAttenteDepuis)})`
                      : ""}
                    . Complétez la{" "}
                    <a
                      href={`/fr/${adminPrefix}/apporteurs/${c.apporteurId}`}
                      className="underline"
                    >
                      fiche de l&apos;apporteur
                    </a>{" "}
                    : elle partira d&apos;elle-même dans l&apos;heure.
                  </p>
                ) : null}
                {/* Essai réel du 09/10 : « part dans l'heure » s'affichait à côté de « En attente de
                    réalisation : ni facturée ni versée ». Rien ne part avant la réalisation, ni
                    pendant une contestation : la phrase ne vaut qu'après. */}
                {c.statut === "due" &&
                !c.autofactureNumero &&
                !c.autofactureAttenteMotif &&
                !c.litigeDepuis ? (
                  <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
                    Autofacture à émettre : elle part automatiquement dans l&apos;heure (si elle ne
                    part pas, vérifiez l&apos;identité et le régime de TVA de l&apos;apporteur).
                  </p>
                ) : null}
                {actif ? (
                  c.prestationRealiseeAt ? (
                    <p className="text-[length:var(--text-admin-sm)]">
                      Prestation réalisée le {dateFr(c.prestationRealiseeAt)}
                      {c.prestationRealiseePar === "session-realisee"
                        ? " (session de formation terminée)"
                        : ""}
                      .
                    </p>
                  ) : (
                    <p
                      className="text-[length:var(--text-admin-sm)] font-semibold"
                      style={{ color: "var(--color-admin-warning)" }}
                    >
                      Réalisation non saisie (sans effet sur la commission : due dès le paiement
                      intégral)
                      {c.prestationRealiseePar === "annulee-console"
                        ? " (réalisation annulée à la main : plus de passage automatique)"
                        : ""}
                      .
                    </p>
                  )
                ) : null}
                {c.litigeDepuis ? (
                  <p
                    className="text-[length:var(--text-admin-sm)]"
                    style={{ color: "var(--color-admin-warning)" }}
                  >
                    Suspendue depuis le {dateFr(c.litigeDepuis)} : {raisonDuGel(c.litigeMotif)}.{" "}
                    {c.autofactureNumero ? "Pas versée." : "Ni facturée ni versée."}
                  </p>
                ) : null}
                {c.palier && c.activite !== "prime_challenge" ? (
                  <p className="text-[length:var(--text-admin-sm)]">
                    {c.palier.startsWith(PREFIXE_PALIER_REPRISE_MOT)
                      ? MOTS_RESEAU.repriseSurVersee
                      : c.palier === PALIER_CONFERENCE
                        ? "Conférence"
                        : c.palier === PALIER_JOURNEE_IA
                          ? "Journée IA"
                          : (libellePalierFormation(c.palier) ??
                            (c.palier === PALIER_HORS_GRILLE ? LIBELLE_HORS_GRILLE : c.palier))}
                  </p>
                ) : null}
                {c.statut === "a_qualifier" && !c.parrainage
                  ? (() => {
                      const e = etatHorsGrille(c.encaisseeAt, maintenant);
                      return (
                        <p
                          className="text-[length:var(--text-admin-sm)] font-semibold"
                          style={{
                            color: e.depassee
                              ? "var(--color-admin-destructive)"
                              : "var(--color-admin-warning)",
                          }}
                        >
                          {libelleAQualifier(c)} :{" "}
                          {e.depassee
                            ? `délai de 60 jours après l'encaissement dépassé depuis le ${dateFr(e.echeance)} — à défaut de décision, elle est due au taux de la grille publiée à la date de la vente, une fois la prestation réalisée et payée (A1.7, art. 4.2).`
                            : `à régler avant le ${dateFr(e.echeance)} (60 jours après l'encaissement, annexe 1).`}
                        </p>
                      );
                    })()
                  : null}
                {c.statut === "a_qualifier" && c.parrainage ? (
                  <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
                    Calculée quand la commission du filleul sera qualifiée.
                  </p>
                ) : null}
              </>
            );
            if (dessin) {
              const prime_ = c.activite === "prime_challenge";
              const titre = prime_ ? c.apporteur : (c.entreprise ?? "?");
              const gestes = [...secondaires, ...autres];
              const repere = c.autofactureNumero ? c.autofactureNumero.slice(-4) : null;
              return (
                <LigneOuvrable
                  key={c.id}
                  alerte={c.litigeDepuis !== null}
                  debut={<Avatar nom={titre} {...(prime_ ? {} : { entreprise: true })} />}
                  titre={titre}
                  sous={
                    prime_
                      ? LIBELLE_ACTIVITE[c.activite]
                      : `${c.apporteur} · ${LIBELLE_ACTIVITE[c.activite] ?? c.activite} · facture ${
                          c.factureNumero ?? "?"
                        } (${euros(c.factureHtCents)} HT)`
                  }
                  pastilles={
                    <>
                      {c.litigeDepuis ? <AdminBadge tone="warning">Suspendue</AdminBadge> : null}
                      {c.parrainage ? <AdminBadge tone="neutral">Parrainage</AdminBadge> : null}
                      {c.autofactureNumero && payesViaTelegram.has(c.autofactureNumero) ? (
                        <AdminBadge tone="neutral">Payé via Telegram</AdminBadge>
                      ) : null}
                      {repere ? (
                        <span className="doux inline-flex items-center gap-1">
                          <FileText size={16} aria-hidden="true" />
                          <span className="sr-only">Autofacture </span>…{repere}
                        </span>
                      ) : null}
                    </>
                  }
                  bout={c.montantCents !== null ? euros(c.montantCents) : "—"}
                  geste={qualifiable ? (formation ? "Choisir" : "Classer") : null}
                >
                  {faits}
                  {principale}
                  {gestes.length > 0 ? (
                    <div className="flex flex-col items-start gap-[var(--space-admin-3)] border-t border-[color:var(--cd-trait)] pt-[var(--space-admin-3)] [&_summary]:flex [&_summary]:min-h-[44px] [&_summary]:items-center">
                      {gestes}
                    </div>
                  ) : null}
                </LigneOuvrable>
              );
            }
            return (
              <AdminCard key={c.id} as="article" variant="compact">
                <div className="flex h-full flex-col gap-[var(--space-admin-3)]">
                  <div className="flex flex-wrap items-start justify-between gap-[var(--space-admin-2)]">
                    <div>
                      <p className="font-semibold">
                        {c.montantCents !== null ? euros(c.montantCents) : "—"}{" "}
                        <span className="font-normal text-[color:var(--color-admin-fg-muted)]">
                          · {c.apporteur}
                        </span>
                      </p>
                      <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
                        {/* Une prime n'a ni entreprise ni facture de client. */}
                        {c.activite === "prime_challenge"
                          ? LIBELLE_ACTIVITE[c.activite]
                          : `${c.entreprise ?? "?"} · ${LIBELLE_ACTIVITE[c.activite] ?? c.activite} · facture ${
                              c.factureNumero ?? "?"
                            } (${euros(c.factureHtCents)} HT)`}
                      </p>
                    </div>
                    <div className="flex gap-[var(--space-admin-1)]">
                      {c.parrainage ? <AdminBadge tone="neutral">Parrainage</AdminBadge> : null}
                      {c.autofactureNumero ? (
                        <AdminBadge tone="outline">{c.autofactureNumero}</AdminBadge>
                      ) : null}
                      {c.autofactureNumero && payesViaTelegram.has(c.autofactureNumero) ? (
                        <AdminBadge tone="neutral">Payé via Telegram</AdminBadge>
                      ) : null}
                    </div>
                  </div>
                  {faits}
                  {principale || secondaires.length > 0 || autres.length > 0 ? (
                    <div className="mt-auto flex flex-col items-start gap-[var(--space-admin-3)] border-t border-[color:var(--color-admin-border)] pt-[var(--space-admin-3)]">
                      {principale}
                      {secondaires}
                      {autres.length > 0 ? <AutresDecisions>{autres}</AutresDecisions> : null}
                    </div>
                  ) : null}
                </div>
              </AdminCard>
            );
          })}
        </Conteneur>
      )}
      {pages > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-[var(--space-admin-3)]">
          {page > 1 ? (
            <Link
              href={`${base}?statut=${onglet}&page=${page - 1}`}
              className="admin-button-secondary"
            >
              Précédent
            </Link>
          ) : null}
          <span className="text-[color:var(--color-admin-fg-muted)]">
            Page {page} sur {pages}
          </span>
          {page < pages ? (
            <Link
              href={`${base}?statut=${onglet}&page=${page + 1}`}
              className="admin-button-secondary"
            >
              Suivant
            </Link>
          ) : null}
        </nav>
      ) : null}
      {dessin ? blocFactures : null}
      {dessin ? blocOutils : null}
    </div>
  );
}
