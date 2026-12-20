import { CATEGORIES, HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe";
import type { FichePublique } from "@/lib/equipe";
import type { VilleConnue } from "@/lib/equipe";
import { ENCART, ENCART_HAUT, preparerCarte, type Amas } from "./carte-donnees";
import { jetonsDe, varCss } from "./couleurs-categorie";
import { CONTOUR_FRANCE_PATH } from "@/lib/carte-france/trace-contour";
import { FormeCategorie } from "./FormeCategorie";
import { MENTION_NOUVEL_ARRIVANT } from "@/lib/equipe/nouvel-arrivant";
import { libelleRole } from "./libelle-role";
import { PastilleCategorie } from "./PastilleCategorie";
import { CSS_MINI_FICHE } from "./carte-mini-fiche-css";
import { DISTANCE_FUSION_ACCUEIL, PointsAccueil } from "./PointsAccueil";

const TAILLE_FORME = 16;
const RAYON_CIBLE = 12;
const IVOIRE = "var(--color-bg)";
const MOCHA = "var(--color-mocha)";

const LIEN_LISTE = "text-fg underline underline-offset-2";
const LIEN_LISTE_ACCUEIL = "text-fg underline underline-offset-2 inline-block py-3";

const hrefParDefaut = (slug: string) => `/fr/equipe/${slug}`;

const classePoint =
  "group [transform-box:fill-box] origin-center cursor-pointer transition-transform duration-150 hover:scale-125 focus-visible:scale-125 motion-reduce:transition-none focus:outline-none";

function Anneau() {
  // Anneau de focus (l'outline natif d'un lien SVG n'est pas fiable partout) : mocha, 2,5 unités.
  return (
    <circle
      r={RAYON_CIBLE + 2}
      fill="none"
      stroke={MOCHA}
      strokeWidth="2.5"
      className="opacity-0 group-focus-visible:opacity-100"
    />
  );
}

function intitule(f: FichePublique, amas: Amas): string {
  // Un collaborateur : « Paul, Collaborateur Axion-IA.com à Nice » (le lieu est déjà dans le libellé).
  const suite = f.nouvelArrivant ? `. ${MENTION_NOUVEL_ARRIVANT}` : "";
  if (f.categorie === "apporteur") return `${f.nom}, ${libelleRole(f)}${suite}`;
  const lieu = amas.lieux[f.slug] ?? amas.libelle;
  return `${f.nom}, ${libelleRole(f)}, ${lieu}${suite}`;
}

/** Point framboise à anneau (jamais la couleur seule), posé en haut à droite d'une cible de 44 px. */
function MarqueNouvelArrivant() {
  return (
    <span
      aria-hidden="true"
      data-nouvel-arrivant="true"
      className="absolute top-1 right-1 size-3 rounded-full bg-[var(--color-pep-framboise)] shadow-[0_0_0_2px_var(--color-bg),0_0_0_4px_var(--color-pep-framboise)]"
    />
  );
}

function PointsDeAmas({
  amas,
  href,
  miniFiches = false,
}: {
  amas: Amas;
  href: (slug: string) => string;
  /** Allumée : les points individuels sont rendus par le calque HTML (`MiniFichesDeAmas`), pas ici. */
  miniFiches?: boolean;
}) {
  const { centre, decalages, personnes } = amas;
  if (decalages !== null && miniFiches) return null;
  if (decalages === null) {
    const texte = `${personnes.length} collaborateurs à ${amas.libelle} : voir la liste`;
    return (
      <a href={`#${amas.ancre}`} aria-label={texte} className={classePoint}>
        <title>{texte}</title>
        <g transform={`translate(${centre.x} ${centre.y})`}>
          <circle r={RAYON_CIBLE} fill="transparent" />
          <circle r="10" fill={IVOIRE} stroke={MOCHA} strokeWidth="2" />
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontSize="9.5"
            fontWeight="700"
            fill={MOCHA}
            aria-hidden="true"
          >
            {`+${personnes.length}`}
          </text>
          <Anneau />
        </g>
      </a>
    );
  }
  return (
    <>
      {personnes.map((f, i) => {
        const d = decalages[i] ?? { x: 0, y: 0 };
        const j = jetonsDe(f.categorie);
        const nom = intitule(f, amas);
        return (
          <a key={f.slug} href={href(f.slug)} aria-label={nom} className={classePoint}>
            <title>{nom}</title>
            <g transform={`translate(${centre.x + d.x} ${centre.y + d.y})`}>
              <circle r={RAYON_CIBLE} fill="transparent" />
              <g transform={`translate(${-TAILLE_FORME / 2} ${-TAILLE_FORME / 2})`}>
                <FormeCategorie
                  forme={CATEGORIES[f.categorie].forme}
                  couleur={varCss(j.forme)}
                  taille={TAILLE_FORME}
                  contour={IVOIRE}
                />
              </g>
              <Anneau />
            </g>
          </a>
        );
      })}
    </>
  );
}

/** Rôle de la petite fiche : un collaborateur du réseau est « Collaboratrice / Collaborateur Axion-IA.com » + lieu. */
function roleMiniFiche(f: FichePublique): { role: string; lieu: string | null } {
  return { role: libelleRole(f), lieu: null };
}

/**
 * Petites fiches (zéro JavaScript) : un bloc HTML par point, positionné en pourcentage par-dessus le SVG.
 * Souris et clavier : le lien (`:hover`, `:focus-within`) ; tactile : bouton radio caché + `label`, le premier appui
 * ouvre la fiche et le lien « Voir la page » mène à la page. Le contenu est rendu une seule fois (`role="tooltip"`).
 */
function MiniFichesDeAmas({ amas, href }: { amas: Amas; href: (slug: string) => string }) {
  const { centre, decalages, personnes } = amas;
  if (decalages === null) return null;
  return (
    <>
      {personnes.map((f, i) => {
        const d = decalages[i] ?? { x: 0, y: 0 };
        const x = centre.x + d.x;
        const y = centre.y + d.y;
        const j = jetonsDe(f.categorie);
        const nom = intitule(f, amas);
        const { role, lieu } = roleMiniFiche(f);
        const lieuAmas = amas.lieux[f.slug] ?? amas.libelle;
        const photo = f.photo?.variantes?.carre256 ?? null;
        const forme = (
          <svg
            width={TAILLE_FORME}
            height={TAILLE_FORME}
            viewBox={`0 0 ${TAILLE_FORME} ${TAILLE_FORME}`}
            aria-hidden="true"
          >
            <FormeCategorie
              forme={CATEGORIES[f.categorie].forme}
              couleur={varCss(j.forme)}
              taille={TAILLE_FORME}
              contour={IVOIRE}
            />
          </svg>
        );
        return (
          <div
            key={f.slug}
            className={[
              "carte-mini-fiche",
              "carte-mini-fiche__point",
              x > LARGEUR_CARTE / 2 ? "carte-mini-fiche__vers-gauche" : "",
              y > HAUTEUR_CARTE / 2 ? "carte-mini-fiche__vers-haut" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            style={{ left: `${(x / LARGEUR_CARTE) * 100}%`, top: `${(y / HAUTEUR_CARTE) * 100}%` }}
          >
            <input
              type="radio"
              name="carte-mini-fiche"
              id={`mf-r-${f.slug}`}
              className={"carte-mini-fiche__radio"}
              aria-describedby={`mf-${f.slug}`}
            />
            <label
              htmlFor={`mf-r-${f.slug}`}
              className={`carte-mini-fiche__cible carte-mini-fiche__tactile rounded-full`}
            >
              <span className="sr-only">{nom}</span>
              {forme}
              {f.nouvelArrivant ? <MarqueNouvelArrivant /> : null}
            </label>
            <a
              href={href(f.slug)}
              aria-label={nom}
              aria-describedby={`mf-${f.slug}`}
              className={`carte-mini-fiche__cible carte-mini-fiche__souris rounded-full`}
            >
              {forme}
              {f.nouvelArrivant ? <MarqueNouvelArrivant /> : null}
            </a>
            <div role="tooltip" id={`mf-${f.slug}`} className={"carte-mini-fiche__bulle"}>
              <span className={"carte-mini-fiche__entete"}>
                {photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- adresse lisible déjà optimisée (carré 256)
                  <img
                    src={photo}
                    alt=""
                    width={64}
                    height={64}
                    loading="lazy"
                    decoding="async"
                    className={`carte-mini-fiche__photo rounded-full`}
                  />
                ) : null}
                <span>
                  <span className={"carte-mini-fiche__prenom"}>{f.nom}</span>
                  <span className={"carte-mini-fiche__role"}>{role}</span>
                  <span className={"carte-mini-fiche__role"}>
                    {lieu ?? (f.categorie === "apporteur" ? "" : lieuAmas)}
                  </span>
                </span>
              </span>
              {f.nouvelArrivant ? (
                <span className={"carte-mini-fiche__role"} data-nouvel-arrivant="true">
                  {MENTION_NOUVEL_ARRIVANT}
                </span>
              ) : null}
              {f.ligneCarte ? (
                <span className={"carte-mini-fiche__ligne"}>{f.ligneCarte}</span>
              ) : null}
              <a href={href(f.slug)} className={"carte-mini-fiche__voir"}>
                Voir la page
              </a>
            </div>
          </div>
        );
      })}
    </>
  );
}

/**
 * Carte de France des collaborateurs : SVG inline, zéro JavaScript, aucune bibliothèque.
 * Reçoit des fiches DÉJÀ filtrées (publiées ET `afficherSurCarte`) ; le dirigeant principal
 * n'a jamais de point, même passé en entrée. Le titre H2 est rendu par la page : `idTitre`
 * en est l'identifiant. La liste groupée par région puis ville est l'équivalent texte.
 */
export function CarteFrance({
  fiches,
  idTitre = "equipe-carte-titre",
  villes = [],
  hrefFiche = hrefParDefaut,
  avecDirigeant = false,
  miniFiches = false,
  pointsEnLiens = false,
}: {
  /**
   * Variante de l'accueil : chaque point est un vrai lien HTML (zone de 44 px, rond bien visible, prénom à côté
   * sous `SEUIL_ETIQUETTES` personnes), posé par-dessus un fond plus contrasté. Zéro JavaScript.
   */
  pointsEnLiens?: boolean;
  /** Interrupteur `equipe.mini_fiche_carte` (lu par la page) : petite fiche au survol, au clavier et au premier appui. */
  miniFiches?: boolean;
  /** Vrai seulement si la ligne facultative du dirigeant porte un lieu (le dirigeant n'a sinon jamais de point). */
  avecDirigeant?: boolean;
  fiches: ReadonlyArray<FichePublique>;
  idTitre?: string;
  villes?: ReadonlyArray<VilleConnue>;
  hrefFiche?: (slug: string) => string;
}) {
  const d = preparerCarte(fiches, villes, {
    avecDirigeant,
    ...(pointsEnLiens ? { distanceFusion: DISTANCE_FUSION_ACCUEIL } : {}),
  });
  if (d.total === 0) return null;
  const metropole = d.amas.filter((a) => a.outreMer === null);
  const outreMer = d.amas.filter((a) => a.outreMer !== null);
  const nbFentes = outreMer.length;
  const nbNouveaux = d.amas.flatMap((a) => a.personnes).filter((f) => f.nouvelArrivant).length;

  const cadre = (
    <div
      className="border-border bg-paper mx-auto w-full max-w-4xl overflow-hidden rounded-3xl border-2 shadow-sm"
      style={{ aspectRatio: `${LARGEUR_CARTE} / ${HAUTEUR_CARTE}` }}
    >
      <svg
        viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}
        width="100%"
        height="100%"
        role="group"
        aria-labelledby={idTitre}
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d={CONTOUR_FRANCE_PATH}
          fill={pointsEnLiens ? "var(--color-terracotta-soft)" : "var(--color-pep-creme-abricot)"}
          stroke={pointsEnLiens ? "var(--color-fg-soft)" : "var(--color-border)"}
          strokeWidth="1.5"
          aria-hidden="true"
        />
        {nbFentes > 0 ? (
          <g>
            <rect
              x={ENCART.x - 6}
              y={ENCART_HAUT}
              width={ENCART.largeurFente * nbFentes + 12}
              height={ENCART.hauteur}
              rx="8"
              fill="var(--color-paper)"
              stroke="var(--color-border)"
              aria-hidden="true"
            />
            {outreMer.map((a) => (
              <text
                key={a.ancre}
                x={a.centre.x}
                y={ENCART_HAUT + ENCART.hauteur - 10}
                textAnchor="middle"
                fontSize="11"
                fill="var(--color-fg-soft)"
                aria-hidden="true"
              >
                {a.libelle}
              </text>
            ))}
          </g>
        ) : null}
        {pointsEnLiens
          ? null
          : [...metropole, ...outreMer].map((a) => (
              <PointsDeAmas
                key={a.ancre + (a.outreMer ?? "")}
                amas={a}
                href={hrefFiche}
                miniFiches={miniFiches}
              />
            ))}
      </svg>
    </div>
  );

  return (
    <div>
      {pointsEnLiens ? (
        // Frère du cadre (`overflow-hidden`) : un point au bord n'est jamais rogné. Positions en pourcentage.
        <div className="relative mx-auto w-full max-w-4xl">
          {cadre}
          <PointsAccueil amas={metropole.concat(outreMer)} href={hrefFiche} total={d.total} />
        </div>
      ) : miniFiches ? (
        // Le calque HTML est un FRÈRE du cadre (`overflow-hidden`), pas son enfant : la fiche n'est jamais rognée.
        <div className="relative mx-auto w-full max-w-4xl">
          <style>{CSS_MINI_FICHE}</style>
          {cadre}
          <div className={"carte-mini-fiche__calque"}>
            {[...metropole, ...outreMer].map((a) => (
              <MiniFichesDeAmas key={a.ancre + (a.outreMer ?? "")} amas={a} href={hrefFiche} />
            ))}
          </div>
        </div>
      ) : (
        cadre
      )}

      <ul
        className="mx-auto mt-5 flex max-w-4xl list-none flex-wrap justify-center gap-2 p-0"
        aria-label="Légende de la carte"
      >
        {d.parCategorie
          .slice()
          .sort((a, b) => CATEGORIES[a.categorie].ordreHub - CATEGORIES[b.categorie].ordreHub)
          .map(({ categorie, nombre }) => (
            <li
              key={categorie}
              className="text-fg bg-paper border-border flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm"
            >
              <PastilleCategorie categorie={categorie} pluriel />
              <span className="text-fg-soft">({nombre})</span>
            </li>
          ))}
        {nbNouveaux > 0 ? (
          <li className="text-fg bg-paper border-border flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm">
            <span
              aria-hidden="true"
              className="relative mx-1 inline-block size-3 rounded-full bg-[var(--color-pep-framboise)] shadow-[0_0_0_2px_var(--color-bg),0_0_0_4px_var(--color-pep-framboise)]"
            />
            {MENTION_NOUVEL_ARRIVANT}
            <span className="text-fg-soft">({nbNouveaux})</span>
          </li>
        ) : null}
      </ul>

      <div
        id="equipe-liste"
        className="mx-auto mt-8 grid max-w-4xl scroll-mt-24 gap-x-8 gap-y-2 min-[700px]:grid-cols-2"
      >
        {d.regions.map((r) => (
          <div key={r.cle} id={r.ancre} className="mt-4 scroll-mt-24">
            <h3 className="text-fg text-base font-semibold">{r.libelle}</h3>
            <ul className="mt-1 space-y-1">
              {r.villes.map((v) => (
                <li key={v.ancre} id={v.ancre} className="text-fg-soft scroll-mt-24 text-[15px]">
                  <span className="text-fg">{v.libelle}</span>
                  {" : "}
                  {v.personnes.map((f, i) => (
                    <span key={f.slug}>
                      {i > 0 ? ", " : ""}
                      <a
                        href={hrefFiche(f.slug)}
                        className={pointsEnLiens ? LIEN_LISTE_ACCUEIL : LIEN_LISTE}
                      >
                        {f.nom}
                      </a>
                      {f.nouvelArrivant ? (
                        <span className="ml-2 text-sm font-bold text-[var(--color-pep-framboise)]">
                          {MENTION_NOUVEL_ARRIVANT}
                        </span>
                      ) : null}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
