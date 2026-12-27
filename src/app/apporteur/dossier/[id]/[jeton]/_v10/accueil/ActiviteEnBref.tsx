// « Mon activité en bref » : le prochain versement en chiffre clé, une mini-courbe des versements (seulement
// s'il y a du versé), le lien « Voir mon activité ». Les valeurs arrivent TELLES QUE LUES (montant déjà
// formaté, mois en centimes) : rien n'est recalculé ici. Serveur.
import { Carte } from "../blocs/Carte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { Sparkline } from "../graphiques/Sparkline";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";

export type ChiffreVersement =
  | { genre: "montant"; montant: string; date: string; quand?: string }
  | { genre: "verification"; date: string; quand?: string }
  | { genre: "aucun"; phrase: string };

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
    <section className="mt-8">
      <EnTeteSection titre={T.activiteTitre} />
      <Carte className="mt-3 flex flex-wrap items-center justify-between gap-5">
        <div className="min-w-0">
          {chiffre.genre === "aucun" ? (
            <p className="text-[18px]">{chiffre.phrase}</p>
          ) : (
            <>
              <p className="text-fg-soft text-[18px] font-semibold">{T.prochainVersement}</p>
              <p className="text-[32px] leading-tight font-extrabold">
                {chiffre.genre === "montant" ? chiffre.montant : T.versementEnVerification}
              </p>
              <p className="text-fg-soft text-[18px]">
                {chiffre.quand ?? T.versementLe(chiffre.date)}
              </p>
            </>
          )}
        </div>
        {courbe ? (
          <div role="img" aria-label={T.activitePeriode} className="w-32 shrink-0">
            <Sparkline id="accueil-versements" valeurs={versesParMois} />
          </div>
        ) : null}
        <a
          href={href}
          className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] w-full items-center text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
        >
          {T.voirActivite} →
        </a>
      </Carte>
    </section>
  );
}
