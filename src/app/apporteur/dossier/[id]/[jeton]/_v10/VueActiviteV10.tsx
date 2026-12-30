// « Mon activité » (E-03) du nouveau design, style B (lot 2-H4b). Composant SERVEUR, zéro JavaScript
// client : les chiffres arrivent DÉJÀ assemblés par `lireStatsEspace` (celle de l'ancienne page).
// Aucun pourcentage, aucune mise en regard d'autres apporteurs ni d'une période passée.
// Mode console : lecture seule, liens sous la base de la console, aucun appel à déclarer.

import {
  detailReprises,
  montantSigne,
  type PeriodeActivite,
  type StatsEspaceVue,
} from "@/features/apporteurs-reseau/stats-espace";

import { estConsole, lienOnglet, type ContexteEspace } from "../_vues/contexte";
import { CadreV10 } from "./CadreV10";
import { Bloc } from "./blocs/Bloc";
import { Chevron } from "./blocs/Chevron";
import { BoutonPrincipal } from "./blocs/BoutonPrincipal";
import { Montant } from "./blocs/Montant";
import { Case, Mosaique } from "./blocs/Mosaique";
import { Vitrine } from "./blocs/dessins";
import { SousOngletsCommissions } from "./commissions/SousOngletsCommissions";
import { Jalons } from "./graphiques/Jalons";
import { Icone, type NomIcone } from "./icones";
import { TEXTES_ACTIVITE as T } from "./textes-v10/activite";

