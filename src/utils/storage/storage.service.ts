import {Injectable, Logger} from '@nestjs/common';
import {DeleteObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client} from '@aws-sdk/client-s3';
import {environmentVariables} from '../../config/index.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';

// Almacenamiento en Cloudflare R2 (API compatible con S3), igual que LegalDocs.
// Dos buckets: el público de imágenes y uno privado para el archivo de registros.
// En desarrollo puede no estar configurado: la app arranca y la subida responde FILE_003.
@Injectable()
export class StorageService
{
    private readonly logger = new Logger(StorageService.name);
    private readonly client: S3Client | null;

    constructor()
    {
        const {r2AccountId, r2AccessKeyId, r2SecretAccessKey} = environmentVariables;
        const hasCredentials = Boolean(r2AccountId && r2AccessKeyId && r2SecretAccessKey);

        this.client = hasCredentials
            ? new S3Client({
                region:      'auto',
                endpoint:    `https://${r2AccountId}.r2.cloudflarestorage.com`,
                credentials: {accessKeyId: r2AccessKeyId, secretAccessKey: r2SecretAccessKey},
            })
            : null;

        if (!this.isConfigured())    this.logger.warn('R2 no configurado: la subida de imágenes está deshabilitada');
        if (!this.isArchiveEnabled()) this.logger.warn('R2_LOGS_BUCKET no configurado: los registros no se archivan');
    }

    isConfigured(): boolean
    {
        return Boolean(this.client && environmentVariables.r2Bucket && environmentVariables.r2PublicUrl);
    }

    isArchiveEnabled(): boolean
    {
        return Boolean(this.client && environmentVariables.r2LogsBucket);
    }

    // ─── IMÁGENES (bucket público) ────────────────────────────────────────────────

    // Sube un archivo y devuelve su URL pública
    async upload(key: string, body: Buffer, contentType: string): Promise<string>
    {
        if (!this.client || !this.isConfigured()) throw new BusinessException(ErrorCode.FILE_003);

        await this.client.send(new PutObjectCommand({
            Bucket:       environmentVariables.r2Bucket,
            Key:          key,
            Body:         body,
            ContentType:  contentType,
            CacheControl: 'public, max-age=31536000, immutable',
        }));

        this.logger.log(`upload → success key=${key}`);
        return `${environmentVariables.r2PublicUrl.replace(/\/$/, '')}/${key}`;
    }

    async delete(key: string): Promise<void>
    {
        if (!this.client || !this.isConfigured()) return;

        await this.client.send(new DeleteObjectCommand({Bucket: environmentVariables.r2Bucket, Key: key}));
        this.logger.log(`delete → success key=${key}`);
    }

    // ─── ARCHIVO DE REGISTROS (bucket privado) ───────────────────────────────────

    async uploadArchive(key: string, gzippedBody: Buffer): Promise<void>
    {
        if (!this.client || !this.isArchiveEnabled()) throw new Error('El archivo de registros no está configurado');

        await this.client.send(new PutObjectCommand({
            Bucket:          environmentVariables.r2LogsBucket,
            Key:             key,
            Body:            gzippedBody,
            ContentType:     'application/x-ndjson',
            ContentEncoding: 'gzip',
        }));
    }

    // Tamaño guardado en R2, para confirmar la subida antes de borrar filas de Postgres
    async archiveSize(key: string): Promise<number | null>
    {
        if (!this.client || !this.isArchiveEnabled()) return null;

        try
        {
            const objectHead = await this.client.send(new HeadObjectCommand({Bucket: environmentVariables.r2LogsBucket, Key: key}));
            return objectHead.ContentLength ?? null;
        }
        catch
        {
            return null;
        }
    }
}
