/**
 * Which states of other adapters alarm uses: the answer to the message `getStateUsages` that admin sends to every
 * instance with `common.supportedMessages.stateUsages` (`StateUsagesRequest` / `StateUsagesAnswer` of js-controller 8,
 * defined here as `@iobroker/types` does not have them yet). admin shows it in the object browser ("used in") and
 * warns with it before an object is deleted or renamed.
 *
 * Everything comes from the configuration of the instance, the disabled rows too (`active: false`): the instance is
 * restarted whenever it changes, so the configuration is what runs.
 *
 * - The circuits, the input shortcuts, the other alarms and the zones are read, and their changes start something.
 * - The output shortcuts, the devices of the presence simulation and the speech outputs are written.
 * - The light sensor of a presence device is read when the device switches by the light.
 */
import type { AlarmAdapterConfig } from '../types';
/** `read`: the value is read, `write`: it is written, `trigger`: its change starts something */
export type StateUsageAccess = 'read' | 'write' | 'trigger';
/** One usage as admin expects it (`StateUsage` of js-controller 8) */
export interface StateUsage {
    /** ID of the state, or a pattern if `pattern` is set */
    id: string;
    /** `id` contains `*` */
    pattern?: boolean;
    access?: StateUsageAccess[];
    /** The place in the language of the request: the table, then the row */
    where: string[];
    /** The instance object that holds the configuration, `system.adapter.alarm.<instance>` */
    objectId?: string;
    /** The settings of the instance in admin */
    link?: string;
    /** `false` if the row is disabled or not used */
    active?: boolean;
}
/** The message of admin (`StateUsagesRequest` of js-controller 8) */
export interface StateUsagesRequest {
    /** Only the usages of these IDs; all without it */
    ids?: string[];
    /** The language of `where` */
    lang?: ioBroker.Languages;
}
/** The answer (`StateUsagesAnswer` of js-controller 8) */
export interface StateUsagesAnswer {
    version: 1;
    usages: StateUsage[];
    error?: string;
}
/**
 * Takes the IDs and the language from the message of admin and drops everything else
 *
 * @param message the message `getStateUsages`
 */
export declare function readStateUsagesRequest(message: unknown): StateUsagesRequest;
/** What `collectStateUsages` needs besides the configuration */
export interface CollectOptions {
    /** Only the usages of these IDs; all if not set or empty */
    ids?: string[];
    /** The language of `where` */
    lang: ioBroker.Languages;
    /** The object of the instance, `system.adapter.alarm.<instance>` */
    instanceObjectId: string;
}
/**
 * Collects the states that the configuration uses: one usage per row and ID
 *
 * @param config the configuration of the instance
 * @param options the request and the instance
 */
export declare function collectStateUsages(config: Partial<AlarmAdapterConfig>, options: CollectOptions): StateUsage[];
