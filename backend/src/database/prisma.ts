import { PrismaClient } from '@prisma/client';

export function createPrisma(url?: string) {
  return new PrismaClient(url ? { datasourceUrl: url } : undefined);
}

export type Db = PrismaClient;
