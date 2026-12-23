// Jeton inconnu : la page garde son `notFound()` (statut 404, logique inchangée) ; seul l'habillage est propre à la
// vérification, au lieu de la 404 générale du site qui ne disait pas quoi faire du document.
import type { Metadata } from "next";

import LocaleNotFound from "../../not-found";
import { REFONTE, type ChoixRefonte } from "@/lib/refonte/pages";

export const metadata: Metadata = {
  title: "Document introuvable",
  robots: { index: false, follow: false },
  alternates: {},
};

export default async function AttestationIntrouvable() {
  // Clé seule (constante de build), comme la 404 générale : aucune lecture de cookie dans un rendu d'erreur.
  if ((REFONTE.pages["verifier-attestation"] as ChoixRefonte) === "nouvelle") {
    const { Introuvable2027 } = await import("./_v2027/Introuvable");
    return <Introuvable2027 />;
  }
  return <LocaleNotFound />;
}
