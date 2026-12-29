/** Splits "Tatara Bridge Climb (多々羅大橋)" into its English and Japanese halves. */
export function splitLandmark(name: string): { en: string; jp: string } {
  const m = /^(.*?)\s*[(（](.+)[)）]\s*$/.exec(name);
  return m ? { en: m[1], jp: m[2] } : { en: name, jp: '' };
}
