/**
 * Admin — Qualiopi · Rémunération des formateurs (pilier C).
 *
 * Lance le run mensuel et liste les relevés de la période. Server Component :
 * aucune ligne de JavaScript client — le sélecteur de période est un `<form>` en
 * GET, le run est une Server Action en POST.
 *
 * Le bouton « Simuler » est délibérément le PREMIER : un run réel écrit des
 * lignes d'honoraires, c'est-à-dire de l'argent dû. On regarde avant d'écrire.
 */

import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Calculator, Clock, Euro, FileWarning, Users } from "lucide-react";

import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatCard } from "@/components/admin/ui/AdminStatCard";
import { AdminCard } from "@/components/admin/ui/AdminCard";
import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminEmptyState } from "@/components/admin/ui/AdminEmptyState";
import { runRemunerationFormAction } from "@/server/actions/qualiopi/trainer-remuneration";
import {
  honorairesSousTraitanceAnnee,
  listAnomaliesPeriode,
  listRelevesPeriode,
} from "@/server/qualiopi/remuneration/queries";
import { listDuFormateurs } from "@/server/qualiopi/remuneration/pilotage-formateurs";
import { DELAI_PAIEMENT_HONORAIRES_JOURS } from "@/server/qualiopi/remuneration/echeance";
import { periodeDeRattachement } from "@/server/qualiopi/remuneration/run";
import {
  euros,
  libelleAnomalie,
  libellePrestation,
  LIBELLE_STATUT_RELEVE,
  MOIS_FR,
  TON_STATUT_RELEVE,
} from "./_labels";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Qualiopi — Rémunération des formateurs | Axion-IA Admin",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
  searchParams: Promise<{ year?: string; month?: string; ok?: string; erreur?: string }>;
}

