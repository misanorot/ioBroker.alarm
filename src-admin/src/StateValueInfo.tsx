import type React from 'react';
import { Component } from 'react';

import { Box, Tooltip } from '@mui/material';
import { I18n, type AdminConnection } from '@iobroker/gui-components';

/** How long a typed ID must stay unchanged before it is looked up */
const LOOKUP_DELAY = 400;

/** One timer for all values on the page, which only moves their "x minutes ago" on */
const tickListeners = new Set<(now: number) => void>();
let tickTimer: ReturnType<typeof setInterval> | null = null;

function onTick(listener: (now: number) => void): () => void {
    tickListeners.add(listener);
    tickTimer ||= setInterval(() => {
        const now = Date.now();
        tickListeners.forEach(cb => cb(now));
    }, 10_000);

    return (): void => {
        tickListeners.delete(listener);
        if (!tickListeners.size && tickTimer) {
            clearInterval(tickTimer);
            tickTimer = null;
        }
    };
}

/**
 * `common.states` comes as object, as array or in the old form `0:off;1:on`
 *
 * @param states `common.states` of the object
 */
function normalizeStates(states: unknown): Record<string, string> | null {
    if (!states) {
        return null;
    }
    if (typeof states === 'string') {
        const result: Record<string, string> = {};
        for (const part of states.split(';')) {
            const pos = part.indexOf(':');
            if (pos !== -1) {
                result[part.substring(0, pos).trim()] = part.substring(pos + 1).trim();
            }
        }
        return Object.keys(result).length ? result : null;
    }
    if (Array.isArray(states)) {
        const result: Record<string, string> = {};
        states.forEach((label, index) => (result[index.toString()] = String(label)));
        return result;
    }
    if (typeof states === 'object') {
        const result: Record<string, string> = {};
        const lang = I18n.getLanguage();
        for (const [key, label] of Object.entries(states as Record<string, unknown>)) {
            if (label && typeof label === 'object') {
                // a translated text
                const texts = label as Record<string, string>;
                result[key] = texts[lang] || texts.en || String(Object.values(texts)[0]);
            } else {
                result[key] = String(label);
            }
        }
        return Object.keys(result).length ? result : null;
    }
    return null;
}

function formatValue(val: ioBroker.StateValue | undefined, common: ioBroker.StateCommon | undefined): string {
    if (val === null || val === undefined) {
        return 'null';
    }
    const label = normalizeStates(common?.states)?.[String(val)];
    if (label !== undefined) {
        return label;
    }
    const text = typeof val === 'object' ? JSON.stringify(val) : String(val);
    return common?.unit ? `${text} ${common.unit}` : text;
}

function formatAgo(ts: number, now: number): string {
    const seconds = Math.round((now - ts) / 1000);
    const rtf = new Intl.RelativeTimeFormat(I18n.getLanguage(), { numeric: 'auto', style: 'short' });
    if (seconds < 5) {
        return rtf.format(0, 'second');
    }
    if (seconds < 60) {
        return rtf.format(-seconds, 'second');
    }
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
        return rtf.format(-minutes, 'minute');
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
        return rtf.format(-hours, 'hour');
    }
    const days = Math.floor(hours / 24);
    if (days < 30) {
        return rtf.format(-days, 'day');
    }
    const months = Math.floor(days / 30);
    if (months < 12) {
        return rtf.format(-months, 'month');
    }
    return rtf.format(-Math.floor(days / 365), 'year');
}

function formatDate(ts: number | undefined): string {
    return ts ? new Date(ts).toLocaleString(I18n.getLanguage()) : '-';
}

interface StateValueInfoProps {
    socket: AdminConnection;
    /** The ID as the user has typed or chosen it */
    id: string | undefined | null;
}

interface StateValueInfoState {
    /** The ID that is looked up and subscribed */
    id: string;
    /** `undefined` while it is looked up */
    obj: ioBroker.Object | null | undefined;
    /** `undefined` while it is looked up, `null` if the state has no value */
    state: ioBroker.State | null | undefined;
    now: number;
    /** Counts the updates after the first value, to let the value blink at each */
    updates: number;
}

/**
 * Shows under an object ID the current value of the state and how long ago it was updated last,
 * kept up to date by a subscription. An ID that does not exist or is no state is said so.
 */
export default class StateValueInfo extends Component<StateValueInfoProps, StateValueInfoState> {
    private lookupTimer: ReturnType<typeof setTimeout> | null = null;

    private subscribedId = '';

    private stopTick: (() => void) | null = null;

    private unmounted = false;

    constructor(props: StateValueInfoProps) {
        super(props);
        this.state = { id: '', obj: undefined, state: undefined, now: Date.now(), updates: 0 };
    }

    componentDidMount(): void {
        this.stopTick = onTick(now => this.setState({ now }));
        void this.lookup(StateValueInfo.cleanId(this.props.id));
    }

    componentDidUpdate(prevProps: StateValueInfoProps): void {
        if (prevProps.id !== this.props.id) {
            if (this.lookupTimer) {
                clearTimeout(this.lookupTimer);
            }
            this.lookupTimer = setTimeout(() => {
                this.lookupTimer = null;
                void this.lookup(StateValueInfo.cleanId(this.props.id));
            }, LOOKUP_DELAY);
        }
    }

