// Pilotage du réseau par période : des NOMBRES pour le lecteur et le rédacteur, aucun nom (décision du 09/12 :
// « Pilotage et Challenges seulement, aucun nom »). Seuls les rôles qui ouvrent déjà les fiches voient, sous une
// incohérence, les noms et les liens. Lecture seule.

import Link from "next/link";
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
import type { PointCohorte } from "@/features/apporteurs-reseau/console/pilotage/cohortes";
import { euros } from "@/features/apporteurs-reseau/regles";
import { montantSigne } from "@/features/apporteurs-reseau/stats-espace";
import { gardePage } from "@/server/auth/garde-page";
import { peutOuvrirRubriqueApporteurs } from "@/server/auth/habilitations";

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

const moisEnClair = (m: string): string =>
  new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

/** « de janvier 2027 », « d'août 2026 ». */
const duMois = (m: string): string => {
  const clair = moisEnClair(m);
  return /^[ao]/.test(clair) ? `d'${clair}` : `de ${clair}`;
};

const direPoint = (p: PointCohorte): string =>
  p.etat === "a-venir"
    ? "à venir"
    : p.etat === "masque"
      ? "taux masqué"
      : `${p.pourCent} % actifs (${p.actifs})`;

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
  const avecNoms = peutOuvrirRubriqueApporteurs(acces.role);
  const vue = await lirePilotage(periode, maintenant, { avecNoms });
  const fiches = `/fr/${adminPrefix}/apporteurs`;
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
        description={`Du ${jourEnClair(periode.du)} au ${jourEnClair(periode.au)}, heure de Paris. ${avecNoms ? "" : "Des nombres seulement, aucun nom. "}Dossiers d'essai écartés.`}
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
      {avecNoms ? (
        <p className="m-0">
          <a
            href={`${fiches}/pilotage/export?periode=${periode.type}&du=${periode.du}&au=${periode.au}`}
            className="inline-flex min-h-[44px] items-center underline"
          >
            Exporter en CSV (des nombres, sans nom)
          </a>
        </p>
      ) : null}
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
      <section aria-labelledby="pilotage-cohortes">
        <h2 id="pilotage-cohortes" className="admin-h2">
          {GLOSSAIRE.cohorte.mot}
        </h2>
        <p>{GLOSSAIRE.cohorte.definition}</p>
        {vue.cohortes === null ? (
          nonMesure
        ) : vue.cohortes.length === 0 ? (
          <p>Aucun contrat signé par Axion-IA.com pour le moment.</p>
        ) : (
          <ul className={`${grille} list-none p-0`}>
            {vue.cohortes.map((c) => (
              <li key={c.mois}>
                <AdminCard>
                  <h3 className="m-0 text-[length:var(--text-admin-sm)] font-semibold">
                    Contrats {duMois(c.mois)} : {c.effectif}{" "}
                    {c.effectif > 1 ? "personnes" : "personne"}
                  </h3>
                  <dl className="m-0">
                    {c.points.map((p) => (
                      <div key={p.rang} className="flex flex-wrap justify-between gap-x-3">
                        <dt>{p.rang === 1 ? "1er" : `${p.rang}e`} mois suivant</dt>
                        <dd className="m-0">{direPoint(p)}</dd>
                      </div>
                    ))}
                  </dl>
                </AdminCard>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="pilotage-incoherences">
        <h2 id="pilotage-incoherences" className="admin-h2">
          {GLOSSAIRE.incoherences.mot}
        </h2>
        <p>{GLOSSAIRE.incoherences.definition}</p>
        {vue.incoherences === null ? (
          nonMesure
        ) : vue.incoherences.length === 0 ? (
          <p>Aucun écart.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-[var(--space-admin-3)] p-0">
            {vue.incoherences.map((i) => (
              <li key={i.regle}>
                <AdminCard>
                  <p className="m-0 font-semibold">
                    {i.libelle} : {i.nombre}
                  </p>
                  {i.fiches.length > 0 ? (
                    <ul className="m-0 flex list-none flex-wrap gap-x-4 p-0">
                      {i.fiches.map((f) => (
                        <li key={f.id}>
                          <Link
                            href={`${fiches}/${f.id}`}
                            className="inline-flex min-h-[44px] items-center break-all underline"
                          >
                            {f.nom}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </AdminCard>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-[length:var(--text-admin-sm)]">
        Définitions, version {GLOSSAIRE_VERSION}.
      </p>
    </div>
  );
}
