/**
 * Fiche locale d'un département (LOCAL-3) : composant serveur, aucun JavaScript client.
 *
 * Deux formes, une seule source (la fiche publiée du département) :
 *  - `FicheDepartement` : page du département. Secteurs, métiers recherchés, villes, chiffres avec année
 *    et source cliquable, puis la phrase « partout en France ».
 *  - `FicheDepartementResume` : page finale d'une personne. 2 ou 3 secteurs et un lien vers le département,
 *    jamais de chiffre.
 * Les phrases sont écrites ici ; la fiche ne fournit que des clés, des libellés courts et des preuves.
 */
import { SECTOR_IA_OPPORTUNITIES } from "@/content/ville-tissu-data";
import { getRegionByDepartement, getVilleCore, isVilleIndexable } from "@/content/villes/core";
import { Link } from "@/i18n/navigation";
import { localiserDansDepartement } from "@/lib/equipe/departements";
import { Container } from "@/components/layout/Container";
import type { ContenuGeneriqueLocal } from "@/lib/equipe/contenu-generique-local";
import {
  cleSecteurDepuisLibelle,
  type FicheDepartement as Fiche,
} from "@/server/equipe/fiche-departement/schema";

const formatNombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

function libelleSecteur(cle: string): string | null {
  const s = SECTOR_IA_OPPORTUNITIES.find((x) => cleSecteurDepuisLibelle(x.labelFr) === cle);
  return s ? s.labelFr : null;
}

function secteursAffichables(fiche: Fiche): string[] {
  const vus = new Set<string>();
  const liste: string[] = [];
  for (const s of fiche.secteurs) {
    const l = libelleSecteur(s.cle);
    if (l && !vus.has(l)) {
      vus.add(l);
      liste.push(l);
    }
  }
  return liste;
}

export function cheminDepartement(code: string) {
  const region = getRegionByDepartement(code);
  return region
    ? ({
        pathname: "/implantations/[region]/departement/[code]",
        params: { region: region.slug, code: code.toLowerCase() },
      } as const)
    : null;
}

const SUR_ID = "fiche-dep-titre";

