"use server";

/**
 * Lot L7 : seule action serveur exposée du suivi des gardes. Un fichier « use server » n'exporte que des fonctions
 * async : les règles (motif, délai) et les gestes avec horloge injectable sont dans
 * `@/server/equipe/demandes/suivi-gestes`, hors de portée d'un appel forgé.
 */
import { redirect } from "next/navigation";

import {
  derogerDemande,
  fausseDeclarationDemande,
  leverBlocageDemande,
  rienASignalerDemande,
} from "@/server/equipe/demandes/suivi-gestes";

// ── Enveloppes de formulaire : on revient sur la page avec le résultat dans l'adresse ──────────────────────────

const GESTES = {
  deroger: derogerDemande,
  rien: rienASignalerDemande,
  fausse: fausseDeclarationDemande,
  lever: leverBlocageDemande,
} as const;

/** Seule une adresse du suivi, relative, est acceptée : jamais de redirection vers l'extérieur. */
function retourSur(brut: FormDataEntryValue | null): string {
  const s = typeof brut === "string" ? brut : "";
  return /^\/[a-z]{2}\/[A-Za-z0-9_-]+\/collaborateurs\/demandes\/suivi(\?[A-Za-z0-9_=&-]*)?$/.test(
    s,
  )
    ? s.split("?")[0]!
    : "/";
}

export async function gesteSuiviForm(formData: FormData): Promise<void> {
  const geste = String(formData.get("geste") ?? "");
  const retour = retourSur(formData.get("retour"));
  const fn = (GESTES as Record<string, (typeof GESTES)[keyof typeof GESTES]>)[geste];
  const r = fn
    ? await fn(String(formData.get("demandeId") ?? ""), String(formData.get("motif") ?? ""))
    : ({ ok: false, erreur: "Geste inconnu." } as const);
  const query = new URLSearchParams({ resultat: r.ok ? "ok" : "refus" });
  redirect(`${retour}?${query.toString()}`);
}
