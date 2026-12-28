import type { ContenuV2 } from "@/lib/equipe/contenu";
import type { Accord } from "@/lib/equipe/types";
import { avecMarque } from "./marque";
import { illDeSecteur } from "./ill-de-secteur";
import { secteurDansPhrase } from "@/lib/equipe/secteurs-phrase";

/**
 * Années de métier : écart entre l'année de mise à jour de la page et la première année citée dans le
 * parcours de la personne. `null` sans année dans le parcours, ou sous un an.
 */
export function anneesDeMetier(
  v2: Pick<ContenuV2, "etapes">,
  anneeReference: number,
): number | null {
  const annees = v2.etapes.flatMap((e) => (e.annee === undefined ? [] : [e.annee]));
  if (annees.length === 0 || !Number.isFinite(anneeReference)) return null;
  const n = anneeReference - Math.min(...annees);
  return n >= 1 ? n : null;
}

/**
 * Repères sous le haut de page, en grandes cartes colorées (maquette v4) : 2 ou 3 faits tirés des
 * réponses de la personne et de sa date d'arrivée, jamais une statistique d'activité. Trois cartes au
 * plus (jamais une carte seule sur une deuxième ligne) ; moins de deux : rien. Pas de titre : c'est un
 * rang de repères, pas une section. Reçoit `contenu.v2`, l'accord et l'année de référence.
 */
export function RepereCollaborateur({
  v2,
  anneeReference,
}: {
  v2: ContenuV2;
  /** Reçu des pages, sans effet : les repères sont les mêmes aux trois accords. */
  accord?: Accord;
  anneeReference: number;
}) {
  const reperes: Array<{
    valeur: string;
    unite?: string;
    libelle: string;
    fusee?: boolean;
    illustrations?: string[];
    /** Texte réservé aux lecteurs d'écran : les icônes sont décoratives, on nomme les secteurs. */
    exemplesSr?: string;
  }> = [];
  const ans = anneesDeMetier(v2, anneeReference);
  if (ans !== null) reperes.push({ valeur: String(ans), unite: "ans", libelle: "de métier" });
  if (v2.secteurs.length > 0) {
    // Jamais un nombre de secteurs : il ferait croire à un dirigeant d'un autre secteur qu'on ne peut pas
    // l'aider. Les secteurs de la personne sont des exemples ; Axion-IA.com accompagne tous les secteurs.
    const trois = v2.secteurs.slice(0, 3);
    reperes.push({
      valeur: "Tous",
      unite: "les secteurs",
      libelle: "par exemple",
      illustrations: trois.map((x, i) => illDeSecteur(x.nom, i)),
      exemplesSr: `par exemple : ${trois.map((x) => secteurDansPhrase(x.nom) ?? x.nom).join(", ")}`,
    });
  }
  if (v2.langues.length >= 2) {
    reperes.push({ valeur: String(v2.langues.length), libelle: "langues parlées" });
  }
  const retenus = reperes.slice(0, 3);
  if (retenus.length < 2) return null;
  const classes = ["n1", "n2", "n3"] as const;
  return (
    <dl
      aria-label="Repères"
      className={retenus.length === 2 ? "nums reperes nums2" : "nums reperes"}
    >
      {retenus.map((r, i) => (
        <div key={r.libelle} data-origine="commun" className={`${classes[i] ?? "n2"} rv`}>
          <dt>
            <span>{avecMarque(r.libelle)}</span>
          </dt>
          {/* `mot` : une valeur en lettres (« Tous ») a sa propre taille, celle des nombres la couperait. */}
          <dd data-origine="personne" className={/^\d/.test(r.valeur) ? undefined : "mot"}>
            {r.fusee ? (
              <svg viewBox="0 0 20 20" width="48" height="48" aria-hidden="true" focusable="false">
                <use href="#i-fus" />
              </svg>
            ) : null}
            {r.valeur}
            {r.unite ? (
              <>
                {" "}
                <small>{r.unite}</small>
              </>
            ) : null}
            {r.exemplesSr ? <span className="sr"> {r.exemplesSr}</span> : null}
            {r.illustrations ? (
              <span className="mp" aria-hidden="true">
                {r.illustrations.map((id, k) => (
                  <svg key={k} viewBox="0 0 120 120" width="44" height="44">
                    <use href={`#${id}`} />
                  </svg>
                ))}
              </span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
