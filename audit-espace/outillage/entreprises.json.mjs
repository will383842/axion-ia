// Entreprises INVENTÉES de l'annuaire simulé (noms, numéros et adresses fictifs).
const METIERS = [
  ["Menuiserie", "43.32A", "Travaux de menuiserie bois et PVC"],
  ["Boulangerie", "10.71C", "Boulangerie et boulangerie-pâtisserie"],
  ["Garage", "45.20A", "Entretien et réparation de véhicules"],
  ["Atelier", "25.62B", "Mécanique industrielle"],
  ["Transports", "49.41A", "Transports routiers de fret"],
  ["Plomberie", "43.22A", "Installation d'eau et de gaz"],
  ["Imprimerie", "18.12Z", "Autre imprimerie"],
  ["Cabinet", "69.20Z", "Activités comptables"],
  ["Traiteur", "56.21Z", "Services des traiteurs"],
  ["Paysages", "81.30Z", "Services d'aménagement paysager"],
];
const NOMS = ["Exemple", "du Modèle", "Fictif", "des Essais", "Dupont-Exemple", "de la Maquette"];
const VILLES = [
  ["Lyon", "69", "69001"],
  ["Villeurbanne", "69", "69100"],
  ["Grenoble", "38", "38000"],
  ["Bordeaux", "33", "33000"],
  ["Nantes", "44", "44000"],
];
const luhn = (s) =>
  [...s].reverse().reduce((a, c, i) => {
    let d = +c;
    if (i % 2) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    return a + d;
  }, 0) %
    10 ===
  0;
const suivant = (base, n) => {
  for (let i = n; ; i++) {
    const c = String(base + i);
    if (luhn(c)) return c;
  }
};
export const siretDe = (siren) => {
  for (let i = 1; ; i++) {
    const c = siren + String(i).padStart(5, "0");
    if (luhn(c)) return c;
  }
};
export const ENTREPRISES = [];
for (let i = 0; i < 60; i++) {
  const [metier, naf, libelle] = METIERS[i % 10];
  const [ville, dep, cp] = VILLES[(i + Math.floor(i / 10)) % 5];
  const siren = suivant(900100000 + i * 100, 0);
  ENTREPRISES.push({
    siren,
    siret: siretDe(siren),
    denomination: `${metier} ${NOMS[Math.floor(i / 10)]}`,
    naf,
    libelle,
    ville,
    dep,
    cp,
    effectif: ["00", "01", "03", "11", "12"][i % 5],
    creation: `20${String(5 + (i % 18)).padStart(2, "0")}-03-0${1 + (i % 8)}`,
    site: i % 3 ? null : `https://entreprise-${i}.exemple.invalid`,
  });
}
