import {randomBytes} from 'node:crypto';

// logs/search-log/2026/12/11-001-<16 hex>.jsonl.gz.enc
// El sufijo aleatorio impide adivinar la URL en el bucket público (además, el contenido va cifrado)
export const buildArchiveKey = (tableFolder: string, archiveDate: Date, batchNumber: number): string =>
{
    const year  = archiveDate.getUTCFullYear();
    const month = String(archiveDate.getUTCMonth() + 1).padStart(2, '0');
    const day   = String(archiveDate.getUTCDate()).padStart(2, '0');
    const batch = String(batchNumber).padStart(3, '0');
    const suffix = randomBytes(8).toString('hex');
    return `logs/${tableFolder}/${year}/${month}/${day}-${batch}-${suffix}.jsonl.gz.enc`;
};

// Una fila por línea (JSON Lines): se puede leer por partes sin cargar todo el archivo
export const toJsonLines = (rows: object[]): string =>
    rows.map(row => JSON.stringify(row)).join('\n') + '\n';
