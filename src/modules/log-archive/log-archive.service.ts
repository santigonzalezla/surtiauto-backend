import {Injectable, Logger} from '@nestjs/common';
import {Cron} from '@nestjs/schedule';
import {gzipSync} from 'node:zlib';
import {PrismaService} from '../prisma/prisma.service.js';
import {StorageService} from '../../utils/storage/storage.service.js';
import {environmentVariables} from '../../config/index.js';
import {encryptArchive} from './archive-crypto.util.js';
import {buildArchiveKey, toJsonLines} from './archive-key.util.js';

const BATCH_SIZE  = 5_000;
const MAX_BATCHES = 200;   // tope por corrida: si hay más, sigue la noche siguiente

type ArchivableRow = {id: string; createdAt: Date};

// Cada tabla de registro sabe leer un lote viejo y borrar por ids
interface ArchivableTable
{
    folder:     string;
    findBatch:  (cutoffDate: Date) => Promise<ArchivableRow[]>;
    deleteByIds: (rowIds: string[]) => Promise<unknown>;
}

// Mantiene Postgres liviano: los registros con más de LOG_RETENTION_DAYS días se mueven a R2
// (cifrados con LOG_ARCHIVE_KEY) y solo se borran después de confirmar que la subida quedó completa.
@Injectable()
export class LogArchiveService
{
    private readonly logger = new Logger(LogArchiveService.name);
    private readonly archivableTables: ArchivableTable[];

    constructor(
        private readonly prisma:         PrismaService,
        private readonly storageService: StorageService,
    )
    {
        const oldestFirst = {where: {}, orderBy: [{createdAt: 'asc' as const}, {id: 'asc' as const}], take: BATCH_SIZE};

        this.archivableTables = [
            {
                folder:      'audit-log',
                findBatch:   cutoffDate => this.prisma.auditLog.findMany({...oldestFirst, where: {createdAt: {lt: cutoffDate}}}),
                deleteByIds: rowIds => this.prisma.auditLog.deleteMany({where: {id: {in: rowIds}}}),
            },
            {
                folder:      'search-log',
                findBatch:   cutoffDate => this.prisma.searchLog.findMany({...oldestFirst, where: {createdAt: {lt: cutoffDate}}}),
                deleteByIds: rowIds => this.prisma.searchLog.deleteMany({where: {id: {in: rowIds}}}),
            },
            {
                folder:      'error-log',
                findBatch:   cutoffDate => this.prisma.errorLog.findMany({...oldestFirst, where: {createdAt: {lt: cutoffDate}}}),
                deleteByIds: rowIds => this.prisma.errorLog.deleteMany({where: {id: {in: rowIds}}}),
            },
            {
                // La regla de ciclo de vida de R2 conserva esta carpeta 5 años (prueba de la autorización)
                folder:      'consent-record',
                findBatch:   cutoffDate => this.prisma.consentRecord.findMany({...oldestFirst, where: {createdAt: {lt: cutoffDate}}}),
                deleteByIds: rowIds => this.prisma.consentRecord.deleteMany({where: {id: {in: rowIds}}}),
            },
        ];
    }

    @Cron('0 3 * * *', {name: 'log-archive', timeZone: 'America/Bogota'})
    async archiveOldLogs(): Promise<void>
    {
        if (!this.storageService.isArchiveEnabled()) return;

        const cutoffDate = new Date(Date.now() - environmentVariables.logRetentionDays * 86_400_000);
        for (const archivableTable of this.archivableTables)
        {
            try
            {
                const archivedCount = await this.archiveTable(archivableTable, cutoffDate);
                if (archivedCount > 0) this.logger.log(`archive → success table=${archivableTable.folder} rows=${archivedCount}`);
            }
            catch (error)
            {
                // Una tabla que falla no detiene las demás; lo ya verificado quedó borrado, el resto sigue en Postgres
                this.logger.error(`archive → failed table=${archivableTable.folder}`, error as Error);
            }
        }
    }

    private async archiveTable(archivableTable: ArchivableTable, cutoffDate: Date): Promise<number>
    {
        const runDate     = new Date();
        let archivedCount = 0;

        for (let batchNumber = 1; batchNumber <= MAX_BATCHES; batchNumber++)
        {
            const rows = await archivableTable.findBatch(cutoffDate);
            if (rows.length === 0) break;

            const archiveKey    = buildArchiveKey(archivableTable.folder, runDate, batchNumber);
            const encryptedBody = encryptArchive(gzipSync(toJsonLines(rows)), environmentVariables.logArchiveKey);

            await this.storageService.uploadArchive(archiveKey, encryptedBody);

            const storedSize = await this.storageService.archiveSize(archiveKey);
            if (storedSize !== encryptedBody.length)
                throw new Error(`verificación fallida key=${archiveKey} esperado=${encryptedBody.length} guardado=${storedSize}`);

            await archivableTable.deleteByIds(rows.map(row => row.id));
            archivedCount += rows.length;

            if (rows.length < BATCH_SIZE) break;
        }

        return archivedCount;
    }
}
