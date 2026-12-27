// « Mon activité » (E-03) du nouveau design. Composant SERVEUR, sans lecture ni écriture : les chiffres
// arrivent DÉJÀ assemblés par `lireStatsEspace` (celle de l'ancienne page), la période d'avant par un
// second appel de la même fonction. Les graphiques sont ceux de DS-9. Aucun pourcentage, aucune mise
// en regard d'autres apporteurs : la tendance est celle de la personne, en nombre.
// Mode console : lecture seule, liens sous la base de la console, aucun appel à déclarer.

import {
  detailReprises,
  montantSigne,
  type PeriodeActivite,
  type StatsEspaceVue,
} from "@/features/apporteurs-reseau/stats-espace";

import { estConsole, lienOnglet, type ContexteEspace } from "../_vues/contexte";
import { CadreV10 } from "./CadreV10";
import { Carte } from "./blocs/Carte";
import { EnTeteSection } from "./blocs/EnTeteSection";
import { EtatVide } from "./blocs/EtatVide";
import { AireMois } from "./graphiques/AireMois";
import { Anneau } from "./graphiques/Anneau";
import { BarresArrondies } from "./graphiques/BarresArrondies";
import type { PointMois } from "./graphiques/echelle";
import { Entonnoir } from "./graphiques/Entonnoir";
import { Jalons } from "./graphiques/Jalons";
import { Sparkline } from "./graphiques/Sparkline";
import { Icone, type NomIcone } from "./icones";
import { SousOngletsCommissions } from "./commissions/SousOngletsCommissions";
import { TEXTES_ACTIVITE as T } from "./textes-v10/activite";

