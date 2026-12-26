/**
 * Console V10, liste des apporteurs : recherche, tri, filtres, colonnes et vues enregistrées.
 * Composants SERVEUR, zéro JavaScript : des formulaires et des liens, l'état vit dans l'adresse.
 */
import Link from "next/link";

import { AdminButton } from "@/components/admin/ui";

import {
  COLONNES,
  TRIS,
  adresseListe,
  nombreDeFiltres,
  parametresDe,
  type CriteresListe,
  type VueEnregistree,
} from "./criteres-liste";

export interface VuesListe {
  liste: VueEnregistree[];
  enregistrer: (fd: FormData) => Promise<void>;
  retirer: (fd: FormData) => Promise<void>;
}

const CHAMP = "flex flex-col gap-1 text-[length:var(--text-admin-md)]";
const BOITE =
  "rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)]";
const SOMMAIRE = "flex min-h-[44px] cursor-pointer items-center px-4 font-medium";

export function OutilsListeV10({
  base,
  adminPrefix,
  onglet,
  criteres: c,
  identiteSeulement,
  vues,
}: {
  base: string;
  adminPrefix: string;
  onglet: string;
  criteres: CriteresListe;
  identiteSeulement: boolean;
  vues: VuesListe;
}): React.ReactElement {
  const filtres = nombreDeFiltres(c);
  const requete = new URLSearchParams({ onglet, ...parametresDe(c) }).toString();
  const sansFiltre = { ...c, q: "", ville: "", tva: "", parrain: "", du: "", au: "" } as const;
  return (
    <>
      {/* `key` : après un clic sur un lien, les champs déjà affichés ne reprennent pas un
          nouveau `defaultValue` ; le formulaire est donc reconstruit quand l'adresse change. */}
      <form
        key={requete}
        method="get"
        role="search"
        className="flex flex-col gap-[var(--space-admin-2)]"
      >
        <input type="hidden" name="onglet" value={onglet} />
        <div className="flex flex-wrap gap-[var(--space-admin-2)]">
          <input
            type="search"
            name="q"
            defaultValue={c.q}
            placeholder={identiteSeulement ? "Nom ou dénomination" : "Nom, e-mail, ville ou SIREN"}
            aria-label={
              identiteSeulement
                ? "Chercher un apporteur par nom ou dénomination"
                : "Chercher un apporteur par nom, e-mail, ville ou SIREN"
            }
            className="admin-input min-w-[16rem] flex-1"
          />
          <AdminButton type="submit" variant="secondary">
            Chercher
          </AdminButton>
          {c.q || filtres > 0 ? (
            <Link href={adresseListe(base, onglet, sansFiltre)} className="self-center underline">
              Effacer la recherche et les filtres
            </Link>
          ) : null}
        </div>
        <details className={BOITE}>
          <summary className={SOMMAIRE}>
            Trier, filtrer, colonnes
            {filtres > 0 ? ` (${filtres} filtre${filtres > 1 ? "s" : ""})` : ""}
          </summary>
          <div className="flex flex-col gap-[var(--space-admin-3)] px-4 pb-4">
            <div className="flex flex-wrap gap-[var(--space-admin-3)]">
              <label className={CHAMP}>
                Trier par
                <select name="tri" defaultValue={c.tri} className="admin-input">
                  {TRIS.map((t) => (
                    <option key={t.cle} value={t.cle}>
                      {t.libelle}
                    </option>
                  ))}
                </select>
              </label>
              <label className={CHAMP}>
                Ordre
                <select
                  name="sens"
                  defaultValue={parametresDe(c)["sens"] ?? ""}
                  className="admin-input"
                >
                  <option value="">Habituel pour ce tri</option>
                  <option value="asc">Croissant (A à Z, ancien d&apos;abord)</option>
                  <option value="desc">Décroissant (Z à A, récent d&apos;abord)</option>
                </select>
              </label>
              <label className={CHAMP}>
                Entré depuis le
                <input type="date" name="du" defaultValue={c.du} className="admin-input" />
              </label>
              <label className={CHAMP}>
                Entré jusqu&apos;au
                <input type="date" name="au" defaultValue={c.au} className="admin-input" />
              </label>
              {identiteSeulement ? null : (
                <>
                  <label className={CHAMP}>
                    Ville ou code postal
                    <input name="ville" defaultValue={c.ville} className="admin-input" />
                  </label>
                  <label className={CHAMP}>
                    Régime de TVA
                    <select name="tva" defaultValue={c.tva} className="admin-input">
                      <option value="">Tous</option>
                      <option value="franchise_293b">Franchise (article 293 B)</option>
                      <option value="assujetti">Assujetti</option>
                    </select>
                  </label>
                  <label className={CHAMP}>
                    Parrain
                    <select name="parrain" defaultValue={c.parrain} className="admin-input">
                      <option value="">Tous</option>
                      <option value="avec">Avec un parrain</option>
                      <option value="sans">Sans parrain</option>
                    </select>
                  </label>
                </>
              )}
            </div>
            <fieldset className="flex flex-wrap gap-x-[var(--space-admin-4)]">
              <legend className="font-medium">Colonnes affichées</legend>
              {COLONNES.map((col) => (
                <label key={col.cle} className="flex min-h-[44px] items-center gap-2">
                  <input
                    type="checkbox"
                    name="col"
                    value={col.cle}
                    defaultChecked={c.colonnes.includes(col.cle)}
                    className="size-5"
                  />
                  {col.libelle}
                </label>
              ))}
            </fieldset>
            <div>
              <AdminButton type="submit" variant="secondary">
                Appliquer
              </AdminButton>
            </div>
          </div>
        </details>
      </form>
      <details className={BOITE}>
        <summary className={SOMMAIRE}>
          Vues enregistrées{vues.liste.length > 0 ? ` (${vues.liste.length})` : ""}
        </summary>
        <div className="flex flex-col gap-[var(--space-admin-3)] px-4 pb-4">
          {vues.liste.length === 0 ? (
            <p>Aucune vue enregistrée dans ce navigateur.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {vues.liste.map((v) => (
                <li key={v.nom} className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
                  <Link
                    href={`${base}?${new URLSearchParams({
                      onglet,
                      ...Object.fromEntries(new URLSearchParams(v.requete)),
                    }).toString()}`}
                    className="inline-flex min-h-[44px] items-center underline"
                  >
                    {v.nom}
                  </Link>
                  <form action={vues.retirer} data-vues="">
                    <input type="hidden" name="adminPrefix" value={adminPrefix} />
                    <input type="hidden" name="onglet" value={onglet} />
                    <input type="hidden" name="requete" value={requete} />
                    <input type="hidden" name="nom" value={v.nom} />
                    <button type="submit" className="admin-button-secondary">
                      Retirer<span className="sr-only"> la vue {v.nom}</span>
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <form
            action={vues.enregistrer}
            data-vues=""
            className="flex flex-wrap items-end gap-[var(--space-admin-2)]"
          >
            <input type="hidden" name="adminPrefix" value={adminPrefix} />
            <input type="hidden" name="onglet" value={onglet} />
            <input type="hidden" name="requete" value={requete} />
            <label className={CHAMP}>
              Nom de la vue (tri, filtres et colonnes, sans la recherche)
              <input name="nom" required maxLength={40} className="admin-input" />
              <span>N&apos;y mettez pas le nom d&apos;une personne.</span>
            </label>
            <button type="submit" className="admin-button-secondary">
              Enregistrer la vue
            </button>
          </form>
        </div>
      </details>
    </>
  );
}
