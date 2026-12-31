/**
 * Hub Facturation — vue unifiée des factures CRM des 5 activités
 * (formation, 1-to-1, audit, implémentation, site web augmenté).
 *
 * Gaté par `FACTURATION_HUB_ENABLED` (raw env, cf. qualiopi/config/flag.ts) :
 * notFound() tant que Will n'active pas le flag côté Coolify — rollout sans
 * risque, l'écran est livré éteint.
 *
 * KPIs (émis / encaissé / en retard) + filtres activité & statut. Le badge
 * « Chorus Pro » signale les clients secteur public (dépôt obligatoire).
 * Les devis restent sur l'écran Devis (CRM) ; les factures booking héritées
 * gardent leurs écrans dédiés — ce Hub est la vue de PILOTAGE transverse.
 */

import { FACTURE_HORS_ESSAI } from "@/server/qualiopi/essai/perimetre";
import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { isFacturationHubEnabled } from "@/server/qualiopi/config/flag";
import { ACTIVITE_LABELS } from "@/server/qualiopi/financements/facture-libre-pur";
import {
  classifierCanalReglementaire,
  CANAL_LABELS,
} from "@/server/qualiopi/financements/e-invoicing/canal";
import { isRegimeTva, REGIME_TVA_DEFAUT } from "@/server/qualiopi/legal/tva";
import { AdminFilterTabs } from "@/components/admin/ui";
import { RelancesATraiter } from "@/components/admin/qualiopi/RelancesATraiter";
import type { RelanceItem, PointageBancaire } from "@/components/admin/qualiopi/RelancesATraiter";
import {
  getDetailsRelances,
  getFraicheurPointageBancaire,
} from "@/server/qualiopi/financements/relance-contexte";
import { DossiersFinancementPanel } from "@/components/admin/qualiopi/DossiersFinancementPanel";
import { MontantsAccordesASaisir } from "@/components/admin/qualiopi/MontantsAccordesASaisir";
import { EncaisserRapideButton } from "@/components/admin/qualiopi/EncaisserRapideButton";
import type { DossierItem } from "@/components/admin/qualiopi/DossiersFinancementPanel";
import { partDossier, SELECT_PART_DOSSIER } from "@/server/qualiopi/financements/parts-dossier";
import { STATUTS_ACCORD_ACTE } from "@/server/qualiopi/financements/dossier-financement";
import { listClients } from "@/server/qualiopi/crm/clients";
import {
  STATUTS_FACTURE_OUVERTE,
  estFactureOuverte,
} from "@/server/qualiopi/financements/statuts-facture";
import {
  factureEteinteParAvoir,
  resteReclamableCents,
  ttcCents,
} from "@/server/qualiopi/financements/facture-vivante";
import {
  factureEnRetard,
  joursDeRetard,
  retardParLaDate,
  statutAffiche,
} from "@/server/qualiopi/financements/retard-facture";
import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminPagination } from "@/components/admin/ui/AdminPagination";
import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminBlocRepliable } from "@/components/admin/ui/AdminBlocRepliable";
import { ListeFactures, TuilesFacturation } from "./FacturationVisuel";
import type { CarteFactureProps, TuileFacturation } from "./FacturationVisuel";
import type {
  ActiviteFacturation,
  FactureFormationStatut,
  Prisma,
} from "../../../../../../../prisma/generated/client";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager } from "@/server/auth/habilitations";
import { idsDevisEnDelaiClient } from "@/server/qualiopi/devis/delai-client";
import { relancesAtraiterWhere } from "@/server/qualiopi/devis/relances-a-traiter-filtre";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Facturation (Hub) | Axion-IA Admin",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 25;

const STATUT_LABELS: Record<FactureFormationStatut, string> = {
  brouillon: "Brouillon",
  emise: "Émise",
  partiellement_payee: "Partiellement payée",
  en_retard: "En retard",
  payee: "Payée",
  annulee: "Annulée",
};

const STATUTS: ReadonlyArray<FactureFormationStatut> = [
  "brouillon",
  "emise",
  "partiellement_payee",
  "en_retard",
  "payee",
  "annulee",
];

const ACTIVITES: ReadonlyArray<ActiviteFacturation> = [
  "formation",
  "un_a_un",
  "audit",
  "implementation",
  "site_web",
];

function fmtEur(cents: number): string {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);
}

function fmtDate(d: Date | null): string {
  return d ? d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }) : "—";
}

