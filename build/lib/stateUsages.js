"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readStateUsagesRequest = readStateUsagesRequest;
exports.collectStateUsages = collectStateUsages;
const LANGUAGES = ['en', 'de', 'ru', 'pt', 'nl', 'fr', 'it', 'es', 'pl', 'uk', 'zh-cn'];
/** The names of the tables, as the settings of the instance call them */
const TEXTS = {
    circuits: {
        en: 'Circuits',
        de: 'Kreise',
        ru: 'Шлейфы',
        pt: 'Circuitos',
        nl: 'Circuits',
        fr: 'Circuits',
        it: 'Circuiti',
        es: 'Circuitos',
        pl: 'Obwody',
        uk: 'Шлейфи',
        'zh-cn': '回路',
    },
    input: {
        en: 'Input shortcuts',
        de: 'Eingabeverknüpfungen',
        ru: 'Ярлыки ввода',
        pt: 'Atalhos de entrada',
        nl: 'Snelkoppelingen voor invoer',
        fr: 'Raccourcis de saisie',
        it: 'Scorciatoie di input',
        es: 'Atajos de entrada',
        pl: 'Skróty wejściowe',
        uk: 'Ярлики введення',
        'zh-cn': '输入快捷键',
    },
    output: {
        en: 'Output shortcuts',
        de: 'Ausgabeverknüpfungen',
        ru: 'Ярлыки вывода',
        pt: 'Atalhos de saída',
        nl: 'Uitvoersnelkoppelingen',
        fr: 'Raccourcis de sortie',
        it: 'Scorciatoie di uscita',
        es: 'Atajos de salida',
        pl: 'Skróty wyjściowe',
        uk: 'Ярлики виводу',
        'zh-cn': '输出快捷键',
    },
    otherAlarms: {
        en: 'Other alarms',
        de: 'Andere Alarme',
        ru: 'Другие тревоги',
        pt: 'Outros alarmes',
        nl: 'Andere alarmen',
        fr: 'Autres alarmes',
        it: 'Altri allarmi',
        es: 'Otras alarmas',
        pl: 'Inne alarmy',
        uk: 'Інші тривоги',
        'zh-cn': '其他警报',
    },
    zone_one: {
        en: 'Zone one',
        de: 'Zone 1',
        ru: 'Зона 1',
        pt: 'Zona 1',
        nl: 'Zone 1',
        fr: 'Zone 1',
        it: 'Zona 1',
        es: 'Zona 1',
        pl: 'Strefa 1',
        uk: 'Зона 1',
        'zh-cn': '区域 1',
    },
    zone_two: {
        en: 'Zone two',
        de: 'Zone 2',
        ru: 'Зона 2',
        pt: 'Zona 2',
        nl: 'Zone 2',
        fr: 'Zone 2',
        it: 'Zona 2',
        es: 'Zona 2',
        pl: 'Strefa 2',
        uk: 'Зона 2',
        'zh-cn': '区域 2',
    },
    zone_three: {
        en: 'Zone three',
        de: 'Zone 3',
        ru: 'Зона 3',
        pt: 'Zona 3',
        nl: 'Zone 3',
        fr: 'Zone 3',
        it: 'Zona 3',
        es: 'Zona 3',
        pl: 'Strefa 3',
        uk: 'Зона 3',
        'zh-cn': '区域 3',
    },
    presence: {
        en: 'Presence',
        de: 'Anwesenheit',
        ru: 'Присутствие',
        pt: 'Presença',
        nl: 'Aanwezigheid',
        fr: 'Présence',
        it: 'Presenza',
        es: 'Presencia',
        pl: 'Obecność',
        uk: 'Присутність',
        'zh-cn': '在场模拟',
    },
    lightSensor: {
        en: 'Light sensor',
        de: 'Lichtsensor',
        ru: 'Датчик освещённости',
        pt: 'Sensor de luz',
        nl: 'Lichtsensor',
        fr: 'Capteur de luminosité',
        it: 'Sensore di luce',
        es: 'Sensor de luz',
        pl: 'Czujnik światła',
        uk: 'Датчик освітленості',
        'zh-cn': '光线传感器',
    },
    sayit: {
        en: 'Speech output',
        de: 'Sprachausgabe',
        ru: 'Голосовой вывод',
        pt: 'Saída de voz',
        nl: 'Spraakuitvoer',
        fr: 'Sortie vocale',
        it: 'Uscita vocale',
        es: 'Salida de voz',
        pl: 'Wyjście głosowe',
        uk: 'Голосовий вихід',
        'zh-cn': '语音输出',
    },
};
const READ_TRIGGER = ['read', 'trigger'];
const WRITE = ['write'];
/**
 * Takes the IDs and the language from the message of admin and drops everything else
 *
 * @param message the message `getStateUsages`
 */
