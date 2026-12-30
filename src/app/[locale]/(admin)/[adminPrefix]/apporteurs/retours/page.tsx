/**
 * Console — « Retours » des apporteurs (lot 6-E4). Éteint sans `APPORTEUR_CONSOLE_V10_ENABLED` et
 * `APPORTEUR_RETOURS_ENABLED` : la page n'existe pas. Composant serveur, aucun JavaScript client.
 * Sous `APPORTEUR_CONSOLE_DESSIN_ENABLED` : pièces communes du nouveau dessin.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Inbox, MessageSquare, Plus, TriangleAlert, CircleCheck } from "lucide-react";

import {
  AdminEmptyState,
  AdminFilterTabs,
  AdminPageHeader,
  AdminPageShell,
} from "@/components/admin/ui";
import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminSubmitButton } from "@/components/admin/ui/AdminSubmitButton";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { EtatVide } from "@/components/admin/ui/console/Etats";
import { Repli } from "@/components/admin/ui/console/Repli";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { retoursActifs } from "@/features/apporteurs-reseau/interrupteur-retours";
import {
  LIBELLE_PRIORITE,
  LIBELLE_STATUT,
  LIBELLE_TYPE,
  PRIORITES_RETOUR,
  STATUTS_RETOUR,
  SUJET_MAX,
  TEXTE_MAX,
  TYPES_RETOUR,
} from "@/features/apporteurs-reseau/retours/modele";
import { gardePage } from "@/server/auth/garde-page";

import { creerRetourConsole, suivreRetour } from "./actions";
import {
  adresseFiltree,
  lireApporteurs,
  lireEquipe,
  lireFiltres,
  lireRetours,
  PAR_PAGE,
  type Personne,
  type RetourLu,
} from "./lecture";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Retours | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

const DATE = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

const MESSAGES: Record<string, string> = {
  cree: "Retour enregistré.",
  suivi: "Suivi enregistré.",
  inchange: "Rien n’a changé.",
  role: "Votre rôle ne permet pas ce geste.",
  saisie: "Saisie incomplète ou refusée. Rien n’a été enregistré.",
  introuvable: "Ce retour est introuvable.",
  efface: "Ce retour a été effacé à la demande de la personne. Il ne se modifie plus.",
};

const ORIGINE: Record<string, string> = {
  espace: "depuis son espace",
  console: "en console",
  email: "par e-mail",
};

const CHAMP = "admin-input";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function RetoursPage({ params, searchParams }: PageProps) {
  if (!consoleV10Active() || !retoursActifs()) notFound();
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;

  const sp = await searchParams;
  const f = lireFiltres(sp);
  const base = `/fr/${adminPrefix}/apporteurs/retours`;
  const dessin = consoleDessinActif();
  const [{ retours, total }, equipe, apporteurs] = await Promise.all([
    lireRetours(f),
    lireEquipe(),
    lireApporteurs(),
  ]);
  const filtres = adresseFiltree(base, f, { page: f.page }).split("?")[1] ?? "";
  const ok = typeof sp["ok"] === "string" ? MESSAGES[sp["ok"]] : undefined;
  const erreur = typeof sp["erreur"] === "string" ? MESSAGES[sp["erreur"]] : undefined;
  const message = erreur ?? ok;
  const pages = Math.max(1, Math.ceil(total / PAR_PAGE));

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Retours"
        description="Suggestions, difficultés et retours clients, du plus récent au plus ancien. Aucun e-mail ne part d’ici."
      />
      {message ? (
        dessin ? (
          <Bandeau
            ton={erreur ? "alerte" : "ok"}
            icone={erreur ? TriangleAlert : CircleCheck}
            titre={message}
            annonce={erreur ? "alert" : "status"}
          />
        ) : (
          <p
            role={erreur ? "alert" : "status"}
            className={`admin-alert ${erreur ? "admin-alert-error" : "admin-alert-success"}`}
          >
            {message}
          </p>
        )
      ) : null}
      <div className="grid gap-3">
        <AdminFilterTabs
          current={f.statut}
          options={[
            {
              value: "ouverts",
              label: "Ouverts",
              href: adresseFiltree(base, f, { statut: "ouverts" }),
            },
            ...STATUTS_RETOUR.map((s) => ({
              value: s,
              label: LIBELLE_STATUT[s],
              href: adresseFiltree(base, f, { statut: s }),
            })),
            { value: "tous", label: "Tous", href: adresseFiltree(base, f, { statut: "tous" }) },
          ]}
        />
        <AdminFilterTabs
          current={f.type ?? ""}
          options={[
            { value: "", label: "Tous les types", href: adresseFiltree(base, f, { type: null }) },
            ...TYPES_RETOUR.map((t) => ({
              value: t,
              label: LIBELLE_TYPE[t],
              href: adresseFiltree(base, f, { type: t }),
            })),
          ]}
        />
        <AdminFilterTabs
          current={f.priorite ?? ""}
          options={[
            {
              value: "",
              label: "Toutes priorités",
              href: adresseFiltree(base, f, { priorite: null }),
            },
            ...PRIORITES_RETOUR.map((p) => ({
              value: p,
              label: LIBELLE_PRIORITE[p],
              href: adresseFiltree(base, f, { priorite: p }),
            })),
          ]}
        />
      </div>

      <div className="mt-[var(--space-admin-4)] grid gap-3">
        <Volet dessin={dessin} titre="Noter un retour" icone={Plus}>
          <NouveauRetourFormulaire apporteurs={apporteurs} filtres={filtres} />
        </Volet>

        {retours.length === 0 ? (
          dessin ? (
            <EtatVide icone={Inbox} mot="Aucun retour ici." />
          ) : (
            <AdminEmptyState title="Aucun retour ici." />
          )
        ) : (
          <ul aria-label="Retours" className="grid gap-3">
            {retours.map((r) => (
              <li key={r.id}>
                <Volet
                  dessin={dessin}
                  icone={MessageSquare}
                  titre={
                    <span className="min-w-0 py-2 [overflow-wrap:anywhere]">
                      {r.sujet}
                      <span className="block text-[15px] font-normal">
                        {r.apporteur} · {DATE.format(r.creeLe)}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-2">
                        {r.priorite === "haute" ? (
                          <AdminBadge tone="destructive">Priorité haute</AdminBadge>
                        ) : null}
                        <AdminBadge tone={r.statut === "nouveau" ? "warning" : "neutral"}>
                          {LIBELLE_STATUT[r.statut]}
                        </AdminBadge>
                      </span>
                    </span>
                  }
                >
                  <Detail
                    retour={r}
                    equipe={equipe}
                    filtres={filtres}
                    racine={`/fr/${adminPrefix}`}
                  />
                </Volet>
              </li>
            ))}
          </ul>
        )}

        {pages > 1 ? (
          <nav aria-label="Pages" className="flex items-center justify-between gap-3">
            {f.page > 1 ? (
              <Link
                className="admin-button-secondary"
                href={adresseFiltree(base, f, { page: f.page - 1 })}
              >
                Précédents
              </Link>
            ) : (
              <span />
            )}
            <span>
              Page {f.page} sur {pages}
            </span>
            {f.page < pages ? (
              <Link
                className="admin-button-secondary"
                href={adresseFiltree(base, f, { page: f.page + 1 })}
              >
                Suivants
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </div>
    </AdminPageShell>
  );
}

/** Un bloc repliable : la pièce commune en nouveau dessin, un `details` ordinaire sinon. */
function Volet({
  dessin,
  titre,
  icone,
  children,
}: {
  dessin: boolean;
  titre: React.ReactNode;
  icone: typeof Inbox;
  children: React.ReactNode;
}): React.ReactElement {
  if (dessin) {
    return (
      <Repli icone={icone} titre={titre}>
        {children}
      </Repli>
    );
  }
  return (
    <details className="admin-card">
      <summary className="flex min-h-[44px] flex-wrap items-center justify-between gap-3">
        <span className="font-semibold">{titre}</span>
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

function Detail({
  retour,
  equipe,
  filtres,
  racine,
}: {
  retour: RetourLu;
  equipe: Personne[];
  filtres: string;
  racine: string;
}): React.ReactElement {
  const assigneAbsent = retour.assigneA && !equipe.some((p) => p.id === retour.assigneA);
  return (
    <div className="grid gap-4">
      <p>
        {LIBELLE_TYPE[retour.type]}, {ORIGINE[retour.origine] ?? retour.origine} ·{" "}
        <Link href={`${racine}/apporteurs/${retour.apporteurId}`}>Ouvrir sa fiche</Link>
      </p>
      <p className="[overflow-wrap:anywhere] whitespace-pre-wrap">
        {retour.effaceLe ? `Texte effacé le ${DATE.format(retour.effaceLe)}.` : retour.texte}
      </p>
      {retour.effaceLe ? null : (
        <form action={suivreRetour} className="grid items-end gap-3 md:grid-cols-4">
          <input type="hidden" name="id" value={retour.id} />
          <input type="hidden" name="filtres" value={filtres} />
          <label className="grid gap-1">
            État
            <select name="statut" defaultValue={retour.statut} className={CHAMP}>
              {STATUTS_RETOUR.map((s) => (
                <option key={s} value={s}>
                  {LIBELLE_STATUT[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Priorité
            <select name="priorite" defaultValue={retour.priorite} className={CHAMP}>
              {PRIORITES_RETOUR.map((p) => (
                <option key={p} value={p}>
                  {LIBELLE_PRIORITE[p]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Confié à
            <select name="assigneA" defaultValue={retour.assigneA ?? ""} className={CHAMP}>
              <option value="">Personne</option>
              {assigneAbsent ? <option value={retour.assigneA!}>Compte fermé</option> : null}
              {equipe.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nom}
                </option>
              ))}
            </select>
          </label>
          <AdminSubmitButton>Enregistrer le suivi</AdminSubmitButton>
        </form>
      )}
      {retour.gestes.length > 0 ? (
        <div>
          <h3 className="admin-h3">Historique</h3>
          <ul>
            {retour.gestes.map((g, i) => (
              <li key={i}>
                {DATE.format(g.le)} · {g.par ?? "compte supprimé"} ·{" "}
                {g.action === "apporteur.retour.creation" ? "créé" : "suivi modifié"}
                {g.statut
                  ? ` · ${LIBELLE_STATUT[g.statut as keyof typeof LIBELLE_STATUT] ?? g.statut}`
                  : ""}
                {g.priorite === "haute" ? " · priorité haute" : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function NouveauRetourFormulaire({
  apporteurs,
  filtres,
}: {
  apporteurs: Personne[];
  filtres: string;
}): React.ReactElement {
  return (
    <form action={creerRetourConsole} className="grid gap-3 md:grid-cols-3">
      <input type="hidden" name="filtres" value={filtres} />
      <label className="grid gap-1">
        Apporteur
        <select name="apporteurId" required defaultValue="" className={CHAMP}>
          <option value="" disabled>
            Choisir
          </option>
          {apporteurs.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nom}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        Type
        <select name="type" defaultValue="suggestion" className={CHAMP}>
          {TYPES_RETOUR.map((t) => (
            <option key={t} value={t}>
              {LIBELLE_TYPE[t]}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        Priorité
        <select name="priorite" defaultValue="normale" className={CHAMP}>
          {PRIORITES_RETOUR.map((p) => (
            <option key={p} value={p}>
              {LIBELLE_PRIORITE[p]}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 md:col-span-3">
        Sujet
        <input name="sujet" required maxLength={SUJET_MAX} className={CHAMP} />
      </label>
      <label className="grid gap-1 md:col-span-3">
        Ce qui a été dit
        <textarea name="texte" required rows={5} maxLength={TEXTE_MAX} className={CHAMP} />
        <span>Pour un retour client, ne recopiez aucune donnée sensible de l’entreprise.</span>
      </label>
      <div>
        <AdminSubmitButton>Enregistrer le retour</AdminSubmitButton>
      </div>
    </form>
  );
}
