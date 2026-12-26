// Page Backlinks en lecture seule : la copie envoyée par la console du PC 1.
// Composant serveur : filtres, recherche et pages passent par l'URL.
// Aucune image distante n'est chargée.

import {
  AdminBadge,
  AdminButton,
  AdminCard,
  AdminEmptyState,
  AdminFilterTabs,
  AdminPageHeader,
  AdminPageShell,
  AdminPagination,
  AdminStatCard,
} from "@/components/admin/ui";
import type { ContenuBacklinks, SiteBacklinks, VueBacklinks } from "@/server/backlinks/schema";
import {
  CASES,
  PAR_PAGE,
  PUBLICS,
  caseDe,
  compter,
  estAncienne,
  filtrer,
  paginer,
  type CaseSite,
  type Parametres,
  type PublicVise,
} from "./filtrer";

const LIBELLE_CASE: Record<CaseSite, string> = {
  "a-refaire": "À refaire",
  "en-cours": "En cours",
  fait: "Fait",
  "pas-fait": "Pas encore fait",
};

const PASTILLE_CASE = {
  "a-refaire": { tone: "destructive", forme: "triangle" },
  "en-cours": { tone: "warning", forme: "carre" },
  fait: { tone: "success", forme: "rond" },
  "pas-fait": { tone: "neutral", forme: "cercle" },
} as const;

const LIBELLE_PUBLIC: Record<PublicVise, string> = {
  tous: "Tous",
  apporteurs: "Apporteurs",
  marque: "Axion-IA.com",
  dirigeant: "Williams Jullin",
};

const PASTILLE_ALERTE = {
  1: { tone: "destructive", forme: "triangle", libelle: "Urgent" },
  2: { tone: "warning", forme: "carre", libelle: "À voir" },
  3: { tone: "neutral", forme: "cercle", libelle: "Note" },
} as const;

const DATE_HEURE = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});
const DATE_SEULE = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeZone: "Europe/Paris",
});

/** Une date ISO est écrite en français ; tout autre texte est repris tel quel. */
function ecrireDate(valeur: string): string {
  const date = /^\d{4}-\d{2}-\d{2}/.test(valeur) ? new Date(valeur) : null;
  return date && !Number.isNaN(date.getTime()) ? DATE_SEULE.format(date) : valeur;
}

/** Lien sortant, rendu seulement pour une adresse http ou https. */
function LienExterne({ href, children }: { href: string | null; children: React.ReactNode }) {
  if (href === null || !/^https?:\/\//i.test(href)) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="admin-link">
      {children}
    </a>
  );
}

function adresse(base: string, p: Partial<Parametres>): string {
  const params = new URLSearchParams();
  if (p.case) params.set("case", p.case);
  if (p.public && p.public !== "tous") params.set("public", p.public);
  if (p.q) params.set("q", p.q);
  const suite = params.toString();
  return suite ? `${base}?${suite}` : base;
}

function Contenu({ contenu }: { contenu: ContenuBacklinks }) {
  const date = contenu.date
    ? ecrireDate(contenu.date)
    : contenu.datePrevue
      ? `prévu le ${ecrireDate(contenu.datePrevue)}`
      : null;
  return (
    <li className="flex flex-wrap items-baseline gap-x-[var(--space-admin-4)]">
      <span className="font-medium">{contenu.titre}</span>
      <span className="text-[color:var(--color-admin-fg-soft)]">
        {[contenu.type, contenu.etat, date].filter(Boolean).join(" · ")}
      </span>
      <LienExterne href={contenu.url}>Voir</LienExterne>
    </li>
  );
}

