/** Injectable time source so time-dependent business rules are deterministic in tests. */
export type Clock = () => Date;
export const systemClock: Clock = () => new Date();
