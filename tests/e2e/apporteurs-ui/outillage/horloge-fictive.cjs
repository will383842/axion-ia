// Horloge fictive des captures : décale `Date` pour que « maintenant » vaille CAPTURE_HORLOGE (le temps continue
// d'avancer). À précharger sur le serveur LOCAL et sur `captures-espace-v10.ts`, jamais ailleurs :
//   NODE_OPTIONS="--require $PWD/tests/e2e/apporteurs-ui/outillage/horloge-fictive.cjs" CAPTURE_HORLOGE=2027-03-03T10:00:00+01:00
const cible = process.env.CAPTURE_HORLOGE;
if (cible && !globalThis.__horlogeFictive) {
  const Reelle = Date;
  const decalage = Reelle.parse(cible) - Reelle.now();
  if (Number.isNaN(decalage)) throw new Error("CAPTURE_HORLOGE illisible");
  const maintenant = () => Reelle.now() + decalage;
  globalThis.Date = class extends Reelle {
    constructor(...args) {
      if (args.length === 0) super(maintenant());
      else super(...args);
    }
    static now() {
      return maintenant();
    }
  };
  // Next réenveloppe `Date` en ne recopiant que les propriétés PROPRES : les statiques doivent l'être.
  globalThis.Date.UTC = Reelle.UTC;
  globalThis.Date.parse = Reelle.parse;
  globalThis.__horlogeFictive = true;
}