function Site({ site }: { site: SiteBacklinks }) {
  const caseSite = caseDe(site);
  const infos = [
    ["Type de lien", site.typeLien],
    ["Limites", site.limites],
    ["Dernier contenu", site.dernier && ecrireDate(site.dernier)],
    ["Prochain contenu", site.prochain && ecrireDate(site.prochain)],
  ].filter((ligne): ligne is [string, string] => Boolean(ligne[1]));

  return (
    <AdminCard variant="compact">
      <details>
        <summary className="cursor-pointer text-[length:var(--text-admin-base)]">
          {/* La mise en page est sur cet enfant : `flex` sur <summary> supprime le triangle. */}
          <span className="inline-flex max-w-[calc(100%-1.5em)] flex-wrap items-center gap-[var(--space-admin-4)] align-top">
            <span className="font-semibold">{site.nom}</span>
            {site.famille ? (
              <span className="text-[color:var(--color-admin-fg-soft)]">{site.famille}</span>
            ) : null}
            <AdminBadge {...PASTILLE_CASE[caseSite]}>{LIBELLE_CASE[caseSite]}</AdminBadge>
            <span className="text-[color:var(--color-admin-fg-soft)] tabular-nums">
              {`${site.nb.publies} publiés · ${site.nb.programmes} programmés · ${site.nb.attente} en attente`}
            </span>
          </span>
        </summary>
        <div className="mt-[var(--space-admin-5)] flex flex-col gap-[var(--space-admin-4)] text-[length:var(--text-admin-base)]">
          {site.alertes.length > 0 ? (
            <ul className="flex flex-col gap-[var(--space-admin-2)]">
              {site.alertes.map((alerte, i) => {
                const { libelle, ...pastille } = PASTILLE_ALERTE[alerte.niveau];
                return (
                  <li key={i} className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
                    <AdminBadge {...pastille}>{libelle}</AdminBadge>
                    <span>{alerte.texte}</span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {infos.length > 0 ? (
            <dl>
              {infos.map(([terme, valeur]) => (
                <div key={terme} className="flex flex-wrap gap-x-[var(--space-admin-3)]">
                  <dt className="text-[color:var(--color-admin-fg-soft)]">{terme} :</dt>
                  <dd>{valeur}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <p className="flex flex-wrap gap-[var(--space-admin-5)]">
            <LienExterne href={site.url}>Ouvrir le site</LienExterne>
            <LienExterne href={site.compte}>Mon compte</LienExterne>
          </p>
          {site.contenus.length > 0 ? (
            <ul className="flex flex-col gap-[var(--space-admin-2)]">
              {site.contenus.map((contenu, i) => (
                <Contenu key={i} contenu={contenu} />
              ))}
            </ul>
          ) : (
            <p className="text-[color:var(--color-admin-fg-soft)]">Aucun contenu.</p>
          )}
        </div>
      </details>
    </AdminCard>
  );
}

function Liste({
  vue,
  base,
  parametres,
}: {
  vue: VueBacklinks;
  base: string;
  parametres: Parametres;
}) {
  // Les compteurs suivent le public et la recherche : ils disent ce qu'un clic montrera.
  const nombres = compter(filtrer(vue.sites, { public: parametres.public, q: parametres.q }));
  const { elements, page, totalPages } = paginer(
    filtrer(vue.sites, parametres),
    parametres.page,
    PAR_PAGE,
  );

  return (
    <>
      {estAncienne(vue.genereLe) ? (
        <p
          role="alert"
          className="mb-[var(--space-admin-6)] rounded-[var(--radius-admin-md)] bg-[color:var(--color-admin-warning-soft)] p-[var(--space-admin-5)] text-[color:var(--color-admin-warning-fg)]"
        >
          La copie date de plus de 3 jours. Ouvrez la console sur le PC 1 pour la mettre à jour.
        </p>
      ) : null}

      <div className="mb-[var(--space-admin-6)] grid grid-cols-2 gap-[var(--space-admin-4)] lg:grid-cols-4">
        {CASES.map((c) => (
          <AdminStatCard
            key={c}
            label={LIBELLE_CASE[c]}
            value={nombres[c]}
            {...(parametres.case === c ? { meta: "Affiché. Cliquer pour tout voir" } : {})}
            href={adresse(base, { ...parametres, case: parametres.case === c ? null : c })}
          />
        ))}
      </div>

      <div className="mb-[var(--space-admin-6)] flex flex-wrap items-center gap-[var(--space-admin-5)]">
        <AdminFilterTabs
          current={parametres.public}
          options={PUBLICS.map((p) => ({
            value: p,
            label: LIBELLE_PUBLIC[p],
            href: adresse(base, { ...parametres, public: p }),
          }))}
        />
        <form method="get" action={base} role="search" className="flex gap-[var(--space-admin-3)]">
          {parametres.case ? <input type="hidden" name="case" value={parametres.case} /> : null}
          {parametres.public !== "tous" ? (
            <input type="hidden" name="public" value={parametres.public} />
          ) : null}
          <input
            type="search"
            name="q"
            defaultValue={parametres.q}
            maxLength={100}
            aria-label="Chercher un site ou un contenu"
            className="admin-input"
          />
          <AdminButton type="submit">Chercher</AdminButton>
        </form>
      </div>

      {elements.length === 0 ? (
        <AdminEmptyState title="Aucun site ne correspond." />
      ) : (
        <div className="flex flex-col gap-[var(--space-admin-3)]">
          {elements.map((site) => (
            <Site key={site.cle} site={site} />
          ))}
        </div>
      )}

      <AdminPagination
        page={page}
        totalPages={totalPages}
        baseHref={base}
        preservedParams={{
          case: parametres.case ?? undefined,
          public: parametres.public === "tous" ? undefined : parametres.public,
          q: parametres.q || undefined,
        }}
      />
    </>
  );
}

export function BacklinksV2({
  vue,
  base,
  parametres,
}: {
  vue: VueBacklinks | null;
  base: string;
  parametres: Parametres;
}) {
  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Backlinks"
        {...(vue
          ? { description: `Mis à jour le ${DATE_HEURE.format(new Date(vue.genereLe))}` }
          : {})}
      />
      {vue ? (
        <Liste vue={vue} base={base} parametres={parametres} />
      ) : (
        <AdminEmptyState
          title="Aucune donnée reçue pour l’instant."
          description="La copie est envoyée par la console backlinks du PC 1."
        />
      )}
      <p className="mt-[var(--space-admin-7)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        <LienExterne href="http://localhost:4747">Modifier (sur le PC 1 seulement)</LienExterne>
      </p>
    </AdminPageShell>
  );
}
