import {Prisma} from '../../../generated/prisma/client.js';

// Los errores conocidos de Prisma (P2002, P2025...) se relanzan tal cual en el catch de los servicios:
// PrismaClientExceptionFilter los traduce a DATA_00x. Todo lo demás se convierte en SRV_000.
export const isPrismaKnownError = (error: unknown): error is Prisma.PrismaClientKnownRequestError =>
    error instanceof Prisma.PrismaClientKnownRequestError;
