import type { Station } from "../domain/capacity.js";

export interface OperationSettings {
    stations: Station[];
    /** "HH:MM", São Paulo time; null = not informed. */
    pickupCutoff: string | null;
    updatedAt: Date;
}

export interface OperationSettingsRepository {
    /** Null until the seller saves them for the first time. */
    get(userId: string): Promise<OperationSettings | null>;
    save(userId: string, settings: { stations: Station[]; pickupCutoff: string | null }): Promise<OperationSettings>;
}
