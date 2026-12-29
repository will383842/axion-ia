// Challenges d'apporteurs — l'état du programme, en lecture seule : réglages, dernier passage,
// étapes en erreur, conditions d'allumage. Aucun bouton n'écrit, aucun nom d'apporteur.
// Éteint (`APPORTEUR_CHALLENGES_PALIERS_ENABLED`) : la page n'existe pas.

import Link from "next/link";
import { notFound } from "next/navigation";

import { ChallengesEteints } from "@/components/admin/apporteurs/challenges/ChallengesEteints";
import { AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import {
  dateEtHeureDeParis,
  JOURS_ETAPES_EN_ERREUR,
  lireEtatProgramme,
  type EtatCondition,
} from "@/features/apporteurs-reseau/challenge-etat-programme";
import { LIBELLE_CONTENEUR } from "@/features/apporteurs-reseau/console/interrupteurs-registre";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { challengesPrimesActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-primes";
import { gardePage } from "@/server/auth/garde-page";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";

import { VueEtat } from "./VueEtat";

export const dynamic = "force-dynamic";

const ETATS: Record<EtatCondition, string> = {
  ok: "Prêt",
  manque: "Manque",
  inconnu: "Non vérifié",
};

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
}

const jourFr = (iso: string) => iso.split("-").reverse().join("/");

export default async function EtatChallengesPage({ params }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  // Les primes peuvent être allumées sans les niveaux : la panne du constat doit rester visible.
  if (!challengesPaliersActifs() && !challengesPrimesActifs()) notFound();
  if (!challengesConsoleActifs()) return <ChallengesEteints />;
  const etat = await lireEtatProgramme();
  const manques = etat.conditions.filter((c) => c.etat !== "ok");

  if (consoleDessinActif()) {
    return (
      <VueEtat base={`/fr/${adminPrefix}/apporteurs/challenges`} etat={etat} libelles={ETATS} />
    );
  }

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link
        href={`/fr/${adminPrefix}/apporteurs/challenges`}
        className="text-[length:var(--text-admin-sm)] underline"
      >
        ← Challenges
      </Link>
      <AdminPageHeader
        title="État du programme"
        description="Lecture seule : cet écran ne change rien."
      />

      <AdminCard as="section">
        <h2 className="font-semibold">Conditions d’allumage</h2>
        <p>
          {manques.length === 0
            ? "Rien ne manque parmi ce que cet écran sait vérifier."
            : `${manques.length} point(s) à régler ou à vérifier.`}
        </p>
        <ul className="mt-[var(--space-admin-3)] flex flex-col gap-[var(--space-admin-3)]">
          {etat.conditions.map((c) => (
            <li key={c.cle} className="break-words">
              <strong>
                {ETATS[c.etat]} : {c.libelle}
              </strong>
              <br />
              <span className="text-[length:var(--text-admin-sm)]">{c.detail}</span>
            </li>
          ))}
        </ul>
      </AdminCard>

      <AdminCard as="section">
        <h2 className="font-semibold">Réglages</h2>
        <ul className="mt-[var(--space-admin-3)] flex flex-col gap-[var(--space-admin-3)]">
          {etat.reglages.map((r) => (
            <li key={r.nom} className="break-words">
              <strong>
                {r.libelle} : {r.actif ? "allumé" : "éteint"}
              </strong>
              <br />
              <span className="text-[length:var(--text-admin-sm)]">
                {r.effet} {r.conteneur ? LIBELLE_CONTENEUR[r.conteneur] : "État lu sur le site."}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] break-words">
          Un réglage ne se change pas ici.{" "}
          <a
            className="underline"
            href="https://github.com/will383842/axion-ia/actions/workflows/coolify-drapeau.yml"
          >
            Ouvrir l’outil de bascule
          </a>
        </p>
      </AdminCard>

      <AdminCard as="section">
        <h2 className="font-semibold">Passage quotidien</h2>
        <p>
          {etat.dernierPassage
            ? `Dernier passage sans erreur : ${dateEtHeureDeParis(etat.dernierPassage)}.`
            : "Aucun passage sans erreur connu, ou l’information ne se lit pas."}
        </p>
        {etat.passageEnRetard ? (
          <p>
            <strong>En retard : un passage est attendu chaque jour. Vérifiez le worker.</strong>
          </p>
        ) : null}
        {etat.etapesEnErreur === null ? (
          <p>Les étapes en erreur ne se lisent pas.</p>
        ) : etat.etapesEnErreur.length === 0 ? (
          <p>
            Aucune alerte d’arrêt du passage ou du constat des primes depuis{" "}
            {JOURS_ETAPES_EN_ERREUR} jours.
          </p>
        ) : (
          <ul>
            {etat.etapesEnErreur.map((e) => (
              <li key={e.etape} className="break-words">
                Alerte « {e.etape} » : {e.jours.map(jourFr).join(", ")}
              </li>
            ))}
          </ul>
        )}
      </AdminCard>
    </div>
  );
}