function readStateUsagesRequest(message) {
    const request = {};
    if (!message || typeof message !== 'object') {
        return request;
    }
    if ('ids' in message && Array.isArray(message.ids)) {
        const ids = message.ids.filter((id) => typeof id === 'string' && !!id);
        // an empty list asks for everything, like no list
        if (ids.length) {
            request.ids = ids;
        }
    }
    const lang = 'lang' in message ? LANGUAGES.find(language => language === message.lang) : undefined;
    if (lang) {
        request.lang = lang;
    }
    return request;
}
/**
 * A pattern with `*` as a regular expression
 *
 * @param pattern e.g. `hm-rpc.0.*.STATE`
 */
function patternToRegExp(pattern) {
    return new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);
}
/**
 * The rows of a table of the configuration; an old configuration may not have the table at all
 *
 * @param table the table
 */
function rowsOf(table) {
    return Array.isArray(table) ? table.filter(row => !!row && typeof row === 'object') : [];
}
/**
 * Collects the states that the configuration uses: one usage per row and ID
 *
 * @param config the configuration of the instance
 * @param options the request and the instance
 */
function collectStateUsages(config, options) {
    const lang = options.lang;
    const wanted = options.ids?.length ? new Set(options.ids) : null;
    const link = `#tab-instances/config/${options.instanceObjectId}`;
    const result = [];
    const text = (key) => TEXTS[key][lang] || TEXTS[key].en;
    /**
     * Adds one usage, if the ID is set and wanted
     *
     * @param id the configured ID
     * @param access how it is used
     * @param where the table, then the row
     * @param active false if the row is disabled or not used
     */
    const add = (id, access, where, active) => {
        if (typeof id !== 'string' || !id.trim()) {
            return;
        }
        const pattern = id.includes('*');
        if (wanted && !wanted.has(id)) {
            if (!pattern) {
                return;
            }
            const regExp = patternToRegExp(id);
            if (![...wanted].some(one => regExp.test(one))) {
                return;
            }
        }
        const usage = { id, access: [...access], where, objectId: options.instanceObjectId, link };
        if (pattern) {
            usage.pattern = true;
        }
        if (!active) {
            usage.active = false;
        }
        result.push(usage);
    };
    /**
     * The name of a row, or its ID if it has none
     *
     * @param row the row
     * @param row.name its name
     * @param row.name_id its ID
     */
    const nameOf = (row) => (typeof row.name === 'string' && row.name.trim()) || row.name_id;
    // a circuit is monitored only in at least one of the groups
    for (const row of rowsOf(config.circuits)) {
        const used = row.alarm || row.warning || row.night || row.leave;
        add(row.name_id, READ_TRIGGER, [text('circuits'), nameOf(row)], !!row.enabled && !!used);
    }
    for (const row of rowsOf(config.shorts_in)) {
        add(row.name_id, READ_TRIGGER, [text('input'), nameOf(row)], !!row.enabled);
    }
    for (const row of rowsOf(config.shorts)) {
        add(row.name_id, WRITE, [text('output'), nameOf(row)], !!row.enabled);
    }
    const others = [
        [config.one, config.one_name],
        [config.two, config.two_name],
    ];
    others.forEach(([table, name], i) => {
        const alarmName = (typeof name === 'string' && name.trim()) || String(i + 1);
        for (const row of rowsOf(table)) {
            add(row.name_id, READ_TRIGGER, [text('otherAlarms'), alarmName, nameOf(row)], !!row.enabled);
        }
    });
    for (const zone of ['zone_one', 'zone_two', 'zone_three']) {
        for (const row of rowsOf(config[zone])) {
            add(row.name_id, READ_TRIGGER, [text(zone), nameOf(row)], !!row.enabled);
        }
    }
    for (const row of rowsOf(config.presence)) {
        add(row.name_id, WRITE, [text('presence'), nameOf(row)], !!row.enabled);
        add(row.presence_trigger_light, ['read'], [text('presence'), nameOf(row), text('lightSensor')], !!row.enabled && row.option_presence === 'light');
    }
    for (const row of rowsOf(config.sayit)) {
        add(row.name_id, WRITE, [text('sayit'), nameOf(row)], !!row.enabled);
    }
    return result;
}
//# sourceMappingURL=stateUsages.js.map