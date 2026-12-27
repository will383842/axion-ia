/**
 * Portail stagiaire — Signature de la feuille d'émargement.
 *
 * URL : /{locale}/portail/emarger/{token}
 *
 * ⚠️ Logée sous `portail/` et NON sous `emargement/` : `emargement/` n'est pas
 * whitelisté par `qualiopi:isolation-check`, alors que `portail/` l'est.
 *
 * Accès : public, par jeton. `force-dynamic` + `noindex` — une feuille
 * d'émargement nominative ne doit jamais être mise en cache ni indexée. La route
 * n'est délibérément PAS déclarée dans `pathnames` : `sitemap.ts` l'y pousserait.
 *
 * Server Component. FR en dur, comme le reste du portail.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { verifierToken } from "@/server/qualiopi/emargement/token-service";
import { lireFeuilleStagiaire } from "@/server/qualiopi/emargement/portail-queries";
import { etatsCreneaux } from "@/server/qualiopi/emargement/creneaux-signables";
import { MENTION_VERSION, mentionComplete } from "@/server/qualiopi/emargement/mentions";
import { getOrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { signerDepuisPortailAction } from "@/server/actions/qualiopi/emargement-public";
import { EmargementForm, type CreneauAffiche } from "@/components/portail/EmargementForm";
import { etiqueter2027 } from "@/components/portail/EtiquetteEmargement2027";
import { emargementParDemiJourneePour } from "@/server/qualiopi/emargement/demi-journee/activation";
import {
  fenetreSignature,
  positionFenetre,
} from "@/server/qualiopi/emargement/demi-journee/fenetre";
import { inscriptionPorteUneAdaptation } from "@/server/qualiopi/emargement/demi-journee/lecture";
import { pageNouvelle } from "@/lib/refonte/choix";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Feuille d'émargement",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ locale: string; token: string }>;
}

/** Message affiché quand le lien ne permet plus de signer. */
function LienInvalide({ titre, detail }: { titre: string; detail: string }) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-16">
      <h1 className="text-lg font-semibold text-gray-900">{titre}</h1>
      <p className="mt-2 text-sm text-gray-600">{detail}</p>
    </div>
  );
}

