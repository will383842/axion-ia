// Questionnaire de cadrage EN LIGNE — la page du client (2026-10-01).
//
// `/questionnaire/<questionnaireId>/<jeton>` : le lien que Will met sous un
// bouton de son e-mail, un par projet (et par version du questionnaire).
//
//   · jeton invalide, questionnaire inconnu, clos ou pas en ligne → la MÊME
//     page neutre, statut 404 (`not-found.tsx`) : rien ne dit lequel ;
//   · réponses déjà envoyées → « Vos réponses sont bien arrivées » (ou
//     « Merci, c'est reçu » juste après l'envoi, `?envoye=1`) ;
//   · sinon : le questionnaire, une question par écran (JavaScript), ou un
//     formulaire d'un seul tenant (sans JavaScript).
//
// Rendu à la demande (`force-dynamic`), jamais au build : aucune requête à la
// base pendant `next build` (contrat `stub.invalid`, `AGENTS.md`), et
// `lireQuestionnairePublic` refuse lui-même la base factice.

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { pageNouvelle } from "@/lib/refonte/choix";
import { decouperQuestion } from "@/server/visio/questionnaire-en-ligne/decouper";
import { lireQuestionnairePublic } from "@/server/visio/questionnaire-en-ligne/reponses";
import { Coquille, EcranDeFin } from "./Coquille";
import { QuestionnaireComplet } from "./QuestionnaireComplet";
import { EffacerBrouillon } from "./QuestionnaireEnLigne";
import { insecable } from "./textes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Questionnaire · Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

interface PageProps {
  params: Promise<{ id: string; jeton: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const un = (v: string | string[] | undefined): string | null =>
  typeof v === "string" ? v : Array.isArray(v) ? (v[0] ?? null) : null;

export default async function QuestionnairePage({ params, searchParams }: PageProps) {
  const { id, jeton } = await params;
  const sp = await searchParams;
  const etat = await lireQuestionnairePublic(prisma, id, jeton);
  if (etat.etat === "introuvable") notFound();
  const questionnaireId = id.toLowerCase();

  // Refonte 2027 : châssis et écrans de fin de la maquette (éteint = pages actuelles, inchangées). Le questionnaire
  // lui-même (QuestionnaireComplet) garde son habillage et sa logique.
  const v2027 = await pageNouvelle("questionnaire-client", "fr");
  const { Coquille2027, EcranDeFin2027, SceneOuverte2027 } = v2027
    ? await import("./_v2027/Coquille2027")
    : { Coquille2027: null, EcranDeFin2027: null, SceneOuverte2027: null };
  const Cadre = Coquille2027 ?? Coquille;
  const Fin = EcranDeFin2027 ?? EcranDeFin;

  if (etat.etat === "deja_envoye") {
    return (
      <Cadre>
        {/* Les réponses sont en base : le brouillon local s'efface dès que la
            page le constate — après l'envoi (« Merci ») comme sur tout autre
            appareil ou onglet qui rouvre le lien (« Déjà envoyé »). */}
        <EffacerBrouillon questionnaireId={questionnaireId} />
        <Fin variante={un(sp["envoye"]) === "1" ? "merci" : "deja"} />
      </Cadre>
    );
  }

  const brut = un(sp["erreur"]);
  const erreur = brut === "vide" || brut === "trop" ? brut : null;
  const questions = etat.questions.map((q) => {
    const d = decouperQuestion(q.texte);
    return {
      id: q.id,
      titre: insecable(d.titre),
      aide: d.aide === null ? null : insecable(d.aide),
      puces: d.puces,
    };
  });
  const questionnaire = (
    <QuestionnaireComplet
      questionnaireId={questionnaireId}
      jeton={jeton}
      questions={questions}
      erreur={erreur}
    />
  );
  return (
    <Cadre>
      {/* v2027 : la fiche de préparation à côté du questionnaire, qui porte le nombre de questions. */}
      {SceneOuverte2027 ? (
        <SceneOuverte2027 n={questions.length}>{questionnaire}</SceneOuverte2027>
      ) : (
        questionnaire
      )}
    </Cadre>
  );
}
