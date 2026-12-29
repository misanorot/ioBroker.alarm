const assert = require('node:assert');
const ioPackage = require('../io-package.json');

const CONTAINER_TYPES = new Set(['channel', 'folder', 'device']);
const EXPECTED_CHANNELS = ['zone', 'status', 'use', 'presence', 'homekit', 'info', 'other_alarms'];

describe('io-package.json: instanceObjects hierarchy', () => {
    it('declares all expected parent channels', () => {
        const byId = new Map(ioPackage.instanceObjects.map(obj => [obj._id, obj]));
        for (const id of EXPECTED_CHANNELS) {
            const obj = byId.get(id);
            assert.ok(obj, `missing parent object "${id}"`);
            assert.strictEqual(obj.type, 'channel', `expected "${id}" to have type "channel"`);
            assert.ok(obj.common?.name, `expected "${id}" to define common.name`);
            assert.ok(obj.native && typeof obj.native === 'object', `expected "${id}" to define native object`);
        }
    });

    it('declares every intermediate parent container before its children', () => {
        const seen = new Map();
        for (const obj of ioPackage.instanceObjects) {
            const parts = obj._id.split('.');
            for (let i = 1; i < parts.length; i++) {
                const prefix = parts.slice(0, i).join('.');
                const parent = seen.get(prefix);
                assert.ok(
                    parent,
                    `object "${obj._id}" is missing earlier parent object "${prefix}" in instanceObjects`,
                );
                assert.ok(
                    CONTAINER_TYPES.has(parent.type),
                    `parent "${prefix}" of "${obj._id}" must be a channel, folder, or device (got "${parent.type}")`,
                );
            }
            seen.set(obj._id, obj);
        }
    });

    it('does not declare any state object as an ancestor of another object', () => {
        const stateIds = new Set(ioPackage.instanceObjects.filter(obj => obj.type === 'state').map(obj => obj._id));
        for (const obj of ioPackage.instanceObjects) {
            const parts = obj._id.split('.');
            for (let i = 1; i < parts.length; i++) {
                const prefix = parts.slice(0, i).join('.');
                assert.ok(!stateIds.has(prefix), `state "${prefix}" must not be a parent of "${obj._id}"`);
            }
        }
    });
});
