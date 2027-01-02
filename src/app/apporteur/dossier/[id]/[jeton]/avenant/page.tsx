// La page d'acceptation de l'avenant dans l'espace apporteur (lot S2, PR 2512).
//
// `/apporteur/dossier/<apporteurId>/<jeton>/avenant` : même garde de jeton que l'espace.
//   · lien faux, révoqué, dossier inconnu, retiré, résilié ou non « signé » → 404 neutre ;
//   · aucun avenant (ou un avenant retiré) → « Aucune mise à jour ne vous attend. » ;
//   · avenant « propose » → l'avenant personnalisé (version signée, date, empreinte SHA-256),
//     le tableau des changements, le texte complet de la version cible (`ContratLisible`), les 2 cases de
//     l'article 7 et les deux boutons ;
//   · déjà répondu (accepte, enregistre, decline) → l'état, sans formulaire.
//
// Rendu à la demande (`force-dynamic`), jamais au build : `lireDossierParLien` refuse
// lui-même la base factice (`stub.invalid`, `AGENTS.md`). La date d'effet n'est PAS fixée
// ici : c'est l'enregistrement par Will en console (lot S3).

import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { pageFermee } from "../_v10/dernieres/PageFermee";
import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { empreinte, texteDuContrat } from "@/features/apporteurs-reseau/contrat-pdf";
import {
  dateHeureParis,
  etatDeLaPage,
  valeursDuContrat,
} from "@/features/apporteurs-reseau/signature-regles";

