// Challenges d'apporteurs — le CALENDRIER : importer, exporter, dupliquer, programmer une
// publication. Administrateurs ; programmer : super administrateur. Aucun nom d'apporteur ici.
// Éteint (`APPORTEUR_CHALLENGES_PALIERS_ENABLED`) : la page n'existe pas.

import Link from "next/link";
import { notFound } from "next/navigation";

import { CalendrierChallenges } from "@/components/admin/apporteurs/challenges/CalendrierChallenges";
import { ChallengesEteints } from "@/components/admin/apporteurs/challenges/ChallengesEteints";
import { AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import {
  annulerProgrammationAction,
  programmerPublicationAction,
} from "@/features/apporteurs-reseau/actions-calendrier-console";
import {
  empreinteProgrammee,
  MOTIF_ACCORD_MAX,
} from "@/features/apporteurs-reseau/challenge-publication-programmee";
import { jourParisDe, periodeEnLettres } from "@/features/apporteurs-reseau/challenge-regles";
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
};
const ERREURS: Record<string, string> = {
  refus: "Ce geste est refusé (éteint, ou réservé au super administrateur).",
  eteint: "Ce geste est éteint.",
  accord: "Cochez la case de l'accord.",
  programmation:
    "Programmation refusée : vérifiez la date, la référence de l'accord et que le challenge n'a pas changé.",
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
  const peutProgrammer =
    publicationProgrammeeActive() && peutEngager(acces.role, "publier_challenge");
  const brouillons = peutProgrammer
    ? await Promise.all(
        challenges
          .filter((c) => c.statut === "brouillon")
          .map(async (c) => ({ c, empreinte: await empreinteProgrammee(c) })),
      )
    : [];
  const libelle = (c: (typeof challenges)[number]) =>
    `${c.titre} (${periodeEnLettres(enJour(c.debutLe), enJour(c.finLe))})`;
  const champ = "w-full min-w-0 rounded border px-2 py-1";
  const retour = sp.retour && Object.hasOwn(RETOURS, sp.retour) ? RETOURS[sp.retour] : null;
  const erreur = sp.erreur && Object.hasOwn(ERREURS, sp.erreur) ? ERREURS[sp.erreur] : null;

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
      {peutProgrammer ? (
        <section className="flex flex-col gap-[var(--space-admin-3)]">
          <h2>Programmer une publication</h2>
          <p>
            Le oui vaut pour ce challenge, ce règlement et cette date. Si le challenge change, ou si
            le jour passe, rien n’est publié.
          </p>
          {brouillons.length === 0 ? <p>Aucun brouillon à programmer.</p> : null}
          {brouillons.map(({ c, empreinte }) => (
            <AdminCard key={c.id}>
              <h3 className="break-words">{libelle(c)}</h3>
              <details>
                <summary>Lire le règlement</summary>
                <p className="break-words whitespace-pre-line">{c.reglement}</p>
              </details>
              {c.publicationProgrammeeLe ? (
                <form action={annulerProgrammationAction} className="mt-2 flex flex-col gap-2">
                  <input type="hidden" name="id" value={c.id} />
                  <p>
                    Programmé le{" "}
                    {jourParisDe(c.publicationProgrammeeLe).split("-").reverse().join("/")}.
                  </p>
                  <button type="submit" className="self-start rounded border px-3 py-1">
                    Annuler la programmation
                  </button>
                </form>
              ) : (
                <form action={programmerPublicationAction} className="mt-2 flex flex-col gap-2">
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="version" value={c.majAt.toISOString()} />
                  <input type="hidden" name="empreinte" value={empreinte} />
                  <label className="flex flex-col gap-1">
                    Jour de publication
                    <input name="jour" type="date" required className={champ} />
                  </label>
                  <label className="flex flex-col gap-1">
                    Référence de l’accord (qui, quand). N’écrivez aucun nom d’apporteur.
                    <input name="accord" required maxLength={MOTIF_ACCORD_MAX} className={champ} />
                  </label>
                  <label>
                    <input type="checkbox" name="oui" value="oui" required /> J’ai le oui pour ce
                    challenge, ce règlement et cette date.
                  </label>
                  <label>
                    <input type="checkbox" name="dejaCommence" value="oui" /> La date suit le
                    premier jour : je publie un challenge déjà commencé.
                  </label>
                  <label>
                    <input type="checkbox" name="affiche" value="oui" /> Chaque carte de l’affiche
                    correspond à un article du règlement (si le challenge en a).
                  </label>
                  <button type="submit" className="self-start rounded border px-3 py-1">
                    Programmer
                  </button>
                </form>
              )}
            </AdminCard>
          ))}
        </section>
      ) : null}
    </div>
  );
}
