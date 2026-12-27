"use server";

// Modèles d'e-mails modifiables du réseau d'apporteurs (chantier Kbis, PR 5).
// Accès réservé aux administrateurs, contrôlé ICI (pas seulement à l'écran) : même règle que les
// autres actions de la fiche (`peutEngager(role, "contresigner")`).
// Rien de ce que contient un modèle n'est écrit dans un journal ni envoyé à Sentry.

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import type { ApercuLecteur } from "@/lib/email/apercu-lecteur";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { peutEngager } from "@/server/auth/habilitations";

import { apercuMasque } from "./apercu-masque";
import {
  empreinteApercu,
  enregistrerModele,
  objetDuModele,
  reinitialiserModele,
  texteDuModele,
  validerModele,
} from "./modeles-emails";
import { erreurNeutre } from "./nom-erreur-neutre";

export type RetourModele = { ok: true; message: string } | { ok: false; message: string };
export type RetourApercuModele =
  | { ok: true; sujet: string; apercu: ApercuLecteur; empreinte: string }
  | { ok: false; message: string };

async function adminOuRefus(): Promise<{ id: string } | { refus: string }> {
  const session = await auth();
  if (!session?.user?.id) return { refus: "Session expirée : reconnectez-vous." };
  const role = (session.user as { role?: string }).role ?? "";
  if (!peutEngager(role, "contresigner")) return { refus: "Réservé aux administrateurs." };
  return { id: session.user.id };
}

function rafraichir(): void {
  revalidatePath("/[locale]/(admin)/[adminPrefix]/apporteurs/modeles-emails", "page");
}

/** Aperçu EXACT du modèle saisi, sur une charge d'exemple (aucune donnée réelle, lien inerte). */
export async function apercuModeleAction(input: {
  gabarit: string;
  objet: string;
  texte: string;
}): Promise<RetourApercuModele> {
  const qui = await adminOuRefus();
  if ("refus" in qui) return { ok: false, message: qui.refus };
  const v = validerModele(input.gabarit, input);
  if (!v.ok || !v.modele) return { ok: false, message: v.ok ? "Modèle invalide." : v.message };
  try {
    // L'aperçu remplit les variables avec la charge d'exemple : ces valeurs ne sont jamais enregistrées.
    const rendu = await apercuMasque(
      input.gabarit as Parameters<typeof apercuMasque>[0],
      "fr",
      {
        ...PAYLOAD_EXEMPLE,
        objetLibre: objetDuModele(v.modele, PAYLOAD_EXEMPLE),
        texteLibre: texteDuModele(v.modele, PAYLOAD_EXEMPLE),
      },
      "camille@exemple.invalid",
    );
    return {
      ok: true,
      sujet: rendu.sujet,
      apercu: rendu.apercu,
      empreinte: empreinteApercu(input.gabarit, v.modele),
    };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "modeles-emails", step: "apercu" },
    });
    return { ok: false, message: "L'aperçu n'a pas pu être préparé." };
  }
}

export async function enregistrerModeleAction(input: {
  gabarit: string;
  objet: string;
  texte: string;
  /** Empreinte rendue par l'aperçu : sans elle, ou après une retouche, l'enregistrement est refusé. */
  empreinte?: string;
}): Promise<RetourModele> {
  const qui = await adminOuRefus();
  if ("refus" in qui) return { ok: false, message: qui.refus };
  const v = validerModele(input.gabarit, input);
  if (!v.ok || !v.modele) return { ok: false, message: v.ok ? "Modèle invalide." : v.message };
  if (input.empreinte !== empreinteApercu(input.gabarit, v.modele)) {
    return { ok: false, message: "Ouvrez l'aperçu de ce texte avant de l'enregistrer." };
  }
  try {
    const r = await enregistrerModele(input.gabarit, input, qui.id);
    if (!r.ok) return r;
    rafraichir();
    return {
      ok: true,
      message: `Modèle enregistré : les prochains e-mails l'utiliseront.${r.avertissement ? ` Attention : ${r.avertissement}` : ""}`,
    };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "modeles-emails", step: "enregistrer" },
    });
    return { ok: false, message: "Le modèle n'a pas pu être enregistré. Réessayez." };
  }
}

export async function reinitialiserModeleAction(input: { gabarit: string }): Promise<RetourModele> {
  const qui = await adminOuRefus();
  if ("refus" in qui) return { ok: false, message: qui.refus };
  try {
    const r = await reinitialiserModele(input.gabarit, qui.id);
    if (!r.ok) return r;
    rafraichir();
    return { ok: true, message: "Modèle d'origine rétabli." };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "modeles-emails", step: "reinitialiser" },
    });
    return { ok: false, message: "Le modèle d'origine n'a pas pu être rétabli. Réessayez." };
  }
}