import { Coquille, EcranEtat } from "../Coquille";
import { ContratLisible } from "../ContratLisible";
import { RetourEspace } from "../RetourEspace";
import { TEXTES } from "../textes";
import {
  resumeCeQuiChange,
  VERSIONS_TEXTE_COMPLET_AFFICHABLE,
} from "@/features/apporteurs-reseau/avenant/resume-changements";
import { CASES_AVENANT_2_11 } from "@/features/apporteurs-reseau/avenant/texte-avenant-2-11";
import { CASES_AVENANT_2_12 } from "@/features/apporteurs-reseau/avenant/texte-avenant-2-12";
import {
  lireAvenantDeuxEnVigueur,
  lireAvenantUnEnVigueur,
  lireCheminDesAvenants,
  remplirAvenantAccepte,
} from "@/features/apporteurs-reseau/avenant/acceptation";
import { casesAvenant2_13 } from "@/features/apporteurs-reseau/avenant/texte-avenant-2-13";
import {
  CONTRAT_V2_11_MARKDOWN,
  CONTRAT_VERSION_2_11,
} from "@/features/apporteurs-reseau/contrat-v2-11";
import {
  CONTRAT_V2_12_MARKDOWN,
  CONTRAT_VERSION_2_12,
} from "@/features/apporteurs-reseau/contrat-v2-12";
import {
  CONTRAT_V2_13_MARKDOWN,
  CONTRAT_VERSION_2_13,
} from "@/features/apporteurs-reseau/contrat-v2-13";
import { contrat2_11Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-11";
import { contrat2_12Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-12";
import { contrat2_13Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-13";
import { ficheEnService } from "@/features/apporteurs-reseau/avenant/fiche-acceptee";
import { AcceptationAvenant } from "./AcceptationAvenant";
import { Bandeau } from "../_v10/dernieres/Bandeau";
import { CadreMenu } from "../_v10/dernieres/CadreMenu";
import { partagerResume } from "../_v10/dernieres/affichage";
import { CartesResume, EncadreMoinsFavorable } from "../_v10/dernieres/Cartes";
import { EtatAvenantV10 } from "../_v10/dernieres/EtatAvenant";
import { Repli } from "../_v10/dernieres/Repli";
import { reponsesAvenant } from "../_v10/dernieres/ReponseAvenant";
import { Bouclier, Contrat } from "../_v10/blocs/dessins";
import { jourEnLettres, jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";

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
  ligne: (v: string) =>
    `Vous avez signé la version actuelle ; nous vous proposons la version ${v}. Vous pouvez l'accepter, ou garder votre version actuelle : cela n'a aucune conséquence.`,
  /** Avenant n° 4 : refuser a UNE conséquence, celle de son article 8.3. */
  ligneQuatre:
    "Vous avez signé la version actuelle ; nous vous proposons la version 2.13. Vous pouvez l'accepter, ou garder votre version actuelle : ce n'est pas une faute. La seule conséquence : les challenges publiés après votre refus ne s'appliquent pas à vous (article 8.3 de l'avenant).",
  ficheTitre: "La fiche des commissions jointe",
  ficheLien: "Ouvrir la fiche des commissions (PDF)",
  ceQuiChange: "Ce qui change",
  resumeNote: "En cas de différence avec ce résumé, le texte complet ci-dessous s'applique.",
  versionActuelle: "Votre version actuelle",
  proposeeLe: "Proposée le",
  empreinte: "Empreinte SHA-256 du texte de l'avenant",
  /** Avenant n° 2 : le même code, sans mot technique. */
  empreinteSimple: "Code qui identifie ce texte",
  changements: "Les changements",
  aucunePastille: "Votre contrat",
  aucune: "Aucune mise à jour ne vous attend.",
  aucuneLigne: "Rien à faire de votre côté : votre contrat actuel continue de s'appliquer.",
  contratComplet: (v: string) => `Le contrat version ${v} (texte complet)`,
} as const;

export default async function AvenantPage({ params }: PageProps) {
  const { id, jeton } = await params;
  const dossier = await lireDossierOuAccueil(id, jeton);
  if (!dossier) notFound();
  // Retiré du réseau (restreint) ou non signé : aucune acceptation (résilié : plus de lien).
  // Restreint avec de l'argent en jeu : le lien marche, l'accueil dit ce qui reste ouvert.
  if (dossier.restreint) redirect(`/apporteur/dossier/${dossier.id}/${jeton}`);
  if (etatDeLaPage(dossier.statut) !== "signe") {
    return pageFermee(jeton, dossier, "documents");
  }

  const avenant = await prisma.apporteurAvenant.findFirst({
    where: { apporteurId: dossier.id },
    orderBy: { numero: "desc" },
  });
  const titre = TEXTES.bonjour(dossier.prenom);
  const styleB = espaceV10Pour(dossier.id);
  const dessus = {
    id: dossier.id,
    jeton,
    prenom: dossier.prenom,
    signeLe: dossier.signeParSocieteAt,
  };

  // Aucun avenant, ou un avenant retiré : rien à accepter. On le dit : la personne arrive souvent
  // par le bouton d'un ancien e-mail, et un 404 lui fait croire son lien perdu.
  if (!avenant || avenant.statut === "retire") {
    if (styleB)
      return (
        <EtatAvenantV10
          {...dessus}
          fond="sable"
          pastille={AVENANT.aucunePastille}
          titre={AVENANT.aucune}
          ligne={AVENANT.aucuneLigne}
          dessin={<Contrat />}
        />
      );
    return (
      <Coquille titre={titre} styleB={styleB}>
        <EcranEtat
          pastilleTexte={AVENANT.aucunePastille}
          titre={AVENANT.aucune}
          ligne={AVENANT.aucuneLigne}
        />
        <RetourEspace id={id} jeton={jeton} />
      </Coquille>
    );
  }

  if (avenant.statut === "decline") {
    const ligne =
      avenant.versionCible === CONTRAT_VERSION_2_13
        ? "C'est noté : votre contrat continue de s'appliquer sans changement. La seule conséquence : les challenges publiés après votre refus ne s'appliquent pas à vous. Si vous changez d'avis, écrivez-nous : nous vous proposerons à nouveau la mise à jour."
        : "C'est noté : votre contrat continue de s'appliquer sans changement, et cela n'a aucune conséquence pour vous. Si vous changez d'avis, écrivez-nous : nous vous proposerons à nouveau la mise à jour.";
    if (styleB)
      return (
        <EtatAvenantV10
          {...dessus}
          fond="sable"
          pastille="Version conservée"
          titre="Vous gardez votre version actuelle"
          ligne={ligne}
          dessin={<Contrat />}
        />
      );
    return (
      <Coquille titre={titre} styleB={styleB}>
        <EcranEtat
          pastilleTexte="Version conservée"
          titre="Vous gardez votre version actuelle"
          ligne={ligne}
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
    const suite = avenant.enregistreAt
      ? `Elle prend effet le ${jourEnLettres(jourParisDe(avenant.enregistreAt), true)}.`
      : `Merci. La version ${avenant.versionCible} de votre contrat s'appliquera à partir de la date d'effet qu'Axion-IA.com vous indiquera par e-mail.`;
    // La personne retrouve ce qu'elle a fait : la date et l'heure (Paris) de son acceptation, si elles existent.
    const ligne = avenant.accepteAt
      ? `Vous l'avez accepté le ${dateHeureParis(avenant.accepteAt)}. ${suite}`
      : suite;
    if (styleB)
      return (
        <EtatAvenantV10
          {...dessus}
          fond="vert"
          pastille={enregistre ? "Acceptation enregistrée" : "Acceptation reçue"}
          titre={
            enregistre ? "Votre acceptation est enregistrée" : "Votre acceptation est bien reçue"
          }
          ligne={ligne}
          dessin={<Bouclier />}
        />
      );
    return (
      <Coquille titre={titre} styleB={styleB}>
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

  // Avenant « propose » : l'avenant personnalisé, les changements, le texte de la version cible, les cases.
  // Le texte complet de la version de l'avenant (P0-9), jamais celui d'une autre : sans gabarit fidèle, on le tait.
  // Avenants n° 2 (2.11), n° 3 (2.12) et n° 4 (2.13) : leur texte complet, SEULEMENT interrupteur du contrat
  // allumé ; éteint, rien ne s'accepte (« bientôt disponible »).
  const quatre = avenant.versionCible === CONTRAT_VERSION_2_13;
  const deux = avenant.versionCible === CONTRAT_VERSION_2_11;
  const trois = avenant.versionCible === CONTRAT_VERSION_2_12;
  // Même règle que l'avenant : la date de la grille est celle de l'acceptation, pas celle du jour de lecture.
  const rempliEnAttente = (markdown: string) =>
    texteDuContrat(
      { ...valeursDuContrat(dossier, new Date()), grilleDate: DATE_ACCEPTATION_AVANT_CLIC },
      avenant.versionCible,
      markdown,
    );
  const gabarit = deux
    ? { actif: contrat2_11Actif, markdown: CONTRAT_V2_11_MARKDOWN }
    : trois
      ? { actif: contrat2_12Actif, markdown: CONTRAT_V2_12_MARKDOWN }
      : quatre
        ? { actif: contrat2_13Actif, markdown: CONTRAT_V2_13_MARKDOWN }
        : null;
  const fiche = quatre ? await ficheEnService() : null;
  const texteContrat = gabarit
    ? gabarit.actif() && (!quatre || fiche !== null)
      ? rempliEnAttente(gabarit.markdown)
      : null
    : VERSIONS_TEXTE_COMPLET_AFFICHABLE.includes(avenant.versionCible)
      ? texteDuContrat(valeursDuContrat(dossier, new Date()), avenant.versionCible)
      : null;
  // Sans texte complet affichable, rien ne s'accepte : l'article 5 exige la lecture du texte intégral.
  if (texteContrat === null) {
    if (styleB)
      return (
        <EtatAvenantV10
          {...dessus}
          fond="sable"
          pastille="Bientôt disponible"
          titre="Cette mise à jour n'est pas encore prête à être lue"
          ligne="Rien à faire de votre côté : votre contrat actuel continue de s'appliquer. Nous vous écrirons quand le texte complet pourra être lu et accepté."
          dessin={<Contrat />}
        />
      );
    return (
      <Coquille titre={titre} styleB={styleB}>
        <EcranEtat
          pastilleTexte="Bientôt disponible"
          titre="Cette mise à jour n'est pas encore prête à être lue"
          ligne="Rien à faire de votre côté : votre contrat actuel continue de s'appliquer. Nous vous écrirons quand le texte complet pourra être lu et accepté."
        />
        <RetourEspace id={id} jeton={jeton} />
      </Coquille>
    );
  }
  const resume = resumeCeQuiChange(avenant.versionCible);
  const titreContrat = AVENANT.contratComplet(avenant.versionCible);
  const empreinteLue = empreinte(avenant.texteAvenant);
  // Avenants n° 2 et n° 3 : l'avenant se lit REMPLI au nom de l'apporteur ; la date d'acceptation n'est pas encore connue
  // (page ouverte un jour, acceptée le lendemain) : elle se lit « date de votre acceptation » jusqu'au clic, puis le
  // texte figé dans la preuve porte la vraie date. Le modèle reste celui dont l'empreinte est vérifiée à
  // l'acceptation. Un champ du dossier manquant : le modèle seul.
  const texteAvenantLu = gabarit
    ? avenantRempliOuModele(dossier, {
        ...avenant,
        ...(deux
          ? { avenantUn: await lireAvenantUnEnVigueur(dossier.id) }
          : trois
            ? { avenantDeux: await lireAvenantDeuxEnVigueur(dossier.id) }
            : { chemin: await lireCheminDesAvenants(dossier.id) }),
      })
    : avenant.texteAvenant;
  // La première ligne « # … » est le titre : `ContratLisible` ne connaît pas ce niveau et
  // afficherait le signe. Affichage seulement, aucun mot du texte ne change.
  const [, titreAvenant, corpsAvenant] = /^# (.+)\n([\s\S]*)$/.exec(texteAvenantLu) ?? [
    "",
    null,
    texteAvenantLu,
  ];
  const cases = deux
    ? CASES_AVENANT_2_11
    : trois
      ? CASES_AVENANT_2_12
      : quatre
        ? casesAvenant2_13(avenant.versionDepart)
        : null;

  const identite = (
    <dl className="bg-paper border-border mt-5 grid gap-2 rounded-2xl border p-4 text-[15px]">
      <div className="flex flex-wrap gap-x-2">
        <dt className="text-fg-soft font-semibold">{AVENANT.versionActuelle}</dt>
        <dd className="text-fg font-bold">{avenant.versionDepart}</dd>
      </div>
      <div className="flex flex-wrap gap-x-2">
        <dt className="text-fg-soft font-semibold">{AVENANT.proposeeLe}</dt>
        <dd className="text-fg">{jourEnLettres(jourParisDe(avenant.proposeAt), true)}</dd>
      </div>
      <div>
        <dt className="text-fg-soft font-semibold">
          {gabarit ? AVENANT.empreinteSimple : AVENANT.empreinte}
        </dt>
        <dd className="text-fg mt-1 font-mono text-[13px] break-all">
          {avenant.texteAvenantSha256}
        </dd>
      </div>
    </dl>
  );
  const textesDetail = (
    <>
      <section aria-labelledby="avenant-changements" className="mt-6">
        <h2 id="avenant-changements" className="font-serif text-[22px] font-medium">
          {AVENANT.changements}
        </h2>
        <div className="bg-paper border-border mt-3 rounded-2xl border p-4">
          {titreAvenant ? (
            <h3 className="mb-3 text-center font-serif text-[20px] font-medium">{titreAvenant}</h3>
          ) : null}
          <ContratLisible
            texte={corpsAvenant ?? ""}
            tableauxAuClavier={gabarit !== null}
            alineasSepares={quatre}
          />
        </div>
      </section>

      {texteContrat !== null ? (
        <section aria-labelledby="avenant-contrat-complet" className="mt-6">
          <h2 id="avenant-contrat-complet" className="font-serif text-[22px] font-medium">
            {titreContrat}
          </h2>
          <div
            tabIndex={0}
            role="region"
            aria-label={titreContrat}
            className="bg-paper border-border focus-visible:outline-terracotta mt-3 max-h-[max(55vh,24rem)] overflow-y-auto rounded-2xl border p-4 focus-visible:outline-2"
          >
            <ContratLisible
              texte={texteContrat}
              tableauxAuClavier={gabarit !== null}
              alineasSepares={quatre}
            />
          </div>
        </section>
      ) : null}
    </>
  );
  const ficheLien = (
    <>
      {quatre ? (
        <section aria-labelledby="avenant-fiche" className="mt-6">
          <h2 id="avenant-fiche" className="font-serif text-[22px] font-medium">
            {AVENANT.ficheTitre}
          </h2>
          <a
            href={`/apporteur/dossier/${id}/${jeton}/fiche-commissions?quel=proposee`}
            target="_blank"
            rel="noopener"
            className="text-terracotta-deep focus-visible:outline-terracotta mt-2 inline-flex min-h-[44px] items-center text-[18px] font-bold underline focus-visible:outline-2"
          >
            {AVENANT.ficheLien}
          </a>
        </section>
      ) : null}
    </>
  );
  const textes = (
    <>
      {identite}
      {textesDetail}
    </>
  );
  if (styleB) {
    const { autres, moins } = partagerResume(resume ?? []);
    return (
      <CadreMenu {...dessus} titre={AVENANT.titre}>
        <Bandeau id="avenant-titre" titre={AVENANT.titre} dessin={<Contrat />}>
          <p>{quatre ? AVENANT.ligneQuatre : AVENANT.ligne(avenant.versionCible)}</p>
        </Bandeau>
        {resume ? (
          <section aria-labelledby="avenant-resume" className="sb-pile">
            <h2 id="avenant-resume" className="font-extrabold">
              {AVENANT.ceQuiChange}
            </h2>
            <CartesResume lignes={autres} />
            <EncadreMoinsFavorable lignes={moins} />
            <p className="text-fg-soft">{AVENANT.resumeNote}</p>
          </section>
        ) : null}
        <Repli titre="Lire le texte complet" ouvert={!resume}>
          {textes}
        </Repli>
        {ficheLien}
        <AcceptationAvenant
          id={dossier.id}
          jeton={jeton}
          empreinteLue={empreinteLue}
          {...(fiche ? { ficheLue: fiche.sha256 } : {})}
          version={avenant.versionCible}
          {...(cases ? { cases } : {})}
          nouveau={reponsesAvenant(id, jeton, avenant.versionCible)}
        />
      </CadreMenu>
    );
  }
  return (
    <Coquille titre={titre} styleB={styleB}>
      <section aria-labelledby="avenant-titre">
        <h1
          id="avenant-titre"
          className="font-serif text-[26px] leading-tight font-medium tracking-tight"
        >
          {AVENANT.titre}
        </h1>
        <p className="text-fg-soft mt-2 text-[16px] leading-relaxed">
          {quatre ? AVENANT.ligneQuatre : AVENANT.ligne(avenant.versionCible)}
        </p>

        {identite}
      </section>

      {resume ? (
        <section aria-labelledby="avenant-resume" className="mt-6">
          <h2 id="avenant-resume" className="font-serif text-[22px] font-medium">
            {AVENANT.ceQuiChange}
          </h2>
          <ul className="bg-paper border-border mt-3 list-disc space-y-2 rounded-2xl border p-4 pl-8 text-[18px] leading-snug font-semibold">
            {resume.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <p className="text-fg-soft mt-2 text-[15px]">{AVENANT.resumeNote}</p>
        </section>
      ) : null}

      {textesDetail}

      {ficheLien}

      <div className="mt-6">
        <AcceptationAvenant
          id={dossier.id}
          jeton={jeton}
          empreinteLue={empreinteLue}
          {...(fiche ? { ficheLue: fiche.sha256 } : {})}
          version={avenant.versionCible}
          {...(cases ? { cases } : {})}
        />
      </div>
    </Coquille>
  );
}

/** Ce qui tient lieu de date d'acceptation à l'écran tant que le clic n'est pas fait. */
const DATE_ACCEPTATION_AVANT_CLIC = "date de votre acceptation";

/** Le texte de l'avenant n° 2, 3 ou 4 rempli pour la lecture ; le modèle si un champ du dossier manque (rien n'est inventé). */
function avenantRempliOuModele(
  dossier: Parameters<typeof remplirAvenantAccepte>[0],
  avenant: Parameters<typeof remplirAvenantAccepte>[1],
): string {
  try {
    return remplirAvenantAccepte(dossier, avenant, new Date(), DATE_ACCEPTATION_AVANT_CLIC).texte;
  } catch {
    return avenant.texteAvenant;
  }
}
