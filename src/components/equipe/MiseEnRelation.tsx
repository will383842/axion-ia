import { SectionPersonne, Ill } from "./SectionPersonne";

/**
 * Les trois étapes de la mise en relation (texte commun FIXE). Aucun délai, aucune méthode
 * personnelle, rien n'est dit de ce que la personne sait ou fait.
 * La variante `contact-page` (sous-page de contact) reçoit son texte d'E1a : non écrite ici.
 * Habillage v4 : trois cartes colorées numérotées 01 02 03, sur fond sombre.
 */
export type VarianteMiseEnRelation = "v1a" | "contact-page";

const ETAPES_V1A: ReadonlyArray<{
  numero: string;
  titre: string;
  texte: string;
  qui: string;
  ill: string;
}> = [
  {
    numero: "1",
    titre: "Vous écrivez à Axion-IA.com",
    texte: "Depuis cette page, avec le bouton « Écrire à Axion-IA.com », ou en réservant un appel.",
    qui: "Avec vous",
    ill: "ill-env",
  },
  {
    numero: "2",
    titre: "Axion-IA.com vous répond",
    texte: "Axion-IA.com prend contact avec vous et organise un premier échange.",
    qui: "Avec Axion-IA.com",
    ill: "ill-agenda",
  },
  {
    numero: "3",
    titre: "Axion-IA.com réalise l'accompagnement",
    texte: "L'offre et le travail sont ceux d'Axion-IA.com.",
    qui: "Avec Axion-IA.com",
    ill: "ill-poignee",
  },
];

export function MiseEnRelation({ variante = "v1a" }: { variante?: VarianteMiseEnRelation }) {
  // `contact-page` : texte fourni par E1a, pas encore écrit ici.
  if (variante !== "v1a") return null;
  return (
    <SectionPersonne id="mise-en-relation" titre="Comment se passe le premier échange" fond="nuit">
      <div className="fil">
        <ol className="etapes">
          {ETAPES_V1A.map((e) => (
            <li key={e.titre} className={`et e${e.numero} rv`}>
              <span className="gnum" aria-hidden="true">
                0{e.numero}
              </span>
              <span className="ico">
                <Ill id={e.ill} taille={96} classe="" />
              </span>
              <span className="qui">{e.qui}</span>
              <h3>
                <span className="sr">{e.numero}. </span>
                {e.titre}
              </h3>
              <p>{e.texte}</p>
            </li>
          ))}
        </ol>
      </div>
    </SectionPersonne>
  );
}
