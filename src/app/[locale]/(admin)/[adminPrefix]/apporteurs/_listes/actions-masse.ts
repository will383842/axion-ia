"use server";

/**
 * Console V10, liste des apporteurs : classer ou remettre plusieurs dossiers jamais signés.
 *
 * Chaque ligne est contrôlée puis exécutée par l'action UNITAIRE de la fiche (même garde, même
 * ligne de journal). Administrateurs seulement. Une ligne refusée reste telle quelle.
 */

import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { ActionMasseRefusee, executerEnMasse, phraseRapportMasse } from "@/lib/admin/actions-masse";
import { prisma } from "@/lib/prisma";
import {
  remettreDansLeReseauAction,
  retirerDuReseauAction,
} from "@/features/apporteurs-reseau/actions-retrait";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { MOTIF_MAX, MOTIF_MIN, retraitDe } from "@/features/apporteurs-reseau/retrait";
import { peutEngager } from "@/server/auth/habilitations";
import {
  STATUTS_GROUPABLES,
  codeDeRefus,
  gesteDeLOnglet,
  type CodeRefus,
  type GesteMasse,
} from "@/components/admin/apporteurs/v10/masse-liste";

import { requeteDeVue } from "./vues";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const champ = (fd: FormData, nom: string, max: number): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

async function garde(geste: GesteMasse, id: string): Promise<CodeRefus | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id },
    select: {
      statut: true,
      effaceLe: true,
      signeParApporteurAt: true,
      signeParSocieteAt: true,
    },
  });
  if (!a) return "introuvable";
  if (a.effaceLe) return "efface";
  if (a.signeParApporteurAt || a.signeParSocieteAt || !STATUTS_GROUPABLES.includes(a.statut))
    return "engage";
  const classe = (await retraitDe(id)) !== null;
  if (geste === "classer") return classe ? "deja" : null;
  return classe ? null : "pas_classe";
}

export async function executerActionGroupee(fd: FormData): Promise<void> {
  const prefixe = champ(fd, "adminPrefix", 100);
  if (!/^[A-Za-z0-9_-]+$/.test(prefixe)) return;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${prefixe}/login`);
  const role = (session.user as { role?: string }).role ?? "";
  // Le même droit que le geste à l'unité.
  if (!consoleV10Active() || !peutEngager(role, "facturer")) return;

  const onglet = champ(fd, "onglet", 20);
  const geste = gesteDeLOnglet(onglet);
  if (!geste) return;

  const q = (new URLSearchParams(champ(fd, "requete", 600)).get("q") ?? "").slice(0, 100);
  const page = champ(fd, "page", 6);

  const retour = (ok: boolean, message: string, refus = ""): never =>
    redirect(
      `/fr/${prefixe}/apporteurs?${new URLSearchParams({
        onglet,
        ...Object.fromEntries(new URLSearchParams(requeteDeVue(champ(fd, "requete", 600)))),
        ...(q ? { q } : {}),
        ...(/^[1-9]\d{0,4}$/.test(page) && page !== "1" ? { page } : {}),
        groupe: ok ? "ok" : "erreur",
        message,
        ...(refus ? { refus } : {}),
      }).toString()}`,
    );

  const motif = champ(fd, "motif", MOTIF_MAX + 1);
  if (geste === "classer" && (motif.length < MOTIF_MIN || motif.length > MOTIF_MAX))
    retour(false, `Indiquez le motif du classement (${MOTIF_MIN} à ${MOTIF_MAX} caractères).`);
  if (fd.get("compris") !== "oui")
    retour(false, "Cochez la case de confirmation : rien n'a été modifié.");

  const ids = fd
    .getAll("ids")
    .filter((v): v is string => typeof v === "string" && UUID.test(v))
    .map((v) => v.toLowerCase());

  let rapport;
  try {
    rapport = await executerEnMasse({
      action: geste === "classer" ? "classer_dossiers" : "remettre_dossiers",
      ids,
      garde: (id) => garde(geste, id),
      executer: async (id) => {
        const r =
          geste === "classer"
            ? await retirerDuReseauAction({ apporteurId: id, motif })
            : await remettreDansLeReseauAction({ apporteurId: id });
        if (!r.ok) throw new Error("refus");
      },
    });
  } catch (err) {
    if (!(err instanceof ActionMasseRefusee)) throw err;
    return retour(false, err.message);
  }
  retour(
    rapport.faits.length > 0,
    phraseRapportMasse(rapport),
    rapport.refuses.map((r) => `${r.id}.${codeDeRefus(r.motif)}`).join(","),
  );
}
