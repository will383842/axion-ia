import { cn } from "@/lib/utils";

import { initiales } from "./initiales";

interface AvatarProps {
  nom: string;
  /** Entreprise : carré aux coins arrondis, fond sable. Personne : rond brique. */
  entreprise?: boolean;
  taille?: number;
  /** Anneau ambre : cette ligne demande une action. */
  alerte?: boolean;
  className?: string;
}

export function Avatar({
  nom,
  entreprise,
  taille = 40,
  alerte,
  className,
}: AvatarProps): React.ReactElement {
  return (
    <span
      role="img"
      aria-label={nom}
      title={nom}
      style={{ width: taille, height: taille, fontSize: Math.max(14, taille * 0.36) }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-bold",
        entreprise
          ? "rounded-[28%] border border-[color:var(--cd-trait)] bg-[color:var(--cd-sable)] text-[color:var(--cd-doux)]"
          : "rounded-full bg-[linear-gradient(135deg,var(--cd-brique-fonce),var(--cd-brique))] text-white",
        alerte && "ring-3 ring-[color:var(--cd-ambre)] ring-offset-2 ring-offset-white",
        className,
      )}
    >
      <span aria-hidden="true">{initiales(nom)}</span>
    </span>
  );
}

/** Avatars qui se chevauchent ; `alerte` est le nom mis devant avec l'anneau ambre. */
export function PileAvatars({
  noms,
  entreprise,
  taille = 36,
  alerte,
}: {
  noms: ReadonlyArray<string>;
  entreprise?: boolean;
  taille?: number;
  alerte?: string;
}): React.ReactElement {
  return (
    <span className="flex">
      {noms.map((nom, i) => (
        <Avatar
          key={`${nom}-${i}`}
          nom={nom}
          taille={taille}
          {...(entreprise ? { entreprise: true } : {})}
          className={cn(
            "ring-2",
            nom === alerte ? "z-[1] ring-[color:var(--cd-ambre)]" : "ring-white",
            i > 0 && "-ml-1.5",
          )}
        />
      ))}
    </span>
  );
}
