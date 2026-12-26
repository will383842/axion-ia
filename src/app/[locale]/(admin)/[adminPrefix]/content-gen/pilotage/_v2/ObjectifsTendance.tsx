// Onglet « Santé » : « Objectifs et tendance » (fiche G14). Six objectifs chiffrés : valeur actuelle,
// il y a 28 et 90 jours, cible, courbe SVG rendue côté serveur (0 Ko de JavaScript client), feu et
// une phrase « ça progresse / stagne / recule ». Une donnée absente s'écrit « indisponible », jamais 0.

import Link from "next/link";
import { AdminCard } from "@/components/admin/ui";
import { AdminFeu } from "@/components/admin/ui/AdminFeu";
import { AdminCourbe } from "@/components/admin/ui/charts";
import type { LigneObjectif, VueObjectifs } from "@/server/seo-pilotage/lecture-unique/objectifs";
import { formaterValeur, MOT_FEU } from "@/server/seo-pilotage/objectifs/evaluation";

const LIEN =
  "inline-block min-h-[44px] py-2 font-semibold underline text-[color:var(--color-admin-accent-strong)]";

/** Section qui explique l'objectif (attribut `id`), présente même sans relevé. */
const ANCRES: Readonly<Record<LigneObjectif["cle"], string>> = {
  indexation: "sec-trouvees",
  clics: "sec-resultats",
  position: "sec-resultats",
  affichages: "sec-resultats",
  "resultats-enrichis": "bloc-enrichis",
  "citations-ia": "bloc-citations-ia",
  "bing-clics": "sec-bing",
  prospects: "bloc-prospects",
};

const jourCourt = (j: string): string => `${j.slice(8, 10)}/${j.slice(5, 7)}`;
const jourLong = (j: string): string => `${j.slice(8, 10)}/${j.slice(5, 7)}/${j.slice(0, 4)}`;

function valeur(v: number | null, masquee: boolean, l: LigneObjectif): string {
  if (v === null) return masquee ? "moins de 3" : "indisponible";
  return formaterValeur(l, v);
}

function Objectif({ l, base }: { readonly l: LigneObjectif; readonly base: string }) {
  const fmt = (v: number): string => formaterValeur(l, v);
  const nan = (v: number | null): number => (v === null ? Number.NaN : v);
  return (
    <AdminCard variant="compact" as="article">
      <div className="space-y-2" data-objectif={l.cle}>
        <AdminFeu etat={l.feu} libelle={MOT_FEU[l.feu]} />
        <h3 className="text-base font-semibold">{l.titre}</h3>
        <p className="admin-meta-block">{l.explication}</p>
        {l.libelleMesure ? <p className="admin-meta-block">{l.libelleMesure}</p> : null}
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
          <dt>Actuel</dt>
          <dd className="font-semibold">{valeur(l.actuelle, l.masquee, l)}</dd>
          <dt>Il y a 28 jours</dt>
          <dd>{valeur(l.il28, l.masqueIl28, l)}</dd>
          <dt>Il y a 90 jours</dt>
          <dd>{valeur(l.il90, l.masqueIl90, l)}</dd>
          <dt>Cible au {jourLong(l.echeanceLe)}</dt>
          <dd>{l.cible === null ? "indisponible" : fmt(l.cible)}</dd>
        </dl>
        <AdminCourbe
          titre={l.titre}
          series={[
            { nom: "Mesuré", valeurs: l.courbe.valeurs.map(nan) },
            { nom: "Trajectoire vers la cible", valeurs: l.courbe.trajectoire.map(nan) },
          ]}
          etiquettes={l.courbe.jours.map(jourCourt)}
          format={fmt}
          vide="Pas encore de relevé pour tracer la courbe."
        />
        <p className="text-sm">{l.phrase}</p>
        {l.cause ? (
          <p className="text-sm">
            {l.cause.texte}{" "}
            <Link
              href={`${base}?onglet=${l.cause.onglet}#${l.cause.ancre ?? ANCRES[l.cle]}`}
              className={LIEN}
            >
              Voir la cause
            </Link>
          </p>
        ) : (
          <Link href={`${base}?onglet=${l.onglet}#${ANCRES[l.cle]}`} className={LIEN}>
            Voir le détail
          </Link>
        )}
      </div>
    </AdminCard>
  );
}

export function ObjectifsTendance({
  vue,
  base,
}: {
  readonly vue: VueObjectifs | null;
  readonly base: string;
}) {
  return (
    <section aria-labelledby="sante-objectifs" className="space-y-2">
      <h2 id="sante-objectifs" className="text-base font-semibold">
        Objectifs et tendance
      </h2>
      {vue === null ? (
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          Les objectifs : <strong>indisponibles</strong> pour l&apos;instant. Ce n&apos;est pas un
          zéro : la donnée n&apos;a pas pu être lue.
        </p>
      ) : (
        <>
          <p className="admin-meta-block">
            Fenêtres de 28 jours se terminant le {jourLong(vue.finFenetre)}. Vert : sur la
            trajectoire vers la cible à la date prévue ; orange : progresse trop lentement ; rouge :
            recule.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {vue.lignes.map((l) => (
              <Objectif key={l.cle} l={l} base={base} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