export default async function EmargerPage({ params }: PageProps) {
  const { token } = await params;

  // Le stub du build SSG ne couvre ni `findUniqueOrThrow` ni les chemins DB de
  // cette page : early-exit obligatoire (contrat ADR 0026).
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) notFound();

  const verif = await verifierToken(token);
  if (!verif.ok) {
    // Motifs différenciés : « votre lien a expiré » est actionnable pour le
    // stagiaire, et n'apprend rien à un attaquant — le jeton n'est pas
    // énumérable, et ces motifs ne sont atteignables qu'après validation du HMAC.
    const messages: Record<string, { titre: string; detail: string }> = {
      expire: {
        titre: "Ce lien a expiré",
        detail:
          "La période de signature de cette session est terminée. Contactez votre organisme de formation pour régulariser votre émargement.",
      },
      revoque: {
        titre: "Ce lien a été désactivé",
        detail:
          "La session a peut-être été annulée ou reportée. Contactez votre organisme de formation.",
      },
    };
    const m = messages[verif.raison] ?? {
      titre: "Lien invalide",
      detail: "Ce lien ne permet pas d'accéder à une feuille d'émargement.",
    };
    // Refonte 2027 : clé « portail » (éteinte = page actuelle, inchangée).
    if (await pageNouvelle("portail", "fr")) {
      const { LienEmargement2027 } = await import("../../_v2027/Ecrans");
      const motif =
        verif.raison === "expire" ? "expire" : verif.raison === "revoque" ? "revoque" : "invalide";
      return <LienEmargement2027 motif={motif} detail={m.detail} />;
    }
    return <LienInvalide titre={m.titre} detail={m.detail} />;
  }

  if (verif.enrollmentId === null) {
    if (await pageNouvelle("portail", "fr")) {
      const { LienEmargement2027 } = await import("../../_v2027/Ecrans");
      return (
        <LienEmargement2027
          motif="sans-inscription"
          detail="Ce lien ne correspond à aucune inscription à une formation collective."
        />
      );
    }
    return (
      <LienInvalide
        titre="Lien invalide"
        detail="Ce lien ne correspond à aucune inscription à une formation collective."
      />
    );
  }

  const identite = await getOrganismeIdentite();
  const feuille = await lireFeuilleStagiaire(verif.enrollmentId, identite.raisonSociale);
  if (feuille === null) notFound();

  // L'instant est résolu ICI, une seule fois : deux appels à `new Date()` dans
  // le rendu pourraient tomber de part et d'autre d'une bascule de demi-journée.
  const maintenant = new Date();
  const etats = new Map(
    etatsCreneaux(feuille.creneaux, maintenant).map((e) => [
      e.id,
      e.signable ? ("signable" as const) : e.motif,
    ]),
  );

  // 🔴 Les mentions sont calculées PAR CRÉNEAU.
  //
  // Elles étaient construites à partir du premier créneau signable et
  // réaffichées telles quelles dans chaque panneau : en ouvrant l'après-midi du
  // 11 juin, le stagiaire lisait « j'atteste avoir suivi la matinée du 10 juin ».
  // La ligne scellée porte `mentionVersion` et prétend prouver ce qui était à
  // l'écran — c'était faux, et devant un contrôle la pièce aurait dit le
  // contraire de ce que le signataire avait lu.
  // QNC L06 — interrupteur `qualiopi.emargement.actif` : une demi-journée
  // terminée et non signée se dit « close » (le serveur la refuserait), et la
  // signature « nom tapé » n'est proposée qu'aux personnes qui ont une
  // adaptation. Éteint : rien ne change à l'écran.
  const parDemiJournee = await emargementParDemiJourneePour(feuille);
  const accessibleAutorise =
    !parDemiJournee || (await inscriptionPorteUneAdaptation(feuille.enrollmentId));
  const prevue = (c: (typeof feuille.creneaux)[number]) => ({
    creneauId: c.id,
    date: c.date,
    demiJournee: c.demiJournee,
    jourHeureDebut: c.jourHeureDebut,
    jourHeureFin: c.jourHeureFin,
  });

  const creneaux: CreneauAffiche[] = feuille.creneaux.map((c) => ({
    id: c.id,
    jourLisible: c.jourLisible,
    demiJourneeLisible: c.demiJourneeLisible,
    horaires: c.horaires,
    formateurNom: c.formateurNom,
    ...(parDemiJournee
      ? (() => {
          const f = fenetreSignature(prevue(c));
          return { horairesDemiJournee: `${f.heureDebut}–${f.heureFin}` };
        })()
      : {}),
    etat:
      parDemiJournee && !c.dejaSigne && positionFenetre(prevue(c), maintenant) === "close"
        ? "clos"
        : (etats.get(c.id) ?? "pas_encore_commence"),
    mentions: mentionComplete(
      {
        formationIntitule: feuille.formationIntitule,
        jourLisible: c.jourLisible,
        demiJourneeLisible: c.demiJourneeLisible,
        horaires: c.horaires,
        organisme: feuille.organisme,
      },
      MENTION_VERSION,
    ),
    mentionVersion: MENTION_VERSION,
  }));

  // Refonte 2027 : même formulaire (signature, jeton, action, mentions inchangés), posé dans le nouveau châssis.
  const habillage2027 = await pageNouvelle("portail", "fr");
  const formulaire = (
    <EmargementForm
      token={token}
      stagiaireNom={feuille.stagiaireNom}
      formationIntitule={feuille.formationIntitule}
      organisme={feuille.organisme}
      creneaux={habillage2027 ? creneaux.map(etiqueter2027) : creneaux}
      accessibleAutorise={accessibleAutorise}
      v2027={habillage2027}
      signerAction={signerDepuisPortailAction}
    />
  );

  if (habillage2027) {
    const { FeuilleEmargement2027 } = await import("../../_v2027/Ecrans");
    return <FeuilleEmargement2027>{formulaire}</FeuilleEmargement2027>;
  }
  return formulaire;
}
