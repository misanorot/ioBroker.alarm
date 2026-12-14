const assert = require('node:assert');
// the module is TypeScript: the tests run without a build
const tsx = require('tsx/cjs/api');

const { collectStateUsages, readStateUsagesRequest } = tsx.require('../src/lib/stateUsages.ts', __filename);

const INSTANCE = 'system.adapter.alarm.0';
const LINK = '#tab-instances/config/system.adapter.alarm.0';

/** A configuration with one row in every table */
function createConfig() {
    return {
        circuits: [
            { enabled: true, name: 'Front door', name_id: 'hm-rpc.0.door.STATE', alarm: true },
            { enabled: true, name: 'Garage', name_id: 'hm-rpc.0.garage.STATE' },
            { enabled: false, name: '', name_id: 'hm-rpc.0.window.STATE', night: true },
        ],
        shorts_in: [{ enabled: true, name: 'Key switch', name_id: 'zigbee.0.key.state', select_id: 'use.enable' }],
        shorts: [{ enabled: true, name: 'Siren', name_id: 'zigbee.0.siren.state', select_id: 'status.siren' }],
        one: [{ enabled: true, name: 'Smoke', name_id: 'zigbee.0.smoke.alarm' }],
        two: [{ enabled: false, name: 'Leak', name_id: 'zigbee.0.leak.alarm' }],
        one_name: 'Fire',
        two_name: '',
        zone_one: [{ enabled: true, name: 'Hall', name_id: 'hm-rpc.0.hall.MOTION' }],
        zone_two: [],
        presence: [
            {
                enabled: true,
                name: 'Lamp',
                name_id: 'hue.0.lamp.on',
                option_presence: 'time',
                presence_trigger_light: 'hm-rpc.0.lux.LUX',
            },
            { enabled: true, name: 'TV', name_id: 'lgtv.0.power', option_presence: 'light', presence_trigger_light: '' },
        ],
        sayit: [{ enabled: true, name: 'Kitchen', name_id: 'sayit.0.tts.text' }],
    };
}

describe('stateUsages: readStateUsagesRequest', () => {
    it('keeps only the IDs and a known language', () => {
        assert.deepStrictEqual(readStateUsagesRequest({ ids: ['a.0.b', 5, ''], lang: 'de', user: 'x' }), {
            ids: ['a.0.b'],
            lang: 'de',
        });
        assert.deepStrictEqual(readStateUsagesRequest({ ids: [], lang: 'xx' }), {});
        assert.deepStrictEqual(readStateUsagesRequest(null), {});
    });
});

describe('stateUsages: collectStateUsages', () => {
    it('reports every configured ID with its table, row, access and state', () => {
        const usages = collectStateUsages(createConfig(), { lang: 'en', instanceObjectId: INSTANCE });
        const brief = usages.map(usage => [usage.id, usage.where.join(' / '), usage.access.join(','), usage.active]);
        assert.deepStrictEqual(brief, [
            ['hm-rpc.0.door.STATE', 'Circuits / Front door', 'read,trigger', undefined],
            // enabled, but in none of the groups: not monitored
            ['hm-rpc.0.garage.STATE', 'Circuits / Garage', 'read,trigger', false],
            ['hm-rpc.0.window.STATE', 'Circuits / hm-rpc.0.window.STATE', 'read,trigger', false],
            ['zigbee.0.key.state', 'Input shortcuts / Key switch', 'read,trigger', undefined],
            ['zigbee.0.siren.state', 'Output shortcuts / Siren', 'write', undefined],
            ['zigbee.0.smoke.alarm', 'Other alarms / Fire / Smoke', 'read,trigger', undefined],
            ['zigbee.0.leak.alarm', 'Other alarms / 2 / Leak', 'read,trigger', false],
            ['hm-rpc.0.hall.MOTION', 'Zone one / Hall', 'read,trigger', undefined],
            ['hue.0.lamp.on', 'Presence / Lamp', 'write', undefined],
            // configured, but the lamp switches by the time
            ['hm-rpc.0.lux.LUX', 'Presence / Lamp / Light sensor', 'read', false],
            ['lgtv.0.power', 'Presence / TV', 'write', undefined],
            ['sayit.0.tts.text', 'Speech output / Kitchen', 'write', undefined],
        ]);
        for (const usage of usages) {
            assert.strictEqual(usage.objectId, INSTANCE);
            assert.strictEqual(usage.link, LINK);
        }
    });

    it('reports only the wanted IDs, in the language of the request', () => {
        const usages = collectStateUsages(createConfig(), {
            ids: ['zigbee.0.siren.state', 'not.used'],
            lang: 'de',
            instanceObjectId: INSTANCE,
        });
        assert.deepStrictEqual(usages, [
            {
                id: 'zigbee.0.siren.state',
                access: ['write'],
                where: ['Ausgabeverknüpfungen', 'Siren'],
                objectId: INSTANCE,
                link: LINK,
            },
        ]);
    });

    it('marks an ID with * as pattern and matches it against the wanted IDs', () => {
        const config = { circuits: [{ enabled: true, name: 'All doors', name_id: 'hm-rpc.0.*.STATE', alarm: true }] };
        const options = { lang: 'en', instanceObjectId: INSTANCE };
        assert.strictEqual(collectStateUsages(config, { ...options, ids: ['hm-rpc.0.door.STATE'] })[0].pattern, true);
        assert.deepStrictEqual(collectStateUsages(config, { ...options, ids: ['hm-rpc.1.door.STATE'] }), []);
    });

    it('copes with an old configuration without the tables', () => {
        assert.deepStrictEqual(collectStateUsages({}, { lang: 'en', instanceObjectId: INSTANCE }), []);
    });
});