const PARIS = "Europe/Paris";
const nombre = (n: number) => n.toLocaleString("fr-FR");
/** Un montant en euros : entier s'il est rond, sinon deux décimales. */
const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: cents % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 })} €`;
const eurosHT = (cents: number) => montantSigne(cents, (abs) => `${euros(abs)} HT`);
/** « 2026-11 » → « Novembre », avec l'année quand la période en couvre plusieurs. */
const nomDuMois = (cle: string, avecAnnee: boolean) => {
  const [annee = 0, mois = 1] = cle.split("-").map(Number);
  const nom = new Date(Date.UTC(annee, mois - 1, 15)).toLocaleDateString("fr-FR", {
    month: "long",
    ...(avecAnnee ? { year: "numeric" } : {}),
    timeZone: PARIS,
  });
  return nom.charAt(0).toUpperCase() + nom.slice(1);
};

const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4";
const RESUME =
  "bg-paper text-fg flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-3 text-[18px] font-extrabold shadow-[var(--sb-ombre)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-[var(--color-mocha)] [&::-webkit-details-marker]:hidden";
/** La hauteur de la plus grande barre ; une barre nulle reste un trait. */
const HAUTEUR = 112;
const hauteur = (valeur: number, max: number) =>
  valeur > 0 && max > 0 ? Math.max(36, Math.round((valeur / max) * HAUTEUR)) : 6;

/** Les cercles du grand bloc vert. Décoratif : cachés au téléphone quand un texte passerait dessus. */
function Cercles({ discret }: { discret: boolean }) {
  return (
    <svg
      viewBox="0 0 200 200"
      data-cercles={discret ? "discret" : ""}
      className={`sb-decor w-[9rem] min-[900px]:w-[13rem] ${discret ? "max-[639px]:hidden!" : ""}`}
      aria-hidden="true"
      focusable="false"
    >
      {[
        [90, "var(--color-pep-vert-light)"],
        [62, "var(--color-pep-safran)"],
        [34, "var(--color-pep-vert-light)"],
      ].map(([r, couleur]) => (
        <circle
          key={r}
          cx="140"
          cy="100"
          r={r}
          fill="none"
          stroke={String(couleur)}
          strokeWidth="16"
        />
      ))}
    </svg>
  );
}

const iconeDeType = (libelle: string): NomIcone =>
  /journée|formation/i.test(libelle) ? "journee" : /audit/i.test(libelle) ? "recherche" : "compte";

export function VueActiviteV10({
  dossier,
  contexte,
  vue,
  periode,
  arriveeLe,
  jamaisRien = false,
}: {
  dossier: { id: string; prenom: string; signeParSocieteAt?: Date | null };
  contexte: ContexteEspace;
  vue: StatsEspaceVue;
  periode: PeriodeActivite;
  arriveeLe: Date | null;
  /** Vrai : aucune activité depuis l'arrivée ; l'état vide complet, quelle que soit la période. */
  jamaisRien?: boolean;
}): React.JSX.Element {
  const n = vue.periode;
  const lecture = estConsole(contexte);
  const e = vue.entonnoir;
  const lien = (p: string) => lienOnglet(contexte, `/stats?periode=${p}`);
  const rienDuTout = vue.vide && (periode === "tout" || jamaisRien);

  const chemin: { cle: string; libelle: string; valeur: number; icone: NomIcone }[] = [
    { cle: "declarees", libelle: T.etapes.declarees, valeur: e.declarees, icone: "fiche" },
    { cle: "protegees", libelle: T.etapes.protegees, valeur: e.validees, icone: "cadenas" },
    { cle: "reglees", libelle: T.etapes.reglees, valeur: e.reglees, icone: "carte" },
    { cle: "versees", libelle: T.etapes.versees, valeur: e.versees, icone: "compte" },
  ];
  const maxChemin = Math.max(0, ...chemin.map((c) => c.valeur));

  const plusieursAnnees = vue.mois.length > 12;
  const mois = vue.mois.map((m) => ({
    cle: m.cle,
    libelle: nomDuMois(m.cle, plusieursAnnees),
    cents: m.verseCents,
    texte: m.verseCents === 0 && !m.reprisesCents ? T.aucun : eurosHT(m.verseCents),
  }));
  const maxMois = vue.maxVerseCents;
  // Au-delà de trois mois, ou dès qu'un montant est trop long pour une colonne, des barres couchées : un montant
  // ne se coupe jamais en deux à 320 px. Un mois négatif est toujours couché.
  const debout = mois.length <= 3 && mois.every((m) => m.cents >= 0 && m.texte.length <= 11);

  // Un montant et son détail se lisent toujours sur un fond uni.
  const cerclesDiscrets =
    vue.reprisesCentsPeriode > 0 || montantSigne(vue.verseCentsPeriode, euros).length > 7;

  return (
    <CadreV10
      actif="stats"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : {})}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={T.titre}
      contexte={contexte}
      titreDansLaVue={!vue.vide}
      bandeau={{}}
      sousOngletsParLaVue
    >
      {vue.vide ? null : (
        <div className="mt-4">
          <Bloc
            fond="vert"
            decor={<Cercles discret={cerclesDiscrets} />}
            className="sb-tete min-h-[9rem]"
          >
            <h1 className="sb-titre-page font-extrabold">
              {T.titre.slice(0, T.titre.lastIndexOf(" ") + 1)}
              <em data-accent="">{T.titre.slice(T.titre.lastIndexOf(" ") + 1)}</em>
            </h1>
            <p className="font-bold">{periode === "tout" ? T.dejaVerse : T.verseSur(n)}</p>
            <p data-verse="" className="[--sb-montant-couleur:var(--color-pep-safran)]">
              <Montant
                taille="geant"
                texte={montantSigne(vue.verseCentsPeriode, euros)}
                unite="HT"
              />
            </p>
            {vue.reprisesCentsPeriode > 0 ? (
              <p className="max-w-[34ch]">
                {detailReprises(vue.verseBrutCentsPeriode, vue.reprisesCentsPeriode, eurosHT)}
              </p>
            ) : null}
          </Bloc>
        </div>
      )}

      <SousOngletsCommissions contexte={contexte} actif="activite" />

      {vue.tronque ? (
        <div className="mt-3" data-tronque="">
          <Bloc fond="jaune">
            <p>
              <b className="block">{T.tronqueTitre}</b>
              {T.tronque}
            </p>
          </Bloc>
        </div>
      ) : null}

      {rienDuTout ? null : (
        <nav aria-label={T.etiquettePeriode} className="mt-4 flex flex-wrap gap-2">
          {(Object.keys(T.periodes) as PeriodeActivite[]).map((p) => (
            <a
              key={p}
              href={lien(p)}
              {...(p === periode ? { "aria-current": "true" as const } : {})}
              className={`focus-visible:outline-terracotta inline-flex min-h-[48px] items-center justify-center rounded-full px-5 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid ${
                p === periode ? "bg-mocha text-mocha-fg" : "bg-sand text-fg"
              }`}
            >
              {T.periodes[p]}
            </a>
          ))}
        </nav>
      )}

      {vue.vide ? (
        <div className="mt-4">
          <Bloc fond="peche" className="items-center text-center">
            {rienDuTout ? <Vitrine className="static! w-40" /> : null}
            <h2 className="font-extrabold">{rienDuTout ? T.videTitre : T.rienSur(n)}</h2>
            {rienDuTout ? (
              lecture ? null : (
                <BoutonPrincipal href={lienOnglet(contexte, "/entreprises")}>
                  {T.declarer}
                </BoutonPrincipal>
              )
            ) : (
              <BoutonPrincipal href={lien("tout")}>{T.toutVoir}</BoutonPrincipal>
            )}
          </Bloc>
        </div>
      ) : (
        <div className="mt-4 grid gap-3">
          <Mosaique>
            <Case largeur={7}>
              <Bloc fond="safran">
                <h2 className="font-extrabold">{T.entreprises}</h2>
                <ul className="grid grid-cols-2 items-end gap-3 min-[1100px]:grid-cols-4">
                  {chemin.map((c) => (
                    <li key={c.cle} data-etape={c.cle} className="flex flex-col gap-1 text-center">
                      <b className="text-[28px] leading-none font-extrabold [overflow-wrap:anywhere]">
                        {nombre(c.valeur)}
                      </b>
                      <span
                        aria-hidden="true"
                        className="text-mocha-fg flex items-end justify-center rounded-t-2xl rounded-b-md bg-[var(--color-pep-vert)] pb-2"
                        style={{ height: hauteur(c.valeur, maxChemin) }}
                      >
                        {c.valeur > 0 ? <Icone nom={c.icone} taille={20} /> : null}
                      </span>
                      <span className="font-bold">{c.libelle}</span>
                    </li>
                  ))}
                </ul>
              </Bloc>
            </Case>
            <Case largeur={5}>
              <Bloc fond="peche">
                <h2 className="font-extrabold">{T.parMois}</h2>
                {debout ? (
                  <ul
                    className="grid items-end gap-3"
                    style={{ gridTemplateColumns: `repeat(${mois.length}, minmax(0, 1fr))` }}
                  >
                    {mois.map((m) => (
                      <li key={m.cle} className="flex flex-col gap-1 text-center">
                        <b className="font-extrabold [overflow-wrap:anywhere]">{m.texte}</b>
                        <span
                          aria-hidden="true"
                          className="rounded-t-2xl rounded-b-md bg-[var(--color-pep-vert)]"
                          style={{ height: hauteur(m.cents, maxMois) }}
                        />
                        <span className="font-bold">{m.libelle}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className="grid gap-3">
                    {mois.map((m) => (
                      <li key={m.cle} className="grid gap-1">
                        <span className="flex flex-wrap justify-between gap-x-3">
                          <span className="font-bold">{m.libelle}</span>
                          <b className="font-extrabold">{m.texte}</b>
                        </span>
                        <span
                          aria-hidden="true"
                          {...(m.cents < 0 ? { "data-deduit": "" } : {})}
                          className={`h-3 rounded-full ${m.cents < 0 ? "bg-terracotta" : "bg-[var(--color-pep-vert)]"}`}
                          style={{
                            width:
                              m.cents !== 0 && maxMois > 0
                                ? `${Math.max(4, Math.round((Math.abs(m.cents) / maxMois) * 100))}%`
                                : "6px",
                          }}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </Bloc>
            </Case>
            {vue.parType.map((t, i) => (
              <Case key={t.libelle} largeur={6}>
                <Bloc fond={i % 2 === 0 ? "pechevif" : "jaune"}>
                  <p className="flex items-center gap-2 font-bold">
                    <Icone nom={iconeDeType(t.libelle)} taille={22} />
                    {t.libelle}
                  </p>
                  <p>
                    <Montant texte={euros(t.cents)} unite="HT" />
                  </p>
                  <p>{T.versementsTexte(t.nombre)}</p>
                </Bloc>
              </Case>
            ))}
          </Mosaique>
          {vue.parType.length > 0 && vue.reprisesCentsPeriode > 0 ? (
            <p className="text-fg-soft text-[18px]">{T.parTypeAvantDeductions}</p>
          ) : null}
          <details data-aide="" className="group">
            <summary className={RESUME}>
              {T.aide}
              <Chevron className="text-terracotta-deep" />
            </summary>
            <Bloc fond="blanc" className="mt-2">
              <dl className="grid gap-2">
                {[
                  ...(["declarees", "protegees", "reglees", "versees"] as const).map((k) => [
                    T.etapes[k],
                    T.definitions[k === "reglees" ? "ventes" : k],
                  ]),
                  [periode === "tout" ? T.dejaVerse : T.verseSur(n), T.definitions.commissions],
                ].map(([terme, sens]) => (
                  <div key={terme}>
                    <dt className="font-extrabold">{terme}</dt>
                    <dd>{sens}</dd>
                  </div>
                ))}
              </dl>
            </Bloc>
          </details>
        </div>
      )}

      {arriveeLe ? (
        <section className="mt-3" aria-labelledby="act-jalons">
          <Bloc fond="blanc">
            <h2 id="act-jalons" className="font-extrabold">
              {T.jalonsTitre}
            </h2>
            <p>{T.jalonsPhrase}</p>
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
          </Bloc>
        </section>
      ) : null}

      <p className="mt-4">
        <a href={lienOnglet(contexte, "/mes-commissions")} className={LIEN}>
          {T.voirCommissions}
        </a>
      </p>
      <p className="text-fg-soft mt-2 text-[18px]">{T.seulementVous}</p>
    </CadreV10>
  );
}
