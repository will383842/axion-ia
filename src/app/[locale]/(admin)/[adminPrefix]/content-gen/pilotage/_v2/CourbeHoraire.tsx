// Courbe heure par heure (P-gsc-4). Composant serveur, SVG sans JavaScript client.
// Heures partielles en pointillés ; chaque mise en ligne est un trait vertical, aussi listée en texte.

import type { VueHoraire } from "@/server/seo-pilotage/ecran/horaire";

const L = 720;
const H = 120;

const quand = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function Courbe({
  vue,
  champ,
  titre,
}: {
  readonly vue: VueHoraire;
  readonly champ: "impressions" | "clics";
  readonly titre: string;
}) {
  const debut = Date.parse(vue.points[0]!.heure);
  const duree = Math.max(Date.parse(vue.points[vue.points.length - 1]!.heure) - debut, 1);
  const max = Math.max(...vue.points.map((p) => p[champ]), 1);
  const x = (iso: string): number => Math.min(((Date.parse(iso) - debut) / duree) * L, L);
  const xy = (p: VueHoraire["points"][number]): string =>
    `${x(p.heure).toFixed(1)},${(H - (p[champ] / max) * H).toFixed(1)}`;
  const i = vue.points.findIndex((p) => p.partiel);
  const complets = i < 0 ? vue.points : vue.points.slice(0, i);
  // Le trait en pointillés repart du dernier point complet.
  const partiels = i < 0 ? [] : vue.points.slice(Math.max(i - 1, 0));
  return (
    <figure className="space-y-1">
      <figcaption className="text-sm">
        {titre} (maximum sur une heure : {max})
      </figcaption>
      <svg
        viewBox={`0 0 ${L} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${titre} heure par heure`}
        className="h-32 w-full"
        fill="none"
        strokeWidth={2}
      >
        <polyline points={complets.map(xy).join(" ")} stroke="currentColor" />
        <polyline points={partiels.map(xy).join(" ")} stroke="currentColor" strokeDasharray="4 4" />
        {vue.misesEnLigne.map((m) => (
          <line
            key={m.sha}
            x1={x(m.le)}
            x2={x(m.le)}
            y1={0}
            y2={H}
            stroke="var(--color-admin-accent)"
          />
        ))}
      </svg>
    </figure>
  );
}

export function CourbeHoraire({ vue }: { readonly vue: VueHoraire }) {
  return (
    <section aria-labelledby="auj-horaire" className="space-y-2">
      <h2 id="auj-horaire" className="text-base font-semibold">
        Google, heure par heure
      </h2>
      <p className="admin-meta-block">
        Du {quand.format(new Date(vue.points[0]!.heure))} au{" "}
        {quand.format(new Date(vue.points[vue.points.length - 1]!.heure))} (heure de Paris). Les
        heures en pointillés sont partielles : elles monteront encore.
      </p>
      <Courbe vue={vue} champ="impressions" titre="Affichages" />
      <Courbe vue={vue} champ="clics" titre="Clics" />
      {vue.misesEnLigne.length === 0 ? (
        <p className="text-sm">Aucune mise en ligne notée sur cette période.</p>
      ) : (
        <ul className="list-disc pl-5 text-sm">
          {vue.misesEnLigne.map((m) => (
            <li key={m.sha}>
              Trait vertical : mise en ligne du {quand.format(new Date(m.le))} (version {m.sha}
              {m.prs.length > 0 ? `, demandes ${m.prs.map((p) => `#${p}`).join(" ")}` : ""}).
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
