// « Voir son espace » : l'espace d'un apporteur tel qu'il le voit, en LECTURE SEULE
// (plan ACCES-ESPACE-APPORTEUR, lot 6).
//
// `/fr/<adminPrefix>/apporteurs/<id>/espace[/<onglet>]` — serveur, rendu à la demande.
//   1. session + rôle : `peutVoirEspaceApporteur`, AVANT toute lecture ;
//   2. onglet connu, sinon 404 ; id UUID, sinon 404 ;
//   3. `lireEspacePourConsole(id)` : absent → 404 ; fermé → écran dédié ; ouvert → l'onglet ;
//   4. une trace d'audit (`apporteur_reseau.espace_consulte`) à chaque ouverture, même fermée.
// Aucun jeton n'est fabriqué ni lu, aucun formulaire, aucune action : la seule écriture est
// la trace d'audit, qui ne bloque jamais.

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { auth } from "@/auth";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { BandeauLectureSeule } from "@/components/admin/apporteurs/espace/BandeauLectureSeule";
import { EspaceFerme } from "@/components/admin/apporteurs/espace/EnveloppeConsole";
import { OngletConsole } from "@/components/admin/apporteurs/espace/OngletConsole";
import {
  estKitReseaux,
  ongletDepuisSegments,
} from "@/components/admin/apporteurs/espace/onglets-console";
import { MOTIF_REFUS_ESPACE } from "@/components/admin/apporteurs/espace/textes-console";
import { lireEspacePourConsole } from "@/features/apporteurs-reseau/donnees";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { prisma } from "@/lib/prisma";
import { gardePage } from "@/server/auth/garde-page";
import { peutVoirEspaceApporteur } from "@/server/auth/habilitations";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Espace de l'apporteur (lecture seule) — Axion-IA",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PageProps {
  params: Promise<{
    locale?: string;
    adminPrefix: string;
    id: string;
    onglet?: string[] | undefined;
  }>;
  searchParams: Promise<{ [cle: string]: string | string[] | undefined }>;
}

export default async function EspaceApporteurConsolePage({ params, searchParams }: PageProps) {
  const { adminPrefix, id, onglet: segments } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  // Rien n'est lu avant ce contrôle : `editor` et `reader` ne voient pas les données personnelles.
  if (!peutVoirEspaceApporteur(acces.role)) {
    return <AccesRefuse motif={MOTIF_REFUS_ESPACE} retourHref={`/fr/${adminPrefix}`} />;
  }
  const onglet = ongletDepuisSegments(segments);
  if (!onglet) notFound();
  if (!UUID.test(id)) notFound();

  const espace = await lireEspacePourConsole(id);
  if (espace.etat === "absent") notFound();

  // UNE seule valeur d'id, issue de la base (jamais la casse du paramètre) : le lien de retour,
  // la base des liens, la trace et toutes les lectures de l'onglet.
  const apporteurId = espace.etat === "ouvert" ? espace.dossier.id : id.toLowerCase();
  const ficheHref = `/fr/${adminPrefix}/apporteurs/${apporteurId}`;
  const base = `${ficheHref}/espace`;

  // Trace d'audit : à chaque ouverture, quel que soit l'état. Jamais bloquante.
  try {
    const session = await auth();
    const auteur = session?.user?.id;
    await prisma.activityLog.create({
      data: {
        adminUserId: auteur && UUID.test(auteur) ? auteur : null,
        action: "apporteur_reseau.espace_consulte",
        targetType: "apporteur_reseau",
        targetId: apporteurId,
        changes: { onglet, role: acces.role },
      },
    });
  } catch (err) {
    signalerErreurReseau("apporteurs-espace:journal", err);
  }

  if (espace.etat === "ferme") {
    return (
      <div className="mx-auto w-full max-w-[1280px] px-[var(--space-admin-6)] py-[var(--space-admin-6)]">
        <BandeauLectureSeule prenom={espace.prenom} nom="" ficheHref={ficheHref} />
        <EspaceFerme prenom={espace.prenom} />
      </div>
    );
  }

  const contenu = await OngletConsole({
    onglet,
    dossier: espace.dossier,
    base,
    mois: (await searchParams).mois,
    kit: estKitReseaux(segments),
  });
  if (!contenu) notFound();

  return (
    <div className="mx-auto w-full max-w-[1280px] px-[var(--space-admin-6)] py-[var(--space-admin-6)]">
      <BandeauLectureSeule
        prenom={espace.dossier.prenom}
        nom={espace.dossier.nom}
        ficheHref={ficheHref}
      />
      {contenu}
    </div>
  );
}
