// Challenges d'apporteurs — le CALENDRIER : importer, exporter, dupliquer, programmer une
// publication. Administrateurs ; programmer : super administrateur. Aucun nom d'apporteur ici.
// Éteint (`APPORTEUR_CHALLENGES_PALIERS_ENABLED`) : la page n'existe pas.

import Link from "next/link";
import { notFound } from "next/navigation";

import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import {
  CalendrierChallenges,
  ProgrammerPublication,
} from "@/components/admin/apporteurs/challenges/CalendrierChallenges";
import { ChallengesEteints } from "@/components/admin/apporteurs/challenges/ChallengesEteints";
import {
  barresDe,
  CalendrierDessin,
  type BarreCalendrier,
} from "@/components/admin/apporteurs/challenges/dessin/CalendrierDessin";
import { Repli } from "@/components/admin/ui/console";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { choisirAnnonceProgrammeeAction } from "@/features/apporteurs-reseau/actions-annonce-console";
import { annulerProgrammationAction } from "@/features/apporteurs-reseau/actions-calendrier-console";
import { regleProprePourChacun } from "@/features/apporteurs-reseau/challenge-niveaux";
import { challengesAnnonceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-annonce";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import {
  detailProgrammation,
  empreinteProgrammee,
  MOTIF_ACCORD_MAX,
} from "@/features/apporteurs-reseau/challenge-publication-programmee";
import {
  jourParisDe,
  montantEnLettres,
  periodeEnLettres,
} from "@/features/apporteurs-reseau/challenge-regles";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { publicationProgrammeeActive } from "@/features/apporteurs-reseau/interrupteur-challenges-publication-programmee";
import { prisma } from "@/lib/prisma";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager } from "@/server/auth/habilitations";

export const dynamic = "force-dynamic";

const RETOURS: Record<string, string> = {
  programme: "Publication programmée. Rien n'est visible avant le jour dit.",
  annule: "Programmation annulée.",
  annonce_choisie: "Choix d'annonce enregistré.",
  publies: "Challenges publiés, tous ensemble.",
  deja_publie: "Ces challenges sont publiés (par un autre clic ou une autre personne).",
};
const ERREURS: Record<string, string> = {
  refus: "Ce geste est refusé (éteint, ou réservé au super administrateur).",
  eteint: "Ce geste est éteint.",
  programmation: "Aucune programmation à annuler.",
  annonce: "Le choix d'annonce n'est pas enregistré.",
};

const enJour = (d: Date) => d.toISOString().slice(0, 10);

