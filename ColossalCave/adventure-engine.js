/**
 * @file ColossalCave/adventure-engine.js
 * @description Pure headless text-adventure engine for Colossal Cave Adventure (Homage).
 * Zero DOM dependencies — can be imported by index.html or Node.js tests.
 */

export const INITIAL_LAMP_TURNS = 200;
export const LAMP_WARNING_TURNS = 15;

export const VOCABULARY = {
    verbs: [
        'go', 'get', 'take', 'drop', 'use', 'open', 'close',
        'lock', 'unlock', 'look', 'examine', 'inventory', 'i',
        'help', 'light', 'extinguish', 'read', 'xyzzy', 'restart'
    ],
    directions: {
        north: 'north', n: 'north',
        south: 'south', s: 'south',
        east: 'east', e: 'east',
        west: 'west', w: 'west',
        up: 'up', u: 'up',
        down: 'down', d: 'down'
    },
    prepositions: ['on', 'with', 'at', 'to', 'in'],
    articles: ['the', 'a', 'an']
};

export function createInitialRooms() {
    return {
        outside: {
            id: 'outside',
            name: 'End of a Road',
            description:
                "You are standing at the end of a road before a small brick building. Around you is a forest. A small stream flows out of the building and down a gully.\nA weathered flyer is tacked to the building's door.",
            isDark: false,
            exits: {
                east: { to: 'insideBuilding', door: 'building_door' },
                west: { to: 'forest1', message: 'You head into the forest.' },
                south: { to: null, message: 'The gully is too steep and slippery to descend here.' },
                north: { to: 'forest1', message: 'You push into the dense forest.' }
            },
            details: {
                road: 'The road is paved and well-maintained, but ends abruptly here.',
                building: "It's a small, sturdy brick building. It looks like a well house.",
                forest: 'The forest looks dark and deep.',
                stream: 'The stream is clear and flows gently from the building.',
                gully: 'The gully is rocky and drops away sharply.',
                door: 'The main door to the building. It seems unlocked.'
            }
        },
        insideBuilding: {
            id: 'insideBuilding',
            name: 'Inside Well House',
            description:
                'You are inside a building, a well house for a large spring. Water bubbles up from a grate in the floor. There are some keys on a hook on the wall, and an old brass lamp sits on a dusty shelf.',
            isDark: false,
            exits: {
                west: { to: 'outside', door: 'building_door' },
                down: {
                    to: 'grateTop',
                    requiresGrateOpen: true,
                    messageBlocked: 'The grate is closed and locked.'
                }
            },
            details: {
                spring: 'Clear water bubbles up from below the grate.',
                grate: 'A heavy steel grate covers an opening in the floor. It looks very solid.',
                hook: 'A simple iron hook on the wall.',
                shelf: 'A dusty wooden shelf.',
                door: 'The wooden door leads back outside to the west.'
            }
        },
        forest1: {
            id: 'forest1',
            name: 'Forest Path',
            description:
                'You are on a path in a dense forest. The air is cool and damp. The path continues to the west and north. You can go back east to the road.',
            isDark: false,
            exits: {
                east: { to: 'outside' },
                west: { to: 'forest2' },
                north: { to: 'clearing' }
            },
            details: {
                path: 'A narrow, winding path through the trees.',
                trees: 'Tall, imposing trees block out much of the sunlight.',
                forest: 'Dense evergreens surround the narrow path.'
            }
        },
        forest2: {
            id: 'forest2',
            name: 'Deep Forest',
            description:
                "The forest is very thick here. It's getting darker. You sense you could get lost easily. A faint path leads east.",
            isDark: true,
            exits: {
                east: { to: 'forest1' }
            },
            details: {
                forest: "It's hard to see far in any direction.",
                path: 'A faint trail winds back east.'
            }
        },
        clearing: {
            id: 'clearing',
            name: 'Small Clearing',
            description:
                "You've found a small, sun-dappled clearing. A large, flat rock sits in the center. A path leads south back into the forest.",
            isDark: false,
            exits: {
                south: { to: 'forest1' }
            },
            details: {
                rock: 'A large, moss-covered rock, flat enough to sit on.',
                path: 'A trail leads south into the dense trees.'
            }
        },
        grateTop: {
            id: 'grateTop',
            name: 'Top of Grate Chamber',
            description:
                'You are in a 20-foot depression floored with bare dirt. The grate you came through is above you. A dark, narrow opening leads further down.',
            isDark: true,
            exits: {
                up: {
                    to: 'insideBuilding',
                    requiresGrateOpen: true,
                    messageBlocked: "The grate is closed. You can't go up."
                },
                down: {
                    to: 'cobbleCrawl',
                    message: 'You squeeze into the dark opening and begin to crawl.'
                }
            },
            details: {
                dirt: 'The floor is packed earth.',
                opening: 'A tight, uninviting hole leading downwards.',
                grate: 'The steel grate is now above you.'
            }
        },
        cobbleCrawl: {
            id: 'cobbleCrawl',
            name: 'Cobble Crawl',
            description:
                'You are crawling over sharp cobbles in a low passage. The passage continues west, or you can crawl back east the way you came.',
            isDark: true,
            exits: {
                east: { to: 'grateTop', message: 'You crawl back towards the grate chamber.' },
                west: { to: 'debrisRoom', message: 'You continue crawling west.' }
            },
            details: {
                cobbles: 'Sharp, uncomfortable stones.',
                passage: 'The passage is tight and claustrophobic.'
            }
        },
        debrisRoom: {
            id: 'debrisRoom',
            name: 'Debris Room',
            description:
                "You are in a debris room, filled with stuff washed in from the surface. A low wide passage with cobbles becomes plugged with mud and debris here, but an awkward canyon leads upward and west. A note on the wall says 'MAGIC WORD XYZZY'.",
            isDark: true,
            exits: {
                east: { to: 'cobbleCrawl', message: 'You crawl back east through the low passage.' }
            },
            details: {
                debris: 'A messy pile of leaves, twigs, and mud.',
                mud: 'Thick, sticky mud.',
                canyon: 'A narrow, rocky passage leading upwards, currently blocked by fallen rock.',
                note: "A scribbled note on the wall reads: 'MAGIC WORD XYZZY'.",
                wall: "A damp rock wall. Scratched into the stone is 'MAGIC WORD XYZZY'."
            }
        }
    };
}

