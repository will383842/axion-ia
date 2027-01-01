// Liste des sources d'actualités (lot A2). Composant serveur ; seuls les formulaires sont clients.
// `sources === null` : lecture impossible → « indisponible », jamais une liste vide.

import { FormulaireAvecRefus } from "@/components/admin/content-gen/FormulaireAvecRefus";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import type { RssSourceRow } from "@/server/actions/content-gen/rss-sources";
import {
  ajouterSource,
  basculerSource,
  eteindrePublicationAuto,
  modifierSource,
  retirerSource,
} from "./actions";

function site(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function Champs({ nom, url }: { nom?: string; url?: string }) {
  return (
    <>
      <label>
        Nom
        <input name="name" required minLength={2} maxLength={200} defaultValue={nom} />
      </label>
      <label>
        Adresse du flux
        <input name="url" type="url" required maxLength={500} defaultValue={url} />
      </label>
    </>
  );
}

export function Sources({
  sources,
  peutRetirer,
}: {
  sources: ReadonlyArray<RssSourceRow> | null;
  peutRetirer: boolean;
}) {
  return (
    <>
      <section className="cc-carte cc-rg-ajout" aria-labelledby="rg-ajout">
        <h3 id="rg-ajout">Ajouter une source</h3>
        <FormulaireAvecRefus action={ajouterSource} className="cc-rg-action">
          <div className="cc-rg-champs">
            <Champs />
            <SubmitButton className="cc-btn cc-btn-p" pendingLabel="Ajout…">
              Ajouter
            </SubmitButton>
          </div>
        </FormulaireAvecRefus>
      </section>

      {sources === null ? (
        <p className="cc-vide-carte" role="status">
          La liste des sources est indisponible. Réessayez dans un instant.
        </p>
      ) : sources.length === 0 ? (
        <p className="cc-vide-carte">Aucune source pour le moment.</p>
      ) : (
        <>
          {sources.some((s) => s.autoPublish) ? (
            <p className="cc-date">
              La « publication automatique » d’une source n’a plus d’effet. Vous pouvez l’éteindre.
            </p>
          ) : null}
          <ul className="cc-liste" aria-label="Sources des actualités">
            {sources.map((s) => (
              <li key={s.id} className="cc-ligne cc-rg-ligne">
                <div>
                  <h3 className="cc-une-ligne">{s.name}</h3>
                  <a className="cc-une-ligne cc-meta" href={s.url} target="_blank" rel="noopener">
                    {site(s.url)}
                  </a>
                  <div className="cc-rg-etats">
                    <span className={s.enabled ? "cc-tag cc-vert" : "cc-tag cc-sable"}>
                      {s.enabled ? "Active" : "Coupée"}
                    </span>
                    {s.autoPublish ? (
                      <span className="cc-tag cc-sable">Publication automatique : cochée</span>
                    ) : null}
                  </div>
                </div>
                <div className="cc-act">
                  <FormulaireAvecRefus action={basculerSource}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="enabled" value={String(!s.enabled)} />
                    <SubmitButton
                      className="cc-btn cc-btn-s cc-sm"
                      ariaLabel={`${s.enabled ? "Couper" : "Activer"} ${s.name}`}
                    >
                      {s.enabled ? "Couper" : "Activer"}
                    </SubmitButton>
                  </FormulaireAvecRefus>
                  {s.autoPublish ? (
                    <FormulaireAvecRefus action={eteindrePublicationAuto}>
                      <input type="hidden" name="id" value={s.id} />
                      <SubmitButton
                        className="cc-btn cc-btn-s cc-sm"
                        ariaLabel={`Éteindre la publication automatique : ${s.name}`}
                      >
                        Éteindre la publication automatique
                      </SubmitButton>
                    </FormulaireAvecRefus>
                  ) : null}
                  {peutRetirer ? (
                    <FormulaireAvecRefus action={retirerSource}>
                      <input type="hidden" name="id" value={s.id} />
                      <ConfirmSubmitButton
                        className="cc-btn cc-btn-n cc-sm"
                        ariaLabel={`Retirer ${s.name}`}
                        confirmMessage={`Retirer la source « ${s.name} » ? Cette action est irréversible.`}
                      >
                        Retirer
                      </ConfirmSubmitButton>
                    </FormulaireAvecRefus>
                  ) : null}
                </div>
                <details className="cc-rg-modifier">
                  <summary>Modifier le nom ou l’adresse</summary>
                  <FormulaireAvecRefus action={modifierSource} className="cc-rg-action">
                    <input type="hidden" name="id" value={s.id} />
                    <div className="cc-rg-champs">
                      <Champs nom={s.name} url={s.url} />
                      <SubmitButton className="cc-btn cc-btn-s" pendingLabel="Enregistrement…">
                        Enregistrer
                      </SubmitButton>
                    </div>
                  </FormulaireAvecRefus>
                </details>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
