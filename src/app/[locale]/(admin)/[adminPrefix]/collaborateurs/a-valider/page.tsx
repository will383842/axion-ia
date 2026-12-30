/**
 * Admin — fiches collaborateurs « à valider » : comparaison côte à côte, accords reçus, indexation
 * prévue, puis décision (brouillon, publier, refuser). Administrateurs seulement ; la garde de
 * lecture passe AVANT toute lecture de base. Server Component, force-dynamic, noindex.
 */
import type { Metadata } from "next";
import Link from "next/link";

import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { PhotoApporteurDecision } from "@/components/admin/collaborateurs/PhotoApporteurDecision";
import {
  CRITERES_PHOTO,
  aAccordPageV2,
  photoBloquePublication,
} from "@/features/apporteurs-reseau/page-equipe-regles";
import { PrecisionsPageForm } from "@/components/admin/collaborateurs/PrecisionsPageForm";
import { CollaborateurForm } from "@/components/admin/collaborateurs/CollaborateurForm";
import { BilanMiseEnLigne } from "@/components/admin/collaborateurs/bilan-mise-en-ligne";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";
import { prisma } from "@/lib/prisma";
import { lireSimilarites } from "@/server/equipe/textes/similarites";
import {
  BlocAmeliorationTextes,
  formaterDollars,
  libelleEtatAmelioration,
  lireAmeliorationsDesFiches,
} from "@/components/admin/collaborateurs/BlocAmeliorationTextes";
import { TEAM_CATEGORIES } from "@/lib/equipe/donnees";
import { VisibleParGoogle } from "@/components/admin/collaborateurs/VisibleParGoogle";
import { ExamenPage } from "@/components/admin/collaborateurs/ExamenPage";
import {
  BlocageAgents,
  PreparationAgents,
} from "@/components/admin/collaborateurs/PreparationAgents";
import { lireBlocagesAgents, lirePreparationsAgents } from "@/server/equipe/chef/lecture-console";
import { lireExamenConsole } from "@/components/admin/collaborateurs/examen-donnees";
import { visibiliteDe } from "@/components/admin/collaborateurs/visibilite-de";
import { ficheInitiale } from "@/components/admin/collaborateurs/fiche-initiale";
import { chargerTextesConsole } from "@/components/admin/collaborateurs/textes-de-la-page-donnees";
import {
  validesSurJustificatif,
  libelleValideSurJustificatif,
} from "@/features/apporteurs-reseau/controle-registre";
import {
  WHERE_PAGES_WEB_A_VALIDER,
  WHERE_PHOTOS_A_VALIDER,
  cleDeFile,
  type CleFileATraiter,
} from "@/server/admin/apporteurs-compteurs-a-traiter";
import { lireReponseQuestionnaire } from "@/lib/equipe/console/reponse-questionnaire";
import { formatDateFr } from "@/lib/format-date-fr";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Fiches à valider | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

const JOUR = (d: Date | string) => formatDateFr(d);

/** JJ/MM/AAAA, heure de Paris. */
const JJMMAAAA = (d: Date | string) =>
  new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/Paris",
  }).format(new Date(d));

type ControleRegistre = { dernierControleAt: Date; etat: string; etatDepuis: Date };

/** Phrase du contrôle périodique du registre (table du contrôle, jamais une lecture en direct). */
function phraseRegistre(c: ControleRegistre | null | undefined, valideLe?: Date | null): string {
  if (c && c.etat === "introuvable" && valideLe) return libelleValideSurJustificatif(valideLe);
  if (!c) return "Registre (SIREN) : aucun contrôle depuis la contresignature.";
  const debut = `Registre (SIREN) : dernier contrôle le ${JJMMAAAA(c.dernierControleAt)}`;
  if (c.etat === "active") return `${debut} — entreprise active.`;
  if (c.etat === "fermee")
    return `${debut} — entreprise fermée depuis le ${JJMMAAAA(c.etatDepuis)}.`;
  return `${debut} — entreprise introuvable.`;
}

/** Première ligne de la liste « Accords » : version de l'accord de publication. */
function phraseAccordPublication(m: {
  publicationConsentAt: Date | null;
  publicationConsentVersion: string | null;
}): string {
  if (aAccordPageV2(m) && m.publicationConsentAt) {
    return `Accord de publication v2 : donné le ${JJMMAAAA(m.publicationConsentAt)}.`;
  }
  return `Accord de publication : version ${m.publicationConsentVersion ?? "inconnue"}. La mise en ligne sera refusée tant que la personne n'a pas donné l'accord v2.`;
}