export function createInitialItems() {
    return {
        keys: {
            id: 'keys',
            name: 'set of keys',
            description: 'A small, rusty set of keys.',
            location: 'insideBuilding',
            properties: { takeable: true, isKey: true, unlocks: 'grate_lock' }
        },
        lamp: {
            id: 'lamp',
            name: 'brass lamp',
            description: 'A sturdy brass lantern. Flipping the switch lights it with a bright, steady glow.',
            location: 'insideBuilding',
            properties: { takeable: true, isLit: false, lightable: true }
        },
        flyer: {
            id: 'flyer',
            name: 'weathered flyer',
            description:
                "It's a tattered piece of paper. It reads: 'WELCOME TO COLOSSAL CAVE ADVENTURE! (IF STUCK TYPE HELP FOR SOME HINTS)'",
            location: 'outside',
            properties: { takeable: true, readable: true }
        },
        grate: {
            id: 'grate',
            name: 'steel grate',
            description: 'A heavy steel grate. It has a sturdy lock.',
            location: 'insideBuilding',
            sharedLocations: ['insideBuilding', 'grateTop'],
            properties: {
                takeable: false,
                isLocked: true,
                isOpen: false,
                lockId: 'grate_lock'
            }
        },
        note: {
            id: 'note',
            name: 'small note',
            description: "A hastily scribbled note. It says: 'Beware the darkness below!'",
            location: 'clearing',
            properties: { takeable: true, readable: true }
        }
    };
}

const VERB_SYNONYMS = {
    get: 'take',
    grab: 'take',
    i: 'inventory',
    inv: 'inventory',
    examine: 'look',
    x: 'look',
    l: 'look',
    reset: 'restart'
};

const NOUN_SYNONYMS = {
    n: 'north',
    s: 'south',
    e: 'east',
    w: 'west',
    u: 'up',
    d: 'down',
    key: 'keys',
    'set of keys': 'keys',
    lantern: 'lamp',
    'brass lamp': 'lamp',
    'brass lantern': 'lamp',
    'weathered flyer': 'flyer',
    'steel grate': 'grate',
    'small note': 'note'
};

function cleanNounPhrase(tokens) {
    const filtered = tokens.slice();
    while (filtered.length > 0 && (VOCABULARY.articles.includes(filtered[0]) || ['at', 'to', 'in', 'on'].includes(filtered[0]))) {
        filtered.shift();
    }
    const phrase = filtered.join(' ').trim();
    return NOUN_SYNONYMS[phrase] || phrase;
}

