/** Images embarquées dans la page : l'import donne leur adresse « data: » (voir outils/construire.mjs). */
declare module "*.webp" {
  const adresse: string;
  export default adresse;
}
