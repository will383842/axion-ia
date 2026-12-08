import type { ContenuV2 } from "@/lib/equipe/contenu";

/**
 * Repères sous le haut de page, en grandes cartes colorées (maquette v4) : 2 à 4 faits tirés des
 * réponses de la personne et de sa date d'arrivée, jamais une statistique d'activité. Moins de deux
 * repères : rien. Pas de titre : c'est un rang de repères, pas une section. Reçoit SEULEMENT `contenu.v2`.
 */
export function RepereCollaborateur({ v2 }: { v2: ContenuV2 }) {
  const reperes: Array<{ avant: string; valeur: string; apres: string }> = [];
  const annees = v2.etapes.flatMap((e) => (e.annee === undefined ? [] : [e.annee]));
  if (annees.length > 0) {
    reperes.push({ avant: "Parcours depuis ", valeur: String(Math.min(...annees)), apres: "" });
  }
  if (v2.secteurs.length > 0) {
    const n = v2.secteurs.length;
    reperes.push({
      avant: "",
      valeur: String(n),
      apres: n > 1 ? " secteurs connus" : " secteur connu",
    });
  }
  if (v2.anneeArrivee !== undefined) {
    reperes.push({ avant: "Dans le réseau depuis ", valeur: String(v2.anneeArrivee), apres: "" });
  }
  if (v2.langues.length >= 2) {
    reperes.push({ avant: "", valeur: String(v2.langues.length), apres: " langues" });
  }
  if (reperes.length < 2) return null;
  const classes = ["n1", "n2", "n3", "n2"] as const;
  return (
    <ul aria-label="Repères" className={`nums reperes${reperes.length >= 4 ? "nums4" : ""}`}>
      {reperes.map((r, i) => (
        <li key={r.avant + r.apres} data-origine="commun" className={`${classes[i] ?? "n2"} rv`}>
          {r.avant ? <span className="nl">{r.avant}</span> : null}
          <span data-origine="personne" className="nv">
            {r.valeur}
          </span>
          {r.apres ? <span className="nl">{r.apres}</span> : null}
        </li>
      ))}
    </ul>
  );
}
