/** Les trois états d'un écran du nouveau dessin : chargement, rien à faire, panne de lecture. */
import { TriangleAlert, type LucideIcon } from "lucide-react";

export function EtatChargement({
  lignes = 4,
  nom = "Chargement",
}: {
  lignes?: number;
  nom?: string;
}): React.ReactElement {
  return (
    <div role="status" aria-label={nom} className="grid gap-4">
      <div className="attend h-[110px]" />
      {Array.from({ length: lignes }, (_, i) => (
        <div key={i} className="attend h-[64px]" />
      ))}
    </div>
  );
}

function Cadre({
  icone: Icone,
  mot,
  alerte,
  geste,
}: {
  icone: LucideIcon;
  mot: string;
  alerte?: boolean;
  geste?: React.ReactNode;
}): React.ReactElement {
  return (
    <div
      role={alerte ? "alert" : "status"}
      className="carte flex min-h-[300px] flex-col items-center justify-center gap-5 p-8 text-center"
    >
      <span
        aria-hidden="true"
        className={`flex h-[84px] w-[84px] items-center justify-center rounded-[var(--radius-admin-md)] ${
          alerte
            ? "bg-[color:var(--cd-brique-doux)] text-[color:var(--cd-brique-fonce)]"
            : "bg-[color:var(--cd-vert-doux)] text-[color:var(--cd-vert)]"
        }`}
      >
        <Icone size={40} />
      </span>
      <h2 className="text-[20px]!">{mot}</h2>
      {geste}
    </div>
  );
}

export function EtatVide(props: {
  icone: LucideIcon;
  mot: string;
  geste?: React.ReactNode;
}): React.ReactElement {
  return <Cadre {...props} />;
}

export function EtatErreur({
  mot = "Page en panne. Rien n’a changé.",
  geste,
}: {
  mot?: string;
  geste?: React.ReactNode;
}): React.ReactElement {
  return <Cadre alerte icone={TriangleAlert} mot={mot} geste={geste} />;
}
