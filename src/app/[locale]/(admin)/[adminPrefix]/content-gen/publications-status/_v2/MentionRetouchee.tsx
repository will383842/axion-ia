import { formatDateFrShort } from "@/lib/format-date-fr";

/** Mention « Retouchée le… » d'une fiche du rattrapage ; rien si la fiche n'a jamais été retouchée. */
export function MentionRetouchee({ retoucheLe }: { retoucheLe: string | null }) {
  if (!retoucheLe) return null;
  return (
    <>
      <br />
      <span className="admin-meta-small">
        Retouchée le {formatDateFrShort(new Date(retoucheLe))} · déjà chargée
      </span>
    </>
  );
}
