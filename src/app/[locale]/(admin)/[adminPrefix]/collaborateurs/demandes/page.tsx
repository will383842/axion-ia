/**
 * [E3] Console « Demandes des pages » : suivi pour Will de chaque demande venue d'une page.
 * Lecture seule + deux gestes. Administrateurs seulement ; la garde passe AVANT toute lecture.
 * Server Component, force-dynamic, noindex.
 */
import type { Metadata } from "next";
import Link from "next/link";

import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";
import { prisma } from "@/lib/prisma";
import {
  hhMm,
  jjmm,
  lireDemandesPages,
  LIBELLES_ISSUE,
  type LigneDemandePage,
} from "@/server/equipe/demandes/console";
import { changerIssueForm, noterRappelForm } from "@/server/actions/equipe/demandes";
import { EcranAppels } from "@/components/admin/collaborateurs/FileAppels";
import { FileRappel } from "@/components/admin/collaborateurs/FileRappel";
import { RafraichirFile } from "@/components/admin/collaborateurs/RafraichirFile";
import { lireFileRappel } from "@/server/equipe/demandes/file-rappel";
import {
  CLES_EQUIPE,
  interrupteurEquipeActif,
  lireInterrupteursEquipe,
} from "@/server/equipe/interrupteurs";
import { AffecterDeForce } from "@/components/admin/apporteurs/fiche/AffecterDeForce";
import { lireCollaborateursAffectables } from "@/features/apporteurs-reseau/affectations-console";
import { peutEngager } from "@/server/auth/habilitations";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Demandes des pages | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

type Filtres = { rappel?: string; sansVisio?: string; du?: string; au?: string; page?: string };

