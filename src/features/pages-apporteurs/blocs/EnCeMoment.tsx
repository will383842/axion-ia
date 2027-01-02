/**
 * « En ce moment » de la page « Primes et challenges » : la phrase datée et une carte par challenge ouvert.
 * Composant serveur, aucun JavaScript côté navigateur. JAMAIS un montant ni un nombre de ventes.
 * Rien de lisible (réglage éteint, rien d'ouvert, base en panne) : aucun bloc.
 */
import { MENTION_RESERVE } from "@/features/apporteurs-reseau/challenge-affiche-paliers";
import type {
  PremiersPasPublic,
  ChallengePublic,
} from "@/features/apporteurs-reseau/challenge-public";
import { jourEnLettres, jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";

import { Bouton } from "./Appel";

export interface Moment {
  premiersPas: PremiersPasPublic | null;
  challenges: ReadonlyArray<ChallengePublic>;
  /** Instant de la lecture : le mois dit est celui de Paris. */
  maintenant: Date;
}

const NOMBRES = ["", "un", "deux", "trois", "quatre", "cinq", "six"];

const jourDit = (j: string): string => jourEnLettres(j, true).replace(/^1er /, "1ᵉʳ ");

export function phraseDuMoment({ premiersPas, challenges, maintenant }: Moment): string {
  const titres = [...(premiersPas ? [premiersPas.titre] : []), ...challenges.map((c) => c.titre)];
  const jour = new Date(`${jourParisDe(maintenant)}T00:00:00.000Z`);
  const mois = new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(jour);
  const n = titres.length;
  const liste = n === 1 ? titres[0] : `${titres.slice(0, -1).join(", ")} et ${titres[n - 1]}`;
  const combien =
    n === 1 ? "un challenge est ouvert" : `${NOMBRES[n] ?? n} challenges sont ouverts`;
  return `En ${mois}, ${combien} chez Axion-IA.com : ${liste}.`;
}

export function EnCeMoment({ moment, depuis }: { moment: Moment; depuis: string }) {
  const { premiersPas, challenges } = moment;
  if (!premiersPas && challenges.length === 0) return null;
  return (
    <section
      id="challenges-en-ce-moment"
      className="aa-sec aa-sec--peche"
      aria-labelledby="challenges-en-ce-moment-titre"
    >
      <div className="p27-in">
        {/* Classes existantes seulement : la feuille des guides est recopiée dans toutes ses pages. */}
        <div className="aa-tete">
          <h2 id="challenges-en-ce-moment-titre" className="aa-h3">
            {phraseDuMoment(moment)}
          </h2>
        </div>
        <div className="aa-g aa-g--2">
          {premiersPas ? (
            <article className="aa-carte">
              <p className="aa-etq">Pour vous, dès votre arrivée</p>
              <h3 className="aa-h3">{premiersPas.titre}</h3>
              <p>
                <b>Vos {premiersPas.dureeJours} premiers jours d’apporteur</b>
              </p>
              <ul className="aa-notes">
                <li>Une prime pour vos premières Journées IA payées</li>
                <li>En plus de votre commission</li>
                <li>Le règlement est dans votre espace</li>
              </ul>
            </article>
          ) : null}
          {challenges.map((c, i) => (
            <article className="aa-carte" key={`${c.premierJour}-${i}`}>
              {c.etiquette ? <p className="aa-etq">{c.etiquette}</p> : null}
              <h3 className="aa-h3">{c.titre}</h3>
              <p>
                <b>
                  Du {jourDit(c.premierJour)} au {jourDit(c.dernierJour)}
                </b>
              </p>
              <p>Une prime s’ajoute à la commission, selon son règlement.</p>
              {c.etiquette ? <p>{MENTION_RESERVE}</p> : null}
            </article>
          ))}
        </div>
        <div style={{ marginTop: 24, textAlign: "center" }}>
          <Bouton depuis={`${depuis}-mois`} />
        </div>
      </div>
    </section>
  );
}
