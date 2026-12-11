// La page d'acceptation de l'avenant 2.8 dans l'espace apporteur (lot S2, PR 2512).
//
// `/apporteur/dossier/<apporteurId>/<jeton>/avenant` : même garde de jeton que l'espace.
//   · lien faux, révoqué, dossier inconnu, retiré, résilié ou non « signé » → 404 neutre ;
//   · aucun avenant « propose » (ou un avenant retiré) → 404 neutre ;
//   · avenant « propose » → l'avenant personnalisé (version signée, date, empreinte SHA-256),
//     le tableau des changements, le texte 2.8 complet (`ContratLisible`), les 2 cases de
//     l'article 7 et les deux boutons ;
//   · déjà répondu (accepte, enregistre, decline) → l'état, sans formulaire.
//
// Rendu à la demande (`force-dynamic`), jamais au build : `lireDossierParLien` refuse
// lui-même la base factice (`stub.invalid`, `AGENTS.md`). La date d'effet n'est PAS fixée
// ici : c'est l'enregistrement par Will en console (lot S3).

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { empreinte, texteDuContrat } from "@/features/apporteurs-reseau/contrat-pdf";
import {
  dateFrancaise,
  etatDeLaPage,
  valeursDuContrat,
} from "@/features/apporteurs-reseau/signature-regles";

import { Coquille, EcranEtat } from "../Coquille";
import { ContratLisible } from "../ContratLisible";
import { TEXTES } from "../textes";
import { AcceptationAvenant } from "./AcceptationAvenant";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mise à jour de votre contrat — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

interface PageProps {
  params: Promise<{ id: string; jeton: string }>;
}

const AVENANT = {
  titre: "Une mise à jour de votre contrat vous est proposée",
  ligne:
    "Vous avez signé la version actuelle ; nous vous proposons la version 2.8. Vous pouvez l'accepter, ou garder votre version actuelle : cela n'a aucune conséquence.",
  versionActuelle: "Votre version actuelle",
  proposeeLe: "Proposée le",
  empreinte: "Empreinte SHA-256 du texte de l'avenant",
  changements: "Les changements",
  contrat28: "Le contrat version 2.8 (texte complet)",
} as const;

export default async function AvenantPage({ params }: PageProps) {
  const { id, jeton } = await params;
  const dossier = await lireDossierOuAccueil(id, jeton);
  if (!dossier) notFound();
  // Retiré du réseau (restreint) ou non signé : aucune acceptation (résilié : plus de lien).
  if (dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") {
    notFound();
  }

  const avenant = await prisma.apporteurAvenant.findFirst({
    where: { apporteurId: dossier.id },
    orderBy: { numero: "desc" },
  });
  // Aucun avenant, ou un avenant retiré : rien à accepter.
  if (!avenant || avenant.statut === "retire") notFound();

  const titre = TEXTES.bonjour(dossier.prenom);

  if (avenant.statut === "decline") {
    return (
      <Coquille titre={titre}>
        <EcranEtat
          pastilleTexte="Version conservée"
          titre="Vous gardez votre version actuelle"
          ligne="C'est noté : votre contrat continue de s'appliquer sans changement, et cela n'a aucune conséquence pour vous. Si vous changez d'avis, répondez simplement à notre e-mail : nous vous proposerons à nouveau la mise à jour."
        />
      </Coquille>
    );
  }

  if (avenant.statut === "accepte" || avenant.statut === "enregistre") {
    // « Enregistrée » est réservé à l'enregistrement par Axion-IA (date d'effet posée) :
    // avant, l'acceptation n'est que reçue, et la date d'effet n'est pas acquise. Une fois
    // la date d'effet fixée, seule celle-ci est annoncée : pas de renvoi à un e-mail qui
    // contredirait la date affichée.
    const enregistre = avenant.enregistreAt !== null;
    const ligne = avenant.enregistreAt
      ? `Elle prend effet le ${dateFrancaise(avenant.enregistreAt)}.`
      : "Merci. La version 2.8 de votre contrat s'appliquera à partir de la date d'effet qu'Axion-IA.com vous indiquera par e-mail.";
    return (
      <Coquille titre={titre}>
        <EcranEtat
          pastilleTexte={enregistre ? "Acceptation enregistrée" : "Acceptation reçue"}
          titre={
            enregistre ? "Votre acceptation est enregistrée" : "Votre acceptation est bien reçue"
          }
          ligne={ligne}
          succes
        />
      </Coquille>
    );
  }

  // Avenant « propose » : l'avenant personnalisé, les changements, le texte 2.8, les cases.
  const texteContrat = texteDuContrat(valeursDuContrat(dossier, new Date()), "2.8");
  const empreinteLue = empreinte(avenant.texteAvenant);

  return (
    <Coquille titre={titre}>
      <section aria-labelledby="avenant-titre">
        <h1
          id="avenant-titre"
          className="font-serif text-[26px] leading-tight font-medium tracking-tight"
        >
          {AVENANT.titre}
        </h1>
        <p className="text-fg-soft mt-2 text-[16px] leading-relaxed">{AVENANT.ligne}</p>

        <dl className="bg-paper border-border mt-5 grid gap-2 rounded-2xl border p-4 text-[15px]">
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-fg-soft font-semibold">{AVENANT.versionActuelle}</dt>
            <dd className="text-fg font-bold">{avenant.versionDepart}</dd>
          </div>
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-fg-soft font-semibold">{AVENANT.proposeeLe}</dt>
            <dd className="text-fg">{dateFrancaise(avenant.proposeAt)}</dd>
          </div>
          <div>
            <dt className="text-fg-soft font-semibold">{AVENANT.empreinte}</dt>
            <dd className="text-fg mt-1 font-mono text-[13px] break-all">
              {avenant.texteAvenantSha256}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="avenant-changements" className="mt-6">
        <h2 id="avenant-changements" className="font-serif text-[22px] font-medium">
          {AVENANT.changements}
        </h2>
        <div className="bg-paper border-border mt-3 rounded-2xl border p-4">
          <ContratLisible texte={avenant.texteAvenant} />
        </div>
      </section>

      <section aria-labelledby="avenant-contrat-28" className="mt-6">
        <h2 id="avenant-contrat-28" className="font-serif text-[22px] font-medium">
          {AVENANT.contrat28}
        </h2>
        <div
          tabIndex={0}
          role="region"
          aria-label={AVENANT.contrat28}
          className="bg-paper border-border focus-visible:outline-terracotta mt-3 max-h-[55vh] overflow-y-auto rounded-2xl border p-4 focus-visible:outline-2"
        >
          <ContratLisible texte={texteContrat} />
        </div>
      </section>

      <div className="mt-6">
        <AcceptationAvenant id={dossier.id} jeton={jeton} empreinteLue={empreinteLue} />
      </div>
    </Coquille>
  );
}
