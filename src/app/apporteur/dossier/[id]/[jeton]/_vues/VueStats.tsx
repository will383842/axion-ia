// Vue « Mes statistiques » : le CORPS de la page, partagé entre l'espace de l'apporteur et la vue
// administrateur en lecture seule (plan ACCES-ESPACE-APPORTEUR, lot 4). Composant SERVEUR, sans
// lecture : les chiffres arrivent déjà lus par `lireStatsEspace`, la même fonction que l'espace.
// Mode console : aucun jeton, les liens de navigation restent sous la route console.

import {
  detailReprises,
  montantSigne,
  type MoisStats,
  type PeriodeMois,
  type StatsEspaceVue,
} from "@/features/apporteurs-reseau/stats-espace";

import { EspaceCadre } from "../EspaceCadre";
import { lienOnglet, type ContexteEspace } from "./contexte";

const TITRE = "Mes statistiques";

const LIEN =
  "text-terracotta-deep inline-flex min-h-[44px] items-center gap-2 text-[17px] font-bold underline underline-offset-4";

const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;

/** Sans mouvement : un tiret, jamais « 0 € ». Sinon le net, « moins … » s'il est négatif. */
const montant = (cents: number, reprisesCents = 0) =>
  cents === 0 && !reprisesCents ? "—" : montantSigne(cents, euros);

const PERIODES = [
  { mois: "3", libelle: "3 mois" },
  { mois: "6", libelle: "6 mois" },
  { mois: "12", libelle: "12 mois" },
] as const;

function SelecteurPeriode({ ctx, periode }: { ctx: ContexteEspace; periode: number }) {
  return (
    <nav aria-label="Période des statistiques" className="mt-4 flex flex-wrap gap-2">
      {PERIODES.map((p) => {
        const actif = Number(p.mois) === periode;
        return (
          <a
            key={p.mois}
            href={lienOnglet(ctx, `/stats?mois=${p.mois}`)}
            {...(actif ? { "aria-current": "true" as const } : {})}
            className={`inline-flex min-h-[44px] items-center rounded-full px-4 text-[15px] font-bold ${
              actif ? "bg-mocha text-mocha-fg" : "bg-paper text-fg border-border border"
            }`}
          >
            {p.libelle}
          </a>
        );
      })}
    </nav>
  );
}

function Vignette({
  libelle,
  valeur,
  detail,
  fond,
}: {
  libelle: string;
  valeur: string;
  detail?: string;
  fond: string;
}) {
  return (
    <div className={`rounded-2xl p-4 ${fond}`}>
      <p className="text-[14px] font-semibold">{libelle}</p>
      <p className="mt-1 text-[22px] font-bold">{valeur}</p>
      {detail ? <p className="mt-1 text-[14px]">{detail}</p> : null}
    </div>
  );
}

