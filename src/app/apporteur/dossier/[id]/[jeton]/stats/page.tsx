// « Mes statistiques » : les chiffres de l'apporteur, en LECTURE SEULE.
//
// `/apporteur/dossier/<id>/<jeton>/stats` : même lien personnel que l'espace. La page ne calcule
// rien elle-même : `lireStatsEspace` assemble des chiffres DÉJÀ cloisonnés (aucun prix client,
// aucune donnée d'un autre apporteur). Aucune mise en regard entre apporteurs, aucune cible chiffrée.
// Composant SERVEUR (aucun JavaScript envoyé au navigateur).
//
//   · interrupteur éteint, lien faux ou révoqué, dossier non signé, mode restreint → 404 neutre ;
//   · le lien d'EXEMPLE de l'aperçu de la console → l'écran d'exemple, jamais un 404 ;
//   · base en panne → `error.tsx` de l'espace, jamais « 0 € » par défaut.

import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { mesCommissionsActive } from "@/features/apporteurs-reseau/interrupteur-mes-commissions";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { lireStatsEspace } from "@/features/apporteurs-reseau/stats-espace-lecture";
import { periodeDepuis } from "@/features/apporteurs-reseau/stats-espace";

import { Coquille, EcranEtat } from "../Coquille";
import { EspaceCadre } from "../EspaceCadre";
import { TEXTES } from "../textes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes statistiques — Axion-IA",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

const TITRE = "Mes statistiques";

const LIEN =
  "text-terracotta-deep inline-flex min-h-[44px] items-center gap-2 text-[17px] font-bold underline underline-offset-4";

const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;

/** Jamais « 0 € » : un montant nul se dit avec un tiret. */
const montant = (cents: number) => (cents > 0 ? euros(cents) : "—");

const PERIODES = [
  { mois: "3", libelle: "3 mois" },
  { mois: "6", libelle: "6 mois" },
  { mois: "12", libelle: "12 mois" },
] as const;

function SelecteurPeriode({ base, periode }: { base: string; periode: number }) {
  return (
    <nav aria-label="Période des statistiques" className="mt-4 flex flex-wrap gap-2">
      {PERIODES.map((p) => {
        const actif = Number(p.mois) === periode;
        return (
          <a
            key={p.mois}
            href={`${base}/stats?mois=${p.mois}`}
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

function Vignette({ libelle, valeur, fond }: { libelle: string; valeur: string; fond: string }) {
  return (
    <div className={`rounded-2xl p-4 ${fond}`}>
      <p className="text-[14px] font-semibold">{libelle}</p>
      <p className="mt-1 text-[22px] font-bold">{valeur}</p>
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
  mois: ReadonlyArray<{ cle: string; libelle: string; verseCents: number; declarees: number }>;
}) {
  const versements = id === "verse";
  const max = versements
    ? Math.max(0, ...mois.map((m) => m.verseCents))
    : Math.max(0, ...mois.map((m) => m.declarees));
  const valeur = (m: (typeof mois)[number]) => (versements ? m.verseCents : m.declarees);
  const texte = (m: (typeof mois)[number]) =>
    versements ? montant(m.verseCents) : `${m.declarees} déclarée${m.declarees > 1 ? "s" : ""}`;
  const couleur = versements ? "bg-terracotta" : "bg-sage";

  return (
    <section className="mt-6" aria-labelledby={`graphique-${id}`}>
      <h2 id={`graphique-${id}`} className="font-serif text-[22px] font-medium">
        {titre}
      </h2>
      <ol className="grid h-48 auto-cols-fr grid-flow-col items-end gap-2">
        {mois.map((m) => {
          const n = valeur(m);
          const hauteur = max ? Math.round((n / max) * 100) : 0;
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
                  className={`w-full rounded-t-lg ${couleur}`}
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

export default async function StatsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams: Promise<{ [cle: string]: string | string[] | undefined }>;
}) {
  const { id, jeton } = await params;
  if (!mesCommissionsActive()) notFound();
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) {
    return (
      <Coquille>
        <EcranEtat
          pastilleTexte={TEXTES.exemplePastille}
          titre={TEXTES.exempleTitre}
          ligne={TEXTES.exempleLigne}
        />
      </Coquille>
    );
  }
  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();

  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  const periode = periodeDepuis((await searchParams).mois);
  const vue = await lireStatsEspace(dossier.id, new Date(), periode);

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
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      titre={TITRE}
    >
      <SelecteurPeriode base={base} periode={periode} />

      {vue.vide ? (
        <section className="mt-6">
          <p className="text-fg-soft text-[16px]">Pas encore de chiffres sur cette période.</p>
          <a href={`${base}/entreprises`} className={`${LIEN} mt-2`}>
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
              valeur={montant(vue.verseCentsPeriode)}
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
                Répartition par type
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