function isStatut(v: string | undefined): v is FactureFormationStatut {
  return v !== undefined && (STATUTS as readonly string[]).includes(v);
}

function isActivite(v: string | undefined): v is ActiviteFacturation {
  return v !== undefined && (ACTIVITES as readonly string[]).includes(v);
}

/** Colonnes dont dépend le reste à payer d'une facture. */
const SELECT_RESTE = {
  montantTtcCents: true,
  montantHtCents: true,
  montantTvaCents: true,
  payments: { where: { status: "succeeded" }, select: { amountCents: true } },
  avoirs: {
    where: { statut: { not: "annulee" } },
    select: { montantTtcCents: true, montantHtCents: true, montantTvaCents: true },
  },
} satisfies Prisma.FactureFormationSelect;

export default async function FacturationHubPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; adminPrefix: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!isFacturationHubEnabled()) notFound();
  const { locale, adminPrefix } = await params;
  // Lecture ouverte aussi à editor/reader (rôle « comptable » lecture seule —
  // C7 du plan). Les ACTIONS restent gardées par requireAdminWrite.
  const acces = await gardePage("consultation", `/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }
  const role = acces.role;
  // Écriture réservée admin/super_admin (les actions du Hub throw pour editor/reader).
  // Perimetre INCHANGE (admin/super_admin), mais derive du SSOT :
  // ce drapeau vaut le niveau ENGAGEANT, pas `ROLES_ECRITURE`.
  const peutEcrire = peutEngager(role, "facturer");
  const sp = await searchParams;

  const statutParam = typeof sp["statut"] === "string" ? sp["statut"] : undefined;
  const activiteParam = typeof sp["activite"] === "string" ? sp["activite"] : undefined;
  const pageParam = typeof sp["page"] === "string" ? Number.parseInt(sp["page"], 10) : 1;
  const page = Number.isFinite(pageParam) && pageParam >= 1 ? pageParam : 1;

  const where: Prisma.FactureFormationWhereInput = {
    ...(isStatut(statutParam) ? { statut: statutParam } : {}),
    ...(isActivite(activiteParam) ? { activite: activiteParam } : {}),
  };

  // Préfixe locale inclus : résolution directe des liens (detailHref, toolbar,
  // pagination) sans passer par le redirect 301 de proxy.ts.
  const base = `/${locale}/${adminPrefix}/qualiopi/facturation`;
  const hrefWith = (patch: Record<string, string | undefined>): string => {
    const params2 = new URLSearchParams();
    const merged = { statut: statutParam, activite: activiteParam, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) params2.set(k, v);
    const qs = params2.toString();
    return qs ? `${base}?${qs}` : base;
  };

  // Requêtes en parallèle : page courante + total + KPIs transverses (hors filtre).
  const now = new Date();
  // Filtre « En retard » : la même règle de date que le compteur, pas le statut stocké. Elle ne
  // s'écrit pas en filtre Prisma : on lit les factures ouvertes échues, seulement pour ce filtre.
  if (statutParam === "en_retard") {
    const candidates = await prisma.factureFormation.findMany({
      where: {
        statut: { in: [...STATUTS_FACTURE_OUVERTE] },
        avoirDeId: null,
        OR: [{ echeanceAt: { lt: now } }, { echeanceAt: null }],
      },
      select: { id: true, statut: true, avoirDeId: true, echeanceAt: true, ...SELECT_RESTE },
    });
    delete where.statut;
    where.id = { in: candidates.filter((f) => factureEnRetard(f, now)).map((f) => f.id) };
  }
  // Périmètre du CA émis, partagé par les deux agrégats de la tuile « Émis (TTC) ».
  // ⚠️ VOLONTAIREMENT différent du SSOT `STATUTS_FACTURE_OUVERTE` : ce KPI
  // est le CA ÉMIS, qui inclut `payee`. Une facture réglée reste du chiffre
  // d'affaires émis ; elle n'est simplement plus une créance. Ne pas
  // « harmoniser » ce filtre — il répond à une autre question.
  // QNC L02 — une facture d'ESSAI reste listée (son numéro `-ESSAI-` la
  // marque) mais ne compte dans aucun indicateur d'argent.
  const whereEmis: Prisma.FactureFormationWhereInput = {
    ...FACTURE_HORS_ESSAI,
    statut: { in: ["emise", "partiellement_payee", "en_retard", "payee"] },
  };
  // Délai demandé par le client : même liste que le compteur du menu (lecture en erreur = aucun délai).
  const devisEnDelai = await idsDevisEnDelaiClient(prisma, now).catch(() => [] as string[]);
  const [
    factures,
    total,
    aggEmis,
    aggEmisSansTtc,
    aggEncaisse,
    ouvertes,
    relances,
    dossiersEnCours,
    sansMontantAccorde,
    clients,
  ] = await Promise.all([
    prisma.factureFormation.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        numero: true,
        activite: true,
        statut: true,
        destinataireNom: true,
        refClient: true,
        montantHtCents: true,
        montantTtcCents: true,
        montantTvaCents: true,
        emiseAt: true,
        echeanceAt: true,
        avoirDeId: true,
        regimeTva: true,
        destinataire: true,
        client: { select: { estPublic: true, type: true, adressePaysCode: true } },
        // Action rapide « Encaisser » : le reste dû NET se calcule par ligne
        // avec la MÊME formule que la balance âgée ci-dessous (TTC, ou HT + TVA,
        // + avoirs négatifs − encaissements succeeded). Volume PAGE_SIZE=25,
        // extension a minima du select existant.
        payments: { where: { status: "succeeded" }, select: { amountCents: true } },
        avoirs: {
          where: { statut: { not: "annulee" } },
          select: { montantTtcCents: true, montantHtCents: true, montantTvaCents: true },
        },
      },
    }),
    prisma.factureFormation.count({ where }),
    prisma.factureFormation.aggregate({
      where: whereEmis,
      _sum: { montantTtcCents: true },
    }),
    // `_sum` ignore les TTC NULL : ces factures comptent HT + TVA, à part.
    prisma.factureFormation.aggregate({
      where: { ...whereEmis, montantTtcCents: null },
      _sum: { montantHtCents: true, montantTvaCents: true },
    }),
    prisma.payment.aggregate({
      where: {
        factureFormationId: { not: null },
        factureFormation: { is: FACTURE_HORS_ESSAI },
        status: "succeeded",
      },
      _sum: { amountCents: true },
    }),
    // Balance âgée + retards : factures ouvertes avec paiements et avoirs —
    // tout est compté en RESTE DÛ NET (revue M3/M4 : une créance éteinte par
    // avoir ou trop-perçu ne pèse plus rien). Volume TPE, calcul serveur.
    prisma.factureFormation.findMany({
      where: {
        ...FACTURE_HORS_ESSAI,
        statut: { in: [...STATUTS_FACTURE_OUVERTE] },
        avoirDeId: null,
      },
      select: { statut: true, echeanceAt: true, ...SELECT_RESTE },
    }),
    prisma.relanceProposee.findMany({
      // À traiter = jamais traitées + reportées dont l'échéance de report est
      // passée (revue M2 : une relance reportée doit REVENIR, jamais disparaître).
      // Une relance de DEVIS n'est gardée que si le devis attend encore une réponse
      // (filtre partagé avec la pastille du menu).
      where: relancesAtraiterWhere(now, devisEnDelai),
      orderBy: { createdAt: "asc" },
      take: 20,
      select: {
        id: true,
        type: true,
        palier: true,
        suggestion: true,
        factureFormationId: true,
        factureFormation: { select: { numero: true } },
        devisId: true,
        devis: { select: { numero: true } },
      },
    }),
    prisma.dossierFinancement.findMany({
      where: { statut: { not: "clos" } },
      orderBy: { updatedAt: "desc" },
      take: 10,
      select: {
        id: true,
        type: true,
        statut: true,
        financeurNom: true,
        numeroDossierExterne: true,
        depotFaitLe: true,
        accordEcritLe: true,
        montantDemandeCents: true,
        montantAccordeCents: true,
        subrogation: true,
        client: { select: { raisonSociale: true } },
        notes: true,
        payeurs: { select: SELECT_PART_DOSSIER, orderBy: { montantAttenduCents: "desc" } },
      },
    }),
    // Lecture à part : la liste ci-dessus s'arrête à 10 dossiers.
    prisma.dossierFinancement.findMany({
      where: { statut: { in: [...STATUTS_ACCORD_ACTE] }, montantAccordeCents: null },
      orderBy: { updatedAt: "desc" },
      take: 50,
      select: {
        id: true,
        financeurNom: true,
        montantDemandeCents: true,
        client: { select: { raisonSociale: true } },
      },
    }),
    listClients(),
  ]);

  // Buckets d'ancienneté des créances ouvertes (0-30 / 31-60 / 60+ jours),
  // en RESTE DÛ NET (TTC + avoirs négatifs − encaissements), éteintes exclues.
  const buckets = { courant: 0, b0_30: 0, b31_60: 0, b60plus: 0 };
  let retardCount = 0;
  let retardCents = 0;
  for (const f of ouvertes) {
    const montant = resteReclamableCents(f);
    if (montant <= 0) continue;
    // Le retard se lit sur le JOUR, pas sur le statut (changé au passage quotidien seulement).
    if (!retardParLaDate(f, now)) {
      buckets.courant += montant;
      continue;
    }
    retardCount++;
    retardCents += montant;
    const jours = f.echeanceAt === null ? 0 : joursDeRetard(f.echeanceAt, now);
    if (jours <= 30) buckets.b0_30 += montant;
    else if (jours <= 60) buckets.b31_60 += montant;
    else buckets.b60plus += montant;
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Tuiles : mêmes sept chiffres qu'avant, le ton dit l'état d'un coup d'œil.
  const tonAlerte = (cents: number): TuileFacturation["ton"] =>
    cents > 0 ? "destructive" : "success";
  const kpis: TuileFacturation[] = [
    {
      label: "Émis (TTC)",
      value: fmtEur(
        (aggEmis._sum.montantTtcCents ?? 0) +
          (aggEmisSansTtc._sum.montantHtCents ?? 0) +
          (aggEmisSansTtc._sum.montantTvaCents ?? 0),
      ),
      ton: "info",
    },
    { label: "Encaissé", value: fmtEur(aggEncaisse._sum.amountCents ?? 0), ton: "success" },
    {
      label: `En retard (${retardCount})`,
      value: fmtEur(retardCents),
      ton: tonAlerte(retardCents),
    },
    { label: "À échoir", value: fmtEur(buckets.courant), ton: "default" },
    {
      label: "Retard 0-30 j",
      value: fmtEur(buckets.b0_30),
      ton: buckets.b0_30 > 0 ? "warning" : "success",
    },
    {
      label: "Retard 31-60 j",
      value: fmtEur(buckets.b31_60),
      ton: buckets.b31_60 > 0 ? "warning" : "success",
    },
    { label: "Retard 60 j +", value: fmtEur(buckets.b60plus), ton: tonAlerte(buckets.b60plus) },
  ];

  const dossierItems: DossierItem[] = dossiersEnCours.map((d) => ({
    id: d.id,
    type: d.type,
    statut: d.statut,
    financeurNom: d.financeurNom,
    clientRaisonSociale: d.client?.raisonSociale ?? null,
    numeroDossierExterne: d.numeroDossierExterne,
    montantDemandeCents: d.montantDemandeCents,
    montantAccordeCents: d.montantAccordeCents,
    subrogation: d.subrogation,
    nbPayeurs: d.payeurs.length,
    notes: d.notes,
    parts: d.payeurs.map(partDossier),
    depotFaitLe: d.depotFaitLe ? d.depotFaitLe.toISOString().slice(0, 10) : null,
    accordEcritLe: d.accordEcritLe ? d.accordEcritLe.toISOString().slice(0, 10) : null,
  }));
  const clientOptions = clients.map((c) => ({
    id: c.id,
    numero: c.numero,
    raisonSociale: c.raisonSociale,
  }));

  // Contexte de DÉCISION des relances (reste dû net, échéance, palier,
  // historique) + fraîcheur du pointage bancaire. Deux lectures seulement, hors
  // du `Promise.all` ci-dessus car la première dépend des ids de relances.
  // Toutes deux stub-safe : un échec rend une Map vide / un avertissement, et
  // l'écran reste affichable.
  const [details, pointageBancaire] = await Promise.all([
    getDetailsRelances(
      relances.map((r) => r.id),
      now,
    ),
    getFraicheurPointageBancaire(now),
  ]);

  const relanceItems: RelanceItem[] = relances.map((r) => {
    const d = details.get(r.id);
    return {
      id: r.id,
      palier: r.palier,
      suggestion: r.suggestion,
      libelle: r.factureFormation?.numero ?? r.devis?.numero ?? "Document inconnu",
      envoiDirect: r.factureFormationId !== null,
      ...(r.devisId !== null
        ? { devisHref: `/${locale}/${adminPrefix}/qualiopi/devis/${r.devisId}` }
        : {}),
      // Le formatage (euros, dates) est fait ICI, côté serveur : le composant
      // client n'embarque ni `Intl.NumberFormat` ni logique de montant.
      ...(d !== undefined
        ? {
            detail: {
              factureNumero: d.factureNumero,
              clientNom: d.clientNom,
              resteDuLabel: `${fmtEur(d.resteDuCents)} TTC`,
              echeanceLabel: d.echeanceAt !== null ? fmtDate(d.echeanceAt) : null,
              joursRetard: d.joursRetard,
              palierLibelle: d.palierLibelle,
              destinataire: d.destinataire,
              // Sous-lot 8E — qui doit réellement la somme, et ce qui empêche
              // l'envoi. Transmis tels quels : le refus est rédigé côté serveur,
              // au même endroit que la règle qui le produit.
              qualiteDebiteur: d.qualiteDebiteur,
              empechement: d.empechement,
              precisionDestinataire: d.precisionDestinataire,
              penalitesActives: d.penalitesActives,
              historique: d.historique.map((h) => ({
                palierLibelle: h.palierLibelle,
                envoyeeAtIso: h.envoyeeAt !== null ? h.envoyeeAt.toISOString() : null,
              })),
            },
          }
        : {}),
    };
  });

  const pointage: PointageBancaire = {
    dernierEncaissementLabel:
      pointageBancaire.dernierEncaissementAt !== null
        ? fmtDate(pointageBancaire.dernierEncaissementAt)
        : null,
    joursDepuis: pointageBancaire.joursDepuis,
    avertissement: pointageBancaire.avertissement,
  };

  const cartes: CarteFactureProps[] = factures.map((f) => {
    // Reste dû NET de la ligne — même formule que la balance âgée plus haut.
    const encaisse = f.payments.reduce((acc, p) => acc + p.amountCents, 0);
    const avoirsTtc = f.avoirs.reduce((acc, a) => acc + ttcCents(a), 0);
    const resteDuCents = ttcCents(f) + avoirsTtc - encaisse;
    // Encaissement et avoir partiel qui se complètent : plus rien à réclamer non plus.
    const annuleeParAvoir = f.statut === "en_retard" && factureEteinteParAvoir(f);
    const statut = statutAffiche(f, now);
    const rienAReclamer =
      f.statut === "en_retard" && !annuleeParAvoir && resteReclamableCents(f) <= 0;
    // « Encaisser » : factures OUVERTES seulement (pas les brouillons ni les
    // avoirs), et uniquement si le rôle peut écrire — les actions throw sinon.
    // Comme la fiche : jamais sans reste à réclamer (nul pour une facture
    // éteinte par avoir), quel que soit le statut.
    const encaissable =
      peutEcrire &&
      f.avoirDeId === null &&
      estFactureOuverte(f.statut) &&
      resteReclamableCents(f) > 0;
    return {
      id: f.id,
      detailHref: `${base}/${f.id}`,
      numero: f.numero,
      estAvoir: f.avoirDeId !== null,
      // Le statut stocké reste « en_retard » ; l'affichage ne le réclame plus.
      // « brouillon » : la clé de ton neutre, pour ne pas passer pour « payee ».
      statut: annuleeParAvoir ? "annulee" : rienAReclamer ? "brouillon" : statut,
      statutLibelle: annuleeParAvoir
        ? "Annulée par avoir"
        : rienAReclamer
          ? "Rien à réclamer"
          : STATUT_LABELS[statut],
      activite: f.activite !== null ? ACTIVITE_LABELS[f.activite] : null,
      client: f.destinataireNom,
      chorusPro: f.client?.estPublic === true,
      refClient: f.refClient,
      montant: fmtEur(ttcCents(f)),
      // Canal réglementaire (réforme 2026/2027) : PA / Chorus / e-reporting / hors champ.
      canal:
        CANAL_LABELS[
          classifierCanalReglementaire({
            activite: f.activite,
            regimeTva: isRegimeTva(f.regimeTva) ? f.regimeTva : REGIME_TVA_DEFAUT,
            clientEstPublic: f.client?.estPublic === true,
            clientPaysCode: f.client?.adressePaysCode ?? null,
            clientEstParticulier:
              f.client?.type === "particulier" || f.destinataire === "stagiaire",
          })
        ],
      emise: fmtDate(f.emiseAt),
      echeance: fmtDate(f.echeanceAt),
      ...(encaissable
        ? {
            action: (
              <EncaisserRapideButton key="encaisser" factureId={f.id} resteDuCents={resteDuCents} />
            ),
          }
        : {}),
    };
  });

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Facturation (Hub)"
        description={`${total} ${total > 1 ? "factures" : "facture"} · page ${page} / ${totalPages}`}
        meta={
          retardCount > 0 ? (
            <AdminBadge tone="destructive">{retardCount} en retard</AdminBadge>
          ) : (
            <AdminBadge tone="success">Aucun retard</AdminBadge>
          )
        }
      />
      <div className="space-y-[var(--space-admin-6)]">
        <TuilesFacturation tuiles={kpis} />
        <div className="flex flex-wrap items-center gap-[var(--space-admin-4)]">
          {peutEcrire && (
            <>
              <Link href={`/${locale}/${adminPrefix}/qualiopi/devis/new`} className="admin-button">
                + Nouveau devis
              </Link>
              <Link href={`${base}/new`} className="admin-button-secondary">
                + Facture directe
              </Link>
            </>
          )}
          {/* 🔴 2026-09-23 — « Plans récurrents » RETIRÉ d'ici : navigation
              déguisée en action, la porte canonique est l'entrée du menu
              Finances (`src/lib/admin-nav.ts`). « FEC / Import » n'a PAS
              d'entrée de menu : ce bouton reste sa SEULE porte. Le devis ouvre
              le cycle de facturation, il reste seul en primaire. */}
          <Link href={`${base}/comptabilite`} className="admin-button-secondary">
            FEC / Import
          </Link>
        </div>
        {/* 2026-09-15 — dire la vérité sur l'origine des factures de
            formation : une partie naît désormais sans clic. Cf.
            `financements/facture-auto-regles.ts` pour le périmètre exact. */}
        <AdminBlocRepliable titre="Comment naissent les factures de formation">
          <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
            Facture de formation : générée automatiquement le lendemain de la fin de la session une
            fois celle-ci clôturée (financement direct, fiche client complète) ; l&apos;e-mail
            attend votre validation dans « E-mails à valider ». Un financement non renseigné est
            traité comme un financement direct (facture à l&apos;entreprise, montant HT complet).
            Les autres cas (OPCO, CPF, France Travail, inter-entreprises, fiche incomplète, facture
            libre déjà émise pour ce client) sont signalés dans les alertes et se facturent depuis
            la fiche de session.
          </p>
        </AdminBlocRepliable>
        <div className="space-y-[var(--space-admin-4)]">
          <AdminFilterTabs
            label="Activité"
            current={isActivite(activiteParam) ? activiteParam : ""}
            options={[
              { value: "", label: "Toutes", href: hrefWith({ activite: undefined }) },
              ...ACTIVITES.map((a) => ({
                value: a,
                label: ACTIVITE_LABELS[a],
                href: hrefWith({ activite: a }),
              })),
            ]}
          />
          <AdminFilterTabs
            label="Statut"
            current={isStatut(statutParam) ? statutParam : ""}
            options={[
              { value: "", label: "Tous", href: hrefWith({ statut: undefined }) },
              ...STATUTS.map((s) => ({
                value: s,
                label: STATUT_LABELS[s],
                href: hrefWith({ statut: s }),
              })),
            ]}
          />
          <RelancesATraiter
            relances={relanceItems}
            canWrite={peutEcrire}
            pointage={pointage}
            baseHref={base}
          />
          <MontantsAccordesASaisir
            dossiers={sansMontantAccorde.map((d) => ({
              id: d.id,
              client: d.client?.raisonSociale ?? null,
              financeur: d.financeurNom,
              montantDemandeCents: d.montantDemandeCents,
            }))}
            canWrite={peutEcrire}
          />
          <DossiersFinancementPanel
            dossiers={dossierItems}
            clients={clientOptions}
            canWrite={peutEcrire}
          />
          <ListeFactures
            cartes={cartes}
            titreVide="Aucune facture"
            descriptionVide="Créer un devis puis le facturer, ou émettre une facture libre."
          />
        </div>
      </div>
      <AdminPagination
        page={page}
        totalPages={totalPages}
        baseHref={base}
        preservedParams={{ statut: statutParam, activite: activiteParam }}
      />
    </AdminPageShell>
  );
}