    componentWillUnmount(): void {
        this.unmounted = true;
        if (this.lookupTimer) {
            clearTimeout(this.lookupTimer);
            this.lookupTimer = null;
        }
        this.stopTick?.();
        this.stopTick = null;
        this.unsubscribe();
    }

    private static cleanId(id: string | undefined | null): string {
        const cleaned = (id || '').trim();
        // a pattern is no single state
        return cleaned.includes('*') ? '' : cleaned;
    }

    private unsubscribe(): void {
        if (this.subscribedId) {
            this.props.socket.unsubscribeState(this.subscribedId, this.onStateChange);
            this.subscribedId = '';
        }
    }

    private async lookup(id: string): Promise<void> {
        if (id === this.state.id && (this.subscribedId === id || !id)) {
            return;
        }
        this.unsubscribe();
        this.setState({ id, obj: undefined, state: undefined, updates: 0 });
        if (!id) {
            return;
        }
        let obj: ioBroker.Object | null | undefined;
        try {
            obj = await this.props.socket.getObject(id);
        } catch {
            obj = null;
        }
        // the ID has been changed or the row has gone while the object was read
        if (this.unmounted || this.state.id !== id) {
            return;
        }
        this.setState({ obj: obj || null, state: obj?.type === 'state' ? null : undefined });
        if (obj?.type === 'state') {
            this.subscribedId = id;
            // calls `onStateChange` at once with the current value, if the state has one
            await this.props.socket.subscribeState(id, this.onStateChange);
        }
    }

    private onStateChange = (id: string, state: ioBroker.State | null | undefined): void => {
        if (this.unmounted || id !== this.subscribedId) {
            return;
        }
        this.setState(prev => ({
            state: state || null,
            now: Date.now(),
            updates: prev.state ? prev.updates + 1 : prev.updates,
        }));
    };

    private renderTooltip(): React.JSX.Element {
        const { state, obj } = this.state;
        const common = obj?.common as ioBroker.StateCommon | undefined;
        const rows: [string, string][] = [
            [I18n.t('oid_value'), state ? formatValue(state.val, common) : '-'],
            [I18n.t('oid_ack'), state ? I18n.t(state.ack ? 'oid_yes' : 'oid_no') : '-'],
            [I18n.t('oid_last_update'), formatDate(state?.ts)],
            [I18n.t('oid_last_change'), formatDate(state?.lc)],
            [I18n.t('oid_from'), state?.from || '-'],
        ];
        // the raw value, if a text of `common.states` or the unit is shown instead
        if (state && formatValue(state.val, undefined) !== formatValue(state.val, common)) {
            rows.splice(1, 0, [I18n.t('oid_raw_value'), formatValue(state.val, undefined)]);
        }

        return (
            <Box
                component="table"
                sx={{ borderSpacing: 0, '& td': { py: 0.125, verticalAlign: 'top' } }}
            >
                <tbody>
                    {rows.map(([label, text]) => (
                        <tr key={label}>
                            <Box
                                component="td"
                                sx={{ pr: 1.5, opacity: 0.7, whiteSpace: 'nowrap' }}
                            >
                                {label}
                            </Box>
                            <Box
                                component="td"
                                sx={{ wordBreak: 'break-all' }}
                            >
                                {text}
                            </Box>
                        </tr>
                    ))}
                </tbody>
            </Box>
        );
    }

    render(): React.JSX.Element | null {
        const { id, obj, state, now, updates } = this.state;
        if (!id || obj === undefined) {
            return null;
        }

        const lineSx = {
            fontSize: '0.75rem',
            lineHeight: 1.66,
            mt: 0.25,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
        } as const;

        if (!obj) {
            return <Box sx={{ ...lineSx, color: 'error.main' }}>{I18n.t('oid_not_found')}</Box>;
        }
        if (obj.type !== 'state') {
            return (
                <Box sx={{ ...lineSx, color: 'warning.main' }}>{I18n.t('oid_no_state').replace('%s', obj.type)}</Box>
            );
        }
        if (state === undefined) {
            return null;
        }
        if (!state) {
            return <Box sx={{ ...lineSx, color: 'text.disabled' }}>{I18n.t('oid_no_value')}</Box>;
        }

        return (
            <Tooltip
                title={this.renderTooltip()}
                placement="bottom-start"
                enterDelay={300}
            >
                <Box sx={{ ...lineSx, color: 'text.secondary' }}>
                    <Box
                        component="span"
                        // a new key restarts the animation at every update
                        key={updates}
                        sx={
                            updates
                                ? theme => ({
                                      fontWeight: 'bold',
                                      '@keyframes alarmStateValueUpdated': {
                                          '0%': { color: theme.palette.success.main },
                                          '100%': { color: theme.palette.text.primary },
                                      },
                                      animation: 'alarmStateValueUpdated 2s ease-in-out',
                                      color: 'text.primary',
                                  })
                                : { fontWeight: 'bold', color: 'text.primary' }
                        }
                    >
                        {formatValue(state.val, obj.common as ioBroker.StateCommon)}
                    </Box>
                    {` · ${formatAgo(state.ts, Math.max(now, state.ts))}`}
                </Box>
            </Tooltip>
        );
    }
}
