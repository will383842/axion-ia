/**
 * Nouveau dessin de la console (lot 6-H5), onglet « Activité » : le parcours, l'argent, les
 * entreprises, les commissions, puis les affectations en repli. Les données, les montants et les
 * droits sont ceux de l'onglet d'aujourd'hui : il les lit et les passe ici. Composant serveur.
 */
import Link from "next/link";

import { AdminBadge } from "@/components/admin/ui";
import { Avatar, Carte, Chemin, Repli } from "@/components/admin/ui/console";
import { douzeDerniersMois } from "@/features/apporteurs-reseau/design-v10/douze-derniers-mois";
import { MOTS_RESEAU } from "@/features/apporteurs-reseau/mots-reseau";
import { euros } from "@/features/apporteurs-reseau/regles";
import type { FicheApporteur } from "@/features/apporteurs-reseau/requetes-console";
import { DEFINITION_VERSE_CONSOLE } from "@/features/apporteurs-reseau/totaux-commissions";

import { CourbeDouzeMois } from "../CourbeDouzeMois";
import { PourquoiMontantDeLaCommission } from "../PourquoiMontantDeLaCommission";
import { etapesDuParcours } from "./parcours";

type Commission = FicheApporteur["commissions"][number];

const jourCourt = (d: Date): string =>
  d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });

/** Les libellés d'état qui ne demandent plus rien : ces lignes se rangent dans un repli. */
const REGLEES: ReadonlySet<string> = new Set(["versee"]);

export interface PropsActiviteDessin {
  fiche: FicheApporteur;
  base: string;
  libelleCommission: Readonly<Record<string, string>>;
  /** « Journée IA · facture … HT » sans la date : la même phrase que l'onglet d'aujourd'hui. */
  titreCommission: (c: Commission) => string;
  attente: (c: Commission) => string | null;
  jour: (d: Date) => string;
  /** La table des entreprises d'aujourd'hui, rendue dans le repli. */
  tableEntreprises: React.ReactNode;
  /** La liste des affectations et, si permis, son formulaire. */
  affectations: React.ReactNode;
  nombreAffectations: number;
}

/** Les mots de la table des entreprises (console V10) ; le reste est compté sous « Autres ». */
const ETAT_ENTREPRISE: ReadonlyArray<readonly [string, string, string]> = [
  ["confirmee", MOTS_RESEAU.confirmee, "var(--cd-vert)"],
  ["reservee", MOTS_RESEAU.reservee, "var(--cd-ambre)"],
  ["terminee", "Terminée", "var(--cd-controle)"],
];

