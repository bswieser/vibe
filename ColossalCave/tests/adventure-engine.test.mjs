import test from 'node:test';
import assert from 'node:assert/strict';
import { AdventureGame, parseInput, INITIAL_LAMP_TURNS, LAMP_WARNING_TURNS } from '../adventure-engine.js';

test('parseInput handles shortcuts, synonyms, articles, phrasal verbs, and instruments', () => {
    assert.deepEqual(parseInput('n'), { verb: 'go', noun: 'north', instrument: '' });
    assert.deepEqual(parseInput('DOWN'), { verb: 'go', noun: 'down', instrument: '' });
    assert.deepEqual(parseInput('get the brass lamp'), { verb: 'take', noun: 'lamp', instrument: '' });
    assert.deepEqual(parseInput('pick up key'), { verb: 'take', noun: 'keys', instrument: '' });
    assert.deepEqual(parseInput('look at the flyer'), { verb: 'look', noun: 'flyer', instrument: '' });
    assert.deepEqual(parseInput('turn on lantern'), { verb: 'light', noun: 'lamp', instrument: '' });
    assert.deepEqual(parseInput('turn off lamp'), { verb: 'extinguish', noun: 'lamp', instrument: '' });
    assert.deepEqual(parseInput('unlock the grate with keys'), { verb: 'unlock', noun: 'grate', instrument: 'keys' });
    assert.deepEqual(parseInput('i'), { verb: 'inventory', noun: '', instrument: '' });
    assert.deepEqual(parseInput('l'), { verb: 'look', noun: '', instrument: '' });
});

test('initial state starts outside with flyer visible and exits listed', () => {
    const game = new AdventureGame();
    const snap = game.getSnapshot();
    assert.equal(snap.currentRoom, 'outside');
    assert.equal(snap.turns, 0);
    assert.deepEqual(snap.inventory, []);

    const { lines } = game.execute('read flyer');
    assert.match(lines[0].text, /WELCOME TO COLOSSAL CAVE ADVENTURE/);
});

test('empty noun guards prevent wildcard item matching', () => {
    const game = new AdventureGame();
    const takeRes = game.execute('take');
    assert.equal(takeRes.lines[0].text, 'Take what?');
    assert.equal(game.getSnapshot().inventory.length, 0);

    game.execute('take flyer');
    const dropRes = game.execute('drop');
    assert.equal(dropRes.lines[0].text, 'Drop what?');
    assert.deepEqual(game.getSnapshot().inventory, ['flyer']);

    const readRes = game.execute('read');
    assert.equal(readRes.lines[0].text, 'Read what?');
});

