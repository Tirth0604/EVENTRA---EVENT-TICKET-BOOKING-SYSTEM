import { Prisma } from '@prisma/client';
import type { Db } from '../../database/prisma.js';
import { AppError } from '../../errors/AppError.js';
import type { Clock } from '../../utils/clock.js';
import { presentEvent } from './presenter.js';
import type { CreateEventInput } from './schemas.js';

export function isUniqueViolation(e: unknown, field?: string) {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== 'P2002') return false;
  if (!field) return true;
  const target = (e.meta?.target ?? []) as string[] | string;
  return String(target).includes(field);
}

const duplicateCode = () =>
  AppError.conflict('DUPLICATE_EVENT_CODE', 'An event with this event code already exists.');

export function createEventService(db: Db, clock: Clock) {
  return {
    async create(input: CreateEventInput) {
      if (input.startsAt.getTime() <= clock().getTime()) {
        throw AppError.badRequest('VALIDATION_ERROR', 'Event must start in the future.', [
          { field: 'startsAt', message: 'Event must start in the future.' },
        ]);
      }
      try {
        const event = await db.event.create({
          data: { ...input, seatsAvailable: input.totalSeats },
        });
        return presentEvent(event, clock());
      } catch (e) {
        if (isUniqueViolation(e)) throw duplicateCode();
        throw e;
      }
    },
  };
}

export type EventService = ReturnType<typeof createEventService>;
