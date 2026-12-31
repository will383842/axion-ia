// Calendrier du mois (lot L3). Server Component, zéro JavaScript client : le mois se change par liens
// `?mois=AAAA-MM`. Rendu pur : les données arrivent déjà lues (voir `calendrier/page.tsx`).
//   publié          : couleur pleine de la famille + « ✓ »
//   prévu           : fond blanc, bordure en pointillés + « ◷ »
//   écrit, à relire : comme « prévu », avec la mention « à relire »
//   prévu, jour passé : « Pas écrit », en gris
// L'état est toujours écrit dans le texte, jamais porté par la couleur seule.

import type { CSSProperties } from "react";
import { buildMonthGrid, dayKeyOfGridDate } from "@/lib/calendar-grid";
import { LIBELLE_FAMILLE, lienConsole, type Famille, type JourCalendrier } from "../contrat";
import { Pastilles } from "../Pastilles";
import "./calendrier.css";

const JOURS_SEMAINE = [
  ["Lun.", "lundi"],
  ["Mar.", "mardi"],
  ["Mer.", "mercredi"],
  ["Jeu.", "jeudi"],
  ["Ven.", "vendredi"],
  ["Sam.", "samedi"],
  ["Dim.", "dimanche"],
] as const;

const COULEUR_FAMILLE: Readonly<Record<Famille, string>> = {
  guide: "var(--cc-prune-pale)",
  ville: "var(--cc-lime)",
  actualite: "var(--cc-mand-doux)",
};

const MOIS_VALIDE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** Le mois demandé (`?mois=`), ou le mois de `aujourdhui` (« AAAA-MM-JJ ») si le texte est absent ou invalide. */
export function moisDemande(param: string | string[] | undefined, aujourdhui: string): string {
  const brut = Array.isArray(param) ? param[0] : param;
  const m = brut === undefined ? null : MOIS_VALIDE.exec(brut);
  if (m && Number(m[1]) >= 2000 && Number(m[1]) <= 2100) return brut as string;
  return aujourdhui.slice(0, 7);
}

/** Mois voisin (`decalage` = -1 ou +1), calculé sur dates civiles : sans fuseau, donc sans effet du changement d'heure. */
export function moisVoisin(mois: string, decalage: number): string {
  const [a, m] = mois.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(a, m - 1 + decalage, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function libelleMois(mois: string): string {
  const [a, m] = mois.split("-").map(Number) as [number, number];
  return new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(a, m - 1, 1)));
}

/** Nom du mois seul, capitalisé (« Novembre ») : pour les boutons de navigation. */
function nomMois(mois: string): string {
  const [a, m] = mois.split("-").map(Number) as [number, number];
  const t = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(a, m - 1, 1)),
  );
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function libelleJour(jour: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${jour}T00:00:00.000Z`));
}

export function Mois({
  adminPrefix,
  mois,
  aujourdhui,
  jours,
}: {
  adminPrefix: string;
  /** « AAAA-MM ». */
  mois: string;
  /** Jour de Paris de la requête, « AAAA-MM-JJ ». */
  aujourdhui: string;
  jours: ReadonlyArray<JourCalendrier>;
}) {
  const parJour = new Map(jours.map((j) => [j.jour, j.elements]));
  const [a, m] = mois.split("-").map(Number) as [number, number];
  const cases = buildMonthGrid(a, m);
  const semaines: (typeof cases)[] = [];
  for (let i = 0; i < cases.length; i += 7) semaines.push(cases.slice(i, i + 7));
  const total = jours.reduce((n, j) => n + j.elements.length, 0);
  const courant = mois === aujourdhui.slice(0, 7);

  const titreMois = libelleMois(mois);
  return (
    <div className="cc-cal">
      <div className="cc-tete">
        <h1>
          Le <em>calendrier</em>
        </h1>
        <nav className="cc-nav" aria-label="Changer de mois">
          <a
            className="cc-btn cc-btn-n cc-sm"
            href={lienConsole(adminPrefix, "calendrier", { mois: moisVoisin(mois, -1) })}
          >
            ← {nomMois(moisVoisin(mois, -1))}
          </a>
          {courant ? null : (
            <a className="cc-btn cc-btn-s cc-sm" href={lienConsole(adminPrefix, "calendrier")}>
              Ce mois-ci
            </a>
          )}
          <a
            className="cc-btn cc-btn-n cc-sm"
            href={lienConsole(adminPrefix, "calendrier", { mois: moisVoisin(mois, 1) })}
          >
            {nomMois(moisVoisin(mois, 1))} →
          </a>
        </nav>
      </div>
      <p className="cc-date">
        {titreMois.charAt(0).toUpperCase() + titreMois.slice(1)} · ce qui est sorti et ce qui va
        sortir. Cliquez un article pour le déplacer ou le lire.
      </p>

      <div className="cc-etat-leg" aria-label="Légende des états">
        <span className="cc-art cc-g cc-pub">Publié : couleur pleine et coche</span>
        <span className="cc-art cc-g cc-prevu">Prévu : fond blanc et pointillés</span>
        <span className="cc-art cc-manque">Pas écrit : jour passé sans texte, en gris</span>
      </div>

      {total === 0 ? <p className="cc-date">Rien de prévu ni de publié ce mois-ci.</p> : null}

      <div className="cc-mois" role="table" aria-label={`Calendrier de ${libelleMois(mois)}`}>
        <div className="cc-rang" role="row">
          {JOURS_SEMAINE.map(([court, long]) => (
            <div key={court} className="cc-entete" role="columnheader">
              <span aria-hidden="true">{court}</span>
              <span className="cc-sr">{long}</span>
            </div>
          ))}
        </div>
        {semaines.map((semaine, i) => (
          <div key={i} className="cc-rang" role="row">
            {semaine.map((d, k) => {
              if (!d) return <div key={k} className="cc-jour cc-vide" role="cell" />;
              const jour = dayKeyOfGridDate(d);
              const classes = [
                "cc-jour",
                jour === aujourdhui ? "cc-auj" : "",
                jour < aujourdhui ? "cc-passe" : "",
              ]
                .filter(Boolean)
                .join(" ");
              const elements = parJour.get(jour) ?? [];
              return (
                <div key={k} className={classes} role="cell">
                  <b>
                    <span aria-hidden="true">{d.getUTCDate()}</span>
                    <span className="cc-sr">
                      {libelleJour(jour)}
                      {jour === aujourdhui ? ", aujourd’hui" : ""}
                    </span>
                    {jour === aujourdhui ? <span aria-hidden="true"> · aujourd’hui</span> : null}
                  </b>
                  <Pastilles
                    adminPrefix={adminPrefix}
                    elements={elements}
                    passe={jour < aujourdhui}
                  />
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="cc-legende" aria-label="Légende des familles">
        {(Object.keys(LIBELLE_FAMILLE) as Famille[]).map((f) => (
          <span key={f} style={{ "--cc-c": COULEUR_FAMILLE[f] } as CSSProperties}>
            {f === "actualite" ? "Actualités" : `${LIBELLE_FAMILLE[f]}s`}
          </span>
        ))}
      </div>
    </div>
  );
}