export default async function QualiopiRemunerationPage({ params, searchParams }: PageProps) {
  const { locale, adminPrefix } = await params;
  const sp = await searchParams;
  const acces = await gardePage("consultation", `/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }

  // Par défaut : le mois écoulé. On calcule un mois APRÈS l'avoir vécu.
  const maintenant = periodeDeRattachement(new Date());
  const anneeDefaut = maintenant.month === 1 ? maintenant.year - 1 : maintenant.year;
  const moisDefaut = maintenant.month === 1 ? 12 : maintenant.month - 1;

  const year = Number(sp.year) || anneeDefaut;
  const month = Number(sp.month) || moisDefaut;
  const periode = { year, month };

  const base = `/${locale}/${adminPrefix}/qualiopi/remuneration`;
  const [releves, anomalies, bpf, dus] = await Promise.all([
    listRelevesPeriode(periode),
    listAnomaliesPeriode(periode),
    honorairesSousTraitanceAnnee(year),
    listDuFormateurs(),
  ]);

  const totalTtc = releves.reduce((t, r) => t + r.totalTtcCents, 0);
  const aPayer = releves.filter((r) => r.statut !== "paye" && r.statut !== "annule").length;

  /*
    🔴 CE QU'ON DOIT, TOUS STATUTS CONFONDUS (2026-09-12).

    Jusqu'ici cette section ne connaissait que les INDÉPENDANTS : eux seuls ont
    un relevé. Un salarié qui anime des formations n'apparaissait dans aucun
    suivi de paiement — ses commissions étaient calculées en coût analytique et
    s'arrêtaient là.

    ⚠️ L'harmonisation porte sur la VISIBILITÉ, pas sur la nature de la dette.
    Un salarié n'est pas payé sur facture : sa ligne annonce « à porter en
    paie », et son montant est le COMPLÉMENT dû après imputation de son fixe
    récupérable. Le confondre avec une dette fournisseur fausserait le BPF.
  */
  const totalDuTtc = dus.reduce((t, r) => t + r.montantCents, 0);
  const enRetard = dus.filter((r) => r.retardJours !== null);
  const totalEchuTtc = enRetard.reduce((t, r) => t + r.montantCents, 0);
  const aPorterEnPaie = dus.filter((r) => r.mode === "paie");

  return (
    <AdminPageShell>
      {/*
        🔴 Ce sous-titre affirmait « Un salarié produit des lignes analytiques,
        jamais de relevé » — vrai sur la MÉCANIQUE, et devenu faux sur ce que la
        page MONTRE depuis qu'elle porte « Ce qu'on doit — tous les formateurs ».
        Un en-tête qui contredit sa propre page à deux écrans d'intervalle
        apprend au lecteur à ne plus lire les en-têtes.

        ⚠️ La distinction n'est pas perdue pour autant : elle est DITE là où elle
        compte, dans la section « Ce qu'on doit », qui explique qu'un salarié
        reçoit un complément de paie et non un virement sur facture.
      */}
      <AdminPageHeader
        title="Rémunération des formateurs"
        description="Ce qu'on doit à chaque formateur, quel que soit son statut — et le calcul mensuel des honoraires des indépendants."
      />

      {sp.ok !== undefined && (
        <div className="admin-alert admin-alert-success" role="status">
          {sp.ok}
        </div>
      )}
      {sp.erreur !== undefined && (
        <div className="admin-alert admin-alert-error" role="alert">
          {sp.erreur}
        </div>
      )}

      {/* ── Période + run ─────────────────────────────────────────────────── */}
      <AdminCard>
        <h2 className="admin-h2">Période</h2>

        <form method="GET" className="flex flex-wrap items-end gap-[var(--space-admin-3)]">
          <div className="admin-field">
            <label className="admin-label" htmlFor="month">
              Mois
            </label>
            <select id="month" name="month" defaultValue={String(month)} className="admin-input">
              {MOIS_FR.map((nom, i) => (
                <option key={nom} value={i + 1}>
                  {nom}
                </option>
              ))}
            </select>
          </div>
          <div className="admin-field">
            <label className="admin-label" htmlFor="year">
              Année
            </label>
            <input
              id="year"
              type="number"
              name="year"
              defaultValue={year}
              min={2020}
              max={2100}
              className="admin-input"
            />
          </div>
          <button type="submit" className="admin-button-ghost">
            Afficher
          </button>
        </form>

        <form
          action={runRemunerationFormAction}
          className="mt-[var(--space-admin-4)] flex flex-wrap gap-[var(--space-admin-3)]"
        >
          <input type="hidden" name="year" value={year} />
          <input type="hidden" name="month" value={month} />
          <input type="hidden" name="retour" value={base} />
          {/* Simuler d'abord : un run réel écrit des honoraires dus. */}
          <button type="submit" name="dryRun" value="1" className="admin-button-ghost">
            <Calculator size={16} aria-hidden />
            Simuler le calcul
          </button>
          <button type="submit" className="admin-button">
            Lancer le calcul
          </button>
        </form>

        <p className="admin-muted mt-[var(--space-admin-2)]">
          Le calcul n&apos;écrase jamais un relevé validé, facturé ou payé : ces formateurs sont
          sautés. Relancer un mois recalculable est sans effet de bord.
        </p>
      </AdminCard>

      {/* ── Indicateurs ───────────────────────────────────────────────────── */}
      <div className="mb-[var(--space-admin-6)] grid grid-cols-1 gap-[var(--space-admin-5)] sm:grid-cols-4">
        <AdminStatCard label="Relevés" value={releves.length} icon={Users} />
        <AdminStatCard
          label="Total TTC dû"
          value={euros(totalTtc)}
          icon={Euro}
          tone={totalTtc > 0 ? "info" : "default"}
        />
        <AdminStatCard
          label="Restant à payer"
          value={aPayer}
          icon={FileWarning}
          tone={aPayer > 0 ? "warning" : "success"}
        />
        <AdminStatCard
          label="Anomalies"
          value={anomalies.length}
          icon={AlertTriangle}
          tone={anomalies.length > 0 ? "destructive" : "success"}
        />
      </div>

      {/* ── Anomalies ─────────────────────────────────────────────────────── */}
      {anomalies.length > 0 && (
        <AdminCard>
          <h2 className="admin-h2">Anomalies du mois</h2>
          <p className="admin-muted">
            Chacune signale un montant que le moteur a refusé de deviner. Une ligne à 0 € qui
            n&apos;apparaît pas ici est un 0 € voulu.
          </p>
          <ul className="mt-[var(--space-admin-3)] flex flex-col gap-[var(--space-admin-2)]">
            {anomalies.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
                <AdminBadge tone="destructive" dot>
                  {libelleAnomalie(a.motif)}
                </AdminBadge>
                <span>{a.trainerNom}</span>
                <span className="admin-muted">
                  {libellePrestation(a.prestationType)} — {euros(a.montantHtCents)} HT
                </span>
              </li>
            ))}
          </ul>
        </AdminCard>
      )}

      {/*
        ── Ce qu'on doit ────────────────────────────────────────────────────

        🔴 2026-09-09 — CET ÉCRAN NE SAVAIT REGARDER QU'UN MOIS À LA FOIS.
        Un relevé de juillet impayé disparaissait dès qu'on affichait août : il
        fallait savoir qu'il existait pour aller le chercher. « Qu'est-ce qu'on
        doit, à qui, échu ou à venir » n'avait aucune réponse — et la colonne
        `echeanceAt`, pourtant présente et indexée depuis le 2026-07-09, n'était
        écrite par personne.

        Placé AVANT le BPF et les relevés du mois : c'est la seule section de
        cette page qui porte une échéance, donc la seule qui se périme.
      */}
      <AdminCard>
        <h2 className="admin-h2">Ce qu&apos;on doit — tous les formateurs</h2>
        <p className="admin-muted">
          Indépendants, salariés et dirigeants dans une seule vue. Pour un{" "}
          <strong>indépendant</strong>, la somme est réglée par virement, sous{" "}
          {DELAI_PAIEMENT_HONORAIRES_JOURS} jours à compter de l&apos;émission de sa facture (clause
          4 du contrat) ; passé l&apos;échéance, les pénalités et l&apos;indemnité de 40 € courent
          de plein droit. Pour un <strong>salarié</strong>, c&apos;est un complément à porter sur sa
          paie, après imputation de son fixe.
        </p>

        <div className="mt-[var(--space-admin-4)] mb-[var(--space-admin-4)] grid grid-cols-1 gap-[var(--space-admin-5)] sm:grid-cols-3">
          <AdminStatCard
            label="Dû aux formateurs"
            value={euros(totalDuTtc)}
            icon={Euro}
            tone={totalDuTtc > 0 ? "info" : "default"}
          />
          <AdminStatCard
            label={enRetard.length > 0 ? `Échu — ${euros(totalEchuTtc)}` : "Aucun retard"}
            value={enRetard.length}
            icon={Clock}
            tone={enRetard.length > 0 ? "destructive" : "success"}
          />
          {/*
            La paie est une file SÉPARÉE, et la compter avec les virements
            donnerait un total qu'aucun geste unique ne solde.
          */}
          <AdminStatCard
            label="À porter en paie"
            value={aPorterEnPaie.length}
            icon={Users}
            tone={aPorterEnPaie.length > 0 ? "warning" : "default"}
          />
        </div>

        {dus.length === 0 ? (
          <AdminEmptyState
            icon={<Clock size={24} />}
            title="Rien à payer"
            description="Aucun formateur n'attend de règlement, ni par facture ni en paie."
          />
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Formateur</th>
                <th scope="col">Période</th>
                <th scope="col">Règlement</th>
                <th scope="col">Échéance</th>
                <th scope="col" className="text-right">
                  Montant dû
                </th>
                <th scope="col">
                  <span className="sr-only">Ouvrir</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {dus.map((r) => (
                <tr key={r.statementId ?? `paie-${r.trainerId}`}>
                  <td>{r.trainerNom}</td>
                  <td className="tabular-nums">
                    {MOIS_FR[r.periodeMonth - 1]} {r.periodeYear}
                  </td>
                  <td>
                    {/*
                      🔑 Le mode de règlement DIT LE GESTE À FAIRE. Un « à payer »
                      indifférencié enverrait chercher une facture pour quelqu'un
                      qui n'en émettra jamais.
                    */}
                    <AdminBadge tone={r.mode === "facture" ? "info" : "warning"} dot>
                      {r.mode === "facture" ? "Virement sur facture" : "À porter en paie"}
                    </AdminBadge>
                    {/*
                      🔴 « Facture reçue » ne distingue pas une facture que le
                      formateur a REÇUE d'une facture qu'il IGNORE. Une
                      autofacture émise et non transmise n'a ouvert aucun délai
                      de contestation : la payer à l'échéance réglerait une
                      pièce qu'il n'a jamais pu contester.
                    */}
                    {r.autofactureNonTransmise && (
                      <>
                        {" "}
                        <AdminBadge tone="destructive" dot>
                          non transmise
                        </AdminBadge>
                      </>
                    )}
                  </td>
                  <td>
                    {r.mode === "paie" ? (
                      // La paie a son propre calendrier : lui inventer une
                      // échéance ferait apparaître des « retards » qui n'existent
                      // pas. On DIT le mécanisme plutôt que de laisser un vide.
                      <span className="admin-muted">
                        calendrier de paie
                        {r.avanceResteCents > 0 && (
                          <> — avance à rattraper : {euros(r.avanceResteCents)}</>
                        )}
                      </span>
                    ) : r.echeance === null ? (
                      <span className="admin-muted">pas encore facturé</span>
                    ) : (
                      <>
                        <span className="tabular-nums">
                          {r.echeance.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}
                        </span>
                        {r.retardJours !== null && (
                          <>
                            {" "}
                            <AdminBadge tone="destructive" dot>
                              en retard de {r.retardJours} j
                            </AdminBadge>
                          </>
                        )}
                      </>
                    )}
                  </td>
                  <td className="text-right tabular-nums">{euros(r.montantCents)}</td>
                  <td>
                    {r.statementId !== null ? (
                      <Link href={`${base}/${r.statementId}`} className="admin-button-ghost">
                        Ouvrir
                      </Link>
                    ) : (
                      // Un salarié n'a pas de relevé : on renvoie vers sa fiche,
                      // le seul endroit où son fixe et ses lignes se règlent.
                      <Link
                        href={`/${locale}/${adminPrefix}/qualiopi/formateurs/${r.trainerId}`}
                        className="admin-button-ghost"
                      >
                        Sa fiche
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </AdminCard>

      {/* ── Lien BPF ──────────────────────────────────────────────────────── */}
      <AdminCard>
        <h2 className="admin-h2">Charge de sous-traitance {year} (BPF)</h2>
        <p className="tabular-nums">{euros(bpf.totalHtCents)} HT</p>
        <p className="admin-muted">
          Honoraires des formateurs indépendants sur des relevés validés, facturés ou payés. Les
          lignes analytiques (salariés) en sont exclues : leur salaire est déclaré ailleurs. Ce
          montant n&apos;est PAS reporté automatiquement au BPF — déclarer une charge est un acte
          comptable, il se saisit à la main dans l&apos;écran BPF.
        </p>
        {bpf.parFormateur.length > 0 && (
          <ul className="mt-[var(--space-admin-3)] flex flex-col gap-[var(--space-admin-1)]">
            {bpf.parFormateur.map((f) => (
              <li key={f.trainerId} className="admin-muted">
                {f.trainerNom} — <span className="tabular-nums">{euros(f.totalHtCents)}</span> HT
              </li>
            ))}
          </ul>
        )}
      </AdminCard>

      {/* ── Relevés ───────────────────────────────────────────────────────── */}
      <AdminCard>
        <h2 className="admin-h2">
          Relevés — {MOIS_FR[month - 1]} {year}
        </h2>

        {releves.length === 0 ? (
          <AdminEmptyState
            icon={<Euro size={24} />}
            title="Aucun relevé sur cette période"
            description="Lancez le calcul, ou vérifiez qu'un formateur indépendant a bien un barème et un régime de TVA renseignés."
          />
        ) : (
          <table className="admin-table mt-[var(--space-admin-3)]">
            <thead>
              <tr>
                <th scope="col">Formateur</th>
                <th scope="col">Statut</th>
                <th scope="col">Lignes</th>
                <th scope="col" className="text-right">
                  HT
                </th>
                <th scope="col" className="text-right">
                  TVA
                </th>
                <th scope="col" className="text-right">
                  TTC
                </th>
                <th scope="col">
                  <span className="sr-only">Ouvrir</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {releves.map((r) => (
                <tr key={r.id}>
                  <td>{r.trainerNom}</td>
                  <td>
                    <AdminBadge tone={TON_STATUT_RELEVE[r.statut]} dot>
                      {LIBELLE_STATUT_RELEVE[r.statut]}
                    </AdminBadge>
                  </td>
                  <td>{r.nbLignes}</td>
                  <td className="text-right tabular-nums">{euros(r.totalHtCents)}</td>
                  <td className="text-right tabular-nums">{euros(r.tvaCents)}</td>
                  <td className="text-right tabular-nums">{euros(r.totalTtcCents)}</td>
                  <td>
                    <Link href={`${base}/${r.id}`} className="admin-button-ghost">
                      Ouvrir
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </AdminCard>
    </AdminPageShell>
  );
}
