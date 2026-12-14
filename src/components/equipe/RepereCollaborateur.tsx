import type { ContenuV2 } from "@/lib/equipe/contenu";
import type { Accord } from "@/lib/equipe/types";
import { avecMarque } from "./marque";
import { illDeSecteur } from "./ill-de-secteur";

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
  accord = "n",
  anneeReference,
}: {
  v2: ContenuV2;
  accord?: Accord;
  anneeReference: number;
}) {
  const reperes: Array<{
    valeur: string;
    unite?: string;
    libelle: string;
    fusee?: boolean;
    illustrations?: string[];
  }> = [];
  const ans = anneesDeMetier(v2, anneeReference);
  if (ans !== null) reperes.push({ valeur: String(ans), unite: "ans", libelle: "de métier" });
  if (v2.secteurs.length > 0) {
    const n = v2.secteurs.length;
    const connait =
      accord === "f" ? "qu'elle connaît" : accord === "m" ? "qu'il connaît" : "connus";
    reperes.push({
      valeur: String(n),
      libelle: n > 1 ? `secteurs ${connait}` : `secteur ${connait}`,
      illustrations: v2.secteurs.slice(0, 3).map((x, i) => illDeSecteur(x.nom, i)),
    });
  }
  if (v2.arriveeMois) {
    // Pastille « Avec Axion-IA.com depuis décembre 2026 » : mois et année de la contresignature, jamais le jour.
    reperes.push({
      valeur: v2.arriveeMois.libelle,
      libelle: "Avec Axion-IA.com depuis",
      fusee: true,
    });
  } else if (v2.anneeArrivee !== undefined) {
    reperes.push({
      valeur: String(v2.anneeArrivee),
      libelle: "Arrivée chez Axion-IA.com",
      fusee: true,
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
          <dd data-origine="personne">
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
