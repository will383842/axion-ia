// Classer un message depuis sa fiche : Traité, Archiver, Sans suite, Remettre à traiter.
//
// Le menu « Statut » de la fiche a disparu ; sans ces boutons, on ne pourrait plus classer qu'en
// revenant à la liste. Ce sont les MÊMES actions que sur la ligne de la liste (table des
// transitions). Formulaire serveur : aucun JavaScript client.

import { auth } from "@/auth";
import {
  archiveSubmissionAction,
  classerSansSuiteAction,
  marquerTraiteAction,
  remettreATraiterAction,
  unarchiveSubmissionAction,
} from "@/features/admin-submissions/reply-actions";
import { peutEcrire } from "@/server/auth/habilitations";

const GESTES = {
  traite: { libelle: "Marquer traité", action: marquerTraiteAction },
  archiver: { libelle: "Archiver", action: archiveSubmissionAction },
  desarchiver: { libelle: "Désarchiver", action: unarchiveSubmissionAction },
  "sans-suite": { libelle: "Classer sans suite", action: classerSansSuiteAction },
  remettre: { libelle: "Remettre à traiter", action: remettreATraiterAction },
} as const;
type Geste = keyof typeof GESTES;

interface Props {
  id: string;
  status: string;
  /** Rangée : `archivedAt` posé, ou statut « archived » d'une ligne ancienne. */
  archive: boolean;
  sansSuite: boolean;
}

/** Les mêmes règles que le menu de la ligne : jamais un geste et son contraire à la fois. */
export function gestesProposes({ status, archive, sansSuite }: Omit<Props, "id">): Geste[] {
  return [
    ...(archive || status === "processed" ? [] : (["traite"] as const)),
    archive ? "desarchiver" : "archiver",
    sansSuite ? "remettre" : "sans-suite",
  ];
}

export function GestesClassement({ id, ...etat }: Props): React.ReactElement {
  async function classer(fd: FormData) {
    "use server";
    const session = await auth();
    if (!peutEcrire((session?.user as { role?: string } | undefined)?.role)) {
      throw new Error("forbidden");
    }
    const geste = String(fd.get("geste"));
    if (!Object.hasOwn(GESTES, geste)) throw new Error("geste_inconnu");
    const res = await GESTES[geste as Geste].action(id);
    // Un échec se voit (écran d'erreur de la console) : jamais un bouton muet.
    if (!res.ok) throw new Error(res.message ?? "classement_impossible");
  }

  return (
    <form
      action={classer}
      className="mb-[var(--space-admin-4)] flex flex-wrap items-center gap-[var(--space-admin-3)]"
    >
      {gestesProposes(etat).map((geste) => (
        <button
          key={geste}
          type="submit"
          name="geste"
          value={geste}
          className="admin-button-ghost admin-button-sm"
        >
          {GESTES[geste].libelle}
        </button>
      ))}
    </form>
  );
}