export function parseInput(inputString) {
    const raw = String(inputString || '').toLowerCase().trim();
    if (!raw) {
        return { verb: '', noun: '', instrument: '' };
    }

    const words = raw.split(/\s+/);

    // Single-word direction shortcut: "n", "north", "down", etc.
    if (words.length === 1 && VOCABULARY.directions[words[0]]) {
        return { verb: 'go', noun: VOCABULARY.directions[words[0]], instrument: '' };
    }

    let verb = words[0];
    let rest = words.slice(1);

    // Two-word phrasal verbs
    if (verb === 'turn' && rest[0] === 'on') {
        verb = 'light';
        rest = rest.slice(1);
    } else if (verb === 'turn' && rest[0] === 'off') {
        verb = 'extinguish';
        rest = rest.slice(1);
    } else if (verb === 'pick' && rest[0] === 'up') {
        verb = 'take';
        rest = rest.slice(1);
    }

    const normalizedVerb = VERB_SYNONYMS[verb] || verb;

    // Split optional "with <instrument>" clause
    const withIndex = rest.indexOf('with');
    let nounTokens = rest;
    let instrumentTokens = [];
    if (withIndex !== -1) {
        nounTokens = rest.slice(0, withIndex);
        instrumentTokens = rest.slice(withIndex + 1);
    }

    const noun = cleanNounPhrase(nounTokens);
    const instrument = cleanNounPhrase(instrumentTokens);

    return { verb: normalizedVerb, noun, instrument };
}

export class AdventureGame {
    constructor() {
        this.rooms = {};
        this.items = {};
        this.state = null;
        this.reset();
    }

    reset() {
        this.rooms = createInitialRooms();
        this.items = createInitialItems();
        this.state = {
            currentRoom: 'outside',
            inventory: [],
            turns: 0,
            isGameOver: false,
            lampTurnsLeft: INITIAL_LAMP_TURNS,
            hintGiven: false
        };
        const lines = [{ text: 'You find yourself at the...', type: 'system-message' }];
        lines.push(...this.describeRoom(this.state.currentRoom));
        return lines;
    }

    getSnapshot() {
        const currentRoom = this.rooms[this.state.currentRoom];
        return {
            currentRoom: this.state.currentRoom,
            currentRoomName: currentRoom ? currentRoom.name : '',
            inventory: [...this.state.inventory],
            turns: this.state.turns,
            isGameOver: this.state.isGameOver,
            lampTurnsLeft: this.state.lampTurnsLeft,
            isLampLit: this.items.lamp.properties.isLit,
            hasLight: this.hasLight(this.state.currentRoom),
            isDark: this.isRoomDark(this.state.currentRoom),
            grateLocked: this.items.grate.properties.isLocked,
            grateOpen: this.items.grate.properties.isOpen
        };
    }

    hasLight(roomId = this.state.currentRoom) {
        const lamp = this.items.lamp;
        if (!lamp.properties.isLit) return false;
        return this.state.inventory.includes('lamp') || lamp.location === roomId;
    }

    isRoomDark(roomId = this.state.currentRoom) {
        const room = this.rooms[roomId];
        return Boolean(room && room.isDark && !this.hasLight(roomId));
    }

    isItemInRoom(item, roomId = this.state.currentRoom) {
        if (item.location === roomId) return true;
        if (Array.isArray(item.sharedLocations) && item.sharedLocations.includes(roomId)) {
            return true;
        }
        return false;
    }

    matchItem(item, noun) {
        if (!noun) return false;
        return item.id === noun || item.name.toLowerCase().includes(noun);
    }

    canPassExit(exitInfo) {
        if (!exitInfo) return false;
        if (exitInfo.requiresGrateOpen) {
            return Boolean(this.items.grate.properties.isOpen);
        }
        return true;
    }

