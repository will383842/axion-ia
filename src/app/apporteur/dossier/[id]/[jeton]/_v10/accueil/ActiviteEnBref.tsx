// « Mon activité en bref », dans le bloc de tête : le prochain versement en seul grand montant de l'écran, sa
// date en feuille de calendrier quand elle est ferme, une mini-courbe des versements (seulement s'il y a du
// versé), le lien « Voir mon activité ». Les valeurs arrivent TELLES QUE LUES : rien n'est recalculé ici. Serveur.
import { DateCalendrier } from "../blocs/DateCalendrier";
import { Montant } from "../blocs/Montant";
import { Sparkline } from "../graphiques/Sparkline";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";

export type ChiffreVersement =
  | {
      genre: "montant";
      /** Avec « HT », écrit en petit à côté. */ montant: string;
      quand: string;
      feuille?: { jour: string; mois: string };
    }
  | { genre: "verification"; quand: string }
  | { genre: "aucun"; phrase: string }
  | { genre: "gele"; phrase: string };

export function ActiviteEnBref({
  chiffre,
  versesParMois,
  href,
}: {
  chiffre: ChiffreVersement;
  /** Les versements des six derniers mois, en centimes, tels que lus ; `null` : pas de statistiques. */
  versesParMois: readonly number[] | null;
  href: string;
}) {
  const courbe = versesParMois !== null && versesParMois.some((v) => v > 0);
  return (
    <div data-activite="" className="grid gap-3">
      <h2 className="font-extrabold max-[599px]:sr-only">{T.activiteTitre}</h2>
      <div className="sb-tete-bas">
        <div className="min-w-0">
          {chiffre.genre === "aucun" || chiffre.genre === "gele" ? (
            <p>{chiffre.phrase}</p>
          ) : (
            <>
              <p className="font-semibold">{T.prochainVersement}</p>
              {chiffre.genre === "montant" ? (
                <Montant taille="geant" texte={chiffre.montant.replace(/\s?HT$/, "")} unite="HT" />
              ) : (
                <Montant texte={T.versementEnVerification} />
              )}
            </>
          )}
        </div>
        {chiffre.genre === "aucun" || chiffre.genre === "gele" ? null : chiffre.genre ===
            "montant" && chiffre.feuille ? (
          <DateCalendrier
            entete={T.auPlusTardLe}
            jour={chiffre.feuille.jour}
            mois={chiffre.feuille.mois}
          />
        ) : (
          <p>{chiffre.quand}</p>
        )}
        {/* Au téléphone, la courbe couperait le montant en deux lignes : elle reste sur « Mon activité ». */}
        {courbe ? (
          <div
            role="img"
            aria-label={T.activitePeriode}
            className="w-32 shrink-0 [--color-chart-1:var(--color-pep-safran)] max-[479px]:hidden"
          >
            <Sparkline id="accueil-versements" valeurs={versesParMois} />
          </div>
        ) : null}
      </div>
      <a
        href={href}
        className="inline-flex min-h-[48px] items-center self-start font-bold text-[var(--sb-accent)] underline underline-offset-4"
      >
        {T.voirActivite} →
      </a>
    </div>
  );
}
