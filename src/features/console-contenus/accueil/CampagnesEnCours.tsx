// Cartes des campagnes en cours (trois au plus). Barre = publiés / cibles. Server Component.

import Link from "next/link";
import type { CampagneVue } from "./lire-accueil";
import { familleDeCampagne, TAG_FAMILLE, type Famille } from "../famille";
import { lienCampagne, lienConsole } from "../liens";

/** Pastille et barre de chaque famille de campagne (maquettes v2). */
const STYLE_CAMPAGNE: Readonly<Record<Famille, { tag: string; barre: string; etat: string }>> = {
  ville: { tag: "cc-vert", barre: "var(--cc-vert)", etat: "En cours" },
  guide: { tag: "cc-safran", barre: "var(--cc-or)", etat: "En cours" },
  actualite: { tag: TAG_FAMILLE.actualite, barre: "var(--cc-framboise)", etat: "Actualités" },
};

const FORMAT_FIN = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Paris",
});

export function pourcentage(publies: number, cibles: number): number {
  if (!(cibles > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round((publies / cibles) * 100)));
}

export function CampagnesEnCours({
  adminPrefix,
  campagnes,
  peutLancer,
}: {
  adminPrefix: string;
  campagnes: ReadonlyArray<CampagneVue>;
  peutLancer: boolean;
}) {
  if (campagnes.length === 0) {
    return (
      <div className="cc-vide-carte">
        <span className="cc-vide-ico" aria-hidden="true">
          ▶
        </span>
        <span className="cc-vide-txt">Aucune campagne en cours</span>
        {peutLancer ? (
          <Link
            href={lienConsole(adminPrefix, "campagnes", { nouvelle: 1 }, "nouvelle")}
            className="cc-btn cc-btn-p"
          >
            + Nouvelle campagne
          </Link>
        ) : null}
      </div>
    );
  }
  return (
    <div className="cc-grille3">
      {campagnes.map((c) => {
        const pct = pourcentage(c.publishedCount, c.totalTargetCount);
        const st = STYLE_CAMPAGNE[familleDeCampagne(c.name)];
        return (
          <article key={c.id} className="cc-carte">
            <span className={`cc-tag ${st.tag}`}>{st.etat}</span>
            <h3 className="cc-une-ligne" title={c.name}>
              {c.name}
            </h3>
            <div
              className="cc-barre"
              role="progressbar"
              aria-label={`Avancement de la campagne ${c.name}`}
              aria-valuemin={0}
              aria-valuemax={Math.max(c.totalTargetCount, 0)}
              aria-valuenow={c.publishedCount}
            >
              <i style={{ width: `${pct}%`, background: st.barre }} />
            </div>
            <div className="cc-info">
              <span>
                {c.publishedCount} / {c.totalTargetCount} articles
              </span>
              <span>
                {c.endDate ? `fin le ${FORMAT_FIN.format(c.endDate)}` : "sans date de fin"}
              </span>
            </div>
            {/* La fiche est réservée aux mêmes rôles que le lancement. */}
            {peutLancer ? (
              <Link href={lienCampagne(adminPrefix, c.id)} className="cc-btn cc-btn-s cc-sm">
                Ouvrir<span className="cc-sr"> la campagne {c.name}</span>
              </Link>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
