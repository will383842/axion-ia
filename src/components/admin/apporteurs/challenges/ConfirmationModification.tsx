/** Les cases d'une modification, vérifiées de nouveau côté serveur. */
export function ConfirmationModification({ publie, cartes }: { publie: boolean; cartes: boolean }) {
  const ligne = "flex min-h-[44px] items-center gap-3";
  const coche = "h-5 w-5 shrink-0";
  return (
    <div className="flex flex-col">
      {publie ? (
        <label className={ligne}>
          <input type="checkbox" name="case4" value="oui" className={coche} />
          <span>Si les nouvelles dates le rendent visible tout de suite, je le confirme.</span>
        </label>
      ) : null}
      {publie && cartes ? (
        <label className={ligne}>
          <input type="checkbox" name="case5" value="oui" required className={coche} />
          <span>Chaque carte de l&apos;affiche correspond à un article du règlement.</span>
        </label>
      ) : null}
      <label className={ligne}>
        <input type="checkbox" name="confirmer" value="oui" required className={coche} />
        <span>Je confirme la modification.</span>
      </label>
    </div>
  );
}
