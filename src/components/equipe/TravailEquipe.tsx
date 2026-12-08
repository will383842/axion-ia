import { HUB_TRAVAIL_ETAPES, HUB_TRAVAIL_INTRO, HUB_TRAVAIL_TITRE } from "@/content/equipe/hub";

/**
 * Bandeau « Chiffrer, Essayer, Trancher. » de la maquette validée (08/12/2026), sur fond mocha, rendu dans la section
 * « Ce que fait Axion-IA.com ». Partagé par le hub `/fr/equipe` et les hubs par type. Les trois temps viennent du
 * contenu du hub (`HUB_TRAVAIL_ETAPES`) ; l'introduction et le détail de chaque temps restent écrits dessous.
 */
const CLASSES = ["m1", "m2", "m3"] as const;

export function TravailEquipe() {
  const mots = HUB_TRAVAIL_ETAPES.map((e) => e.titre);
  const phrase = `${mots.join(", ")}.`;
  return (
    <div className="meth" data-travail-equipe>
      <div className="w">
        <h2 className="sr-only">{HUB_TRAVAIL_TITRE}</h2>
        <p aria-label={phrase}>
          {mots.map((m, i) => (
            <span key={m} className={`mt ${CLASSES[i % 3]}`} aria-hidden="true">
              {i < mots.length - 1 ? `${m},` : `${m}.`}
              {i < mots.length - 1 ? " " : ""}
            </span>
          ))}
        </p>
        <div className="meth-intro">{HUB_TRAVAIL_INTRO}</div>
        <ul className="meth-detail">
          {HUB_TRAVAIL_ETAPES.map((e) => (
            <li key={e.titre}>
              <strong>{e.titre}</strong> : {e.texte}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
