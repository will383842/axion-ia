/**
 * Pilotage au nouveau dessin (lot 6-H2). Composant SERVEUR, zéro JavaScript. Mêmes chiffres, mêmes
 * définitions, même export et mêmes droits que l'écran actuel : seuls la place et le dessin changent.
 */
import Link from "next/link";
import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  Download,
  EyeOff,
  HandCoins,
  HelpCircle,
  PenLine,
  Send,
  ShieldCheck,
  TriangleAlert,
  Users,
  Video,
  Handshake,
  CalendarRange,
  type LucideIcon,
} from "lucide-react";

import { AdminBadge, AdminButton, AdminPageHeader } from "@/components/admin/ui";
import {
  Bandeau,
  BoutonIcone,
  Carte,
  Couples,
  Histogramme,
  Repli,
} from "@/components/admin/ui/console";
import { RANGS_COHORTE } from "@/features/apporteurs-reseau/console/pilotage/cohortes";
import type { PointCohorte } from "@/features/apporteurs-reseau/console/pilotage/cohortes";
import {
  GLOSSAIRE,
  GLOSSAIRE_VERSION,
} from "@/features/apporteurs-reseau/console/pilotage/glossaire";
import type { VuePilotage } from "@/features/apporteurs-reseau/console/pilotage/lecture";
import {
  lirePeriodePilotage,
  type Periode,
} from "@/features/apporteurs-reseau/console/pilotage/periode";

import { jourEnClair, mesuree, moisEnClair, montant } from "./mots";

const majuscule = (s: string): string => s.charAt(0).toLocaleUpperCase("fr-FR") + s.slice(1);

/** « AAAA-MM » quand la période est exactement un mois civil, sinon `null`. */
export function moisEntier(p: Pick<Periode, "du" | "au">): string | null {
  const mois = p.du.slice(0, 7);
  const [a, m] = mois.split("-").map(Number) as [number, number];
  const fin = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
  return p.du === `${mois}-01` && p.au === fin ? mois : null;
}

/** L'adresse du mois situé `pas` mois après `mois`, en dates libres. */
export function adresseDuMois(mois: string, pas: number): string {
  const [a, m] = mois.split("-").map(Number) as [number, number];
  const jour = (decalage: number, j: number) =>
    new Date(Date.UTC(a, m - 1 + decalage, j)).toISOString().slice(0, 10);
  const p = lirePeriodePilotage(
    { periode: "libre", du: jour(pas, 1), au: jour(pas + 1, 0) },
    new Date(),
  );
  return `?periode=libre&du=${p.du}&au=${p.au}`;
}

const nonMesure = (
  <p role="alert" className="m-0">
    Lecture impossible : non mesuré. Rechargez la page dans un instant.
  </p>
);

const champ = "admin-input";

function Grand({
  terme,
  valeur,
  couleur,
}: {
  terme: keyof typeof GLOSSAIRE;
  valeur: string;
  couleur?: boolean;
}) {
  return (
    <p className="m-0">
      <span className="doux block font-semibold">{GLOSSAIRE[terme].mot}</span>
      <span
        className={`grand mt-1 block text-[30px] sm:text-[40px] ${couleur ? "text-[color:var(--cd-brique)]" : ""}`}
      >
        {valeur}
      </span>
    </p>
  );
}

function Point({ p }: { p: PointCohorte | undefined }) {
  if (!p || p.etat === "a-venir") return <span aria-label="à venir">·</span>;
  if (p.etat === "masque")
    return (
      <span role="img" aria-label="taux masqué" className="flex justify-center">
        <EyeOff size={16} aria-hidden="true" />
      </span>
    );
  return (
    <span aria-label={`${p.pourCent} % actifs (${p.actifs})`}>
      {p.pourCent} % <span className="font-normal">({p.actifs})</span>
    </span>
  );
}

