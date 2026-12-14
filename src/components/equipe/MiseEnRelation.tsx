import { SectionPersonne, Ill } from "./SectionPersonne";
import { avecMarque } from "./marque";
import { phraseMessageArrive, type AccordPersonne } from "@/lib/equipe/phrase-message-arrive";

/**
 * Les trois étapes de la mise en relation (texte commun FIXE). Aucun délai, aucune méthode
 * personnelle, rien n'est dit de ce que la personne sait ou fait.
 * La variante `contact-page` (sous-page de contact) reçoit son texte d'E1a : non écrite ici.
 * Habillage v4 : trois cartes colorées numérotées 01 02 03, sur fond sombre.
 */
export type VarianteMiseEnRelation = "v1a" | "contact-page";

type Etape = { numero: string; titre: string; texte: string; qui: string; ill: string };

/** Étapes génériques (page du fondateur, sans prénom à nommer). */
const ETAPES_V1A: ReadonlyArray<Etape> = [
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

/** Étapes de la maquette v4, avec le prénom de la personne (texte commun FIXE, aucun délai promis). */
function etapesPour(prenom: string, accord: AccordPersonne): ReadonlyArray<Etape> {
  return [
    {
      numero: "1",
      titre: `Vous écrivez à ${prenom} depuis cette page`,
      texte: phraseMessageArrive(prenom, accord),
      qui: "Avec vous",
      ill: "ill-env",
    },
    {
      numero: "2",
      titre: "Axion-IA.com vous envoie aussitôt un e-mail pour réserver une visio",
      texte: "Ou réservez-la directement, si vous préférez.",
      qui: "Avec Axion-IA.com",
      ill: "ill-agenda",
    },
    {
      numero: "3",
      titre: "Axion-IA.com étudie votre besoin, fait la proposition et réalise le travail",
      texte: `${prenom} reste un visage connu, près de chez vous.`,
      qui: "Avec Axion-IA.com",
      ill: "ill-poignee",
    },
  ];
}

export function MiseEnRelation({
  variante = "v1a",
  prenom,
  accord = "n",
}: {
  variante?: VarianteMiseEnRelation;
  /** Prénom de la personne : les étapes de la maquette le nomment. Absent (fondateur) : étapes génériques. */
  prenom?: string;
  accord?: AccordPersonne;
}) {
  // `contact-page` : texte fourni par E1a, pas encore écrit ici.
  if (variante !== "v1a") return null;
  return (
    <SectionPersonne
      id="mise-en-relation"
      titre="Comment se passe la mise en relation"
      fond="nuit"
      enTete={
        prenom ? (
          <p className="chap">
            <span>
              {avecMarque(
                `${prenom} vous met en relation ; Axion-IA.com fait la proposition et réalise l'accompagnement.`,
              )}
            </span>
          </p>
        ) : null
      }
    >
      <div className="fil">
        <svg
          className="fil-h"
          viewBox="0 0 1000 300"
          preserveAspectRatio="none"
          width="1000"
          height="300"
          aria-hidden="true"
          focusable="false"
          fill="none"
          strokeLinecap="round"
          style={{ stroke: "var(--p-solaire)", strokeWidth: 5, strokeDasharray: "1 13" }}
        >
          <path
            vectorEffect="non-scaling-stroke"
            d="M170 80C320 10 340 250 500 230S720 20 830 110"
          />
        </svg>
        <svg
          className="fil-v"
          viewBox="0 0 60 400"
          preserveAspectRatio="none"
          width="60"
          height="400"
          aria-hidden="true"
          focusable="false"
          fill="none"
          strokeLinecap="round"
          style={{ stroke: "var(--p-solaire)", strokeWidth: 5, strokeDasharray: "1 13" }}
        >
          <path vectorEffect="non-scaling-stroke" d="M30 0C0 60 60 120 30 180S0 300 30 400" />
        </svg>
        <ol className="etapes">
          {(prenom ? etapesPour(prenom, accord) : ETAPES_V1A).map((e) => (
            <li key={e.titre} className={`et e${e.numero} rv`}>
              <span className="gnum" aria-hidden="true">
                0{e.numero}
              </span>
              <span className="ico">
                <Ill id={e.ill} taille={96} classe="" />
              </span>
              <span className="qui">{avecMarque(e.qui)}</span>
              <h3>
                <span className="sr">{e.numero}. </span>
                {avecMarque(e.titre)}
              </h3>
              <p>{avecMarque(e.texte)}</p>
            </li>
          ))}
        </ol>
      </div>
    </SectionPersonne>
  );
}