export function FicheDepartement({ fiche }: { fiche: Fiche }) {
  const secteurs = secteursAffichables(fiche);
  const metiers = fiche.metiers;
  const villes = fiche.villes.map((v) => {
    const ville = v.slug && isVilleIndexable(v.slug) ? getVilleCore(v.slug) : undefined;
    return { nom: v.nom, ville };
  });
  const chiffres = fiche.chiffres;
  if (secteurs.length === 0 && metiers.length === 0 && chiffres.length === 0) return null;

  return (
    <section aria-labelledby={SUR_ID} data-fiche-departement className="bg-sand py-12 sm:py-16">
      <Container>
        <h2
          id={SUR_ID}
          className="text-fg max-w-3xl text-[28px] leading-[1.1] font-extrabold tracking-[-0.03em] text-balance md:text-4xl"
        >
          {`L'IA au travail ${localiserDansDepartement(fiche.code) ?? "en France"}`}
        </h2>

        {chiffres.length > 0 ? (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-fiche-chiffres>
            {chiffres.map((c, i) => (
              <li key={`${c.id}-${i}`} className="bg-paper border-sand-deep rounded-2xl border p-5">
                <p className="text-terracotta text-[clamp(2.25rem,8vw,3.5rem)] leading-[0.9] font-extrabold tracking-[-0.05em]">
                  {formatNombre.format(c.valeur)}
                  <span className="text-fg ml-1 text-base font-bold tracking-normal">
                    {c.unite}
                  </span>
                </p>
                <p className="text-fg mt-3 text-base font-bold">{`${c.libelle} (${c.annee})`}</p>
                <p className="text-fg-muted mt-1 text-sm">
                  Source :{" "}
                  <a
                    href={c.preuve.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-terracotta font-semibold underline"
                  >
                    {c.preuve.organisme}
                  </a>
                </p>
              </li>
            ))}
          </ul>
        ) : null}

        {secteurs.length > 0 ? (
          <div className="mt-10">
            <h3 className="text-fg text-lg font-bold">Les secteurs qui comptent ici</h3>
            <ul className="mt-3 flex flex-wrap gap-2" data-fiche-secteurs>
              {secteurs.map((s) => (
                <li
                  key={s}
                  className="bg-paper text-fg border-sand-deep inline-flex rounded-full border px-4 py-2 text-sm font-semibold"
                >
                  {s}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {metiers.length > 0 ? (
          <div className="mt-8">
            <h3 className="text-fg text-lg font-bold">Les métiers du département</h3>
            <ul className="mt-3 flex flex-wrap gap-2" data-fiche-metiers>
              {metiers.map((m, i) => (
                <li
                  key={`${m.libelle}-${i}`}
                  className="bg-terracotta-soft text-fg inline-flex rounded-full px-4 py-2 text-sm font-semibold"
                >
                  {m.libelle}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {villes.length > 0 ? (
          <div className="mt-8">
            <h3 className="text-fg text-lg font-bold">Les villes</h3>
            <ul className="mt-3 flex flex-wrap gap-2" data-fiche-villes>
              {villes.map(({ nom, ville }, i) => (
                <li key={`${nom}-${i}`}>
                  {ville ? (
                    <Link
                      href={{
                        pathname: "/implantations/[region]/[ville]",
                        params: { region: ville.region, ville: ville.slug },
                      }}
                      className="bg-paper text-fg hover:text-terracotta border-sand-deep inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-sm font-semibold"
                    >
                      {nom}
                    </Link>
                  ) : (
                    <span className="bg-paper text-fg border-sand-deep inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-sm font-semibold">
                      {nom}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <p className="text-fg mt-10 text-lg font-bold">Nous intervenons partout en France.</p>
      </Container>
    </section>
  );
}

/** Page finale : 2 ou 3 secteurs et un lien vers le département, sans chiffre. */
export function FicheDepartementResume({
  fiche,
  nomDepartement,
}: {
  fiche: Fiche;
  nomDepartement: string;
}) {
  const secteurs = secteursAffichables(fiche).slice(0, 3);
  if (secteurs.length < 2) return null;
  const lien = cheminDepartement(fiche.code);
  return (
    <section
      aria-labelledby="fiche-dep-resume-titre"
      data-fiche-departement-resume
      className="bg-sand py-10 sm:py-12"
    >
      <Container>
        <h2
          id="fiche-dep-resume-titre"
          className="text-fg text-2xl leading-tight font-extrabold tracking-[-0.02em]"
        >
          {`Les secteurs qui comptent ${localiserDansDepartement(fiche.code) ?? "ici"}`}
        </h2>
        <ul className="mt-4 flex flex-wrap gap-2">
          {secteurs.map((s) => (
            <li
              key={s}
              className="bg-paper text-fg border-sand-deep inline-flex rounded-full border px-4 py-2 text-sm font-semibold"
            >
              {s}
            </li>
          ))}
        </ul>
        {lien ? (
          <p className="mt-5">
            <Link
              href={lien}
              className="text-terracotta inline-flex min-h-11 items-center text-base font-semibold underline"
            >
              {`Voir le département : ${nomDepartement}`}
            </Link>
          </p>
        ) : null}
      </Container>
    </section>
  );
}

/** Page générique d'une personne (LOCAL-4) : introduction, 3 secteurs avec un usage, lien vers les chiffres. Aucun chiffre ici. */
export function SectionGeneriqueLocale({
  contenu,
  code,
}: {
  contenu: ContenuGeneriqueLocal;
  code: string;
}) {
  const lien = cheminDepartement(code);
  return (
    <section
      aria-labelledby="generique-locale-titre"
      data-generique-locale
      className="bg-sand py-10 sm:py-12"
    >
      <Container>
        <h2
          id="generique-locale-titre"
          className="text-fg text-2xl leading-tight font-extrabold tracking-[-0.02em]"
        >
          {contenu.titre}
        </h2>
        <p className="text-fg-soft mt-3 max-w-3xl text-base leading-relaxed">
          {contenu.introduction}
        </p>
        <ul className="mt-6 grid gap-4 md:grid-cols-3">
          {contenu.secteurs.map((s) => (
            <li key={s.libelle} className="bg-paper border-sand-deep rounded-2xl border p-5">
              <h3 className="text-fg text-base font-bold">{s.libelle}</h3>
              <p className="text-fg-soft mt-2 text-sm leading-relaxed">{s.usage}</p>
            </li>
          ))}
        </ul>
        {lien ? (
          <p className="mt-6">
            <Link
              href={lien}
              className="text-terracotta inline-flex min-h-11 items-center text-base font-semibold underline"
            >
              {contenu.lienLibelle}
            </Link>
          </p>
        ) : null}
      </Container>
    </section>
  );
}