function Graphique({
  id,
  titre,
  mois,
}: {
  id: string;
  titre: string;
  mois: ReadonlyArray<MoisStats>;
}) {
  const versements = id === "verse";
  const max = versements
    ? Math.max(0, ...mois.map((m) => Math.abs(m.verseCents)))
    : Math.max(0, ...mois.map((m) => m.declarees));
  const valeur = (m: (typeof mois)[number]) => (versements ? m.verseCents : m.declarees);
  const texte = (m: (typeof mois)[number]) =>
    versements
      ? montant(m.verseCents, m.reprisesCents)
      : `${m.declarees} déclarée${m.declarees > 1 ? "s" : ""}`;
  const couleur = versements ? "bg-terracotta" : "bg-sage";

  return (
    <section className="mt-6" aria-labelledby={`graphique-${id}`}>
      <h2 id={`graphique-${id}`} className="font-serif text-[22px] font-medium">
        {titre}
      </h2>
      <ol className="grid h-48 auto-cols-fr grid-flow-col items-end gap-2">
        {mois.map((m) => {
          const n = valeur(m);
          const hauteur = max ? Math.round((Math.abs(n) / max) * 100) : 0;
          return (
            <li
              key={m.cle}
              className="flex h-full flex-col items-center justify-end"
              title={`${m.libelle} : ${texte(m)}`}
            >
              {n === 0 ? (
                <div className="bg-border h-1 w-full rounded-t-lg" aria-hidden="true" />
              ) : (
                <div
                  className={`w-full rounded-t-lg ${n < 0 ? "border-terracotta-deep border-2 border-dashed" : couleur}`}
                  style={{ height: `${hauteur}%` }}
                  aria-hidden="true"
                />
              )}
              <span className="text-[12px]">{m.libelle}</span>
              <span className="sr-only">{`${m.libelle} : ${texte(m)}`}</span>
            </li>
          );
        })}
      </ol>
      {/* Mois négatif : écrit sous les barres, sur toute la largeur (illisible dans une colonne). */}
      {versements && mois.some((m) => m.verseCents < 0) ? (
        <ul className="mt-2 text-[14px] font-semibold" aria-hidden="true">
          {mois
            .filter((m) => m.verseCents < 0)
            .map((m) => (
              <li key={m.cle}>{`${m.libelle} : ${texte(m)}`}</li>
            ))}
        </ul>
      ) : null}
      <table className="sr-only">
        <caption>{titre}</caption>
        <thead>
          <tr>
            <th scope="col">Mois</th>
            <th scope="col">{versements ? "Montant versé" : "Entreprises déclarées"}</th>
          </tr>
        </thead>
        <tbody>
          {mois.map((m) => (
            <tr key={m.cle}>
              <th scope="row">{m.libelle}</th>
              <td>{texte(m)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function VueStats({
  dossier,
  contexte,
  vue,
  periode,
}: {
  dossier: { id: string; prenom: string; signeParSocieteAt?: Date | null };
  contexte: ContexteEspace;
  vue: StatsEspaceVue;
  periode: PeriodeMois;
}): React.JSX.Element {
  const lignesEntonnoir = [
    { libelle: "Déclarées", n: vue.entonnoir.declarees, fond: "bg-mocha text-mocha-fg" },
    {
      libelle: "Validées (rendez-vous tenu)",
      n: vue.entonnoir.validees,
      fond: "bg-terracotta text-white",
    },
    {
      libelle: "Clients ayant réglé",
      n: vue.entonnoir.reglees,
      fond: "bg-terracotta-deep text-white",
    },
    { libelle: "Commissions versées", n: vue.entonnoir.versees, fond: "bg-sage text-white" },
  ] as const;
  const maxType = Math.max(0, ...vue.parType.map((t) => t.cents));

  return (
    <EspaceCadre
      actif="stats"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : {})}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={TITRE}
      contexte={contexte}
    >
      <SelecteurPeriode ctx={contexte} periode={periode} />

      {vue.vide ? (
        <section className="mt-6">
          <p className="text-fg-soft text-[16px]">Pas encore de chiffres sur cette période.</p>
          <a href={lienOnglet(contexte, "/entreprises")} className={`${LIEN} mt-2`}>
            Voir mes entreprises →
          </a>
        </section>
      ) : (
        <>
          <section
            className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4"
            aria-label="Chiffres clés"
          >
            <Vignette
              libelle="Versé sur la période"
              valeur={montant(vue.verseCentsPeriode, vue.reprisesCentsPeriode)}
              {...(vue.reprisesCentsPeriode > 0
                ? {
                    detail: detailReprises(
                      vue.verseBrutCentsPeriode,
                      vue.reprisesCentsPeriode,
                      euros,
                    ),
                  }
                : {})}
              fond="bg-mocha text-mocha-fg"
            />
            <Vignette
              libelle="Entreprises déclarées"
              valeur={String(vue.entonnoir.declarees)}
              fond="bg-paper border-border border"
            />
            <Vignette
              libelle="Entreprises validées"
              valeur={String(vue.entonnoir.validees)}
              fond="bg-sage-soft text-fg"
            />
            <Vignette
              libelle="Clients ayant réglé"
              valeur={String(vue.entonnoir.reglees)}
              fond="bg-sand text-fg"
            />
          </section>

          <Graphique id="verse" titre="Commissions versées par mois" mois={vue.mois} />

          <Graphique id="declarees" titre="Entreprises déclarées par mois" mois={vue.mois} />

          <section className="mt-6" aria-labelledby="entonnoir">
            <h2 id="entonnoir" className="font-serif text-[22px] font-medium">
              Mon parcours
            </h2>
            <ul className="mt-3 grid gap-2">
              {lignesEntonnoir.map((l) => {
                const largeur = vue.entonnoir.declarees
                  ? Math.max(8, Math.round((l.n / vue.entonnoir.declarees) * 100))
                  : 8;
                return (
                  <li key={l.libelle}>
                    <div
                      className={`flex h-10 items-center rounded-xl px-3 text-[15px] font-bold ${l.fond}`}
                      style={{ width: `${largeur}%` }}
                    >
                      {l.n}
                    </div>
                    <p className="text-fg-soft mt-1 text-[14px]">{l.libelle}</p>
                  </li>
                );
              })}
            </ul>
          </section>

          {vue.parType.length > 0 ? (
            <section className="mt-6" aria-labelledby="par-type">
              <h2 id="par-type" className="font-serif text-[22px] font-medium">
                {vue.reprisesCentsPeriode > 0
                  ? "Répartition par type, avant déductions"
                  : "Répartition par type"}
              </h2>
              <ul className="mt-3 grid gap-3">
                {vue.parType.map((t) => (
                  <li key={t.libelle}>
                    <p className="text-[16px]">
                      {t.libelle} — {euros(t.cents)} · {t.nombre}
                    </p>
                    <div
                      className="bg-terracotta mt-1 h-2 rounded-full"
                      style={{ width: `${maxType ? Math.round((t.cents / maxType) * 100) : 0}%` }}
                      aria-hidden="true"
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}

      <p className="text-fg-muted mt-6 text-[14px]">
        Seulement vos propres chiffres. Montants hors taxes, versés sur votre compte.
      </p>
      {vue.tronque ? (
        <p className="text-fg-muted mt-1 text-[14px]">
          Seules les données les plus récentes sont affichées.
        </p>
      ) : null}
    </EspaceCadre>
  );
}
