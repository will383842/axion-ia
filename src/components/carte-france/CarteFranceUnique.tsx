/**
 * LA carte de France de la refonte 2027 : un seul tracé (`FOND_FRANCE_PATH`), une grande carte sombre, deux usages.
 * - `usage="regions"` : treize régions nommées et cliquables + cinq encarts d'outre-mer (hub Implantations) ;
 * - `usage="collaborateurs"` : un point par collaborateur (ou « +N » quand un lieu en réunit beaucoup), même cadre,
 *   mêmes encarts, même taille (lieux où l'équipe travaille).
 * Composant SERVEUR, aucun JavaScript client. Feuille statique `public/refonte/pages/carte-france.css`, liée par
 * `<link precedence>` seulement quand la carte est rendue : l'accueil et /equipe actuels ne l'importent pas.
 * Chaque point est un vrai lien (cible ≥ 44 px, nom accessible) : la carte a son équivalent en liens.
 */
import Link from "next/link";
import { useId } from "react";

import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { preparerCarte } from "@/components/equipe/carte-donnees";
import { FOND_FRANCE_PATH } from "@/components/equipe/fond-france";
import { TERRITOIRES_DROM } from "@/components/equipe/outre-mer-donnees";
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe";
import type { FichePublique } from "@/lib/equipe";

import { PINS_REGIONS } from "./positions-regions";

const adresse = (href: string): string => `/fr${href}`;

function Cadre({
  etiquette,
  children,
  liste,
}: {
  etiquette: string;
  children: React.ReactNode;
  liste: React.ReactNode;
}) {
  const degrade = `cu-degrade-${useId().replace(/:/g, "")}`;
  return (
    <div className="cu">
      <FeuillePage2027 cle="carte-france" />
      <div className="cu-fond">
        <div className="cu-box" role="group" aria-label={etiquette}>
          <svg
            className="cu-trace"
            viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id={degrade} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--color-bg)" />
                <stop offset="1" stopColor="var(--color-pep-peche)" />
              </linearGradient>
            </defs>
            <path d={FOND_FRANCE_PATH} fill={`url(#${degrade})`} />
          </svg>
          {children}
        </div>
        <ul className="cu-drom" aria-label="Outre-mer">
          {TERRITOIRES_DROM.map((t) => (
            <li key={t.code}>
              <Link
                href={adresse(`/implantations/${t.region}`)}
                prefetch={false}
                aria-label={t.nom}
                title={t.nom}
              >
                <svg viewBox="0 0 100 80" aria-hidden="true" focusable="false">
                  <path d={t.silhouette} />
                </svg>
                <span className="cu-drom-nom">{t.nom}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      {liste}
    </div>
  );
}

function Regions() {
  return (
    <Cadre etiquette="Carte de France : les treize régions" liste={null}>
      {PINS_REGIONS.map((p) => (
        <Link
          key={p.slug}
          href={adresse(`/implantations/${p.slug}`)}
          prefetch={false}
          className={`cu-pin cu-pin--${p.cote}`}
          style={{ left: `${p.x}%`, top: `${p.y}%` }}
          aria-label={p.nom}
        >
          <i aria-hidden="true" />
          <span aria-hidden="true">{p.nom}</span>
        </Link>
      ))}
    </Cadre>
  );
}

function Collaborateurs({
  fiches,
  hrefFiche,
  hrefListe,
}: {
  fiches: ReadonlyArray<FichePublique>;
  hrefFiche: (slug: string) => string;
  hrefListe: string;
}) {
  const donnees = preparerCarte(fiches, [], { avecDirigeant: false });
  const metropole = donnees.amas.filter((a) => a.outreMer === null);
  const pct = (x: number, y: number) => ({
    left: `${(x / LARGEUR_CARTE) * 100}%`,
    top: `${(y / HAUTEUR_CARTE) * 100}%`,
  });
  return (
    <Cadre
      etiquette="Carte de France : où travaille l’équipe"
      liste={
        <ul className="cu-sr" aria-label="Collaborateurs de la carte">
          {metropole.flatMap((a) =>
            a.personnes.map((f) => (
              <li key={f.slug}>
                <Link href={hrefFiche(f.slug)} prefetch={false}>
                  {f.nom}, {a.lieux[f.slug] ?? a.libelle}
                </Link>
              </li>
            )),
          )}
        </ul>
      }
    >
      {metropole.map((a) => {
        if (a.decalages === null) {
          const texte = `${a.personnes.length} collaborateurs à ${a.libelle} : voir la liste`;
          return (
            <Link
              key={a.ancre}
              href={hrefListe}
              prefetch={false}
              className="cu-pin cu-pin--groupe"
              style={pct(a.centre.x, a.centre.y)}
              aria-label={texte}
              title={texte}
            >
              <b aria-hidden="true">{`+${a.personnes.length}`}</b>
            </Link>
          );
        }
        return a.personnes.map((f, i) => {
          const d = a.decalages?.[i] ?? { x: 0, y: 0 };
          const nom = `${f.nom}, ${a.lieux[f.slug] ?? a.libelle}`;
          return (
            <Link
              key={f.slug}
              href={hrefFiche(f.slug)}
              prefetch={false}
              className="cu-pin"
              style={pct(a.centre.x + d.x, a.centre.y + d.y)}
              aria-label={nom}
              title={nom}
            >
              <i aria-hidden="true" />
            </Link>
          );
        });
      })}
    </Cadre>
  );
}

export type PropsCarteFranceUnique =
  | { usage: "regions" }
  | {
      usage: "collaborateurs";
      fiches: ReadonlyArray<FichePublique>;
      hrefFiche?: (slug: string) => string;
      /** Cible du point « +N » (liste complète). */
      hrefListe?: string;
    };

export function CarteFranceUnique(props: PropsCarteFranceUnique) {
  if (props.usage === "regions") return <Regions />;
  return (
    <Collaborateurs
      fiches={props.fiches}
      hrefFiche={props.hrefFiche ?? ((slug) => `/fr/equipe/${slug}`)}
      hrefListe={props.hrefListe ?? "/fr/equipe"}
    />
  );
}
