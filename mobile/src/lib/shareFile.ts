// Save-and-share helpers (web parity for browser downloads/prints):
// - Text/base64 payloads are written to the document directory and handed to
//   the native share sheet (Save to Files / send anywhere), like a download.
// - HTML can be sent to a printer or converted to a shareable PDF.

import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { Share } from 'react-native';

function safeFilename(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || 'koala-file';
}

function targetUri(filename: string): string {
  const dir = FileSystem.documentDirectory ?? FileSystem.cacheDirectory;
  if (!dir) throw new Error('No writable storage available on this device.');
  return `${dir}${safeFilename(filename)}`;
}

async function presentFile(uri: string, mimeType: string, dialogTitle: string): Promise<string> {
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType, dialogTitle });
  }
  return uri;
}

/** Write text content to a named file and open the native share/save sheet. */
export async function saveAndShareTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain',
): Promise<string> {
  const uri = targetUri(filename);
  await FileSystem.writeAsStringAsync(uri, content, { encoding: FileSystem.EncodingType.UTF8 });
  return presentFile(uri, mimeType, filename);
}

/** Write base64 content (e.g. a PNG data URL payload) to a file and share/save it. */
export async function saveAndShareBase64File(
  filename: string,
  base64: string,
  mimeType = 'image/png',
): Promise<string> {
  const uri = targetUri(filename);
  const payload = base64.includes(',') ? base64.split(',').pop() ?? base64 : base64;
  await FileSystem.writeAsStringAsync(uri, payload, { encoding: FileSystem.EncodingType.Base64 });
  return presentFile(uri, mimeType, filename);
}

/** Share plain text / a link through the native share sheet. */
export async function sharePlainText(message: string, title?: string, url?: string): Promise<void> {
  await Share.share({ message, title, ...(url ? { url } : {}) });
}

/** Print HTML through the native print flow (web window.print parity). */
export async function printHtml(html: string, _jobName?: string): Promise<void> {
  void _jobName;
  await Print.printAsync({ html });
}

/** Render HTML to a PDF file and open the share/save sheet for it. */
export async function saveAndShareHtmlPdf(html: string, filename: string): Promise<string> {
  const { uri } = await Print.printToFileAsync({ html });
  return presentFile(uri, 'application/pdf', filename);
}
