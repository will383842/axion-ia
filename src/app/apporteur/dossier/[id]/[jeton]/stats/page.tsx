// « Mes statistiques » : les chiffres de l'apporteur, en LECTURE SEULE.
//
// `/apporteur/dossier/<id>/<jeton>/stats` : même lien personnel que l'espace. La page ne calcule
// rien elle-même : `lireStatsEspace` assemble des chiffres DÉJÀ cloisonnés (aucun prix client,
// aucune donnée d'un autre apporteur). Aucune mise en regard entre apporteurs, aucun objectif.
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

import { BarresMois } from "../BarresMois";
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

export default async function StatsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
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

          <section className="mt-6" aria-labelledby="graphique-verse">
            <h2 id="graphique-verse" className="font-serif text-[22px] font-medium">
              Commissions versées par mois
            </h2>
            <BarresMois
              mois={vue.mois}
              valeur="verseCents"
              max={vue.maxVerseCents}
              couleur="bg-terracotta"
            />
          </section>

          <section className="mt-6" aria-labelledby="graphique-declarees">
            <h2 id="graphique-declarees" className="font-serif text-[22px] font-medium">
              Entreprises déclarées par mois
            </h2>
            <BarresMois
              mois={vue.mois}
              valeur="declarees"
              max={vue.maxDeclarees}
              couleur="bg-sage"
            />
          </section>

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
