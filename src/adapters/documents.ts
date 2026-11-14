/** Port Backup : plugin natif local DocumentPicker (Storage Access Framework). */
import { registerPlugin } from '@capacitor/core'

interface DocumentPickerPlugin {
  /** Ouvre « Enregistrer sous » (ACTION_CREATE_DOCUMENT) et écrit `content` en UTF-8. */
  createDocument(o: { filename: string; mimeType: string; content: string }): Promise<{ uri: string; bytes: number }>
  /** Ouvre le sélecteur (ACTION_OPEN_DOCUMENT) et renvoie le texte UTF-8. */
  openDocument(o: { mimeTypes: string[] }): Promise<{ uri: string; name: string | null; content: string }>
}

export const DocumentPicker = registerPlugin<DocumentPickerPlugin>('DocumentPicker')
