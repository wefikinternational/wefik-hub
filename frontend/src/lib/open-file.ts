import api from './api';

/**
 * Open a private file served by our API (e.g. an expense receipt) in a new tab.
 * The file is fetched with the user's token and shown from a blob URL, so it is
 * never reachable by a bare link. Only our own `/api/v1/...` paths are accepted.
 */
export async function openApiFile(url: string) {
  const m = (url || '').match(/\/api\/v1(\/[^#]*)$/);
  if (!m || /^\s*[\/]{2}/.test(m[1])) throw new Error('Unsupported file link');
  const win = window.open('', '_blank');
  try {
    const res = await api.get(m[1], { responseType: 'blob' });
    const type = String(res.headers['content-type'] || '');
    const safe = /^(application\/pdf|image\/(png|jpeg|webp))/.test(type) ? type : 'application/octet-stream';
    const blobUrl = URL.createObjectURL(new Blob([res.data], { type: safe }));
    if (win) win.location.href = blobUrl; else window.open(blobUrl, '_blank');
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  } catch (e) {
    win?.close();
    throw e;
  }
}
