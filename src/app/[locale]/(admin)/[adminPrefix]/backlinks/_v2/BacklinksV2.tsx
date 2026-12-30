// Page Backlinks en lecture seule : la copie envoyée par la console du PC 1.
// Composants serveur : filtres, recherche et pages passent par l'URL ; détails en `<details>`.
// Aucune image distante n'est chargée.

import Link from "next/link";
import { Archive, Clock, CloudOff, Lightbulb, SearchX } from "lucide-react";

import {
  AdminButton,
  AdminFilterTabs,
  AdminPageHeader,
  AdminPagination,
} from "@/components/admin/ui";
import { Bandeau, EtatVide, Repli } from "@/components/admin/ui/console";
import type { SiteBacklinks, VueBacklinks } from "@/server/backlinks/schema";
import { AFaire } from "./AFaire";
import { FicheSite, LienExterne } from "./FicheSite";
import {
  caseDe,
  comparerNoms,
  compter,
  CONTENUS,
  estAncienne,
  filtrer,
  paginer,
  PAR_PAGE,
  PUBLICS,
  retenir,
  type Parametres,
} from "./filtrer";
import { gestesAFaire, jourParis } from "./gestes";
import { accorder, LIBELLE_CONTENU, LIBELLE_PUBLIC, motCase } from "./mots";
import { Resume } from "./Resume";

const CONSOLE_PC1 = "http://localhost:4747";
const DANS_UN_REPLI = 12;

const DATE_HEURE = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

function adresse(base: string, p: Partial<Parametres>): string {
  const params = new URLSearchParams();
  if (p.case) params.set("case", p.case);
  if (p.public && p.public !== "tous") params.set("public", p.public);
  if (p.contenu && p.contenu !== "tous") params.set("contenu", p.contenu);
  if (p.q) params.set("q", p.q);
  const suite = params.toString();
  return suite ? `${base}?${suite}` : base;
}

function BoutonPc1() {
  return (
    <AdminButton variant="secondary" href={CONSOLE_PC1} target="_blank" rel="noopener noreferrer">
      Modifier (sur le PC 1 seulement)
    </AdminButton>
  );
}

function Filtres({ base, parametres }: { base: string; parametres: Parametres }) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex min-w-0 flex-col gap-3">
        <nav aria-label="Public visé">
          <AdminFilterTabs
            current={parametres.public}
            options={PUBLICS.map((p) => ({
              value: p,
              label: LIBELLE_PUBLIC[p],
              href: adresse(base, { ...parametres, public: p }),
            }))}
          />
        </nav>
        <nav aria-label="Articles et produits">
          <AdminFilterTabs
            current={parametres.contenu}
            options={CONTENUS.map((c) => ({
              value: c,
              label: LIBELLE_CONTENU[c],
              href: adresse(base, { ...parametres, contenu: c }),
            }))}
          />
        </nav>
      </div>
      <form method="get" action={base} role="search" className="flex flex-col gap-1">
        {parametres.case ? <input type="hidden" name="case" value={parametres.case} /> : null}
        {parametres.public !== "tous" ? (
          <input type="hidden" name="public" value={parametres.public} />
        ) : null}
        {parametres.contenu !== "tous" ? (
          <input type="hidden" name="contenu" value={parametres.contenu} />
        ) : null}
        <label htmlFor="bl-q" className="text-[15px] font-semibold">
          Chercher un site ou un contenu
        </label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="sm:w-[300px]">
            <input
              id="bl-q"
              type="search"
              name="q"
              defaultValue={parametres.q}
              maxLength={100}
              className="admin-input w-full"
            />
          </div>
          <AdminButton type="submit">Chercher</AdminButton>
        </div>
        {parametres.q ? (
          <Link
            href={adresse(base, { ...parametres, q: "" })}
            className="admin-link inline-flex min-h-[44px] items-center self-start text-[15px]"
          >
            Effacer la recherche
          </Link>
        ) : null}
      </form>
    </div>
  );
}

function RepliDeSites({
  icone,
  titre,
  sites,
  lienTout,
  motTout,
}: {
  icone: typeof Archive;
  titre: string;
  sites: SiteBacklinks[];
  lienTout: string;
  motTout: string;
}) {
  if (sites.length === 0) return null;
  return (
    <Repli icone={icone} titre={<h2 className="text-[16px]!">{titre}</h2>} bout={sites.length}>
      <ul>
        {sites.slice(0, DANS_UN_REPLI).map((site) => (
          <li
            key={site.cle}
            className="flex flex-wrap items-center gap-x-3 border-t border-[color:var(--cd-trait)] py-1 [overflow-wrap:anywhere]"
          >
            <span className="text-[16px] font-semibold">{site.nom}</span>
            {site.famille ? <span className="doux">{site.famille}</span> : null}
            <span className="ml-auto">
              <LienExterne href={site.url} suite={`de ${site.nom}`}>
                Ouvrir le site
              </LienExterne>
            </span>
          </li>
        ))}
      </ul>
      <Link
        href={lienTout}
        className="admin-link inline-flex min-h-[44px] items-center text-[15px] font-semibold"
      >
        {motTout}
      </Link>
    </Repli>
  );
}

