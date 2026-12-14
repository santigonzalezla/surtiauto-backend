import {Prisma} from '../../../generated/prisma/client.js';

// ─── TIPOS DEL ORM ─────────────────────────────────────────────────────────────
// Único punto (junto con las entidades) que importa el cliente generado de Prisma.
// Servicios, utils y filtros usan estos nombres: cambiar de ORM es reescribir este archivo.

export type TransactionClient   = Prisma.TransactionClient;
export type JsonValue           = Prisma.JsonValue;
export type InputJsonValue      = Prisma.InputJsonValue;
export type DecimalValue        = Prisma.Decimal;
export type ProductWhereInput   = Prisma.ProductWhereInput;
export type ProductOrderByInput = Prisma.ProductOrderByWithRelationInput;
export type ProductInclude      = Prisma.ProductInclude;
export type ProductPayload<Include extends ProductInclude> = Prisma.ProductGetPayload<{include: Include}>;
export type WhatsAppOrderInclude = Prisma.WhatsAppOrderInclude;
export type WhatsAppOrderPayload<Include extends WhatsAppOrderInclude> = Prisma.WhatsAppOrderGetPayload<{include: Include}>;

// Error conocido de la base (P2002 único, P2025 no encontrado...): lo traduce PrismaClientExceptionFilter
export const KnownDatabaseError = Prisma.PrismaClientKnownRequestError;
export type KnownDatabaseError  = Prisma.PrismaClientKnownRequestError;

// SQL con parámetros (tagged template): nunca interpola texto del usuario
export const sql = Prisma.sql;