export function PilotageDessin({
  vue,
  periode,
  avecNoms,
  fiches,
}: {
  vue: VuePilotage;
  periode: Periode;
  avecNoms: boolean;
  /** `/fr/<adminPrefix>/apporteurs` */
  fiches: string;
}): React.ReactElement {
  const r = vue.recrutement;
  const a = vue.activite;
  const mois = moisEntier(periode);
  const titrePeriode = mois
    ? majuscule(moisEnClair(mois))
    : `Du ${jourEnClair(periode.du)} au ${jourEnClair(periode.au)}`;
  const courant = vue.courbe?.find((p) => p.cle === mois)?.libelle;
  const ecarts = vue.incoherences?.reduce((n, i) => n + i.nombre, 0);
  const marches: ReadonlyArray<readonly [string, string, number, LucideIcon]> = r
    ? [
        ["Candidats", "Candidats", r.candidats, Users],
        ["Visios tenues", "Visios", r.visiosTenues, Video],
        ["Envoyés", "Envoyés", r.contratsEnvoyes, Send],
        ["Signés", "Signés", r.contratsSignes, PenLine],
        ["Contresignés", "Contre-signés", r.contratsContresignes, Handshake],
      ]
    : [];
  const haut = Math.max(1, ...marches.map(([, , n]) => n));
  const definitions = (Object.keys(GLOSSAIRE) as (keyof typeof GLOSSAIRE)[]).map(
    (cle) => [GLOSSAIRE[cle].mot, GLOSSAIRE[cle].definition] as const,
  );

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 px-[var(--space-admin-6)]">
      <AdminPageHeader
        title="Pilotage"
        description={`Heure de Paris. ${avecNoms ? "" : "Des nombres seulement, aucun nom. "}Dossiers d'essai écartés.`}
        className="!mb-0 !border-0 !pb-0"
        titreSurPlusieursLignes
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {mois ? (
              <BoutonIcone
                icone={ChevronLeft}
                nom="Mois précédent"
                href={adresseDuMois(mois, -1)}
              />
            ) : null}
            <span className="inline-flex min-h-[44px] items-center px-1 text-[16px] font-bold">
              {titrePeriode}
            </span>
            {mois ? (
              <BoutonIcone icone={ChevronRight} nom="Mois suivant" href={adresseDuMois(mois, 1)} />
            ) : null}
            {avecNoms ? (
              <a
                href={`${fiches}/pilotage/export?periode=${periode.type}&du=${periode.du}&au=${periode.au}`}
                aria-label="Exporter en CSV (des nombres, sans nom)"
                title="Exporter en CSV (des nombres, sans nom)"
                className="ml-auto inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-admin-md)] border border-[color:var(--cd-controle)] bg-white text-[color:var(--cd-brique-fonce)] sm:ml-3"
              >
                <Download size={20} aria-hidden="true" />
              </a>
            ) : null}
          </div>
        }
      />

      {periode.refusee ? (
        <Bandeau
          ton="alerte"
          icone={TriangleAlert}
          titre="Dates illisibles ou à l'envers : le mois en cours est affiché."
          annonce="alert"
        />
      ) : null}

      <Repli icone={CalendarRange} titre="Autre période">
        <form method="get" className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
          <label className="flex flex-col gap-1 text-[16px] font-semibold">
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
          <AdminButton type="submit" variant="secondary" size="lg">
            Afficher
          </AdminButton>
        </form>
        <form method="get" className="mt-4 grid grid-cols-2 items-end gap-3">
          <input type="hidden" name="periode" value="libre" />
          <label className="flex flex-col gap-1 text-[16px] font-semibold">
            Du
            <input type="date" name="du" defaultValue={periode.du} className={champ} />
          </label>
          <label className="flex flex-col gap-1 text-[16px] font-semibold">
            Au
            <input type="date" name="au" defaultValue={periode.au} className={champ} />
          </label>
          <AdminButton type="submit" variant="secondary" size="lg" className="col-span-2">
            Afficher ces dates
          </AdminButton>
        </form>
      </Repli>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Carte aria-label="Versé, mois par mois" className="sm:p-6">
          {a ? (
            <div className="mb-5">
              <Grand terme="versePeriode" valeur={`${montant(a.verseCents)} HT`} couleur />
            </div>
          ) : (
            <div className="mb-5">{nonMesure}</div>
          )}
          <h2 className="mb-3">Versé sur les douze derniers mois</h2>
          {vue.courbe ? (
            <Histogramme
              dit={GLOSSAIRE.verseMois.definition}
              format={montant}
              points={vue.courbe.map((p) => ({ libelle: p.libelle, valeur: p.cents ?? 0 }))}
              {...(courant ? { courant } : {})}
            />
          ) : (
            nonMesure
          )}
          {vue.courbe ? (
            <details className="mt-3">
              <summary className="inline-flex min-h-[44px] items-center font-bold text-[color:var(--cd-brique-fonce)]">
                Voir les montants mois par mois
              </summary>
              <Couples
                couples={vue.courbe.map(
                  (p) => [`${p.libelle} ${p.cle.slice(0, 4)}`, montant(p.cents ?? 0)] as const,
                )}
              />
            </details>
          ) : null}
        </Carte>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <Carte aria-label={GLOSSAIRE.actifs.mot} className="flex flex-col justify-center">
            <Users
              size={26}
              aria-hidden="true"
              className="mb-3 text-[color:var(--cd-brique-fonce)]"
            />
            {a ? <Grand terme="actifs" valeur={String(a.actifs)} /> : nonMesure}
          </Carte>
          <Carte aria-label={GLOSSAIRE.ventes.mot} className="flex flex-col justify-center">
            <Banknote
              size={26}
              aria-hidden="true"
              className="mb-3 text-[color:var(--cd-brique-fonce)]"
            />
            {a ? <Grand terme="ventes" valeur={`${montant(a.ventesHtCents)} HT`} /> : nonMesure}
          </Carte>
        </div>
      </div>

      <Carte aria-label="Recrutement" className="sm:p-6">
        <h2 className="mb-4">Recrutement</h2>
        {r ? (
          <ol className="m-0 grid list-none grid-cols-[1.3fr_1fr_1.15fr_1fr_1.15fr] items-end gap-1 p-0 sm:grid-cols-5 sm:gap-3">
            {marches.map(([mot, court, n, Icone], i) => (
              <li key={mot} className="flex flex-col items-center text-center">
                <span className="grand mb-2 text-[24px] sm:text-[32px]">{n}</span>
                <span
                  aria-hidden="true"
                  className="monte flex w-full items-end justify-center rounded-[8px] pb-2 text-white"
                  style={{
                    height: 38 + (n / haut) * 96,
                    background: i === 4 ? "var(--cd-vert)" : "var(--cd-brique)",
                  }}
                >
                  <Icone size={20} />
                </span>
                <span className="mt-2 w-full text-[14px] leading-tight font-semibold [overflow-wrap:anywhere] sm:text-[15px]">
                  <span className="max-sm:hidden">{mot}</span>
                  <span className="sm:hidden">{court}</span>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          nonMesure
        )}
      </Carte>

      <div className="grid items-start gap-3 xl:grid-cols-3">
        <Repli icone={HandCoins} titre="Détail des ventes">
          {a && r ? null : <div className="mb-3">{nonMesure}</div>}
          <Couples
            couples={[
              ...(a
                ? ([
                    [GLOSSAIRE.premiersCa.mot, String(a.premiersCa)],
                    [GLOSSAIRE.delai.mot, mesuree(a.delaiJours, (n) => `${n} jours`)],
                    [
                      GLOSSAIRE.venteMoyenne.mot,
                      mesuree(a.venteMoyenneHtCents, (n) => `${montant(n)} HT`),
                    ],
                    [
                      GLOSSAIRE.verseMoyen.mot,
                      mesuree(a.verseMoyenCents, (n) => `${montant(n)} HT`),
                    ],
                  ] as const)
                : []),
              ...(r
                ? ([
                    [GLOSSAIRE.visiosReservees.mot, String(r.visiosReservees)],
                    [GLOSSAIRE.visiosAnnulees.mot, String(r.visiosAnnulees)],
                    [GLOSSAIRE.visiosAbsentes.mot, String(r.visiosAbsentes)],
                  ] as const)
                : []),
            ]}
          />
        </Repli>
        <Repli icone={Users} titre={GLOSSAIRE.cohorte.mot}>
          {vue.cohortes === null ? (
            nonMesure
          ) : vue.cohortes.length === 0 ? (
            <p>Aucun contrat signé par Axion-IA.com pour le moment.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-separate border-spacing-1 text-center text-[15px]">
                <caption className="pb-2 text-left text-[color:var(--cd-doux)]">
                  {GLOSSAIRE.cohorte.definition}
                </caption>
                <thead>
                  <tr className="text-[color:var(--cd-doux)]">
                    <th scope="col" className="text-left font-medium">
                      Contrats
                    </th>
                    {RANGS_COHORTE.map((rang) => (
                      <th key={rang} scope="col" className="font-medium">
                        {rang === 1 ? "1er" : `${rang}e`}
                        <span className="sr-only"> mois suivant</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {vue.cohortes.map((c) => (
                    <tr key={c.mois}>
                      <th scope="row" className="text-left font-semibold">
                        <span className="sr-only">Contrats </span>
                        {moisEnClair(c.mois)} ({c.effectif}
                        <span className="sr-only">
                          {" "}
                          {c.effectif > 1 ? "personnes" : "personne"}
                        </span>
                        )
                      </th>
                      {RANGS_COHORTE.map((rang) => (
                        <td
                          key={rang}
                          className="h-11 rounded-[8px] bg-[color:var(--cd-ivoire)] font-bold"
                        >
                          <Point p={c.points.find((p) => p.rang === rang)} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Repli>
        <Repli
          icone={ShieldCheck}
          titre="Contrôle"
          {...(ecarts === undefined
            ? {}
            : {
                ouvert: ecarts > 0,
                bout: (
                  <AdminBadge plein tone={ecarts ? "destructive" : "success"}>
                    {ecarts ? `${ecarts} écart${ecarts > 1 ? "s" : ""}` : "Aucun écart"}
                  </AdminBadge>
                ),
              })}
        >
          <p>{GLOSSAIRE.incoherences.definition}</p>
          {vue.incoherences === null ? (
            nonMesure
          ) : vue.incoherences.length === 0 ? (
            <p>Aucun écart.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {vue.incoherences.map((i) => (
                <li key={i.regle}>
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
                </li>
              ))}
            </ul>
          )}
        </Repli>
      </div>

      <Repli icone={HelpCircle} titre="Ce que veulent dire les chiffres">
        <dl className="m-0 text-[16px]">
          {definitions.map(([mot, definition]) => (
            <div
              key={mot}
              className="border-t border-[color:var(--cd-trait)] py-2.5 first:border-0"
            >
              <dt className="font-semibold">{mot}</dt>
              <dd className="m-0 text-[color:var(--cd-doux)]">{definition}</dd>
            </div>
          ))}
        </dl>
        <p className="doux">Définitions, version {GLOSSAIRE_VERSION}.</p>
      </Repli>
    </div>
  );
}
