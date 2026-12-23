/**
 * [E3] Fiche d'une demande venue d'une page : journal daté, message de l'entreprise, et
 * « Avant de rappeler » (demandes antérieures de la même entreprise). Lecture seule.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";
import { BlocAppel } from "@/components/admin/collaborateurs/BlocAppel";
import { AffecterDeForce } from "@/components/admin/apporteurs/fiche/AffecterDeForce";
import {
  lireAffectationDeLaDemande,
  lireCollaborateursAffectables,
} from "@/features/apporteurs-reseau/affectations-console";
import { peutEngager } from "@/server/auth/habilitations";
import { lireBlocAppel } from "@/server/equipe/demandes/bloc-appel";
import { hhMm, jjmm, lireDemande } from "@/server/equipe/demandes/console";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Demande d'une page | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

export default async function FicheDemandePage({
  params,
}: {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string; id: string }>;
}) {
  const { locale, adminPrefix, id } = await params;
  const base = `/${locale}/${adminPrefix}`;
  const acces = await gardeLectureEchanges(
    `${base}/login`,
    () => "Les demandes des pages sont réservées aux administrateurs.",
  );
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={base} />;

  const fiche = await lireDemande(id, new Date());
  if (!fiche) notFound();
  const { ligne } = fiche;

  // [E10b] Journal : « Attribuée par affectation le … : {motif} ». Formulaire : super_admin seulement,
  // interrupteur allumé, et tant que la demande n'a pas déjà donné lieu à une affectation.
  const affectation = await lireAffectationDeLaDemande(id).catch(() => null);
  const journal = affectation
    ? [
        ...fiche.journal,
        {
          quand: affectation.creeAt,
          texte: `Attribuée par affectation le ${jjmm(affectation.creeAt)} : ${affectation.motif}`,
        },
      ].sort((a, b) => a.quand.getTime() - b.quand.getTime())
    : fiche.journal;
  const peutAffecter =
    peutEngager(acces.role, "affecter_de_force") &&
    (await interrupteurEquipeActif(CLES_EQUIPE.affectationForcee).catch(() => false));
  const collaborateurs =
    peutAffecter && !affectation ? await lireCollaborateursAffectables().catch(() => []) : [];

  // Bloc « Appel » (#appel) : même garde d'accès que la fiche ; rien n'est lu si l'interrupteur est éteint.
  const blocAppelOuvert = await interrupteurEquipeActif(CLES_EQUIPE.consoleAppels).catch(
    () => false,
  );
  const blocAppel = blocAppelOuvert ? await lireBlocAppel(id).catch(() => null) : null;
  // La question à l'apporteur part par e-mail : son bouton suit l'interrupteur des e-mails de suivi.
  const questionOuverte =
    blocAppel !== null &&
    (await interrupteurEquipeActif(CLES_EQUIPE.emailsDemandeAppel).catch(() => false));

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title={`Demande de ${ligne.entreprise}`}
        description={`Reçue le ${jjmm(ligne.recueAt)} à ${hhMm(ligne.recueAt)} · page de ${ligne.pageDe}`}
      />
      <p className="mb-4 flex gap-4">
        <Link className="underline" href={`${base}/collaborateurs/demandes`}>
          ← Retour aux demandes
        </Link>
        <Link className="underline" href={`${base}/submissions/${fiche.submissionId}`}>
          Voir la demande
        </Link>
      </p>

      {fiche.quiAppelle ? <p className="mb-6 font-medium">{fiche.quiAppelle}</p> : null}

      <section className="mb-6">
        <h2 className="mb-2 text-lg font-semibold">Message de l&apos;entreprise</h2>
        <p className="whitespace-pre-wrap">{fiche.message ?? "Aucun message."}</p>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-lg font-semibold">Journal</h2>
        <ul className="space-y-1">
          {journal.map((j, i) => (
            <li key={i}>
              {jjmm(j.quand)} à {hhMm(j.quand)} — {j.texte}
            </li>
          ))}
        </ul>
      </section>

      {blocAppelOuvert ? (
        blocAppel ? (
          <BlocAppel donnees={blocAppel} role={acces.role} questionOuverte={questionOuverte} />
        ) : (
          <section id="appel" className="mb-6">
            <h2 className="mb-2 text-lg font-semibold">Appel</h2>
            <p role="alert">Le journal des appels n&apos;a pas pu être lu. Rechargez la page.</p>
          </section>
        )
      ) : null}

      {peutAffecter && (affectation || collaborateurs.length > 0) ? (
        <AffecterDeForce
          enTete="Attribuer cette entreprise"
          dejaAttribuee={Boolean(affectation)}
          collaborateurs={collaborateurs}
          {...(fiche.apporteurId ? { collaborateurId: fiche.apporteurId } : {})}
          {...(fiche.siret ? { siret: fiche.siret } : {})}
          demandeId={id}
        />
      ) : null}

      <section>
        <h2 className="mb-2 text-lg font-semibold">Avant de rappeler</h2>
        {fiche.anterieures.length === 0 ? (
          <p>Aucune demande antérieure pour cette entreprise.</p>
        ) : (
          <ul className="space-y-1">
            {fiche.anterieures.map((a, i) => (
              <li key={i}>
                {jjmm(a.quand)} — {a.texte}
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminPageShell>
  );
}
