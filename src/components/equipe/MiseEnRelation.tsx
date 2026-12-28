import { SectionPersonne, Ill } from "./SectionPersonne";
import { avecMarque } from "./marque";
import type { AccordPersonne } from "@/lib/equipe/phrase-message-arrive";
import { etapesMiseEnRelation } from "@/lib/equipe/promesse-reponse";

/**
 * Les trois étapes de la mise en relation. La mention « informé(e) » n'est dite que si `promesse` (voir
 * `promesse-reponse.ts`) ; aucune méthode personnelle.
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
    texte:
      "Depuis cette page, avec le bouton «\u00a0Écrire à Axion-IA.com\u00a0», ou en réservant un appel.",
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

/** Étapes de la maquette v4, avec le prénom de la personne : la mention « informé(e) » n'est faite que si `promesse`. */
function etapesPour(
  prenom: string,
  accord: AccordPersonne,
  promesse: boolean,
): ReadonlyArray<Etape> {
  const t = etapesMiseEnRelation(prenom, accord, promesse);
  return [
    { numero: "1", ...t[0], qui: "Avec vous", ill: "ill-env" },
    {
      numero: "2",
      ...t[1],
      qui: promesse ? `Avec ${prenom}` : "Avec Axion-IA.com",
      ill: "ill-agenda",
    },
    { numero: "3", ...t[2], qui: "Avec Axion-IA.com", ill: "ill-poignee" },
  ];
}

export function MiseEnRelation({
  variante = "v1a",
  prenom,
  accord = "n",
  promesse = false,
}: {
  variante?: VarianteMiseEnRelation;
  /** Prénom de la personne : les étapes de la maquette le nomment. Absent (fondateur) : étapes génériques. */
  prenom?: string;
  accord?: AccordPersonne;
  /** Information de la personne promise (interrupteurs allumés, personne non en pause) ; défaut : rien promis. */
  promesse?: boolean;
}) {
  // `contact-page` : texte fourni par E1a, pas encore écrit ici.
  if (variante !== "v1a") return null;
  return (
    <SectionPersonne
      id="mise-en-relation"
      titre="Comment se passe votre demande"
      fond="nuit"
      enTete={
        prenom ? (
          <p className="chap">
            <span>
              {avecMarque(
                `${prenom} transmet votre demande\u00a0; Axion-IA.com fait la proposition et réalise l'accompagnement.`,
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
          {(prenom ? etapesPour(prenom, accord, promesse) : ETAPES_V1A).map((e) => (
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
