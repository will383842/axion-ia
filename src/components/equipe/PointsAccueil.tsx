/**
 * Points de la carte de l'accueil : un vrai lien HTML par personne (zone de 44 px, rond bien visible), posé en
 * pourcentage par-dessus le cadre de la carte. Serveur pur, zéro JavaScript. Sous `SEUIL_ETIQUETTES` personnes,
 * le prénom s'affiche à côté du point : l'emplacement de chaque étiquette est calculé ici, au rendu, pour qu'aucune
 * n'en recouvre une autre ni un point (si aucun côté n'est libre, l'étiquette est omise : le nom reste dans le
 * lien et dans la liste sous la carte). Jamais de nom de famille ni de photo.
 */
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe";
import type { Amas } from "./carte-donnees";
import { MENTION_NOUVEL_ARRIVANT } from "@/lib/equipe/nouvel-arrivant";
import { libelleRole } from "./libelle-role";

/** Sous ce nombre de personnes, le prénom est écrit à côté de chaque point. */
export const SEUIL_ETIQUETTES = 6;
/** Échelle la plus serrée visée (téléphone de 390 px : carte ≈ 340 px de large pour 1000 unités). */
const ECHELLE = 0.34;
/** Deux amas plus proches que ceci (unités de carte) sont fusionnés : 26 px de rond / ECHELLE. */
export const DISTANCE_FUSION_ACCUEIL = 80;

const CIBLE = 44;
const ROND = 24;
const HAUT_ETIQUETTE = 24;
const LARGEUR_CARACTERE = 7.6;

interface Boite {
  x: number;
  y: number;
  l: number;
  h: number;
}
const seRecouvrent = (a: Boite, b: Boite) =>
  a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.h && b.y < a.y + a.h;

/** Position (px, repère du point) des ronds d'un amas : rayon croissant avec l'effectif, jamais de recouvrement. */
function decalagesPx(n: number): Array<{ x: number; y: number }> {
  if (n === 1) return [{ x: 0, y: 0 }];
  const r = Math.max(17, 15 / Math.sin(Math.PI / n));
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { x: Math.round(r * Math.cos(a) * 10) / 10, y: Math.round(r * Math.sin(a) * 10) / 10 };
  });
}

type Cote = "droite" | "gauche" | "haut" | "bas";