export default async function CalendrierPage({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams?: Promise<Record<string, string | undefined>>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_ecriture", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!challengesPaliersActifs()) notFound();
  if (!challengesConsoleActifs()) return <ChallengesEteints />;
  const base = `/fr/${adminPrefix}/apporteurs/challenges`;
  if (!peutEngager(acces.role, "facturer"))
    return <AccesRefuse motif="Réservé aux administrateurs." retourHref={base} />;
  const sp = (await searchParams) ?? {};
  const challenges = await prisma.challengeApporteur.findMany({
    orderBy: [{ debutLe: "desc" }, { creeAt: "desc" }],
    take: 200,
  });
  const peutAnnuler = peutEngager(acces.role, "publier_challenge");
  const peutProgrammer = publicationProgrammeeActive() && peutAnnuler;
  const peutChoisirAnnonce =
    peutProgrammer &&
    peutEngager(acces.role, "decider_annonce") &&
    challengesAnnonceActifs() &&
    challengesEspaceActifs();
  // Vu par tout administrateur, même réglage éteint sur le site : le worker a le sien.
  const programmes = challenges.filter(
    (c) => c.statut === "brouillon" && c.publicationProgrammeeLe !== null,
  );
  const details = await Promise.all(
    programmes.map(async (c) => ({ c, d: await detailProgrammation(c) })),
  );
  const brouillons = peutProgrammer
    ? await Promise.all(
        challenges
          .filter((c) => c.statut === "brouillon" && c.publicationProgrammeeLe === null)
          .map(async (c) => ({ c, empreinte: await empreinteProgrammee(c) })),
      )
    : [];
  const titreDe = (c: (typeof challenges)[number]) =>
    c.reserveApresId ? `${c.titre} · Réservé` : c.titre;
  const libelle = (c: (typeof challenges)[number]) =>
    `${titreDe(c)} (${periodeEnLettres(enJour(c.debutLe), enJour(c.finLe))})`;
  const retour = sp.retour && Object.hasOwn(RETOURS, sp.retour) ? RETOURS[sp.retour] : null;
  const erreur = sp.erreur && Object.hasOwn(ERREURS, sp.erreur) ? ERREURS[sp.erreur] : null;

  // Blocs communs aux deux dessins : un seul exemplaire des formulaires.
  const sectionProgrammees =
    details.length > 0 ? (
      <section className="flex flex-col gap-[var(--space-admin-3)]">
        <h2 className="text-[length:var(--text-admin-lg)] font-semibold">
          Publications programmées
        </h2>
        {details.map(({ c, d }) => (
          <AdminCard key={c.id}>
            <h3 className="font-semibold break-words">{libelle(c)}</h3>
            <p>
              {jourParisDe(c.publicationProgrammeeLe!) < jourParisDe(new Date())
                ? "Date passée, rien ne sera publié : "
                : "Programmé le "}
              {jourParisDe(c.publicationProgrammeeLe!).split("-").reverse().join("/")}.
            </p>
            <p className="break-words">
              Accord : {d.accord ?? "introuvable"}. Programmé par {d.auteur ?? "un compte inconnu"}.
            </p>
            <p>
              {d.annoncer
                ? "Choisi : publier et l'annoncer le 20."
                : "Choisi : publier sans annonce par e-mail."}
            </p>
            {peutChoisirAnnonce && !regleProprePourChacun(c) ? (
              <form action={choisirAnnonceProgrammeeAction} className="mt-2 flex flex-col gap-2">
                <input type="hidden" name="id" value={c.id} />
                <label className="flex min-h-[48px] items-center gap-3">
                  <input
                    type="checkbox"
                    name="annoncer"
                    value="oui"
                    defaultChecked={d.annoncer}
                    className="size-6"
                  />
                  <span>et l’annoncer le 20</span>
                </label>
                <BoutonEnvoi className="self-start rounded border px-3 py-1">
                  Enregistrer ce choix
                </BoutonEnvoi>
              </form>
            ) : null}
            {d.niveaux.length > 0 ? (
              <ul aria-label="Niveaux">
                {d.niveaux.map((n) => (
                  <li key={n.rang}>
                    À partir de {n.seuilJournees} Journée(s) : {montantEnLettres(n.montantHtCents)}{" "}
                    HT en tout
                  </li>
                ))}
              </ul>
            ) : null}
            {peutAnnuler ? (
              <form action={annulerProgrammationAction} className="mt-2">
                <input type="hidden" name="id" value={c.id} />
                <BoutonEnvoi className="rounded border px-3 py-1">
                  Annuler la programmation
                </BoutonEnvoi>
              </form>
            ) : (
              <p>Seul le super administrateur peut l’annuler.</p>
            )}
          </AdminCard>
        ))}
      </section>
    ) : null;
  const sectionProgrammer = peutProgrammer ? (
    <section className="flex flex-col gap-[var(--space-admin-3)]">
      <h2 className="text-[length:var(--text-admin-lg)] font-semibold">
        Programmer une publication
      </h2>
      <p>
        Le oui vaut pour ce challenge, ce règlement et cette date. Si le challenge change, ou si le
        jour passe, rien n’est publié.
      </p>
      <p>
        {peutChoisirAnnonce
          ? "Aucun e-mail d’annonce ne part, sauf si vous cochez « et l’annoncer le 20 », ici ou sur la publication programmée."
          : "Aucun e-mail d’annonce ne part."}
      </p>
      {brouillons.length === 0 ? <p>Aucun brouillon à programmer.</p> : null}
      {brouillons.map(({ c, empreinte }) => (
        <AdminCard key={c.id}>
          <h3 className="font-semibold break-words">{libelle(c)}</h3>
          <details>
            <summary>Lire le règlement</summary>
            <p className="break-words whitespace-pre-line">{c.reglement}</p>
          </details>
          <ProgrammerPublication
            id={c.id}
            version={c.majAt.toISOString()}
            empreinte={empreinte}
            accordMax={MOTIF_ACCORD_MAX}
            peutAnnoncer={peutChoisirAnnonce && !regleProprePourChacun(c)}
          />
        </AdminCard>
      ))}
    </section>
  ) : null;

  // Un seul accord pour plusieurs : la sélection mène à la relecture, qui ne publie rien à elle seule.
  const aPublier = peutAnnuler ? challenges.filter((c) => c.statut === "brouillon") : [];
  const sectionPlusieurs =
    aPublier.length > 0 ? (
      <form
        action={`${base}/calendrier/relecture`}
        method="get"
        className="flex flex-col gap-[var(--space-admin-2)]"
      >
        <h2 className="text-[length:var(--text-admin-lg)] font-semibold">
          Publier plusieurs challenges
        </h2>
        <p>Cochez les brouillons, relisez-les, puis donnez un seul accord.</p>
        <ul className="flex flex-col">
          {aPublier.map((c) => (
            <li key={c.id}>
              <label className="flex min-h-[48px] items-center gap-3">
                <input type="checkbox" name="id" value={c.id} className="size-6 shrink-0" />
                <span className="min-w-0 break-words">{libelle(c)}</span>
              </label>
            </li>
          ))}
        </ul>
        <button type="submit" className="admin-button min-h-[48px]! self-start">
          Relire la sélection
        </button>
      </form>
    ) : null;

  if (consoleDessinActif()) {
    const aujourdhui = jourParisDe(new Date());
    const barres: BarreCalendrier[] = challenges
      .filter((c) => c.statut !== "archive")
      .map((c) => ({
        id: c.id,
        titre: titreDe(c),
        debutLe: enJour(c.debutLe),
        finLe: enJour(c.finLe),
        etat:
          c.statut === "publie"
            ? enJour(c.finLe) < aujourdhui
              ? "termine"
              : c.suspenduLe !== null
                ? "suspendu"
                : aujourdhui < enJour(c.debutLe)
                  ? "a_venir"
                  : "en_ligne"
            : // Date passée : rien ne sera publié, la carte du dessous le dit.
              c.publicationProgrammeeLe !== null &&
                jourParisDe(c.publicationProgrammeeLe) >= aujourdhui
              ? "programme"
              : "brouillon",
      }));
    // L'année demandée ; sinon l'année en cours, ou la suivante qui a des challenges.
    const courante = Number(aujourdhui.slice(0, 4));
    const demandee = /^\d{4}$/.test(sp.annee ?? "") ? Number(sp.annee) : null;
    const annee =
      demandee ??
      (barresDe(barres, courante).length === 0 && barresDe(barres, courante + 1).length > 0
        ? courante + 1
        : courante);
    return (
      <div className="flex flex-col gap-5">
        <Link href={base} className="inline-flex min-h-[44px] items-center underline">
          ← Challenges
        </Link>
        <AdminPageHeader
          title="Calendrier des challenges"
          titreSurPlusieursLignes
          description="Tout ce qui est créé ici est un brouillon : rien n'est visible des apporteurs avant la publication."
          actions={
            <Link href={`${base}/nouveau`} className="admin-button">
              Nouveau challenge
            </Link>
          }
        />
        {retour ? (
          <p role="status" className="admin-alert admin-alert-success">
            {retour}
          </p>
        ) : null}
        {erreur ? (
          <p role="alert" className="admin-alert admin-alert-error">
            {erreur}
          </p>
        ) : null}
        <CalendrierDessin
          barres={barres}
          annee={annee}
          base={base}
          adresse={`${base}/calendrier`}
        />
        {sectionProgrammees}
        {sectionPlusieurs ? (
          <Repli titre="Publier plusieurs challenges">{sectionPlusieurs}</Repli>
        ) : null}
        {sectionProgrammer ? (
          <Repli titre="Programmer une publication">{sectionProgrammer}</Repli>
        ) : null}
        <Repli titre="Importer, exporter, dupliquer">
          <div className="flex flex-col gap-5">
            <CalendrierChallenges
              challenges={challenges.map((c) => ({ id: c.id, libelle: libelle(c) }))}
            />
          </div>
        </Repli>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link href={base} className="text-[length:var(--text-admin-sm)] underline">
        ← Challenges
      </Link>
      <AdminPageHeader
        title="Calendrier des challenges"
        description="Tout ce qui est créé ici est un brouillon : rien n'est visible des apporteurs avant la publication."
      />
      {retour ? (
        <p role="status" className="admin-alert admin-alert-success">
          {retour}
        </p>
      ) : null}
      {erreur ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {erreur}
        </p>
      ) : null}
      <CalendrierChallenges
        challenges={challenges.map((c) => ({ id: c.id, libelle: libelle(c) }))}
      />
      {sectionProgrammees}
      {sectionPlusieurs}
      {sectionProgrammer}
    </div>
  );
}