test('grate cannot be manipulated from other rooms and respects instrument validation', () => {
    const game = new AdventureGame();
    // Outside -> cannot unlock grate
    assert.equal(game.execute('unlock grate').lines[0].text, 'There is no grate here.');

    // Go inside, try down while locked
    game.execute('e');
    assert.equal(game.getSnapshot().currentRoom, 'insideBuilding');
    assert.match(game.execute('d').lines[0].text, /closed and locked/);

    // Take lamp and keys
    game.execute('take keys');
    game.execute('take lamp');

    // Wrong instrument rejected
    assert.match(game.execute('unlock grate with lamp').lines[0].text, /can't unlock the grate with the lamp/);
    assert.equal(game.getSnapshot().grateLocked, true);

    // Correct instrument unlocks and opens grate
    const unlockRes = game.execute('unlock grate with keys');
    assert.match(unlockRes.lines[0].text, /swings open/);
    assert.equal(game.getSnapshot().grateLocked, false);
    assert.equal(game.getSnapshot().grateOpen, true);
});

test('dark rooms block actions until lamp is lit, and dropped lit lamp illuminates the room', () => {
    const game = new AdventureGame();
    game.execute('e');
    game.execute('take keys');
    game.execute('take lamp');
    game.execute('unlock grate');
    game.execute('d');

    assert.equal(game.getSnapshot().currentRoom, 'grateTop');
    assert.equal(game.getSnapshot().isDark, true);

    // LOOK in dark room emits single room description without double warning
    const lookDark = game.execute('look');
    assert.equal(lookDark.lines.filter(l => /pitch black/i.test(l.text)).length, 1);
    assert.equal(lookDark.lines.filter(l => /too dark to do that/i.test(l.text)).length, 0);

    // Lighting lamp illuminates the room
    const lightRes = game.execute('light lamp');
    assert.equal(game.getSnapshot().isDark, false);
    assert.ok(lightRes.lines.some(l => /20-foot depression/.test(l.text)));

    // Examining grate from grateTop reports status
    const lookGrate = game.execute('examine grate');
    assert.ok(lookGrate.lines.some(l => /It is open/.test(l.text)));

    // Dropping lit lamp keeps room lit!
    const dropLamp = game.execute('drop lamp');
    assert.ok(dropLamp.lines.some(l => /illuminates the area/.test(l.text)));
    assert.equal(game.getSnapshot().isDark, false);
    assert.equal(game.getSnapshot().hasLight, true);

    // Extinguishing dropped lamp in the room plunges it back into darkness
    const extRes = game.execute('extinguish lamp');
    assert.equal(game.getSnapshot().isDark, true);
    assert.ok(extRes.lines.some(l => /pitch black/.test(l.text)));
});

test('full underground path to debrisRoom and XYZZY teleportation', () => {
    const game = new AdventureGame();
    game.execute('e');
    game.execute('take keys');
    game.execute('take lamp');
    game.execute('light lamp');
    game.execute('unlock grate');
    game.execute('d');
    game.execute('d');
    assert.equal(game.getSnapshot().currentRoom, 'cobbleCrawl');
    game.execute('w');
    assert.equal(game.getSnapshot().currentRoom, 'debrisRoom');

    // Read wall note in debrisRoom
    const readWall = game.execute('read wall');
    assert.match(readWall.lines[0].text, /MAGIC WORD XYZZY/);

    // XYZZY teleports to Well House and back
    const toHouse = game.execute('xyzzy');
    assert.equal(game.getSnapshot().currentRoom, 'insideBuilding');
    assert.ok(toHouse.lines.some(l => /Well House/.test(l.text)));

    const backToDebris = game.execute('xyzzy');
    assert.equal(game.getSnapshot().currentRoom, 'debrisRoom');
    assert.ok(backToDebris.lines.some(l => /Debris Room/.test(l.text)));
});

test('lamp fuel decrements while lit, warns near empty, and extinguishes at zero', () => {
    const game = new AdventureGame();
    game.execute('e');
    game.execute('take lamp');
    game.execute('light lamp');
    // Light lamp itself ticks once
    assert.equal(game.getSnapshot().lampTurnsLeft, INITIAL_LAMP_TURNS - 1);

    let sawWarning = false;
    let sawOut = false;
    for (let i = 0; i < INITIAL_LAMP_TURNS; i++) {
        const { lines } = game.execute('i');
        if (lines.some(l => /getting dim/.test(l.text))) sawWarning = true;
        if (lines.some(l => /goes out/.test(l.text))) {
            sawOut = true;
            break;
        }
    }
    assert.equal(sawWarning, true, `Expected lamp warning at ${LAMP_WARNING_TURNS} turns left`);
    assert.equal(sawOut, true, 'Expected lamp to extinguish at 0 turns');
    assert.equal(game.getSnapshot().isLampLit, false);
    assert.match(game.execute('light lamp').lines[0].text, /out of fuel/);
});

test('forest exploration and clearing note work properly', () => {
    const game = new AdventureGame();
    game.execute('w');
    assert.equal(game.getSnapshot().currentRoom, 'forest1');
    game.execute('n');
    assert.equal(game.getSnapshot().currentRoom, 'clearing');
    game.execute('take note');
    const readRes = game.execute('read note');
    assert.match(readRes.lines[0].text, /Beware the darkness below/);

    // South gully blocked from outside
    game.execute('s');
    game.execute('e');
    assert.equal(game.getSnapshot().currentRoom, 'outside');
    assert.match(game.execute('s').lines[0].text, /too steep/);
});
