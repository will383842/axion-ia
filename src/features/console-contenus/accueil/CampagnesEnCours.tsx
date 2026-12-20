// Cartes des campagnes en cours (trois au plus). Barre = publiés / cibles. Server Component.

import Link from "next/link";
import type { CampaignRow } from "@/server/actions/content-gen/coverage";
import { lienConsole } from "../liens";

const FORMAT_FIN = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Paris",
});

export function pourcentage(publies: number, cibles: number): number {
  if (!(cibles > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round((publies / cibles) * 100)));
}

export function CampagnesEnCours({
  adminPrefix,
  campagnes,
}: {
  adminPrefix: string;
  campagnes: ReadonlyArray<CampaignRow>;
}) {
  if (campagnes.length === 0) {
    return (
      <p className="cc-info">
        Aucune campagne en cours.{" "}
        <Link href={lienConsole(adminPrefix, "campagnes", undefined, "nouvelle")}>
          Créer une campagne
        </Link>
      </p>
    );
  }
  return (
    <div className="cc-grille3">
      {campagnes.map((c) => {
        const pct = pourcentage(c.publishedCount, c.totalTargetCount);
        return (
          <article key={c.id} className="cc-carte">
            <span className="cc-tag cc-vert">▶ En cours</span>
            <h3 style={{ margin: 0, fontSize: 17 }}>{c.name}</h3>
            <div
              className="cc-barre"
              role="progressbar"
              aria-label={`Avancement de la campagne ${c.name}`}
              aria-valuemin={0}
              aria-valuemax={Math.max(c.totalTargetCount, 0)}
              aria-valuenow={c.publishedCount}
            >
              <i style={{ width: `${pct}%`, background: "var(--cc-brique)" }} />
            </div>
            <div className="cc-info">
              <span>
                {c.publishedCount} / {c.totalTargetCount} publiés
              </span>
              <span>
                {c.endDate ? `fin le ${FORMAT_FIN.format(c.endDate)}` : "sans date de fin"}
              </span>
            </div>
          </article>
        );
      })}
    </div>
  );
}