    describeRoom(roomId = this.state.currentRoom) {
        const lines = [];
        const room = this.rooms[roomId];
        if (!room) {
            lines.push({ text: 'Error: Room not found!', type: 'error-message' });
            return lines;
        }

        lines.push({ text: room.name, type: 'location-name' });

        if (this.isRoomDark(roomId)) {
            lines.push({
                text: "It is pitch black. You are likely to be eaten by a grue if you don't find some light.",
                type: ''
            });
            lines.push({
                text: 'You can try to GO in a direction (N, S, E, W, U, D).',
                type: ''
            });
            return lines;
        }

        lines.push({ text: room.description, type: '' });

        const visibleItems = Object.values(this.items).filter(
            item => item.location === roomId && item.properties.takeable
        );
        if (visibleItems.length > 0) {
            lines.push({ text: 'You see here:', type: '' });
            for (const item of visibleItems) {
                const suffix = item.id === 'lamp' && item.properties.isLit ? ' (lit)' : '';
                lines.push({ text: `- ${item.name}${suffix} (${item.id})`, type: '' });
            }
        }

        const availableDirs = [];
        for (const [dir, exitInfo] of Object.entries(room.exits)) {
            if (exitInfo && (exitInfo.to || exitInfo.message) && this.canPassExit(exitInfo)) {
                availableDirs.push(dir.toUpperCase());
            }
        }

        if (availableDirs.length > 0) {
            lines.push({ text: `Obvious exits are: ${availableDirs.join(' ')}.`, type: '' });
        } else {
            lines.push({ text: 'There are no obvious exits.', type: '' });
        }

        return lines;
    }

    tickLamp(lines) {
        if (!this.items.lamp.properties.isLit) return;
        this.state.lampTurnsLeft = Math.max(0, this.state.lampTurnsLeft - 1);
        if (this.state.lampTurnsLeft === LAMP_WARNING_TURNS) {
            lines.push({ text: 'Your brass lamp is getting dim.', type: 'system-message' });
        } else if (this.state.lampTurnsLeft === 0) {
            this.items.lamp.properties.isLit = false;
            lines.push({ text: 'Your brass lamp flickers and goes out!', type: 'error-message' });
            if (this.isRoomDark(this.state.currentRoom)) {
                lines.push(...this.describeRoom(this.state.currentRoom));
            }
        }
    }

    execute(inputString) {
        const trimmed = String(inputString || '').trim();
        if (!trimmed) {
            return { lines: [], state: this.getSnapshot() };
        }
        const parsed = parseInput(trimmed);
        const lines = this.processCommand(parsed.verb, parsed.noun, parsed.instrument);
        return { lines, state: this.getSnapshot() };
    }