export function ActiviteDessin(p: PropsActiviteDessin): React.ReactElement {
  const { fiche } = p;
  const d = fiche.dossier;
  const ouvertes = fiche.commissions.filter((c) => !REGLEES.has(c.statut));
  const versees = fiche.commissions.filter((c) => REGLEES.has(c.statut));
  const mois = douzeDerniersMois(fiche.commissions, fiche.creeAt, new Date());
  const autres = fiche.entreprises.filter(
    (e) => !ETAT_ENTREPRISE.some(([statut]) => statut === e.statut),
  ).length;
  const titreCourbe = "Commissions versées sur douze mois (HT)";

  const ligne = (c: Commission) => {
    const attente = p.attente(c);
    return (
      <li
        key={c.id}
        className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[color:var(--cd-trait)] py-3 text-[15px] first:border-0"
      >
        <span className="flex-1 basis-[240px] [overflow-wrap:anywhere]">
          <span className="block text-[16px] font-semibold">{p.titreCommission(c)}</span>
          <span className="text-[color:var(--cd-doux)]">{p.jour(c.creeAt)}</span>
        </span>
        <AdminBadge tone={c.statut === "versee" ? "success" : "warning"}>
          {p.libelleCommission[c.statut] ?? c.statut}
        </AdminBadge>
        <span className="min-w-[90px] text-right text-[17px] font-bold whitespace-nowrap">
          {c.montantCents !== null ? euros(c.montantCents) : "—"}
        </span>
        {attente ? (
          <span className="w-full font-medium text-[color:var(--cd-brique-fonce)]">{attente}</span>
        ) : null}
        <PourquoiMontantDeLaCommission commissionId={c.id} apporteurId={d.id} />
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {d.statut === "signe" ? (
        <Carte aria-label="Son parcours">
          <Chemin
            nom="Son parcours"
            etapes={etapesDuParcours(fiche).map((e) => ({
              mot: e.mot,
              etat: e.etat,
              ...(e.date ? { date: jourCourt(e.date) } : {}),
            }))}
          />
        </Carte>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        <Carte aria-label="Argent">
          <dl className="mb-4 flex flex-wrap justify-between gap-4">
            <div>
              <dt className="text-[16px] font-semibold">À verser HT (dues et suspendues)</dt>
              <dd className="grand mt-1 text-[32px] text-[color:var(--cd-brique)] sm:text-[38px]">
                {euros(fiche.commissionsDuesCents)}
              </dd>
            </div>
            <div className="sm:text-right">
              <dt className="text-[16px] font-semibold">Versé HT</dt>
              <dd className="grand mt-1 text-[32px] sm:text-[38px]">
                {euros(fiche.commissionsVerseesCents)}
              </dd>
            </div>
          </dl>
          <h2>{titreCourbe}</h2>
          <p className="doux mb-3">Par mois de versement, déductions faites.</p>
          <CourbeDouzeMois titre={titreCourbe} mois={mois} />
          <p className="doux mt-3">{DEFINITION_VERSE_CONSOLE}</p>
        </Carte>

        <Carte aria-label="Entreprises">
          <h2 className="flex items-baseline gap-3">
            <span className="grand text-[38px]">{fiche.entreprises.length}</span>
            Entreprises présentées
          </h2>
          {fiche.entreprises.length === 0 ? (
            <p className="doux mt-3">Aucune entreprise présentée pour l&apos;instant.</p>
          ) : (
            <>
              <ul className="my-4 flex flex-wrap gap-2" aria-label="Une case par entreprise">
                {fiche.entreprises.map((e) => (
                  <li key={e.id} title={e.denomination}>
                    <Avatar nom={e.denomination} entreprise />
                  </li>
                ))}
              </ul>
              <p className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[15px]">
                {ETAT_ENTREPRISE.map(([statut, mot, couleur]) => (
                  <span key={statut} className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 rounded-[3px]"
                      style={{ background: couleur }}
                    />
                    {mot} : <b>{fiche.entreprises.filter((e) => e.statut === statut).length}</b>
                  </span>
                ))}
                {autres > 0 ? (
                  <span>
                    Autres états : <b>{autres}</b>
                  </span>
                ) : null}
              </p>
              <details className="group">
                <summary className="inline-flex min-h-[44px] items-center text-[16px] font-bold text-[color:var(--cd-brique-fonce)]">
                  Voir la liste
                </summary>
                {p.tableEntreprises}
              </details>
            </>
          )}
          <Link href={`${p.base}/entreprises`} className="admin-button-secondary mt-3">
            Ajouter une entreprise présentée
          </Link>
        </Carte>
      </div>

      <div id="commissions" className="scroll-mt-[var(--space-admin-6)]">
        <Carte aria-label="Commissions">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2>Commissions</h2>
            <Link href={`${p.base}/commissions`} className="admin-button-secondary">
              Toutes les commissions
            </Link>
          </div>
          {fiche.commissions.length === 0 ? (
            <p className="doux">Aucune commission pour l&apos;instant.</p>
          ) : (
            <>
              <ul>{ouvertes.map(ligne)}</ul>
              {versees.length > 0 ? (
                <details className="border-t border-[color:var(--cd-trait)]">
                  <summary className="flex min-h-[52px] items-center text-[16px] font-semibold">
                    {versees.length} versée{versees.length > 1 ? "s" : ""} : voir le détail
                  </summary>
                  <ul>{versees.map(ligne)}</ul>
                </details>
              ) : null}
            </>
          )}
        </Carte>
      </div>

      <Repli titre={`Affectations faites par Williams (${p.nombreAffectations})`}>
        {p.affectations}
      </Repli>
    </div>
  );
}