export function PointsAccueil({
  amas,
  href,
  total,
}: {
  amas: ReadonlyArray<Amas>;
  href: (slug: string) => string;
  total: number;
}) {
  const largeur = LARGEUR_CARTE * ECHELLE;
  const hauteur = HAUTEUR_CARTE * ECHELLE;
  const avecEtiquettes = total < SEUIL_ETIQUETTES;

  const prepares = amas.map((a) => {
    const base = { x: a.centre.x * ECHELLE, y: a.centre.y * ECHELLE };
    const decalages = a.decalages === null ? [{ x: 0, y: 0 }] : decalagesPx(a.personnes.length);
    const rayon = Math.max(0, ...decalages.map((d) => Math.hypot(d.x, d.y)));
    return { a, base, decalages, rayon };
  });
  // Tous les ronds sont des obstacles pour les étiquettes.
  const obstacles: Boite[] = prepares.flatMap((p) =>
    p.decalages.map((d) => ({
      x: p.base.x + d.x - ROND / 2 - 2,
      y: p.base.y + d.y - ROND / 2 - 2,
      l: ROND + 4,
      h: ROND + 4,
    })),
  );
  const posees: Boite[] = [];
  const etiquettes = new Map<Amas, { cote: Cote; texte: string; boite: Boite }>();
  if (avecEtiquettes) {
    for (const p of prepares) {
      const texte = p.a.personnes.map((f) => f.nom).join(" · ");
      const l = Math.ceil(texte.length * LARGEUR_CARACTERE) + 16;
      const h = HAUT_ETIQUETTE;
      const R = p.rayon + ROND / 2 + 4;
      const { x, y } = p.base;
      const candidats: Array<[Cote, Boite]> = [
        ["droite", { x: x + R, y: y - h / 2, l, h }],
        ["gauche", { x: x - R - l, y: y - h / 2, l, h }],
        ["haut", { x: x - l / 2, y: y - R - h, l, h }],
        ["bas", { x: x - l / 2, y: y + R, l, h }],
      ];
      const libre = candidats.find(
        ([, b]) =>
          b.x >= 0 &&
          b.y >= 0 &&
          b.x + b.l <= largeur &&
          b.y + b.h <= hauteur &&
          !obstacles.some((o) => seRecouvrent(b, o)) &&
          !posees.some((o) => seRecouvrent(b, o)),
      );
      if (libre) {
        posees.push(libre[1]);
        etiquettes.set(p.a, { cote: libre[0], texte, boite: libre[1] });
      }
    }
  }

  return (
    <div className="pointer-events-none absolute inset-0">
      {prepares.map(({ a, base, decalages }) => {
        const origine = {
          left: `${(a.centre.x / LARGEUR_CARTE) * 100}%`,
          top: `${(a.centre.y / HAUTEUR_CARTE) * 100}%`,
        };
        const etiq = etiquettes.get(a);
        return (
          <div key={a.ancre + (a.outreMer ?? "")} className="absolute size-0" style={origine}>
            {a.decalages === null ? (
              <a
                href={`#${a.ancre}`}
                aria-label={`${a.personnes.length} collaborateurs à ${a.libelle} : voir la liste`}
                className="focus-visible:outline-mocha pointer-events-auto absolute flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ width: CIBLE, height: CIBLE, left: -CIBLE / 2, top: -CIBLE / 2 }}
              >
                <span
                  aria-hidden="true"
                  className="bg-mocha text-mocha-fg border-bg flex size-8 items-center justify-center rounded-full border-[3px] text-[12px] font-extrabold shadow-[0_0_0_1.5px_var(--color-mocha)]"
                >
                  {`+${a.personnes.length}`}
                </span>
              </a>
            ) : (
              a.personnes.map((f, i) => {
                const d = decalages[i] ?? { x: 0, y: 0 };
                const base =
                  f.categorie === "apporteur"
                    ? `${f.nom}, ${libelleRole(f)}`
                    : `${f.nom}, ${libelleRole(f)}, ${a.lieux[f.slug] ?? a.libelle}`;
                const nom = f.nouvelArrivant ? `${base}. ${MENTION_NOUVEL_ARRIVANT}` : base;
                return (
                  <a
                    key={f.slug}
                    href={href(f.slug)}
                    aria-label={nom}
                    className="focus-visible:outline-mocha pointer-events-auto absolute flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2"
                    style={{
                      width: CIBLE,
                      height: CIBLE,
                      left: d.x - CIBLE / 2,
                      top: d.y - CIBLE / 2,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="bg-terracotta border-bg block rounded-full border-[3px] shadow-[0_0_0_1.5px_var(--color-mocha)]"
                      style={{ width: ROND, height: ROND }}
                    />
                    {f.nouvelArrivant ? (
                      // Point framboise avec anneau ivoire puis framboise : jamais la couleur seule.
                      <span
                        aria-hidden="true"
                        data-nouvel-arrivant="true"
                        className="absolute size-3 rounded-full bg-[var(--color-pep-framboise)] shadow-[0_0_0_2px_var(--color-bg),0_0_0_4px_var(--color-pep-framboise)]"
                        style={{ top: CIBLE / 2 - ROND / 2 - 3, right: CIBLE / 2 - ROND / 2 - 3 }}
                      />
                    ) : null}
                  </a>
                );
              })
            )}
            {etiq ? (
              <span
                aria-hidden="true"
                className="bg-bg text-fg border-border-strong absolute flex items-center justify-center rounded-full border px-2 text-[13px] leading-none font-bold whitespace-nowrap"
                style={{
                  left: etiq.boite.x - base.x,
                  top: etiq.boite.y - base.y,
                  width: etiq.boite.l,
                  height: etiq.boite.h,
                }}
              >
                {etiq.texte}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
