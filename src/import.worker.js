import { parseCsv } from './csv.js';

self.onmessage = async ({ data: file }) => {
  try {
    const bytes = await file.arrayBuffer();
    let source;
    try {
      source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      source = new TextDecoder('windows-1251').decode(bytes);
    }
    self.postMessage({ data: parseCsv(source) });
  } catch (error) {
    self.postMessage({ error: error.message || 'Не удалось прочитать файл.' });
  }
};
