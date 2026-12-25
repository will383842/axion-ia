/**
 * Écran « À relancer » de la console des demandes : les clients dont le dernier appel noté demande une relance.
 * Lecture seule, aucun envoi, aucun export. Même garde de session et de rôle que la fiche d'une demande ;
 * visible seulement si `equipe.console_appels` est allumé (éteint ou illisible = page introuvable).
 * Server Component, force-dynamic, noindex.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AnnonceGestes, GesteExclusion } from "@/components/admin/collaborateurs/GestesDemande";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminButton } from "@/components/admin/ui/AdminButton";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPagination } from "@/components/admin/ui/AdminPagination";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";
import { neplusRelancer } from "@/server/actions/equipe/gestes-equipe";
import {
  ANCIENNETES,
  LIBELLES_ANCIENNETE,
  LIBELLES_RAISON,
  RAISONS,
  libelleEcheance,
  lireARelancer,
  lireFiltres,
  lirePage,
  noticeEstDatee,
  type PageRelance,
} from "@/server/equipe/demandes/a-relancer";
import {
  libelleRappelAnnonce,
  lireRappelsSansSuite,
  type PageRappelsSansSuite,
} from "@/server/equipe/demandes/rappels-sans-suite";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "À relancer | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

type Recherche = Record<string, string | string[] | undefined>;

export default async function ARelancerPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
  searchParams?: Promise<Recherche>;
}) {
  const { locale, adminPrefix } = await params;
  const recherche = (await searchParams) ?? {};
  const base = `/${locale}/${adminPrefix}`;
  const acces = await gardeLectureEchanges(
    `${base}/login`,
    () => "Les demandes des pages sont réservées aux administrateurs.",
  );
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={base} />;

  const ouvert = await interrupteurEquipeActif(CLES_EQUIPE.consoleAppels).catch(() => false);
  if (!ouvert) notFound();

  const filtres = lireFiltres(recherche);
  const maintenant = new Date();
  // Sans date de notice, la liste est vide par construction : on le dit, au lieu de dire « personne à relancer ».
  const noticeDatee = noticeEstDatee();
  let resultat: PageRelance | null = null;
  if (noticeDatee) {
    try {
      resultat = await lireARelancer(filtres, lirePage(recherche["page"]), maintenant);
    } catch {
      resultat = null;
    }
  }
  // Section voisine, lecture seule : indépendante de la liste et de ses filtres. Une panne de lecture le dit, rien de plus.
  let rappels: PageRappelsSansSuite | null = null;
  try {
    rappels = await lireRappelsSansSuite(maintenant, { tests: filtres.tests === true });
  } catch {
    // Code fixe, aucune donnée de la demande.
    console.error("[a-relancer] lecture des rappels sans suite impossible", {
      code: "rappels_lecture",
    });
    rappels = null;
  }
  const avecFiltre = Object.keys(filtres).filter((k) => k !== "tests").length > 0;
  const lienListe = `${base}/collaborateurs/demandes/a-relancer`;
  const lienTests = (actif: boolean): string => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(filtres)) if (k !== "tests") q.set(k, String(v));
    if (actif) q.set("tests", "1");
    return q.size > 0 ? `${lienListe}?${q.toString()}` : lienListe;
  };
  const champ = "min-h-11 w-full rounded border px-2";

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Clients à relancer"
        description="Les clients dont le dernier appel noté demande une relance."
      />
      <p className="mb-4">
        <Link className="underline" href={`${base}/collaborateurs/demandes`}>
          ← Retour aux demandes
        </Link>
      </p>
      <p role="note" className="mb-4 rounded border p-3 font-medium">
        Cette liste n&apos;envoie aucun e-mail.
      </p>

      <form method="get" className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
        <label className="flex flex-col gap-1 text-sm">
          Raison
          <select name="raison" defaultValue={filtres.raison ?? ""} className={champ}>
            <option value="">Toutes</option>
            {RAISONS.map((r) => (
              <option key={r} value={r}>
                {LIBELLES_RAISON[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Ville
          <input
            type="text"
            name="ville"
            maxLength={80}
            defaultValue={filtres.ville ?? ""}
            className={champ}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Métier
          <input
            type="text"
            name="metier"
            maxLength={80}
            defaultValue={filtres.metier ?? ""}
            className={champ}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Dernier échange
          <select name="anciennete" defaultValue={filtres.anciennete ?? ""} className={champ}>
            <option value="">Peu importe</option>
            {ANCIENNETES.map((a) => (
              <option key={a} value={a}>
                {LIBELLES_ANCIENNETE[a]}
              </option>
            ))}
          </select>
        </label>
        {filtres.tests ? <input type="hidden" name="tests" value="1" /> : null}
        <button type="submit" className="min-h-11 rounded border px-4">
          Filtrer
        </button>
      </form>

      {/* Toujours monté : le résultat de « Ne plus relancer » reste annoncé quand la carte quitte la liste. */}
      <AnnonceGestes />

      {!noticeDatee ? (
        <p role="status">
          La liste s&apos;ouvrira quand la date de la notice d&apos;information sera posée.
        </p>
      ) : resultat === null ? (
        <p role="alert">La liste n&apos;a pas pu être lue. Rechargez la page.</p>
      ) : null}
      {resultat !== null && resultat.ecarteesCommeTest > 0 ? (
        <p role="status" className="mb-3">
          {resultat.ecarteesCommeTest === 1
            ? "1 demande qui ressemble à un essai (mot « test » ou « essai », ou adresse de la maison) n'est pas affichée. "
            : `${resultat.ecarteesCommeTest} demandes qui ressemblent à un essai (mot « test » ou « essai », ou adresse de la maison) ne sont pas affichées. `}
          <Link className="underline" href={lienTests(true)}>
            Les afficher.
          </Link>
        </p>
      ) : null}
      {resultat !== null && filtres.tests ? (
        <p className="mb-3">
          Les demandes qui ressemblent à un essai sont affichées, avec l&apos;étiquette « Test ? ».{" "}
          <Link className="underline" href={lienTests(false)}>
            Les masquer.
          </Link>
        </p>
      ) : null}
      {!noticeDatee ? null : resultat === null ? null : resultat.cartes.length === 0 ? (
        <p>
          {avecFiltre ? (
            <>
              Aucun résultat.{" "}
              <Link className="underline" href={`${base}/collaborateurs/demandes/a-relancer`}>
                Enlever les filtres.
              </Link>
            </>
          ) : (
            "Aucun client à relancer."
          )}
        </p>
      ) : (
        <>
          {resultat.tronquee ? (
            <p role="status" className="mb-3">
              La liste est très longue : seuls les premiers clients sont affichés. Utilisez les
              filtres pour préciser.
            </p>
          ) : null}
          <ul className="grid gap-3">
            {resultat.cartes.map((c) => (
              <li key={c.demandeId} className="rounded border p-4">
                <p className="text-base font-semibold">
                  {c.entreprise}
                  {c.testProbable ? (
                    <span className="ml-2 rounded border px-2 text-sm font-medium">Test ?</span>
                  ) : null}
                </p>
                <p>{LIBELLES_RAISON[c.raison]}</p>
                <p className="mb-3 text-sm">{libelleEcheance(c, maintenant)}</p>
                <AdminButton
                  href={`${base}/collaborateurs/demandes/${c.demandeId}#appel`}
                  aria-label={`Noter l'appel, ${c.entreprise}`}
                >
                  Noter l&apos;appel
                </AdminButton>
                <div className="mt-3">
                  <GesteExclusion
                    demandeId={c.demandeId}
                    action={neplusRelancer}
                    nom={c.entreprise}
                    annonce
                  />
                </div>
              </li>
            ))}
          </ul>
          <AdminPagination
            page={resultat.page}
            totalPages={resultat.totalPages}
            baseHref={`${base}/collaborateurs/demandes/a-relancer`}
            preservedParams={{
              raison: filtres.raison,
              ville: filtres.ville,
              metier: filtres.metier,
              anciennete: filtres.anciennete,
              tests: filtres.tests ? "1" : undefined,
            }}
          />
        </>
      )}

      <section aria-labelledby="rappels-sans-nouvelles" className="mt-10">
        <h2 id="rappels-sans-nouvelles" className="mb-2 text-lg font-semibold">
          Rappels annoncés, sans nouvelles
        </h2>
        <p className="mb-3 text-sm">
          Demandes où un rappel du client était annoncé, sans nouvelles depuis plus de cinq jours
          ouvrés. Plus ancien d&apos;abord.
        </p>
        {rappels !== null && rappels.ecarteesCommeTest > 0 ? (
          <p role="status" className="mb-3 text-sm">
            {rappels.ecarteesCommeTest === 1
              ? "1 demande qui ressemble à un essai n'est pas affichée. "
              : `${rappels.ecarteesCommeTest} demandes qui ressemblent à un essai ne sont pas affichées. `}
            <Link className="underline" href={lienTests(true)}>
              Les afficher.
            </Link>
          </p>
        ) : null}
        {rappels === null ? (
          <p role="alert">Cette liste n&apos;a pas pu être lue. Rechargez la page.</p>
        ) : rappels.lignes.length === 0 ? (
          <p>Aucun rappel en attente.</p>
        ) : (
          <>
            <ul className="grid gap-3">
              {rappels.lignes.map((r) => (
                <li key={r.demandeId} className="rounded border p-4">
                  <p className="text-base font-semibold break-words">
                    {r.entreprise}
                    {r.testProbable ? (
                      <span className="ml-2 rounded border px-2 text-sm font-medium">Test ?</span>
                    ) : null}
                  </p>
                  <p className="mb-2 text-sm">{libelleRappelAnnonce(r)}</p>
                  <Link
                    className="inline-block py-2 underline"
                    href={`${base}/collaborateurs/demandes/${r.demandeId}`}
                    aria-label={`Ouvrir la fiche, ${r.entreprise}`}
                  >
                    Ouvrir la fiche
                  </Link>
                </li>
              ))}
            </ul>
            {rappels.plus ? (
              <p role="status" className="mt-3 text-sm">
                D&apos;autres rappels attendent : seuls les plus anciens sont affichés.
              </p>
            ) : null}
          </>
        )}
      </section>
    </AdminPageShell>
  );
}
