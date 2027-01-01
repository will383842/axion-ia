/**
 * Bloc « Des primes en plus » de `/fr/apporteur-affaires` v2027. Composant SERVEUR : aucun JavaScript client.
 * Deux lectures : `lirePremiersPasPublic()` (jamais de montant) et `lireChallengesPublics()` (le challenge du mois).
 * Rien des deux (réglage éteint, rien de publié, base en panne) = le bloc ne rend rien. Un montant n'est jamais affiché sans ses conditions :
 * elles sont toutes dans la même carte, et un challenge sans condition n'est pas rendu. Un titre qui dit « garanti » ou « offert » non plus.
 * Classes de la feuille de la page (`public/refonte/pages/landing-apporteurs.css`), aucune règle ajoutée.
 */
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  lireChallengesPublics,
  lirePremiersPasPublic,
} from "@/features/apporteurs-reseau/challenge-public";
import { jourEnLettres, montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";

export async function BlocChallengesDuMois() {
  const challenges = (await lireChallengesPublics()).filter(
    (c) => c.conditions.length > 0 && !/garanti|\boffert/i.test(c.titre),
  );
  const premiersPas = await lirePremiersPasPublic();
  if (challenges.length === 0 && !premiersPas) return null;
  return (
    <Section fond="peche" id="challenges-du-mois" etiquette="lap-t-challenges">
      <Titre niveau={2} id="lap-t-challenges" texte="Des primes en plus" />
      {premiersPas ? (
        <div className="lap-faq">
          <article className="lap-carte">
            <p className="lap-ct">
              Pendant vos {premiersPas.dureeJours} premiers jours : Premiers pas, pour vos premières
              Journées IA payées. Ensuite : des challenges différents dans l’année, chacun avec son
              règlement.
            </p>
          </article>
        </div>
      ) : null}
      {challenges.map((c, i) => (
        <div className="lap-faq" key={`${c.premierJour}-${i}`}>
          <article className="lap-carte">
            <h3>{c.titre}</h3>
            <p className="lap-ct">
              Du {jourEnLettres(c.premierJour, true)} au {jourEnLettres(c.dernierJour, true)}
            </p>
            <p className="lap-ct">
              Montant fixe, versé selon le règlement du challenge, seulement pour des Journées IA
              payées en entier.
            </p>
            {c.paliers.map((p) => (
              <div key={p.seuil}>
                <p className="lap-n">
                  <span className="lap-nb">{montantEnLettres(p.montantHtCents)} HT</span>
                </p>
                <p className="lap-ct">
                  À partir de {p.seuil} {p.seuil === 1 ? "Journée IA" : "Journées IA"}, selon les
                  conditions ci-dessous
                </p>
              </div>
            ))}
            {c.conditions.map((condition) => (
              <p className="lap-detail" key={condition}>
                {condition}
              </p>
            ))}
          </article>
        </div>
      ))}
    </Section>
  );
}
