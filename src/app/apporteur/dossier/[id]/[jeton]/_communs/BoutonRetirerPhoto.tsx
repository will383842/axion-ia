// « Retirer ma photo » dans l'espace actuel (lot 1-F). Composant SERVEUR, sans JavaScript : un dépliant puis un bouton
// de formulaire. Rien n'est rendu en console (lecture seule), hors contrat signé, ni sans photo.

import { prisma } from "@/lib/prisma";

import { estConsole, type ContexteEspace } from "../_vues/contexte";
import { retirerPhotoCommuneAction } from "./retirer-photo-action";

/** Durée pendant laquelle la page confirme un retrait qui vient d'avoir lieu. */
const CONFIRMATION_MS = 2 * 60 * 1000;

async function etatPhoto(dossierId: string): Promise<"presente" | "retiree_a_l_instant" | null> {
  const fiche = await prisma.teamMember.findUnique({
    where: { apporteurReseauId: dossierId },
    select: {
      id: true,
      status: true,
      photoUrl256: true,
      photoEffaceeAt: true,
      erasureRequestedAt: true,
    },
  });
  if (!fiche || fiche.status === "retire" || fiche.photoEffaceeAt || fiche.erasureRequestedAt)
    return null;
  if (fiche.photoUrl256) return "presente";
  const retiree = await prisma.teamMemberPhoto.findFirst({
    where: {
      memberId: fiche.id,
      etat: "retiree",
      retraitOrigine: "personne",
      retireeAt: { gte: new Date(Date.now() - CONFIRMATION_MS) },
    },
    select: { id: true },
  });
  return retiree ? "retiree_a_l_instant" : null;
}

/** Retour d'un retrait qui n'a pas abouti (`?photo=`, liste FERMÉE). */
const MESSAGES_ECHEC: Readonly<Record<string, string>> = {
  echec: "Votre photo n'a pas pu être retirée. Réessayez dans quelques minutes.",
  emprunt: "Seul l'apporteur peut retirer sa photo.",
};

export async function BoutonRetirerPhoto({
  ctx,
  dossierId,
  sousContrat,
  echec,
}: {
  readonly ctx: ContexteEspace;
  readonly dossierId: string;
  readonly sousContrat: boolean;
  readonly echec?: string | undefined;
}): Promise<React.JSX.Element | null> {
  if (estConsole(ctx) || !sousContrat) return null;
  let etat: Awaited<ReturnType<typeof etatPhoto>>;
  try {
    etat = await etatPhoto(dossierId);
  } catch (e) {
    // Une lecture en échec ne doit pas faire tomber « Mes documents ».
    console.error("[photo] lecture impossible", (e as Error)?.name ?? "inconnue");
    return null;
  }
  if (etat === null) return null;
  if (etat === "retiree_a_l_instant") {
    return (
      <p role="status" className="text-fg-soft mt-6 text-[16px] leading-relaxed">
        Votre photo est retirée.
      </p>
    );
  }
  return (
    <section className="border-border bg-paper mt-6 rounded-2xl border p-5" data-bloc="ma-photo">
      <h2 className="font-serif text-[22px] font-medium">Ma photo</h2>
      {echec !== undefined && Object.hasOwn(MESSAGES_ECHEC, echec) ? (
        <p role="alert" className="text-terracotta-deep mt-2 text-[16px] font-bold">
          {MESSAGES_ECHEC[echec]}
        </p>
      ) : null}
      <details>
        <summary className="text-terracotta-deep mt-1 flex min-h-[48px] cursor-pointer items-center text-[17px] font-bold underline underline-offset-4">
          Retirer ma photo
        </summary>
        <p className="text-fg-soft text-[16px] leading-relaxed">
          Vos initiales remplaceront votre photo. Si elle reste affichée après le retrait, réessayez
          dans quelques minutes.
        </p>
        <form action={retirerPhotoCommuneAction}>
          <input type="hidden" name="id" value={ctx.id} />
          <input type="hidden" name="jeton" value={ctx.jeton} />
          <button
            type="submit"
            className="border-terracotta-deep text-terracotta-deep mt-3 min-h-[48px] rounded-xl border px-5 text-[17px] font-bold"
          >
            Oui, retirer ma photo
          </button>
        </form>
      </details>
    </section>
  );
}