const PARIS = "Europe/Paris";
const nombre = (n: number) => n.toLocaleString("fr-FR");
/** Un montant en euros : entier s'il est rond, sinon deux décimales. */
const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} €`;
const eurosHT = (cents: number) => montantSigne(cents, (abs) => `${euros(abs)} HT`);
const lettre = (libelle: string) => (libelle[0] ?? "").toUpperCase();

/** L'écart avec la période d'avant, en NOMBRE : « +4 », « −2 » ou une égalité en toutes lettres. */
function tendance(ecart: number, dire: (abs: number) => string, n: number): string {
  if (ecart === 0) return T.autantQue(n);
  return `${ecart > 0 ? "+" : "−"}${dire(Math.abs(ecart))} ${T.parRapport(n)}`;
}

type Chiffre = {
  cle: string;
  icone: NomIcone;
  valeur: string;
  libelle: string;
  definition: string;
  detail?: string;
  note: string;
  serie?: readonly number[];
};

export function VueActiviteV10({
  dossier,
  contexte,
  vue,
  vueAvant,
  periode,
  avant,
  arriveeLe,
  jamaisRien = false,
}: {
  dossier: { id: string; prenom: string };
  contexte: ContexteEspace;
  vue: StatsEspaceVue;
  /** La même lecture sur la période d'AVANT ; `null` pour « depuis le début » ou si elle manque. */
  vueAvant: StatsEspaceVue | null;
  periode: PeriodeActivite;
  avant: boolean;
  arriveeLe: Date | null;
  /** Vrai : aucune activité depuis l'arrivée ; l'état vide complet, quelle que soit la période. */
  jamaisRien?: boolean;
}): React.JSX.Element {
  const n = vue.periode;
  const lecture = estConsole(contexte);
  const e = vue.entonnoir;
  const moisArrivee = arriveeLe
    ? arriveeLe.toLocaleDateString("fr-FR", { month: "long", timeZone: PARIS })
    : null;
  const lien = (p: string, avec = avant) =>
    lienOnglet(contexte, `/stats?periode=${p}${avec ? "&avant=1" : ""}`);

  const note = (ecart: number | null, dire: (abs: number) => string) =>
    vueAvant && ecart !== null && periode !== "tout"
      ? tendance(ecart, dire, n)
      : periode === "tout"
        ? T.depuisArrivee(moisArrivee)
        : T.surMois(n);
  const ecartDe = (f: (v: StatsEspaceVue) => number) => (vueAvant ? f(vue) - f(vueAvant) : null);
  const chiffres: Chiffre[] = [
    {
      cle: "declarees",
      icone: "entreprises",
      valeur: nombre(e.declarees),
      libelle: T.declarees,
      definition: T.definitions.declarees,
      note: note(
        ecartDe((v) => v.entonnoir.declarees),
        nombre,
      ),
      serie: vue.mois.map((m) => m.declarees),
    },
    {
      cle: "validees",
      icone: "cadenas",
      valeur: nombre(e.validees),
      libelle: T.rendezVous,
      definition: T.definitions.rendezVous,
      note: note(
        ecartDe((v) => v.entonnoir.validees),
        nombre,
      ),
    },
    {
      cle: "ventes",
      icone: "coche",
      valeur: nombre(e.reglees),
      libelle: T.ventes,
      definition: T.definitions.ventes,
      note: note(
        ecartDe((v) => v.entonnoir.reglees),
        nombre,
      ),
    },
    {
      cle: "commissions",
      icone: "commissions",
      valeur: eurosHT(vue.verseCentsPeriode),
      libelle: T.commissions,
      definition: T.definitions.commissions,
      ...(vue.reprisesCentsPeriode > 0
        ? {
            detail: detailReprises(vue.verseBrutCentsPeriode, vue.reprisesCentsPeriode, eurosHT),
          }
        : {}),
      note: note(
        ecartDe((v) => v.verseCentsPeriode),
        euros,
      ),
      serie: vue.mois.map((m) => m.verseCents),
    },
  ];

  const moisPoints = (
    valeur: (m: StatsEspaceVue["mois"][number]) => number,
    texte: (v: number) => string,
    mouvement: (m: StatsEspaceVue["mois"][number]) => boolean = () => false,
  ) =>
    vue.mois.map((m): PointMois => ({
      cle: m.cle,
      libelle: m.libelle,
      lettre: lettre(m.libelle),
      valeur: valeur(m),
      texte: valeur(m) === 0 && !mouvement(m) ? T.aucun : texte(valeur(m)),
    }));
  const versePoints = moisPoints(
    (m) => m.verseCents / 100,
    (v) => eurosHT(Math.round(v * 100)),
    (m) => Boolean(m.reprisesCents),
  );
  const declareesPoints = moisPoints((m) => m.declarees, T.declareesTexte);
  const precedent =
    avant && vueAvant
      ? vueAvant.mois.map((m) => ({
          valeur: m.verseCents / 100,
          texte: m.verseCents === 0 && !m.reprisesCents ? T.aucun : eurosHT(m.verseCents),
        }))
      : undefined;

  const etapes = [
    { libelle: T.etapes.declarees, valeur: e.declarees, texte: nombre(e.declarees) },
    { libelle: T.etapes.validees, valeur: e.validees, texte: nombre(e.validees) },
    { libelle: T.etapes.reglees, valeur: e.reglees, texte: nombre(e.reglees) },
    { libelle: T.etapes.versees, valeur: e.versees, texte: nombre(e.versees) },
  ];

  return (
    <CadreV10
      actif="stats"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : {})}
      prenom={dossier.prenom}
      titre={T.titre}
      contexte={contexte}
      sousOngletsParLaVue
    >
      <SousOngletsCommissions contexte={contexte} actif="activite" />
      <p className="text-fg-soft mt-3 text-[18px]">{T.sousTitre}</p>

      <nav
        aria-label={T.etiquettePeriode}
        className="mt-5 grid grid-cols-2 gap-2 min-[420px]:flex min-[420px]:flex-wrap"
      >
        {(Object.keys(T.periodes) as PeriodeActivite[]).map((p) => (
          <a
            key={p}
            href={lien(p)}
            {...(p === periode ? { "aria-current": "true" as const } : {})}
            className={`focus-visible:outline-terracotta inline-flex min-h-[48px] items-center justify-center rounded-full px-5 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid ${
              p === periode ? "bg-mocha text-mocha-fg" : "bg-paper text-fg border-border border"
            }`}
          >
            {T.periodes[p]}
          </a>
        ))}
      </nav>
      {vueAvant && periode !== "tout" ? (
        <a
          href={lien(periode, !avant)}
          className="text-terracotta-deep mt-2 inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
        >
          {avant ? T.masquerAvant : T.afficherAvant}
        </a>
      ) : null}

      {vue.vide ? (
        <section className="mt-6">
          {periode === "tout" || jamaisRien ? (
            <EtatVide
              icone="activite"
              phrase={`${T.videTitre}. ${T.videPhrase}`}
              {...(lecture
                ? {}
                : { action: { href: lienOnglet(contexte, "/entreprises"), libelle: T.declarer } })}
            />
          ) : (
            <p className="text-fg text-[18px]">{T.rienSur(n)}</p>
          )}
        </section>
      ) : (
        <>
          <ul
            className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
            aria-label={T.chiffresCles}
          >
            {chiffres.map((c) => (
              <li
                key={c.cle}
                data-chiffre-cle=""
                className="bg-paper border-border flex flex-col gap-1 rounded-2xl border p-4"
              >
                <span className="bg-terracotta-soft text-terracotta-deep flex size-10 items-center justify-center rounded-full">
                  <Icone nom={c.icone} />
                </span>
                <b className="text-fg mt-1 text-[28px] leading-none font-extrabold [overflow-wrap:anywhere]">
                  {c.valeur}
                </b>
                <span className="text-fg text-[18px] font-semibold">{c.libelle}</span>
                <span className="text-fg-soft text-[18px]">{c.definition}</span>
                {c.detail ? <span className="text-fg text-[18px]">{c.detail}</span> : null}
                <span className="text-fg-soft text-[18px]">{c.note}</span>
                {c.serie ? (
                  <span data-sparkline="" className="mt-1">
                    <Sparkline id={`sp-${c.cle}`} valeurs={c.serie} />
                  </span>
                ) : null}
              </li>
            ))}
          </ul>

          <section className="mt-8" aria-labelledby="act-verse">
            <Carte>
              <h2 id="act-verse" className="text-fg text-[24px] leading-tight font-extrabold">
                {T.commissionsParMois}
              </h2>
              <AireMois
                id="act-verse-g"
                titre={T.commissionsParMois}
                mois={versePoints}
                {...(precedent ? { precedent } : {})}
                colonne={T.colonneVerse}
              />
              {/* Un mois négatif est dessiné au ras de la courbe : il s'écrit aussi en toutes lettres. */}
              {vue.mois
                .filter((m) => m.verseCents < 0)
                .map((m) => (
                  <p key={m.cle} className="text-fg mt-2 text-[18px]">
                    {`${m.libelle} : ${eurosHT(m.verseCents)}`}
                  </p>
                ))}
            </Carte>
          </section>

          <section className="mt-6" aria-labelledby="act-declarees">
            <Carte>
              <h2 id="act-declarees" className="text-fg text-[24px] leading-tight font-extrabold">
                {T.declareesParMois}
              </h2>
              <BarresArrondies
                id="act-declarees-g"
                titre={T.declareesParMois}
                mois={declareesPoints}
                colonne={T.colonneDeclarees}
              />
            </Carte>
          </section>

          <section className="mt-6" aria-labelledby="act-chemin">
            <Carte>
              <EnTeteSection
                titre={T.cheminTitre}
                phrase={T.cheminPhrase(periode === "tout" ? "tout" : String(n))}
              />
              <h2 id="act-chemin" className="sr-only">
                {T.cheminTitre}
              </h2>
              <div className="mt-4">
                <Entonnoir id="act-chemin-g" titre={T.cheminTitre} etapes={etapes} />
              </div>
            </Carte>
          </section>

          {vue.parType.length > 0 ? (
            <section className="mt-6" aria-labelledby="act-type">
              <Carte>
                <h2 id="act-type" className="text-fg text-[24px] leading-tight font-extrabold">
                  {T.parType}
                </h2>
                {vue.reprisesCentsPeriode > 0 ? (
                  <p className="text-fg-soft mt-2 text-[18px]">{T.parTypeAvantDeductions}</p>
                ) : null}
                <div className="mt-4">
                  <Anneau
                    id="act-type-g"
                    titre={T.parType}
                    segments={vue.parType.map((t, i) => ({
                      libelle: `${t.libelle} · ${T.versementsTexte(t.nombre)}`,
                      valeur: t.cents,
                      texte: eurosHT(t.cents),
                      couleur: i + 1,
                    }))}
                    centre={euros(vue.verseBrutCentsPeriode)}
                    centreLibelle={T.parTypeCentre}
                  />
                </div>
              </Carte>
            </section>
          ) : null}

          <section
            data-bloc-sombre=""
            aria-labelledby="act-construit"
            className="bg-mocha text-mocha-fg mt-6 rounded-2xl p-6"
          >
            <h2 id="act-construit" className="text-[24px] leading-tight font-extrabold">
              {T.construitTitre}
            </h2>
            <ul className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
              {chiffres.map((c) => (
                <li key={c.cle} className="flex flex-col">
                  <b className="text-[28px] leading-none font-extrabold [overflow-wrap:anywhere]">
                    {c.valeur}
                  </b>
                  <span className="text-mocha-fg-muted mt-1 text-[18px]">{c.libelle}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {arriveeLe ? (
        <section className="mt-6" aria-labelledby="act-jalons">
          <Carte>
            <h2 id="act-jalons" className="sr-only">
              {T.jalonsTitre}
            </h2>
            <EnTeteSection titre={T.jalonsTitre} phrase={T.jalonsPhrase} />
            <div className="mt-4">
              <Jalons
                titre={T.jalonsTitre}
                jalons={[
                  {
                    date: arriveeLe.toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                      timeZone: PARIS,
                    }),
                    libelle: T.jalonRejoint,
                  },
                ]}
              />
            </div>
          </Carte>
        </section>
      ) : null}

      <p className="mt-6">
        <a
          href={lienOnglet(contexte, "/mes-commissions")}
          className="text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
        >
          {T.voirCommissions}
        </a>
      </p>
      {vue.tronque ? <p className="text-fg-soft mt-3 text-[18px]">{T.tronque}</p> : null}
      <p className="text-fg-soft mt-3 text-[18px]">{T.seulementVous}</p>
    </CadreV10>
  );
}