    processCommand(verb, noun = '', instrument = '') {
        const lines = [];
        if (!verb) return lines;

        if (verb === 'restart') {
            return this.reset();
        }

        if (this.state.isGameOver) {
            lines.push({ text: "The adventure has ended. Type 'RESTART' to play again.", type: 'system-message' });
            return lines;
        }

        this.state.turns++;
        const currentRoomData = this.rooms[this.state.currentRoom];
        const isDarkNow = this.isRoomDark(this.state.currentRoom);

        // Commands allowed regardless of darkness
        if (verb === 'help') {
            lines.push({
                text: 'Try commands like: GO [direction] (or just N/S/E/W/U/D), LOOK, EXAMINE [object], TAKE [object], DROP [object], READ [object], USE [object], LIGHT LAMP, EXTINGUISH LAMP, INVENTORY (or I), UNLOCK GRATE WITH KEYS, LOCK GRATE, OPEN/CLOSE GRATE, RESTART.',
                type: ''
            });
            if (!this.state.hintGiven && this.state.currentRoom === 'outside') {
                lines.push({
                    text: "Hint: There's a flyer on the building door. Try 'READ FLYER'.",
                    type: 'system-message'
                });
                this.state.hintGiven = true;
            }
            this.tickLamp(lines);
            return lines;
        }

        if (verb === 'inventory') {
            if (this.state.inventory.length === 0) {
                lines.push({ text: 'You are not carrying anything.', type: '' });
            } else {
                lines.push({ text: 'You are carrying:', type: '' });
                for (const itemId of this.state.inventory) {
                    let display = this.items[itemId].name;
                    if (itemId === 'lamp' && this.items.lamp.properties.isLit) {
                        display += ' (lit)';
                    }
                    lines.push({ text: `- ${display} (${itemId})`, type: '' });
                }
            }
            this.tickLamp(lines);
            return lines;
        }

        if (verb === 'xyzzy') {
            if (this.state.currentRoom === 'debrisRoom') {
                if (!isDarkNow) {
                    this.state.currentRoom = 'insideBuilding';
                    lines.push({
                        text: "A hollow voice says 'XYZZY'. The cavern shimmers and you are whisked back to the Well House!",
                        type: 'system-message'
                    });
                    lines.push(...this.describeRoom(this.state.currentRoom));
                } else {
                    lines.push({ text: "A hollow voice says 'FOO'. Nothing happens here.", type: '' });
                    lines.push({ text: 'Perhaps you should find some light first.', type: '' });
                }
            } else if (this.state.currentRoom === 'insideBuilding') {
                this.state.currentRoom = 'debrisRoom';
                lines.push({
                    text: "A hollow voice says 'XYZZY'. The air twists and you find yourself deep underground!",
                    type: 'system-message'
                });
                lines.push(...this.describeRoom(this.state.currentRoom));
            } else if (this.state.currentRoom === 'outside') {
                lines.push({ text: "A hollow voice says 'FOO'. Nothing happens here.", type: '' });
            } else {
                lines.push({ text: 'Nothing happens.', type: '' });
            }
            this.tickLamp(lines);
            return lines;
        }

        // Darkness restriction for sight-dependent actions
        if (isDarkNow && verb !== 'go' && verb !== 'light' && verb !== 'extinguish') {
            if (verb === 'look' && noun === '') {
                lines.push(...this.describeRoom(this.state.currentRoom));
            } else {
                lines.push({
                    text: "It's too dark to do that effectively. Try to find some light or move carefully.",
                    type: ''
                });
            }
            this.tickLamp(lines);
            return lines;
        }

        switch (verb) {
            case 'go': {
                if (!noun) {
                    lines.push({ text: 'Go where? Specify a direction (N, S, E, W, U, D).', type: '' });
                    break;
                }
                const direction = VOCABULARY.directions[noun];
                if (direction && currentRoomData.exits[direction]) {
                    const exitInfo = currentRoomData.exits[direction];
                    if (exitInfo.to) {
                        if (!this.canPassExit(exitInfo)) {
                            lines.push({
                                text: exitInfo.messageBlocked || "You can't go that way right now.",
                                type: ''
                            });
                        } else {
                            this.state.currentRoom = exitInfo.to;
                            if (exitInfo.message) {
                                lines.push({ text: exitInfo.message, type: '' });
                            }
                            lines.push(...this.describeRoom(this.state.currentRoom));
                        }
                    } else {
                        lines.push({ text: exitInfo.message || "You can't go that way.", type: '' });
                    }
                } else {
                    lines.push({ text: "You can't go in that direction.", type: '' });
                }
                break;
            }

            case 'look': {
                if (noun === '') {
                    lines.push(...this.describeRoom(this.state.currentRoom));
                    break;
                }
                const itemInInv = this.state.inventory
                    .map(id => this.items[id])
                    .find(itemObj => this.matchItem(itemObj, noun));
                if (itemInInv) {
                    lines.push({ text: itemInInv.description, type: '' });
                    if (itemInInv.id === 'lamp' && itemInInv.properties.isLit) {
                        lines.push({ text: 'It is currently lit, casting a warm glow.', type: '' });
                    }
                    break;
                }
                const itemInRoom = Object.values(this.items).find(
                    itemObj => this.isItemInRoom(itemObj, this.state.currentRoom) && this.matchItem(itemObj, noun)
                );
                if (itemInRoom) {
                    lines.push({ text: itemInRoom.description, type: '' });
                    if (itemInRoom.id === 'grate') {
                        const status = itemInRoom.properties.isLocked
                            ? 'It is locked.'
                            : itemInRoom.properties.isOpen
                                ? 'It is open.'
                                : 'It is unlocked but closed.';
                        lines.push({ text: status, type: '' });
                    } else if (itemInRoom.id === 'lamp' && itemInRoom.properties.isLit) {
                        lines.push({ text: 'It is currently lit, casting a warm glow.', type: '' });
                    }
                    break;
                }
                if (currentRoomData.details && currentRoomData.details[noun]) {
                    lines.push({ text: currentRoomData.details[noun], type: '' });
                    break;
                }
                lines.push({ text: `You see no '${noun}' here to look at.`, type: '' });
                break;
            }

            case 'take': {
                if (!noun) {
                    lines.push({ text: 'Take what?', type: '' });
                    break;
                }
                if (this.state.inventory.some(id => this.matchItem(this.items[id], noun))) {
                    lines.push({ text: `You already have the ${noun}.`, type: '' });
                    break;
                }
                const itemToTake = Object.values(this.items).find(
                    itemObj => this.isItemInRoom(itemObj, this.state.currentRoom) && this.matchItem(itemObj, noun)
                );
                if (itemToTake && itemToTake.properties.takeable) {
                    this.state.inventory.push(itemToTake.id);
                    itemToTake.location = 'inventory';
                    lines.push({ text: `You took the ${itemToTake.name}.`, type: '' });
                } else if (itemToTake && !itemToTake.properties.takeable) {
                    lines.push({ text: `You can't take the ${itemToTake.name}.`, type: '' });
                } else {
                    lines.push({ text: `There is no '${noun}' here to take.`, type: '' });
                }
                break;
            }

            case 'drop': {
                if (!noun) {
                    lines.push({ text: 'Drop what?', type: '' });
                    break;
                }
                const idx = this.state.inventory.findIndex(id => this.matchItem(this.items[id], noun));
                if (idx > -1) {
                    const droppedId = this.state.inventory.splice(idx, 1)[0];
                    this.items[droppedId].location = this.state.currentRoom;
                    lines.push({ text: `You dropped the ${this.items[droppedId].name}.`, type: '' });

                    if (currentRoomData.isDark && droppedId === 'lamp' && this.items.lamp.properties.isLit) {
                        lines.push({ text: 'The lamp illuminates the area around where you dropped it.', type: '' });
                    }
                } else {
                    lines.push({ text: `You don't have a '${noun}' to drop.`, type: '' });
                }
                break;
            }

            case 'light': {
                if (!noun) {
                    lines.push({ text: 'Light what?', type: '' });
                    break;
                }
                if (noun === 'lamp') {
                    const canAccessLamp =
                        this.state.inventory.includes('lamp') ||
                        this.items.lamp.location === this.state.currentRoom;
                    if (!canAccessLamp) {
                        lines.push({ text: "You don't have the lamp.", type: '' });
                    } else if (this.state.lampTurnsLeft <= 0) {
                        lines.push({ text: 'The lamp is completely out of fuel.', type: '' });
                    } else if (!this.items.lamp.properties.isLit) {
                        this.items.lamp.properties.isLit = true;
                        lines.push({ text: 'Your lamp is now on.', type: '' });
                        if (currentRoomData.isDark && isDarkNow) {
                            lines.push(...this.describeRoom(this.state.currentRoom));
                        }
                    } else {
                        lines.push({ text: 'Your lamp is already lit.', type: '' });
                    }
                } else {
                    lines.push({ text: "You can't light that.", type: '' });
                }
                break;
            }

            case 'extinguish': {
                if (!noun) {
                    lines.push({ text: 'Extinguish what?', type: '' });
                    break;
                }
                if (noun === 'lamp') {
                    const canAccessLamp =
                        this.state.inventory.includes('lamp') ||
                        this.items.lamp.location === this.state.currentRoom;
                    if (!canAccessLamp) {
                        lines.push({ text: "You don't have the lamp.", type: '' });
                    } else if (this.items.lamp.properties.isLit) {
                        this.items.lamp.properties.isLit = false;
                        lines.push({ text: 'Your lamp is now off.', type: '' });
                        if (currentRoomData.isDark) {
                            lines.push(...this.describeRoom(this.state.currentRoom));
                        }
                    } else {
                        lines.push({ text: 'Your lamp is already off.', type: '' });
                    }
                } else {
                    lines.push({ text: "You can't extinguish that.", type: '' });
                }
                break;
            }

            case 'read': {
                if (!noun) {
                    lines.push({ text: 'Read what?', type: '' });
                    break;
                }
                let itemToRead = null;
                const invId = this.state.inventory.find(
                    id => this.items[id] && this.matchItem(this.items[id], noun) && this.items[id].properties.readable
                );
                if (invId) {
                    itemToRead = this.items[invId];
                } else {
                    itemToRead = Object.values(this.items).find(
                        itemObj =>
                            this.isItemInRoom(itemObj, this.state.currentRoom) &&
                            this.matchItem(itemObj, noun) &&
                            itemObj.properties.readable
                    );
                }

                if (itemToRead) {
                    lines.push({ text: itemToRead.description, type: '' });
                } else if (
                    this.state.currentRoom === 'debrisRoom' &&
                    (noun === 'note' || noun === 'wall')
                ) {
                    lines.push({ text: currentRoomData.details[noun], type: '' });
                } else {
                    lines.push({ text: `There is no '${noun}' here to read, or it's not readable.`, type: '' });
                }
                break;
            }

            case 'unlock':
            case 'lock':
            case 'open':
            case 'close': {
                if (!noun) {
                    lines.push({ text: `${verb[0].toUpperCase() + verb.slice(1)} what?`, type: '' });
                    break;
                }
                if (noun.includes('grate')) {
                    const grateItem = this.items.grate;
                    if (!this.isItemInRoom(grateItem, this.state.currentRoom)) {
                        lines.push({ text: 'There is no grate here.', type: '' });
                        break;
                    }
                    if (verb === 'unlock') {
                        if (instrument && instrument !== 'keys') {
                            lines.push({ text: `You can't unlock the grate with the ${instrument}.`, type: '' });
                        } else if (!grateItem.properties.isLocked) {
                            lines.push({ text: 'The grate is already unlocked.', type: '' });
                        } else if (this.state.inventory.includes('keys')) {
                            grateItem.properties.isLocked = false;
                            grateItem.properties.isOpen = true;
                            lines.push({ text: 'You unlock the grate with the keys. It swings open.', type: '' });
                        } else {
                            lines.push({ text: "You don't have any keys.", type: '' });
                        }
                    } else if (verb === 'lock') {
                        if (instrument && instrument !== 'keys') {
                            lines.push({ text: `You can't lock the grate with the ${instrument}.`, type: '' });
                        } else if (grateItem.properties.isLocked) {
                            lines.push({ text: 'The grate is already locked.', type: '' });
                        } else if (this.state.inventory.includes('keys')) {
                            grateItem.properties.isLocked = true;
                            grateItem.properties.isOpen = false;
                            lines.push({ text: 'You lock the grate with the keys.', type: '' });
                        } else {
                            lines.push({ text: "You don't have any keys to lock it with.", type: '' });
                        }
                    } else if (verb === 'open') {
                        if (grateItem.properties.isLocked) {
                            lines.push({ text: 'The grate is locked.', type: '' });
                        } else if (grateItem.properties.isOpen) {
                            lines.push({ text: 'The grate is already open.', type: '' });
                        } else {
                            grateItem.properties.isOpen = true;
                            lines.push({ text: 'You open the grate.', type: '' });
                        }
                    } else if (verb === 'close') {
                        if (!grateItem.properties.isOpen) {
                            lines.push({ text: 'The grate is already closed.', type: '' });
                        } else {
                            grateItem.properties.isOpen = false;
                            lines.push({ text: 'You close the grate.', type: '' });
                        }
                    }
                } else if (
                    noun.includes('door') &&
                    (this.state.currentRoom === 'outside' || this.state.currentRoom === 'insideBuilding')
                ) {
                    if (verb === 'open' || verb === 'close') {
                        lines.push({ text: 'The door opens easily. You can just GO through it.', type: '' });
                    } else {
                        lines.push({ text: "You don't need to lock or unlock the building door.", type: '' });
                    }
                } else {
                    lines.push({ text: `You can't ${verb} the '${noun}'.`, type: '' });
                }
                break;
            }

            case 'use': {
                if (!noun) {
                    lines.push({ text: 'Use what?', type: '' });
                    break;
                }
                if (noun === 'keys' && this.state.inventory.includes('keys')) {
                    if (this.isItemInRoom(this.items.grate, this.state.currentRoom)) {
                        if (this.items.grate.properties.isLocked) {
                            this.items.grate.properties.isLocked = false;
                            this.items.grate.properties.isOpen = true;
                            lines.push({ text: 'You use the keys to unlock the grate. It creaks open.', type: '' });
                        } else {
                            lines.push({ text: 'The grate is already unlocked.', type: '' });
                        }
                    } else {
                        lines.push({ text: "There's nothing obvious to use the keys on here.", type: '' });
                    }
                } else if (noun === 'lamp' && this.state.inventory.includes('lamp')) {
                    lines.push({ text: "Try 'LIGHT LAMP' or 'EXTINGUISH LAMP'.", type: '' });
                } else {
                    lines.push({ text: `You can't use '${noun}' like that, or you don't have it.`, type: '' });
                }
                break;
            }

            default:
                lines.push({ text: "I don't understand that command. Try 'HELP'.", type: '' });
        }

        this.tickLamp(lines);
        return lines;
    }
}