function dateOuUndefined(v: string | undefined, finDeJour: boolean): Date | undefined {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
  const d = new Date(`${v}T${finDeJour ? "23:59:59" : "00:00:00"}Z`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export default async function DemandesDesPagesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
  searchParams?: Promise<Filtres>;
}) {
  const { locale, adminPrefix } = await params;
  const filtres = (await searchParams) ?? {};
  const base = `/${locale}/${adminPrefix}`;
  const acces = await gardeLectureEchanges(
    `${base}/login`,
    () => "Les demandes des pages sont réservées aux administrateurs.",
  );
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={base} />;

  const maintenant = new Date();

  // [E10b] Bouton « Affecter à {Prénom} » d'une visio réservée depuis une page : super_admin seulement,
  // interrupteur `equipe.affectation_forcee` allumé. Les autres rôles ne voient aucun bouton.
  const peutAffecter =
    peutEngager(acces.role, "affecter_de_force") &&
    (await interrupteurEquipeActif(CLES_EQUIPE.affectationForcee).catch(() => false));
  const collaborateurs = peutAffecter ? await lireCollaborateursAffectables().catch(() => []) : [];
  const formulaireVisio = (a: NonNullable<LigneDemandePage["affectation"]>) => (
    <AffecterDeForce
      collaborateurs={collaborateurs}
      collaborateurId={a.apporteurId}
      evenementId={a.evenementId}
      personneNom={a.personneNom}
      personneEmail={a.personneEmail}
      titre={`Affecter à ${a.prenom}`}
    />
  );

  // Fenêtre de rappel allumée : la liste devient la file de rappel, triée par urgence.
  // Lot L7 : lien vers le suivi des offres, seulement si l'interrupteur est allumé.
  const gardeOuverte = await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes).catch(() => false);
  const lienSuivi = gardeOuverte ? (
    <p className="mb-4">
      <Link className="underline" href={`${base}/collaborateurs/demandes/suivi`}>
        Suivi des offres de priorité (en cours et à venir)
      </Link>
    </p>
  ) : null;

  const interrupteurs = await lireInterrupteursEquipe([
    CLES_EQUIPE.fenetreRappel,
    CLES_EQUIPE.consoleAppels,
  ]);
  // Écran « À relancer » : un lien seulement si `equipe.console_appels` est allumé.
  const lienRelance = interrupteurs[CLES_EQUIPE.consoleAppels].actif ? (
    <p className="mb-4">
      <Link className="underline" href={`${base}/collaborateurs/demandes/a-relancer`}>
        Clients à relancer
      </Link>
    </p>
  ) : null;
  if (interrupteurs[CLES_EQUIPE.consoleAppels].actif) {
    return (
      <EcranAppels
        base={`${base}/collaborateurs`}
        lienSuivi={
          <>
            {lienSuivi}
            {lienRelance}
          </>
        }
      />
    );
  }
  const fenetreAllumee = interrupteurs[CLES_EQUIPE.fenetreRappel].actif;
  if (fenetreAllumee) {
    let file: Awaited<ReturnType<typeof lireFileRappel>> | null = null;
    let visios: Awaited<ReturnType<typeof lireDemandesPages>>["lignes"] = [];
    try {
      file = await lireFileRappel(maintenant);
      visios = (await lireDemandesPages({}, maintenant)).lignes.filter((l) => l.id === null);
    } catch {
      file = null;
    }
    return (
      <AdminPageShell width="wide">
        <AdminPageHeader
          title="Demandes reçues"
          description="Les messages laissés sur les pages des collaborateurs. Les plus urgents sont en haut."
        />
        <RafraichirFile />
        <p className="mb-4">
          <Link className="underline" href={`${base}/collaborateurs`}>
            ← Retour aux collaborateurs
          </Link>
        </p>
        {lienSuivi}
        {lienRelance}
        {file === null ? (
          <p role="alert">
            La file n&apos;a pas pu être lue. Rechargez la page ; si cela continue, prévenez Claude.
          </p>
        ) : (
          <FileRappel file={file} base={`${base}/collaborateurs`} />
        )}
        {visios.length > 0 ? (
          <section className="mt-8">
            <h2 className="mb-2 text-lg font-semibold">Visios réservées depuis une page</h2>
            <ul className="space-y-1">
              {visios.map((v, i) => (
                <li key={i}>
                  {jjmm(v.recueAt)} à {hhMm(v.recueAt)} — {v.origine} · {v.entreprise} · {v.visio}
                  {peutAffecter && v.affectation ? formulaireVisio(v.affectation) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </AdminPageShell>
    );
  }

  let resultat: Awaited<ReturnType<typeof lireDemandesPages>> | null = null;
  let pages: Array<{ id: string; firstName: string; locationLabel: string | null }> = [];
  try {
    resultat = await lireDemandesPages(
      {
        aRappeler: filtres.rappel === "1",
        sansVisio: filtres.sansVisio === "1",
        du: dateOuUndefined(filtres.du, false),
        au: dateOuUndefined(filtres.au, true),
        memberId: filtres.page || undefined,
      },
      maintenant,
    );
    pages = await prisma.teamMember.findMany({
      where: { status: "publie" },
      select: { id: true, firstName: true, locationLabel: true },
      orderBy: { firstName: "asc" },
      take: 500,
    });
  } catch {
    resultat = null;
  }

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Demandes des pages"
        description="Les messages laissés et les visios réservées depuis les pages des collaborateurs. Tout arrive à Axion-IA.com."
      />
      <p className="mb-4">
        <Link className="underline" href={`${base}/collaborateurs`}>
          ← Retour aux collaborateurs
        </Link>
      </p>
      {lienSuivi}
      {lienRelance}

      <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="rappel" value="1" defaultChecked={filtres.rappel === "1"} />À
          rappeler par Axion-IA.com
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="sansVisio"
            value="1"
            defaultChecked={filtres.sansVisio === "1"}
          />
          Sans visio
        </label>
        <label className="flex flex-col text-sm">
          Du
          <input
            type="date"
            name="du"
            defaultValue={filtres.du}
            className="rounded border px-2 py-1"
          />
        </label>
        <label className="flex flex-col text-sm">
          Au
          <input
            type="date"
            name="au"
            defaultValue={filtres.au}
            className="rounded border px-2 py-1"
          />
        </label>
        <label className="flex flex-col text-sm">
          Page
          <select
            name="page"
            defaultValue={filtres.page ?? ""}
            className="rounded border px-2 py-1"
          >
            <option value="">Toutes</option>
            {pages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.locationLabel ? `${p.firstName} · ${p.locationLabel}` : p.firstName}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="min-h-11 rounded border px-4">
          Filtrer
        </button>
      </form>

      {resultat === null ? (
        <p role="alert">Les demandes n&apos;ont pas pu être lues. Rechargez la page.</p>
      ) : resultat.lignes.length === 0 ? (
        <p>
          Aucune demande pour l&apos;instant. Les messages laissés sur les pages arriveront ici.
        </p>
      ) : (
        <>
          {resultat.nombrePastille > 0 ? (
            <p className="mb-3 font-medium">
              Demande d&apos;une page non rappelée : {resultat.nombrePastille}
            </p>
          ) : null}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="p-2">Reçue le</th>
                  <th className="p-2">Origine</th>
                  <th className="p-2">Page de</th>
                  <th className="p-2">Entreprise</th>
                  <th className="p-2">Rappel souhaité</th>
                  <th className="p-2">E-mail au collaborateur</th>
                  <th className="p-2">E-mail à l&apos;entreprise</th>
                  <th className="p-2">Rappel Axion-IA.com</th>
                  <th className="p-2">Visio</th>
                  <th className="p-2">Déclarée</th>
                  <th className="p-2">Issue</th>
                </tr>
              </thead>
              <tbody>
                {resultat.lignes.map((l, i) => (
                  <tr key={l.id ?? `visio-${i}`} className="border-t align-top">
                    <td className="p-2">
                      {l.id ? (
                        <Link
                          className="underline"
                          href={`${base}/collaborateurs/demandes/${l.id}`}
                        >
                          {jjmm(l.recueAt)} à {hhMm(l.recueAt)}
                        </Link>
                      ) : (
                        <>
                          {jjmm(l.recueAt)} à {hhMm(l.recueAt)}
                        </>
                      )}
                      {l.pastille ? (
                        <span className="ml-2 rounded border px-2 py-0.5 text-xs font-semibold">
                          Demande d&apos;une page non rappelée
                        </span>
                      ) : null}
                    </td>
                    <td className="p-2">
                      {l.origine}
                      {peutAffecter && l.affectation ? formulaireVisio(l.affectation) : null}
                    </td>
                    <td className="p-2">
                      {l.pageDe}
                      {l.apporteurId ? (
                        <div>
                          <Link className="underline" href={`${base}/apporteurs/${l.apporteurId}`}>
                            Dossier apporteur
                          </Link>
                        </div>
                      ) : null}
                    </td>
                    <td className="p-2">{l.entreprise}</td>
                    <td className="p-2">
                      {l.rappelSouhaite === null ? "—" : l.rappelSouhaite ? "oui" : "—"}
                    </td>
                    <td className="p-2">{l.emailCollaborateur}</td>
                    <td className="p-2">{l.emailEntreprise}</td>
                    <td className="p-2">
                      {l.rappelAxion}
                      {l.delaiRappel ? <div className="text-xs">{l.delaiRappel}</div> : null}
                      {l.id && l.rappelAxion === "à faire" ? (
                        <form action={noterRappelForm} className="mt-1 flex gap-2">
                          <input type="hidden" name="demandeId" value={l.id} />
                          <button
                            name="issue"
                            value="joint"
                            className="min-h-11 rounded border px-3"
                          >
                            Joint
                          </button>
                          <button
                            name="issue"
                            value="pas_joint"
                            className="min-h-11 rounded border px-3"
                          >
                            Pas joint
                          </button>
                        </form>
                      ) : null}
                    </td>
                    <td className="p-2">{l.visio}</td>
                    <td className="p-2">
                      {l.declaration ? (
                        <>
                          oui{" "}
                          <Link
                            className="underline"
                            href={`${base}/apporteurs/${l.declaration.apporteurId}`}
                          >
                            Voir la déclaration
                          </Link>
                        </>
                      ) : (
                        l.declaree
                      )}
                    </td>
                    <td className="p-2">
                      {l.id && l.issue ? (
                        <form action={changerIssueForm} className="flex gap-2">
                          <input type="hidden" name="demandeId" value={l.id} />
                          <select
                            name="issue"
                            defaultValue={l.issue}
                            aria-label="Issue"
                            className="min-h-11 rounded border px-2"
                          >
                            {Object.entries(LIBELLES_ISSUE).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                          <button type="submit" className="min-h-11 rounded border px-3">
                            Changer l&apos;issue
                          </button>
                        </form>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </AdminPageShell>
  );
}
