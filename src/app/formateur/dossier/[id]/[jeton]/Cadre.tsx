// Le CADRE des pages du dossier formateur : barre à gauche sur grand écran (dès 900 px),
// barre compacte en haut en dessous. Même dessin que la barre de l'espace client, refait
// ici sans rien importer de sa logique de session. Sans directive : rendu côté serveur par
// `Coquille`, et par `DossierFormateur`, qui seul sait quelle étape est affichée.

import styles from "./cadre.module.css";
import { ETAPES, TEXTES } from "./textes";

/**
 * Les 4 étapes dans la barre. Une seule est affichée à la fois : elle seule porte un lien
 * d'ancre. `courante` à 5 : le dossier est envoyé, toutes sont faites.
 */
function Etapes({ courante }: { courante: number }) {
  return (
    <nav aria-label={TEXTES.etapesDuDossier}>
      <ol className={styles.etapes}>
        {ETAPES.map((nom, i) => {
          const n = i + 1;
          const contenu = (
            <>
              <span className={styles.numero} aria-hidden="true">
                {n < courante ? "✓" : n}
              </span>
              <span className={styles.nom}>{nom}</span>
            </>
          );
          return (
            <li key={nom}>
              {n === courante ? (
                <a href="#etape-titre" className={styles.etape} aria-current="step">
                  {contenu}
                </a>
              ) : (
                <span className={styles.etape}>{contenu}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function Cadre({
  titre,
  etape,
  children,
}: {
  titre?: string | undefined;
  /** L'étape affichée (1 à 4, 5 une fois envoyé). Absente hors du parcours. */
  etape?: number;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.cadre}>
      <header className={styles.barre}>
        <div className={styles.logo}>
          {/* eslint-disable-next-line @next/next/no-img-element -- fichier vectoriel, rien à optimiser */}
          <img
            src="/images/axion-ia-logo-vectoriel-couleur.svg"
            width={146}
            height={62}
            alt={TEXTES.marque}
          />
        </div>
        <p className={styles.surtitre}>{TEXTES.surtitre}</p>
        {etape !== undefined ? <Etapes courante={etape} /> : null}
      </header>
      <main className={styles.contenu}>
        <div className="mx-auto w-full max-w-xl">
          {titre ? (
            <p className="mb-4 font-serif text-[26px] leading-tight font-medium">{titre}</p>
          ) : null}
          {children}
          {/* Retrouver son espace en un geste (décision de Will, 2026-10-09) : seulement sur
              les pages PERSONNELLES (avec un titre), jamais sur un écran neutre. */}
          {titre ? (
            <p className="text-fg-muted border-border mt-10 border-t pt-4 text-[14px]">
              {TEXTES.astuce}
            </p>
          ) : null}
        </div>
      </main>
    </div>
  );
}
