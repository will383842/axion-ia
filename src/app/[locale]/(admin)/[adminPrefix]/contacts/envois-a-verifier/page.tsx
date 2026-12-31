/**
 * Console › Envois à vérifier : les envois de formulaire qui ont rempli le champ piège.
 * Ils sont gardés à part : aucune pastille, aucun accusé, aucun message.
 */
import type { Metadata } from "next";

import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminCard } from "@/components/admin/ui/AdminCard";
import { AdminEmptyState } from "@/components/admin/ui/AdminEmptyState";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { gardePage } from "@/server/auth/garde-page";
import { ENVOIS_AFFICHES, lireEnvoisPieges } from "@/server/securite/envois-pieges-lecture";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Envois à vérifier | Axion-IA Admin",
  robots: { index: false, follow: false },
};

const FORMES: Readonly<Record<string, string>> = {
  url: "une adresse de site (souvent un robot)",
  email: "une adresse e-mail (peut-être une personne)",
  domaine: "un nom de domaine (peut-être une personne)",
  telephone: "un numéro de téléphone (peut-être une personne)",
  vide: "des espaces",
};
/** Envois retenus sans que le champ invisible soit en cause. */
const AUTRES_MOTIFS: Readonly<Record<string, string>> = {
  delai: "Envoyé en moins de 3 secondes, ou horloge du navigateur en avance.",
  suite: "Suite d'un envoi déjà retenu.",
};
const enClair = (forme: string): string =>
  FORMES[forme] ?? forme.replace(/^texte\((\d+)\)$/, "un texte de $1 caractères");

const date = (d: Date): string =>
  d.toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });

const texte = "text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]";
const discret = "text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]";

export default async function EnvoisAVerifierPage({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (acces.role !== "super_admin" && acces.role !== "admin") {
    return (
      <AccesRefuse
        motif="Cet écran est réservé aux administrateurs."
        retourHref={`/fr/${adminPrefix}`}
      />
    );
  }

  const { envois, declenchements, total, depuis, page, pages } = await lireEnvoisPieges(
    Number((await searchParams).page ?? 1),
  );
  const base = `/fr/${adminPrefix}/contacts/envois-a-verifier`;

  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Envois à vérifier"
        description="Ces envois ont rempli le champ invisible qui sert à repérer les robots. Ils sont gardés ici : la personne a lu « envoyé », aucun accusé ni message n'est parti."
        titreSurPlusieursLignes
      />

      <div className="flex flex-col gap-[var(--space-admin-4)]">
        <AdminCard>
          <h2 className={`font-semibold ${texte}`}>
            {total} déclenchement{total > 1 ? "s" : ""} du champ invisible
            {depuis ? ` depuis le ${date(depuis)}` : ""}
          </h2>
          {declenchements.length > 0 ? (
            <ul className={`mt-[var(--space-admin-3)] space-y-1 ${texte}`}>
              {declenchements.map((d) => (
                <li key={`${d.formulaire}|${d.forme}`}>
                  {d.nombre} × {d.formulaire} : {enClair(d.forme)}
                </li>
              ))}
            </ul>
          ) : null}
          <p className={`mt-[var(--space-admin-3)] ${discret}`}>
            Les déclenchements antérieurs à la mise en ligne de cet écran sont seulement comptés :
            leur contenu n&apos;avait pas été gardé.
          </p>
        </AdminCard>

        {envois.length === 0 ? (
          <AdminEmptyState title="Aucun envoi à vérifier" />
        ) : (
          envois.map((e) => (
            <AdminCard key={e.id} as="article">
              <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
                <h2 className={`font-semibold ${texte}`}>{e.formulaire}</h2>
                <AdminBadge tone={e.robot ? "neutral" : "warning"} dot>
                  {e.robot ? "Robot probable" : "À vérifier"}
                </AdminBadge>
                <span className={discret}>{date(e.le)}</span>
              </div>
              <p className={discret}>
                {AUTRES_MOTIFS[e.forme] ?? `Champ invisible rempli avec ${enClair(e.forme)}.`}
              </p>
              {e.retire ? (
                <p className={texte}>Réponses retirées par la personne, avec son code.</p>
              ) : e.efface ? (
                <p className={texte}>Contenu masqué : la personne a demandé l&apos;effacement.</p>
              ) : !e.contenu ? (
                <p className={texte}>Contenu illisible.</p>
              ) : (
                <dl className={`mt-[var(--space-admin-3)] space-y-2 ${texte}`}>
                  {Object.entries(e.contenu.champs).map(([cle, valeur]) => (
                    <div key={cle}>
                      <dt className={discret}>{cle}</dt>
                      <dd className="break-words whitespace-pre-wrap">{valeur}</dd>
                    </div>
                  ))}
                  {e.contenu.fichiers.map((f, rang) => (
                    <div key={`${f.champ}-${rang}`}>
                      <dt className={discret}>Fichier joint ({f.champ})</dt>
                      <dd className="break-words">
                        {f.chemin ? (
                          <a className="underline" href={`${base}/${e.id}/fichier/${rang}`}>
                            {f.nom}
                          </a>
                        ) : (
                          `${f.nom} (non conservé)`
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </AdminCard>
          ))
        )}
        {pages > 1 ? (
          <nav aria-label="Pages" className={`flex flex-wrap items-center gap-4 ${texte}`}>
            {page > 1 ? (
              <a className="underline" href={`${base}?page=${page - 1}`}>
                Précédents
              </a>
            ) : null}
            <span className={discret}>
              Page {page} sur {pages} ({ENVOIS_AFFICHES} par page, les personnes probables
              d&apos;abord)
            </span>
            {page < pages ? (
              <a className="underline" href={`${base}?page=${page + 1}`}>
                Suivants
              </a>
            ) : null}
          </nav>
        ) : null}
      </div>
    </AdminPageShell>
  );
}
