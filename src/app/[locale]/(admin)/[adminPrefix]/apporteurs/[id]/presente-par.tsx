// Console, fiche d'un apporteur : « Présenté par », en LECTURE seule (challenges « Présenter un contact »).
// Le nom du présentateur n'est lu que pour un rôle qui voit les noms de la fiche : l'appelant le vérifie.

import Link from "next/link";

import { AdminCard } from "@/components/admin/ui";
import { challengesCooptationActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-cooptation";
import { MOTIF_AUTO_PRESENTATION } from "@/features/apporteurs-reseau/presentation-lien";
import { capturerException } from "@/lib/observability/sentry-capture";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

const SOURCES: Record<string, string> = {
  lien: "lien personnel suivi",
  champ: "code saisi à la candidature",
  console: "saisie en console",
};

export type PresenteParVu =
  | { readonly etat: "erreur" }
  | { readonly etat: "aucun" }
  /** Lien coupé pour un autre motif (demande d'effacement) : ni nom, ni motif. */
  | { readonly etat: "coupe" }
  | {
      readonly etat: "connu";
      readonly presentateur: { readonly id: string; readonly nom: string } | null;
      readonly source: string;
      readonly ecarte: boolean;
    };

/** `null` : réglage éteint, ou rôle qui ne voit pas les noms — rien n'est lu et rien n'est affiché. */
export async function lirePresentePar(
  apporteurId: string,
  voitNoms: boolean,
): Promise<PresenteParVu | null> {
  if (!voitNoms || !challengesCooptationActifs()) return null;
  try {
    const lien = await prisma.presentationContact.findUnique({
      where: { presenteId: apporteurId },
      select: { presentateurId: true, source: true, coupeLe: true, coupeMotif: true },
    });
    if (!lien) return { etat: "aucun" };
    if (lien.coupeLe && lien.coupeMotif !== MOTIF_AUTO_PRESENTATION) return { etat: "coupe" };
    const p = lien.presentateurId
      ? await prisma.apporteurReseau.findUnique({
          where: { id: lien.presentateurId },
          select: { id: true, prenom: true, nom: true },
        })
      : null;
    const nom = p
      ? [p.prenom, p.nom]
          .map((v) => decryptPii(v) ?? "")
          .join(" ")
          .trim()
      : "";
    return {
      etat: "connu",
      presentateur: p ? { id: p.id, nom: nom || "Nom indisponible" } : null,
      source: SOURCES[lien.source] ?? lien.source,
      ecarte: lien.coupeLe !== null,
    };
  } catch (err) {
    capturerException(err, { tags: { action: "apporteurs", step: "presentation-console" } });
    return { etat: "erreur" };
  }
}

export function PresentePar({ vu, base }: { vu: PresenteParVu; base: string }) {
  return (
    <AdminCard>
      <h2 className="mb-[var(--space-admin-2)] font-semibold">Présenté par</h2>
      {vu.etat === "erreur" ? (
        <p role="alert">Lecture impossible pour le moment : rechargez la page.</p>
      ) : vu.etat === "aucun" ? (
        <p>Aucune présentation enregistrée pour cette fiche.</p>
      ) : vu.etat === "coupe" ? (
        <p>Le lien de présentation de cette fiche a été coupé : il ne compte plus.</p>
      ) : (
        <div className="flex flex-col gap-[var(--space-admin-2)]">
          <p className="break-words">
            {vu.presentateur ? (
              <Link className="underline" href={`${base}/${vu.presentateur.id}`}>
                {vu.presentateur.nom}
              </Link>
            ) : (
              "Apporteur dont la fiche n'existe plus"
            )}
            {` · ${vu.source}`}
          </p>
          {vu.ecarte ? (
            <p>Présentation écartée : les deux fiches portent une même coordonnée.</p>
          ) : (
            <p>
              Ce lien ne crée pas de part de commission. La part demande que l&apos;apporteur qui
              présente ait donné à Axion-IA.com le nom et l&apos;adresse e-mail de cette personne,
              en disant qu&apos;il en est le parrain, avant qu&apos;elle signe son contrat (article
              4.6).
            </p>
          )}
        </div>
      )}
    </AdminCard>
  );
}
