/**
 * « À savoir » : ce qu'est cet espace, et ce qu'il ne change pas. Texte fixe. SERVEUR, sans JavaScript.
 */
import { ChassisClient } from "./ChassisClient";
import type { CadreEspace } from "./types";

/** Un Responsable retire lui-même un accès, depuis « Mon compte » ; les autres rôles nous le demandent. */
const fermeture = (responsable: boolean): string =>
  responsable
    ? "fermez son accès ou demandez-nous de le faire"
    : "demandez-nous de fermer son accès";

export function ASavoir({ cadre }: { cadre: CadreEspace }) {
  const points = [
    "Cet espace sert à consulter et à télécharger vos documents. On n’y signe rien et on n’y envoie pas de message. Pour nous écrire : contact@axion-ia.com.",
    `Votre accès est personnel. Ne transférez pas votre lien. Si une personne quitte l’entreprise, ${fermeture(cadre.role === "responsable")}.`,
    "Certains documents peuvent manquer ici. Si un document affiché diffère de celui que vous avez reçu ou signé, dites-le-nous : celui que vous avez reçu ou signé fait foi.",
    "Le rapport de La Journée IA est envoyé par e-mail à votre entreprise. S’il figure ici, c’est une copie.",
    "Vos contrats et les conditions générales acceptées avec votre commande restent inchangés.",
  ];
  return (
    <ChassisClient cadre={cadre}>
      <header className="pt">
        <h1>
          À <em className="acc">savoir</em>
        </h1>
      </header>
      <ol>
        {points.map((point) => (
          <li key={point} className="card">
            <p>{point}</p>
          </li>
        ))}
      </ol>
    </ChassisClient>
  );
}
