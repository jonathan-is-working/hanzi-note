/** Port Backup : plugin natif local DocumentPicker (Storage Access Framework). */
import { registerPlugin } from '@capacitor/core'

interface DocumentPickerPlugin {
  /** Ouvre « Enregistrer sous » (ACTION_CREATE_DOCUMENT). Ne JAMAIS y passer le contenu (cf. plugin natif). */
  createDocument(o: { filename: string; mimeType: string }): Promise<{ uri: string }>
  /** Écrit `content` en UTF-8 dans une URI obtenue par createDocument. */
  writeDocument(o: { uri: string; content: string }): Promise<{ bytes: number }>
  /** Ouvre le sélecteur (ACTION_OPEN_DOCUMENT) et renvoie le texte UTF-8. */
  openDocument(o: { mimeTypes: string[] }): Promise<{ uri: string; name: string | null; content: string }>
}

export const DocumentPicker = registerPlugin<DocumentPickerPlugin>('DocumentPicker')

/** Export en deux temps : choisir l'emplacement, puis écrire. */
export async function saveTextAs(filename: string, mimeType: string, content: string) {
  const { uri } = await DocumentPicker.createDocument({ filename, mimeType })
  const { bytes } = await DocumentPicker.writeDocument({ uri, content })
  return { uri, bytes }
}