export default async function AValiderPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
  searchParams?: Promise<{
    precisions?: string;
    fiche?: string;
    examen?: string;
    agents?: string;
    /** Lot IMP-17 : `?file=` des compteurs « À traiter » (pages-web-a-valider | photos-a-valider). */
    file?: string;
  }>;
}) {
  const { locale, adminPrefix } = await params;
  const {
    precisions,
    fiche: ficheConcernee,
    examen: resultatExamen,
    agents: resultatAgents,
    file,
  } = (await searchParams) ?? {};
  const login = `/${locale}/${adminPrefix}/login`;
  const acces = await gardeLectureEchanges(
    login,
    () => "Les fiches collaborateurs sont réservées aux administrateurs.",
  );
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }
  const retour = `/${locale}/${adminPrefix}/collaborateurs`;

  let fiches: Awaited<ReturnType<typeof lire>> | null = null;
  try {
    fiches = await lire(cleDeFile(file));
  } catch {
    fiches = null; // table absente (migration en attente) : dit plus bas.
  }

  const superAdmin = acces.role === "super_admin";
  const examens = new Map(
    await Promise.all(
      (fiches ?? []).map(async ({ m }) => [m.id, await lireExamenConsole(m)] as const),
    ),
  );
  // Lot 5 « Ma page web » : les fiches préparées par l'équipe d'agents IA (aucune ligne tant que l'interrupteur est éteint).
  const preparations = await lirePreparationsAgents(fiches?.map(({ m }) => m.id) ?? []).catch(
    () => new Map<string, never>(),
  );
  const blocages = await lireBlocagesAgents(fiches?.map(({ m }) => m.id) ?? []).catch(
    () => new Map<string, never>(),
  );
  const ameliorations = await lireAmeliorationsDesFiches(fiches?.map(({ m }) => m.id) ?? []);
  // Textes section par section : seulement pour une fiche v2 (CON-1b).
  const textesParFiche = new Map(
    await Promise.all(
      (fiches ?? [])
        .filter(({ m }) => m.questionnaireVersion === "v2")
        .map(async ({ m }) => [m.id, await chargerTextesConsole(m)] as const),
    ),
  );

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Fiches à valider"
        description="Relisez, modifiez si besoin, puis publiez, mettez en brouillon ou refusez. Rien ne se publie tout seul."
      />
      <p className="mb-4">
        <Link className="underline" href={retour}>
          ← Retour aux collaborateurs
        </Link>
      </p>
      <BilanMiseEnLigne />
      <BlocAmeliorationTextes retour={`${retour}/a-valider`} superAdmin={superAdmin} />
      {fiches === null ? (
        <p>Indisponible (migration en attente ?).</p>
      ) : fiches.length === 0 ? (
        <p>Aucune fiche à valider.</p>
      ) : (
        fiches.map(({ m, reponse, registre, valideSurJustificatif }) => {
          const lue = reponse ? lireReponseQuestionnaire(reponse.answers) : null;
          const lignes: Array<[string, string | null, string | null]> = [
            ["Prénom", m.firstName, lue?.prenom ?? null],
            ["Intitulé", m.jobTitle, lue?.intitule ?? null],
            ["Présentation", m.bioMd, lue?.presentation ?? null],
            ["Langues", m.languages.join(", ") || null, lue?.langues.join(", ") || null],
            ["Lieu", m.locationLabel, lue?.lieu ?? null],
          ];
          return (
            <article key={m.id} className="border-terracotta mb-10 space-y-4 border-t-4 pt-4">
              <h2 className="text-xl font-semibold">
                {m.firstName} ·{" "}
                {TEAM_CATEGORIES.find((c) => c.slug === m.category)?.singulier ?? m.category}
              </h2>
              <p>
                {`Amélioration : ${libelleEtatAmelioration(ameliorations[m.id]?.etat ?? null)} · coût de ce mois : ${formaterDollars(ameliorations[m.id]?.coutMois ?? 0)}`}
              </p>

              <section aria-label="Comparaison">
                <table className="w-full text-left">
                  <thead>
                    <tr>
                      <th>Champ</th>
                      <th>Fiche enregistrée</th>
                      <th>
                        Réponse du questionnaire{reponse ? ` (${JOUR(reponse.submittedAt)})` : ""}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {lignes.map(([nom, fiche, rep]) => (
                      <tr
                        key={nom}
                        className={rep !== null && rep !== fiche ? "bg-terracotta-soft" : ""}
                      >
                        <th scope="row">{nom}</th>
                        <td className="whitespace-pre-wrap">{fiche ?? "—"}</td>
                        <td className="whitespace-pre-wrap">
                          {reponse ? (rep ?? "—") : "Aucune réponse"}
                        </td>
                      </tr>
                    ))}
                    {lue?.apport ? (
                      <tr>
                        <th scope="row">Apport</th>
                        <td>—</td>
                        <td className="whitespace-pre-wrap">{lue.apport}</td>
                      </tr>
                    ) : null}
                    {lue?.categorie.map(([question, texte]) => (
                      <tr key={question}>
                        <th scope="row">{question}</th>
                        <td>—</td>
                        <td className="whitespace-pre-wrap">{texte}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {reponse ? null : (
                  <p>Aucune réponse de questionnaire conservée pour cette fiche.</p>
                )}
              </section>

              <section aria-label="Accords reçus" className="space-y-1">
                <h3 className="font-semibold">Accords et attestation</h3>
                <ul className="list-disc pl-5">
                  <li>{phraseAccordPublication(m)}</li>
                  {m.apporteurReseauId ? (
                    <li>
                      {registre?.etat === "introuvable" && valideSurJustificatif ? (
                        <AdminBadge tone="success" dot>
                          {phraseRegistre(registre, valideSurJustificatif)}
                        </AdminBadge>
                      ) : (
                        phraseRegistre(registre)
                      )}
                    </li>
                  ) : null}
                  <li>
                    Photo :{" "}
                    {m.photoConsentAt
                      ? `reçu le ${JOUR(m.photoConsentAt)} (${m.photoConsentVersion ?? "version inconnue"})`
                      : "non reçu — avatar seulement"}
                  </li>
                  <li>
                    LinkedIn :{" "}
                    {m.linkedinConsentAt
                      ? `reçu le ${JOUR(m.linkedinConsentAt)} (${m.linkedinConsentVersion ?? "version inconnue"})`
                      : "non reçu — lien non affiché"}
                  </li>
                  <li>
                    Attestation de responsabilité :{" "}
                    {lue?.attestation
                      ? `donnée le ${JOUR(lue.attestation.at)} (${lue.attestation.version})`
                      : "non retrouvée"}
                  </li>
                </ul>
              </section>

              <section aria-label="Photo proposée" className="space-y-1">
                <h3 className="font-semibold">Photo proposée</h3>
                {m.photoEtat === "a_refaire" ? (
                  <p>Photo refusée : l&apos;apporteur doit en remettre une.</p>
                ) : null}
                {m.photoKind === "reelle" && m.photoUrl256 ? (
                  // Aperçu par la route ADMIN (variante 256, jamais mise en cache) : la route publique répond 404
                  // tant que la fiche n'est pas publiée.
                  // eslint-disable-next-line @next/next/no-img-element -- aperçu admin, hors optimiseur d'images
                  <img
                    src={`/api/admin/equipe/photo/${m.id}`}
                    alt={m.photoAlt ?? `Photo de ${m.firstName}`}
                    width={128}
                    height={128}
                  />
                ) : (
                  <p>
                    {m.photoEtat === "a_refaire"
                      ? null
                      : "Aucune photo : l'avatar à initiales sera affiché."}
                  </p>
                )}
                {m.apporteurReseauId ? (
                  <>
                    <p>
                      Photo :{" "}
                      {m.photoValideeAt
                        ? `validée le ${JOUR(m.photoValideeAt)}`
                        : m.photoEtat === "a_refaire"
                          ? "à refaire. Vous avez demandé une autre photo : attendez la nouvelle, ou validez celle-ci avec le bouton photo."
                          : "pas encore validée. Valider et mettre en ligne valide aussi cette photo."}
                    </p>
                    <ul className="list-disc pl-5">
                      {CRITERES_PHOTO.map((c) => (
                        <li key={c.id}>{c.texte}</li>
                      ))}
                    </ul>
                    {m.photoKind === "reelle" && m.photoUrl256 ? (
                      <PhotoApporteurDecision
                        id={m.id}
                        motifs={CRITERES_PHOTO}
                        validee={m.photoValideeAt !== null}
                      />
                    ) : null}
                  </>
                ) : null}
                {m.photoKind === "reelle" && !m.photoConsentAt ? (
                  <p role="alert">Photo sans accord photo : à retirer avant de publier.</p>
                ) : null}
              </section>

              {blocages.has(m.id) ? <BlocageAgents cause={blocages.get(m.id)!} /> : null}

              {preparations.has(m.id) ? (
                <PreparationAgents
                  memberId={m.id}
                  version={m.updatedAt.toISOString()}
                  adminPrefix={adminPrefix}
                  locale={locale}
                  avisPhoto={preparations.get(m.id)?.avisPhoto ?? null}
                  resultat={
                    ficheConcernee === undefined || ficheConcernee === m.id
                      ? resultatAgents
                      : undefined
                  }
                />
              ) : null}

              <ExamenPage
                memberId={m.id}
                retour={`${retour}/a-valider`}
                etat={examens.get(m.id)?.etat ?? "indisponible"}
                examen={examens.get(m.id)?.examen ?? null}
                raisons={examens.get(m.id)?.raisons ?? []}
                resultat={resultatExamen}
                photo={
                  photoBloquePublication(m) &&
                  (m.photoKind === "reelle" || m.photoEtat === "a_refaire")
                    ? { aRefaire: m.photoEtat === "a_refaire", surAValider: true }
                    : undefined
                }
              />

              <VisibleParGoogle visibilite={visibiliteDe(m)} />

              <CollaborateurForm
                key={m.updatedAt.toISOString()}
                initial={ficheInitiale(m, m.similariteMax ?? null)}
                modeValidation
                ficheDApporteur={Boolean(m.apporteurReseauId)}
                textes={textesParFiche.get(m.id)}
              />
              {m.apporteurReseauId ? (
                <PrecisionsPageForm
                  id={m.id}
                  version={m.updatedAt.toISOString()}
                  prenom={m.firstName}
                  adminPrefix={adminPrefix}
                  // Le message ne se lit que sur la fiche concernée (sinon « revenue chez Camille » sur toutes les cartes).
                  resultat={
                    ficheConcernee === undefined || ficheConcernee === m.id ? precisions : undefined
                  }
                />
              ) : null}
            </article>
          );
        })
      )}
    </AdminPageShell>
  );
}

async function lire(file: CleFileATraiter | null) {
  // Même clause `where` que le compteur « À traiter » (IMP-17) : comptes à effacement demandé exclus.
  // Sans `?file=` ou pour une autre file : les pages à valider, comme le compteur « pages web ».
  const membres = await prisma.teamMember.findMany({
    where: file === "photos-a-valider" ? WHERE_PHOTOS_A_VALIDER : WHERE_PAGES_WEB_A_VALIDER,
    orderBy: { updatedAt: "asc" },
    take: 50,
  });
  const reponses =
    membres.length === 0
      ? []
      : await prisma.teamQuestionnaireSubmission.findMany({
          where: { memberId: { in: membres.map((m) => m.id) }, status: "recue" },
          orderBy: { submittedAt: "desc" },
          select: { memberId: true, answers: true, submittedAt: true },
        });
  const dossiers = membres.flatMap((m) => (m.apporteurReseauId ? [m.apporteurReseauId] : []));
  const controles =
    dossiers.length === 0
      ? []
      : await prisma.apporteurControleRegistre.findMany({
          where: { apporteurId: { in: dossiers } },
        });
  const valides = await validesSurJustificatif(
    controles.filter((c) => c.etat === "introuvable").map((c) => c.apporteurId),
  );
  // [DUP-1b] Une requête de plus pour toute la liste ; carte vide si `equipe.anti_doublon` est éteint.
  const similarites = await lireSimilarites(membres.map((m) => m.id));
  return membres.map((m) => ({
    m: { ...m, similariteMax: similarites.get(m.id) ?? null },
    reponse: reponses.find((r) => r.memberId === m.id) ?? null,
    registre: controles.find((c) => c.apporteurId === m.apporteurReseauId) ?? null,
    valideSurJustificatif: (m.apporteurReseauId && valides.get(m.apporteurReseauId)) || null,
  }));
}
