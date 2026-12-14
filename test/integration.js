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
    },
});