const rangDe = (site: SiteBacklinks): number =>
  typeof site.rang === "number" ? site.rang : Number.MAX_SAFE_INTEGER;

function Ecran({
  vue,
  base,
  parametres,
  maintenant,
}: {
  vue: VueBacklinks;
  base: string;
  parametres: Parametres;
  maintenant: Date;
}) {
  const aujourdHui = jourParis(maintenant);
  const vueEnsemble = !parametres.case && !parametres.q && parametres.page <= 1;
  const filtreContenu = parametres.contenu !== "tous";
  let motListeVide = "Aucun site ne correspond.";
  if (parametres.contenu === "a-mettre" && !vue.sites.some((site) => site.accepte)) {
    motListeVide = "Ces réponses n'ont pas encore été envoyées par la console du PC 1.";
  } else if (vueEnsemble) {
    motListeVide = filtreContenu
      ? "Aucun site déjà commencé ne correspond. Voyez aussi les idées, plus bas."
      : "Aucun site commencé.";
  }
  // Les compteurs suivent le public et la recherche : ils disent ce qu'un clic montrera.
  const retenus = retenir(vue.sites, parametres);
  const nombres = compter(retenus);
  const liste = filtrer(vue.sites, parametres);
  const { elements, page, totalPages } = paginer(liste, parametres.page, PAR_PAGE);
  const titre = parametres.case
    ? motCase(parametres.case, liste.length)
    : parametres.q
      ? "Résultat de la recherche"
      : "Nos sites";

  const idees = retenus
    .filter((s) => caseDe(s) === "idee")
    .sort((a, b) => rangDe(a) - rangDe(b) || comparerNoms(a, b));
  const misDeCote = retenus.filter((s) => caseDe(s) === "mis-de-cote").sort(comparerNoms);

  return (
    <>
      {estAncienne(vue.genereLe, maintenant.getTime()) ? (
        <Bandeau
          ton="attention"
          icone={Clock}
          annonce="status"
          titre="La copie date de plus de 3 jours."
        >
          Ouvrez la console sur le PC 1 pour la mettre à jour.
        </Bandeau>
      ) : null}

      {vueEnsemble ? null : (
        <div>
          <AdminButton
            variant="secondary"
            href={adresse(base, { public: parametres.public, contenu: parametres.contenu })}
          >
            Revenir à la vue d&apos;ensemble
          </AdminButton>
        </div>
      )}

      <Resume
        nombres={nombres}
        choisie={parametres.case}
        lien={(c) => adresse(base, { ...parametres, case: c })}
        anneau={vueEnsemble}
      />

      {vueEnsemble ? <AFaire {...gestesAFaire(retenus)} aujourdHui={aujourdHui} /> : null}

      <Filtres base={base} parametres={parametres} />

      <section aria-labelledby="bl-liste" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="bl-liste">{titre}</h2>
          <p className="doux">{`${liste.length} ${accorder(liste.length, "site", "sites")}`}</p>
        </div>
        {elements.length === 0 ? (
          <EtatVide icone={SearchX} mot={motListeVide} />
        ) : (
          <ul className="flex flex-col gap-3">
            {elements.map((site) => (
              <FicheSite key={site.cle} site={site} aujourdHui={aujourdHui} />
            ))}
          </ul>
        )}
        <AdminPagination
          page={page}
          totalPages={totalPages}
          baseHref={base}
          preservedParams={{
            case: parametres.case ?? undefined,
            public: parametres.public === "tous" ? undefined : parametres.public,
            contenu: parametres.contenu === "tous" ? undefined : parametres.contenu,
            q: parametres.q || undefined,
          }}
          className="[&_a]:min-h-[44px]"
        />
      </section>

      {vueEnsemble ? (
        <>
          <RepliDeSites
            icone={Lightbulb}
            titre="Idées"
            sites={idees}
            lienTout={adresse(base, { ...parametres, case: "idee" })}
            motTout={accorder(idees.length, "Voir l'idée", `Voir les ${idees.length} idées`)}
          />
          <RepliDeSites
            icone={Archive}
            titre="Mis de côté"
            sites={misDeCote}
            lienTout={adresse(base, { ...parametres, case: "mis-de-cote" })}
            motTout={accorder(
              misDeCote.length,
              "Voir le site mis de côté",
              `Voir les ${misDeCote.length} sites mis de côté`,
            )}
          />
        </>
      ) : null}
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
  // L'heure est lue UNE fois : dates, retards et ancienneté partent du même instant.
  const maintenant = new Date();
  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4">
      <AdminPageHeader
        title="Backlinks"
        titreSurPlusieursLignes
        className="!mb-0 !border-0 !pb-0"
        {...(vue
          ? {
              description: `Les sites où l'entreprise est inscrite. Mis à jour le ${DATE_HEURE.format(new Date(vue.genereLe))}`,
              actions: <BoutonPc1 />,
            }
          : {})}
      />
      {vue ? (
        <Ecran vue={vue} base={base} parametres={parametres} maintenant={maintenant} />
      ) : (
        <EtatVide
          icone={CloudOff}
          mot="Aucune donnée reçue pour l’instant."
          geste={
            <>
              <p className="doux">La copie est envoyée par la console backlinks du PC 1.</p>
              <BoutonPc1 />
            </>
          }
        />
      )}
    </div>
  );
}
