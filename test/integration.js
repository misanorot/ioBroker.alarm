const path = require('path');
const assert = require('node:assert');
const { tests } = require('@iobroker/testing');

// Run integration tests - See https://github.com/ioBroker/testing for a detailed explanation and further options
tests.integration(path.join(__dirname, '..'), {
    defineAdditionalTests({ suite }) {
        suite('getStateUsages', getHarness => {
            it('answers admin with the states of the configuration', async function () {
                this.timeout(60_000);
                const harness = getHarness();
                await harness.changeAdapterConfig('alarm', {
                    native: {
                        circuits: [{ enabled: true, name: 'Front door', name_id: 'hm-rpc.0.door.STATE', alarm: true }],
                        shorts: [{ enabled: false, name: 'Siren', name_id: 'zigbee.0.siren.state' }],
                    },
                });
                await harness.startAdapterAndWait();
                const answer = await new Promise(resolve =>
                    harness.sendTo('alarm.0', 'getStateUsages', { lang: 'en' }, resolve),
                );
                assert.strictEqual(answer.version, 1);
                assert.deepStrictEqual(
                    answer.usages.map(usage => [usage.id, usage.where.join(' / '), usage.active]),
                    [
                        ['hm-rpc.0.door.STATE', 'Circuits / Front door', undefined],
                        ['zigbee.0.siren.state', 'Output shortcuts / Siren', false],
                    ],
                );
            });
        });

        suite('parent objects', getHarness => {
            it('recreates missing parent channels on startup without overwriting existing ones', async function () {
                this.timeout(60_000);
                const harness = getHarness();
                if (harness.isAdapterRunning()) {
                    await harness.stopAdapter();
                }

                // Simulate an existing instance upgraded from <= 5.5.0 where parent channels are absent
                for (const missing of ['alarm.0.info', 'alarm.0.homekit']) {
                    await harness.objects.delObjectAsync(missing);
                }

                await harness.startAdapterAndWait();

                const list = await harness.objects.getObjectListAsync({
                    startkey: 'alarm.0.',
                    endkey: 'alarm.0.\u9999',
                });
                const byId = new Map(list.rows.map(row => [row.id, row.value]));

                const expectedChannels = ['zone', 'status', 'use', 'presence', 'homekit', 'info', 'other_alarms'];
                for (const name of expectedChannels) {
                    const id = `alarm.0.${name}`;
                    assert.ok(byId.has(id), `expected parent channel "${id}" to exist`);
                    assert.strictEqual(byId.get(id).type, 'channel', `expected "${id}" to be a channel`);
                }

                for (const id of byId.keys()) {
                    const parts = id.split('.');
                    for (let i = 3; i < parts.length; i++) {
                        const prefix = parts.slice(0, i).join('.');
                        assert.ok(byId.has(prefix), `object "${id}" is missing parent object "${prefix}"`);
                    }
                }
            });
        });
    },
});
