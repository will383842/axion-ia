// Nouveau dessin (lot 6-H3) de la liste des candidats : la barre des étapes et les lignes en
// cartes. Les cellules sont CELLES de `ligneCandidat` (case, personne, étape, date, message,
// action) : mêmes gestes, mêmes droits, mêmes liens. Seule la mise en page change.

import Link from "next/link";

import { Avatar } from "@/components/admin/ui/console/Avatar";
import type { OngletEtape } from "@/lib/commercial-application/onglets-candidats-apporteurs";
import type { CompteursParOnglet } from "@/features/commercial-application/liste-apporteurs-par-etape";

/** Les étapes réunies en six familles, avec l'onglet où mène chacune. */
const FAMILLES: ReadonlyArray<{
  mot: string;
  onglets: ReadonlyArray<OngletEtape>;
  fond: string;
  clair?: boolean;
}> = [
  { mot: "Nouveau", onglets: ["nouveaux"], fond: "var(--cd-sable)" },
  {
    mot: "Échange",
    onglets: ["lien-envoye", "sans-nouvelles", "echange-reserve", "a-noter"],
    fond: "var(--cd-ambre-doux)",
  },
  { mot: "Contrat", onglets: ["contrat-a-envoyer", "contrat-envoye"], fond: "var(--cd-ambre)" },
  { mot: "À contresigner", onglets: ["a-contresigner"], fond: "var(--cd-brique)", clair: true },
  { mot: "Signés", onglets: ["signes"], fond: "var(--cd-vert-doux)" },
  { mot: "Clos", onglets: ["clos"], fond: "var(--cd-trait)" },
];

export function BarreEtapes({
  compteurs,
  lien,
}: {
  compteurs: CompteursParOnglet;
  lien: (onglet: OngletEtape) => string;
}): React.ReactElement {
  const familles = FAMILLES.map((f) => ({
    ...f,
    nombre: f.onglets.reduce((n, o) => n + compteurs[o], 0),
  }));
  return (
    <section aria-label="Répartition par étape" className="carte mb-[var(--space-admin-4)] p-4">
      <div className="flex overflow-hidden rounded-[var(--radius-admin-md)]">
        {familles
          .filter((f) => f.nombre > 0)
          .map((f) => (
            <Link
              key={f.mot}
              href={lien(f.onglets.find((o) => compteurs[o] > 0) ?? f.onglets[0]!)}
              aria-label={`${f.mot} : ${f.nombre}`}
              className="flex min-h-[46px] min-w-[44px] items-center justify-center text-[16px] font-bold"
              style={{
                flexGrow: f.nombre,
                flexBasis: 0,
                background: f.fond,
                color: f.clair ? "white" : "var(--cd-texte)",
              }}
            >
              {f.nombre}
            </Link>
          ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
        {familles.map((f) => (
          <li key={f.mot} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded-[4px] border border-[color:var(--cd-controle)]"
              style={{ background: f.fond }}
            />
            {f.mot}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Rang d'avancement sur cinq cases ; `null` pour un dossier clos. */
const RANG: Readonly<Record<OngletEtape, number | null>> = {
  nouveaux: 0,
  "lien-envoye": 1,
  "sans-nouvelles": 1,
  "echange-reserve": 1,
  "a-noter": 1,
  "contrat-a-envoyer": 2,
  "contrat-envoye": 2,
  "a-contresigner": 3,
  signes: 5,
  clos: null,
};

function Avancement({ onglet }: { onglet: OngletEtape }): React.ReactElement | null {
  const rang = RANG[onglet];
  if (rang === null) return null;
  return (
    <span aria-hidden="true" className="flex gap-1">
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className="h-[10px] w-[18px] rounded-full"
          style={{
            background:
              i < rang ? "var(--cd-vert)" : i === rang ? "var(--cd-ambre)" : "var(--cd-trait)",
          }}
        />
      ))}
    </span>
  );
}

export interface LigneDessin {
  readonly id: string;
  readonly nom: string;
  readonly onglet: OngletEtape;
  /** `false` : aucun message, donc pas de seconde ligne vide. */
  readonly avecMessage?: boolean;
  readonly cells: ReadonlyArray<React.ReactNode>;
}

export function ListeDessin({
  lignes,
  vide,
}: {
  lignes: ReadonlyArray<LigneDessin>;
  vide: React.ReactNode;
}): React.ReactElement {
  if (lignes.length === 0) return <>{vide}</>;
  return (
    <ul
      aria-label="Candidats apporteurs"
      className="carte un-seul-plein divide-y divide-[color:var(--cd-trait)]"
    >
      {lignes.map((l) => {
        const [coche, personne, etape, date, message, action] = l.cells;
        return (
          <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <label className="flex min-h-[44px] min-w-[44px] items-center justify-center">
              {coche}
            </label>
            <span aria-hidden="true">
              <Avatar nom={l.nom} />
            </span>
            {/* L'adresse se lit en entier : la boîte de hauteur fixe du tableau est libérée. */}
            <div className="min-w-0 flex-1 basis-[180px] [&_.truncate]:[overflow-wrap:anywhere] [&_.truncate]:whitespace-normal [&>div]:h-auto [&>div]:min-h-11">
              {personne}
            </div>
            <div className="flex shrink-0 items-center gap-3 whitespace-nowrap [&_.admin-badge-v2>span]:inline-flex [&_.admin-badge-v2>span]:items-center [&_.admin-badge-v2>span]:gap-1">
              <Avancement onglet={l.onglet} />
              {etape}
            </div>
            <div className="shrink-0">{date}</div>
            <div className="ml-auto shrink-0">{action}</div>
            {l.avecMessage !== false ? (
              <div className="min-w-0 basis-full sm:pl-[100px] [&_button[aria-expanded]]:max-w-full">
                {message}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
