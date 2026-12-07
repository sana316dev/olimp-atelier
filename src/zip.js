// ZIP minimal, sans compression (« store ») : un dossier de suivi s'exporte en
// un fichier lisible — suivi.json + les images à côté — puis se réimporte tel
// quel. Aucune dépendance : le format store se lit et s'écrit à la main.

const TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++)
    c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// 1er janvier 2026, minuit, au format DOS (date et heure d'un fichier ZIP).
const DATE_DOS = (((2026 - 1980) << 9) | (1 << 5) | 1) & 0xffff;
const HEURE_DOS = 0;

/** Construit un Blob ZIP à partir de [{ nom, octets }]. */
export function zipStore(fichiers) {
  const encodeur = new TextEncoder();
  const morceaux = [];
  const annuaire = [];
  let offset = 0;
  for (const fichier of fichiers) {
    const nom = encodeur.encode(fichier.nom);
    const donnees = fichier.octets;
    const crc = crc32(donnees);
    const entete = new Uint8Array(30 + nom.length);
    const vue = new DataView(entete.buffer);
    vue.setUint32(0, 0x04034b50, true);
    vue.setUint16(4, 20, true);
    vue.setUint16(6, 0x0800, true); // noms en UTF-8
    vue.setUint16(8, 0, true); // méthode : store
    vue.setUint16(10, HEURE_DOS, true);
    vue.setUint16(12, DATE_DOS, true);
    vue.setUint32(14, crc, true);
    vue.setUint32(18, donnees.length, true);
    vue.setUint32(22, donnees.length, true);
    vue.setUint16(26, nom.length, true);
    entete.set(nom, 30);
    morceaux.push(entete, donnees);
    annuaire.push({ nom, crc, taille: donnees.length, offset });
    offset += entete.length + donnees.length;
  }
  const debutAnnuaire = offset;
  for (const entree of annuaire) {
    const bloc = new Uint8Array(46 + entree.nom.length);
    const vue = new DataView(bloc.buffer);
    vue.setUint32(0, 0x02014b50, true);
    vue.setUint16(4, 20, true);
    vue.setUint16(6, 20, true);
    vue.setUint16(8, 0x0800, true);
    vue.setUint16(10, 0, true);
    vue.setUint16(12, HEURE_DOS, true);
    vue.setUint16(14, DATE_DOS, true);
    vue.setUint32(16, entree.crc, true);
    vue.setUint32(20, entree.taille, true);
    vue.setUint32(24, entree.taille, true);
    vue.setUint16(28, entree.nom.length, true);
    vue.setUint32(42, entree.offset, true);
    bloc.set(entree.nom, 46);
    morceaux.push(bloc);
    offset += bloc.length;
  }
  const fin = new Uint8Array(22);
  const vueFin = new DataView(fin.buffer);
  vueFin.setUint32(0, 0x06054b50, true);
  vueFin.setUint16(8, annuaire.length, true);
  vueFin.setUint16(10, annuaire.length, true);
  vueFin.setUint32(12, offset - debutAnnuaire, true);
  vueFin.setUint32(16, debutAnnuaire, true);
  morceaux.push(fin);
  return new Blob(morceaux, { type: "application/zip" });
}

/** Lit un ZIP « store » et rend { nom: Uint8Array }. */
export function unzipStore(octets) {
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.length);
  let fin = -1;
  for (let i = octets.length - 22; i >= 0 && i > octets.length - 65558; i--)
    if (vue.getUint32(i, true) === 0x06054b50) {
      fin = i;
      break;
    }
  if (fin < 0) throw Error("Ce fichier n’est pas une archive ZIP.");
  const nombre = vue.getUint16(fin + 10, true);
  let position = vue.getUint32(fin + 16, true);
  const decodeur = new TextDecoder();
  const sortie = {};
  for (let n = 0; n < nombre; n++) {
    if (vue.getUint32(position, true) !== 0x02014b50)
      throw Error("Annuaire ZIP illisible.");
    const methode = vue.getUint16(position + 10, true);
    const taille = vue.getUint32(position + 24, true);
    const longueurNom = vue.getUint16(position + 28, true);
    const longueurExtra = vue.getUint16(position + 30, true);
    const longueurCommentaire = vue.getUint16(position + 32, true);
    const local = vue.getUint32(position + 42, true);
    const nom = decodeur.decode(
      octets.subarray(position + 46, position + 46 + longueurNom),
    );
    if (methode !== 0)
      throw Error("Archive compressée non prise en charge : réexporte le suivi.");
    const debut = local + 30 + vue.getUint16(local + 26, true) + vue.getUint16(local + 28, true);
    sortie[nom] = octets.slice(debut, debut + taille);
    position += 46 + longueurNom + longueurExtra + longueurCommentaire;
  }
  return sortie;
}

/** Octets d'une data URL base64. */
export function octetsDataUrl(dataUrl) {
  const virgule = dataUrl.indexOf(",");
  if (virgule < 0) return new Uint8Array();
  const binaire = atob(dataUrl.slice(virgule + 1));
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets;
}

/** Data URL image à partir d'octets (par blocs pour ne pas saturer la pile). */
export function dataUrlImage(octets, mime = "image/jpeg") {
  let binaire = "";
  for (let i = 0; i < octets.length; i += 8192)
    binaire += String.fromCharCode(...octets.subarray(i, i + 8192));
  return "data:" + mime + ";base64," + btoa(binaire);
}

/** Ancien nom conservé pour les appels qui lisent des JPEG. */
export function dataUrlJpeg(octets) {
  return dataUrlImage(octets, "image/jpeg");
}

/** Extension de fichier d'une data URL image : le WebP se nomme .webp. */
export function extensionImage(dataUrl) {
  return /^data:image\/webp/i.test(String(dataUrl)) ? "webp" : "jpg";
}

/** Type MIME à redonner à une image réimportée, d'après son nom de fichier. */
export function mimeImage(nom) {
  return /\.webp$/i.test(String(nom)) ? "image/webp" : "image/jpeg";
}
