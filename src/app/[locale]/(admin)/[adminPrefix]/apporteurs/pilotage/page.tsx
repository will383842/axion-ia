// Pilotage du réseau par période : des NOMBRES seulement, aucun nom. C'est pourquoi le lecteur et le
// rédacteur le consultent (décision du 09/12 : « Pilotage et Challenges seulement, aucun nom »).

import { notFound } from "next/navigation";

import { AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import {
  GLOSSAIRE,
  GLOSSAIRE_VERSION,
} from "@/features/apporteurs-reseau/console/pilotage/glossaire";
import { pilotageConsoleActif } from "@/features/apporteurs-reseau/console/pilotage/interrupteur";
import { lirePilotage } from "@/features/apporteurs-reseau/console/pilotage/lecture";
import { lirePeriodePilotage } from "@/features/apporteurs-reseau/console/pilotage/periode";
import type { Mesure } from "@/features/apporteurs-reseau/console/pilotage/calculs";
import { euros } from "@/features/apporteurs-reseau/regles";
import { montantSigne } from "@/features/apporteurs-reseau/stats-espace";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

const jourEnClair = (j: string): string =>
  new Date(`${j}T12:00:00Z`)
    .toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    })
    .replace(/^1 /, "1er ");

const montant = (cents: number): string => montantSigne(cents, euros);

const TROP_PEU = "Trop peu de cas pour conclure";
const mesuree = (m: Mesure, dire: (n: number) => string): string =>
  m.valeur === null ? TROP_PEU : dire(m.valeur);

function Chiffre({ terme, valeur }: { terme: keyof typeof GLOSSAIRE; valeur: string }) {
  const { mot, definition } = GLOSSAIRE[terme];
  return (
    <AdminCard>
      <dt className="text-[length:var(--text-admin-sm)] font-semibold">{mot}</dt>
      <dd
        className={`m-0 font-semibold break-words ${valeur === TROP_PEU ? "" : "text-[length:var(--text-admin-xl)]"}`}
      >
        {valeur}
      </dd>
      <dd className="m-0 text-[length:var(--text-admin-sm)]">{definition}</dd>
    </AdminCard>
  );
}

const grille = "m-0 grid gap-[var(--space-admin-3)] sm:grid-cols-2 xl:grid-cols-4";
const champ = "min-h-[44px] rounded-md border border-current bg-transparent px-3";

export default async function PilotageApporteursPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  if (!pilotageConsoleActif()) notFound();
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;

  const maintenant = new Date();
  const periode = lirePeriodePilotage(await searchParams, maintenant);
  const vue = await lirePilotage(periode, maintenant);
  const r = vue.recrutement;
  const a = vue.activite;
  const plusHaut = Math.max(1, ...(vue.courbe ?? []).map((p) => Math.abs(p.cents ?? 0)));
  const nonMesure = (
    <p role="alert">Lecture impossible : non mesuré. Rechargez la page dans un instant.</p>
  );

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <AdminPageHeader
        title="Pilotage du réseau"
        description={`Du ${jourEnClair(periode.du)} au ${jourEnClair(periode.au)}, heure de Paris. Des nombres seulement, aucun nom. Dossiers d'essai écartés.`}
      />
      <form method="get" className="flex flex-wrap items-end gap-[var(--space-admin-3)]">
        <label className="flex flex-col gap-1">
          Période
          <select
            name="periode"
            defaultValue={periode.type === "libre" ? "mois" : periode.type}
            className={champ}
          >
            <option value="semaine">Semaine en cours</option>
            <option value="mois">Mois en cours</option>
            <option value="annee">Année en cours</option>
          </select>
        </label>
        <button type="submit" className={`${champ} font-semibold`}>
          Afficher
        </button>
      </form>
      <form method="get" className="flex flex-wrap items-end gap-[var(--space-admin-3)]">
        <input type="hidden" name="periode" value="libre" />
        <label className="flex flex-col gap-1">
          Du
          <input type="date" name="du" defaultValue={periode.du} className={champ} />
        </label>
        <label className="flex flex-col gap-1">
          Au
          <input type="date" name="au" defaultValue={periode.au} className={champ} />
        </label>
        <button type="submit" className={`${champ} font-semibold`}>
          Afficher ces dates
        </button>
      </form>
      {periode.refusee ? (
        <p role="alert">Dates illisibles ou à l&apos;envers : le mois en cours est affiché.</p>
      ) : null}

      <section aria-labelledby="pilotage-recrutement">
        <h2 id="pilotage-recrutement" className="admin-h2">
          Recrutement
        </h2>
        {r ? (
          <dl className={grille}>
            {(
              [
                "candidats",
                "visiosReservees",
                "visiosTenues",
                "visiosAnnulees",
                "visiosAbsentes",
                "contratsEnvoyes",
                "contratsSignes",
                "contratsContresignes",
              ] as const
            ).map((cle) => (
              <Chiffre key={cle} terme={cle} valeur={String(r[cle])} />
            ))}
          </dl>
        ) : (
          nonMesure
        )}
      </section>

      <section aria-labelledby="pilotage-activite">
        <h2 id="pilotage-activite" className="admin-h2">
          Ventes et versements
        </h2>
        {a ? (
          <dl className={grille}>
            <Chiffre terme="actifs" valeur={String(a.actifs)} />
            <Chiffre terme="ventes" valeur={`${montant(a.ventesHtCents)} HT`} />
            <Chiffre terme="premiersCa" valeur={String(a.premiersCa)} />
            <Chiffre terme="delai" valeur={mesuree(a.delaiJours, (n) => `${n} jours`)} />
            <Chiffre
              terme="venteMoyenne"
              valeur={mesuree(a.venteMoyenneHtCents, (n) => `${montant(n)} HT`)}
            />
            <Chiffre terme="versePeriode" valeur={`${montant(a.verseCents)} HT`} />
            <Chiffre
              terme="verseMoyen"
              valeur={mesuree(a.verseMoyenCents, (n) => `${montant(n)} HT`)}
            />
          </dl>
        ) : (
          nonMesure
        )}
      </section>

      <section aria-labelledby="pilotage-courbe">
        <h2 id="pilotage-courbe" className="admin-h2">
          Versé sur les douze derniers mois
        </h2>
        <p>{GLOSSAIRE.verseMois.definition}</p>
        {vue.courbe ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {vue.courbe.map((p) => (
              <li
                key={p.cle}
                className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-[var(--space-admin-3)]"
              >
                <span>
                  {p.libelle} {p.cle.slice(0, 4)}
                </span>
                <span aria-hidden="true" className="block h-3">
                  <span
                    className="block h-3 rounded-sm bg-[var(--color-chart-1)]"
                    style={{ width: `${(Math.max(0, p.cents ?? 0) / plusHaut) * 100}%` }}
                  />
                </span>
                <span>{montant(p.cents ?? 0)}</span>
              </li>
            ))}
          </ul>
        ) : (
          nonMesure
        )}
      </section>
      <p className="text-[length:var(--text-admin-sm)]">
        Définitions, version {GLOSSAIRE_VERSION}.
      </p>
    </div>
  );
}
