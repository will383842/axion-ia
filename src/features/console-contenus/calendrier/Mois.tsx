// Calendrier du mois (lot L3). Server Component, zéro JavaScript client : le mois se change par liens
// `?mois=AAAA-MM`. Rendu pur : les données arrivent déjà lues (voir `calendrier/page.tsx`).
//   publié          : couleur pleine de la famille + « ✓ »
//   prévu           : fond blanc, bordure en pointillés + « ◷ »
//   écrit, à relire : comme « prévu », avec la mention « à relire »
// L'état est toujours écrit dans le texte, jamais porté par la couleur seule.

import type { CSSProperties } from "react";
import { buildMonthGrid, dayKeyOfGridDate } from "@/lib/calendar-grid";
import {
  CLASSE_FAMILLE,
  LIBELLE_FAMILLE,
  lienConsole,
  lienFiche,
  type ElementCalendrier,
  type Famille,
  type JourCalendrier,
} from "../contrat";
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
  guide: "var(--cc-prune)",
  ville: "var(--cc-vert)",
  actualite: "var(--cc-ocre-f)",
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

/** Premier et dernier jour du mois (« AAAA-MM-JJ »). */
export function bornesDuMois(mois: string): { debut: string; fin: string } {
  const [a, m] = mois.split("-").map(Number) as [number, number];
  const dernier = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { debut: `${mois}-01`, fin: `${mois}-${String(dernier).padStart(2, "0")}` };
}

function libelleMois(mois: string): string {
  const [a, m] = mois.split("-").map(Number) as [number, number];
  return new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(a, m - 1, 1)));
}

function libelleJour(jour: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${jour}T00:00:00.000Z`));
}

function Element({ e, adminPrefix }: { e: ElementCalendrier; adminPrefix: string }) {
  const publie = e.etat === "publie";
  const classes = ["cc-art", CLASSE_FAMILLE[e.famille], publie ? "cc-pub" : "cc-prevu"].join(" ");
  return (
    <a href={lienFiche(adminPrefix, e.cle)} className={classes}>
      {publie ? "✓ " : "◷ "}
      {e.titre}
      {e.etat === "a_relire" ? " · à relire" : ""}
    </a>
  );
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

  return (
    <div className="cc-cal">
      <div className="cc-tete">
        <div>
          <h1>
            Calendrier <em>{libelleMois(mois)}</em>
          </h1>
        </div>
        <nav className="cc-nav" aria-label="Changer de mois">
          <a
            className="cc-btn cc-btn-n"
            href={lienConsole(adminPrefix, "calendrier", { mois: moisVoisin(mois, -1) })}
          >
            ← Mois précédent
          </a>
          {courant ? null : (
            <a className="cc-btn cc-btn-s" href={lienConsole(adminPrefix, "calendrier")}>
              Ce mois-ci
            </a>
          )}
          <a
            className="cc-btn cc-btn-n"
            href={lienConsole(adminPrefix, "calendrier", { mois: moisVoisin(mois, 1) })}
          >
            Mois suivant →
          </a>
        </nav>
      </div>

      <div className="cc-etat-leg" aria-label="Légende des états">
        <span className="cc-art cc-g cc-pub">✓ Publié</span>
        <span className="cc-art cc-g cc-prevu">◷ Prévu</span>
        <span className="cc-art cc-g cc-prevu">
          ◷ Prévu · à relire : écrit, en attente de relecture
        </span>
      </div>
      <div className="cc-legende" aria-label="Légende des familles">
        {(Object.keys(LIBELLE_FAMILLE) as Famille[]).map((f) => (
          <span key={f} style={{ "--cc-c": COULEUR_FAMILLE[f] } as CSSProperties}>
            {LIBELLE_FAMILLE[f]}
          </span>
        ))}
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
                  </b>
                  {elements.map((e) => (
                    <Element key={e.cle} e={e} adminPrefix={adminPrefix} />
                  ))}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
