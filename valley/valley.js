'use strict';
/*
	The Valley of the Wind - a Nausicaa of the Valley of the Wind themed fan add-on for
	LORD JS (Synchronet's Legend of the Red Dragon v5). Written for Silver Millennium BBS, 2026.
	Nausicaa of the Valley of the Wind and its characters belong to their creators;
	this is an unofficial fan tribute.

	A game about healing rather than fighting:
	  - Glide into the Toxic Jungle : a push-your-luck expedition on a glider. Your gas
	                                   mask's air runs down with every step deeper. Calm the
	                                   insects instead of fighting them. Come back before the
	                                   air runs out, or lose half of what you found.
	  - The secret garden            : purify spore samples into seeds and plant them, which
	                                   pushes back the jungle for EVERYONE.
	  - The Corruption               : one realm-wide level shared by all players. It grows
	                                   every day. Fighting insects feeds it; planting heals it.
	                                   At 80 or more, an Ohmu stampede threatens the valley.
	  - Valley chores, Lord Yupa's training (harmony with insects), selling Ohmu shells.

	Character text uses names instead of pronouns. Women's names show in pink, men's in blue.
	Player and world data are kept in valley.dat beside this script.
	Install from the LORD directory:  jsexec lord.js +IGM valley/valley.js
*/

var vName = 'The Valley of the Wind';
var vNameFancy = '`!T`3he `!V`3alley of the `!W`3ind `8(`3Nausica\x84`8)';
var vVersion = 'v1.0';

/* ---- Tunables ---- */
var DAILY_GROWTH = 1;          // corruption added each new day
var STAMPEDE_AT = 80;          // corruption level that triggers an Ohmu stampede
var SEEDS_PER_SAMPLES = 3;     // spore samples needed for one purified seed
var MAX_HARMONY = 10;

var FOREST_GOLD = [85, 196, 598, 1274, 3247, 6337, 12173, 23229, 34578, 54233, 147555, 350182];
var FOREST_EXP = [4, 11, 24, 45, 166, 441, 743, 3335, 8086, 13558, 27673, 71397];

/* ---- Characters: names coloured by sex, no pronouns in any text ---- */
var PINK = '`#';
var BLUE = '`9';
var NAMES = {
	'Nausicaa': [PINK, 'Nausica\x84'], 'Obaba': [PINK, 'Obaba'], 'Kushana': [PINK, 'Kushana'],
	'Lastelle': [PINK, 'Lastelle'], 'Yupa': [BLUE, 'Yupa'], 'Jihl': [BLUE, 'Jihl'],
	'Mito': [BLUE, 'Mito'], 'Asbel': [BLUE, 'Asbel'], 'Teto': ['`6', 'Teto']
};

var WORLD = -2;   // lrdrecord value of the shared world record

var vFile;
var vRec;
var world;

var Valley_Defs = [
	{prop:'lrdrecord', name:'LORD player record # (-2 = world)', type:'SignedInteger', def:-1},
	{prop:'name', name:'Player name', type:'String:40', def:''},
	{prop:'day', name:'LORD day last visited', type:'Integer', def:123456},
	{prop:'glided', name:'Flew into the jungle today', type:'Boolean', def:false},
	{prop:'chore', name:'Did a valley chore today', type:'Boolean', def:false},
	{prop:'stampede_try', name:'Faced the stampede today', type:'Boolean', def:false},
	{prop:'samples', name:'Spore samples', type:'SignedInteger16', def:0},
	{prop:'shells', name:'Ohmu shell pieces', type:'SignedInteger16', def:0},
	{prop:'seeds', name:'Purified seeds', type:'SignedInteger16', def:0},
	{prop:'harmony', name:'Harmony with insects (0-10)', type:'SignedInteger8', def:0},
	{prop:'planted', name:'Seeds planted (lifetime) / world: corruption', type:'SignedInteger16', def:0},
	{prop:'calmed', name:'Insects calmed (lifetime) / world: stampede active', type:'SignedInteger16', def:0},
	{prop:'deepest', name:'Deepest flight (lifetime) / world: times healed', type:'SignedInteger16', def:0}
];

/* ---------------------------------------------------------------------- */
/* Helpers                                                                 */
/* ---------------------------------------------------------------------- */

function clamp(v, lo, hi) {
	v = parseInt(v, 10);
	if (isNaN(v)) {
		v = 0;
	}
	return v < lo ? lo : (v > hi ? hi : v);
}

function addStat(stat, amt) {
	var max = (stat === 'gold' || stat === 'exp' || stat === 'bank') ? 2000000000 : 32000;
	player[stat] = clamp(player[stat] + amt, 0, max);
}

function lvl() {
	return clamp(player.level, 1, 12);
}

function forestReward(table, mult) {
	return Math.max(1, Math.round(table[lvl() - 1] * mult * (80 + random(41)) / 100));
}

function wait(ms) {
	try {
		if (__IGM_TEST_NOWAIT) {
			return;	// test harness only
		}
	}
	catch (e) {}
	mswait(ms);
}

function slow(str, ms) {
	var i;
	for (i = 0; i < str.length; i++) {
		sw(str[i]);
		wait(ms);
	}
}

// Replace {Name} with the coloured name, then return to the colour given
function T(text, after) {
	after = after || '`2';
	return String(text).replace(/\{([A-Za-z]+)\}/g, function(m, n) {
		if (NAMES[n] !== undefined) {
			return NAMES[n][0] + NAMES[n][1] + after;
		}
		return m;
	});
}

function vlen(str) {
	return String(str).replace(/`./g, '').length;
}

// Print text indented 2 spaces, word-wrapped for an 80-column screen
function say(text, color) {
	var words;
	var line = '';
	var i;
	color = color || '`2';
	words = T(text, color).split(' ');
	for (i = 0; i < words.length; i++) {
		if (line !== '' && vlen(line) + 1 + vlen(words[i]) > 76) {
			lln(color+'  '+line);
			line = words[i];
		}
		else {
			line = line === '' ? words[i] : line+' '+words[i];
		}
	}
	if (line !== '') {
		lln(color+'  '+line);
	}
}

function pressKey(noClear) {
	lw(' `3\xF9 `%Press a key `3\xF9');
	while (dk.console.waitkey(0)) {
		dk.console.getkey();
	}
	getkey();
	if (noClear) {
		dk.console.print('\r');
		dk.console.cleareol();
	}
	else {
		sclrscr();
	}
}

function askYN(prompt) {
	var ch;
	lw(prompt+' `2[`0Y`2/`0N`2] ');
	do {
		ch = getkey().toUpperCase();
	} while (ch !== 'Y' && ch !== 'N');
	lln('`0'+ch);
	return ch === 'Y';
}

function choose(prompt, keys) {
	var ch;
	lw(prompt);
	do {
		ch = getkey().toUpperCase();
	} while (keys.indexOf(ch) === -1);
	lln('`0'+ch);
	return ch;
}

function header(title) {
	sclrscr();
	sln('');
	lln('  `3~ `%'+T(title, '`%')+' `3~');
	lln('`3  -=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-');
}

function saveAll() {
	player.put();
	vRec.put();
	world.put();
}

/* ---- World (shared) state, stored in a record with lrdrecord = -2 ---- */
function corruption() {
	return world.planted;
}

function setCorruption(v) {
	world.planted = clamp(v, 0, 100);
}

function stampedeActive() {
	return world.calmed > 0;
}

function corruptionWord() {
	var c = corruption();
	if (c >= STAMPEDE_AT) {
		return '`@'+c+' (the jungle is at the valley\'s edge!)';
	}
	if (c >= 60) {
		return '`4'+c+' (spreading fast)';
	}
	if (c >= 30) {
		return '`6'+c+' (spreading)';
	}
	if (c >= 10) {
		return '`0'+c+' (held back)';
	}
	return '`!'+c+' (the land is healing)';
}

// Chance (percent) to calm an insect or the stampede
function calmChance(base) {
	return clamp(base + vRec.harmony * 6 + Math.floor(player.cha / 20), 5, 95);
}

/* ---------------------------------------------------------------------- */
/* Data                                                                    */
/* ---------------------------------------------------------------------- */

function newDay() {
	vRec.day = state.days;
	vRec.glided = false;
	vRec.chore = false;
	vRec.stampede_try = false;
}

function vInit() {
	var i;
	var r;
	var found = false;
	var days;

	vFile = new RecordFile(js.exec_dir+'valley.dat', Valley_Defs);
	js.on_exit('vFile.locks.forEach(function(x) {vFile.unLock(x); vFile.file.close()});');

	world = null;
	for (i = 0; i < vFile.length; i++) {
		r = vFile.get(i);
		if (r.lrdrecord === WORLD && world === null) {
			world = r;
		}
		else if (r.lrdrecord === player.Record && !found) {
			vRec = r;
			found = true;
		}
	}
	if (world === null) {
		world = vFile.new();
		world.lrdrecord = WORLD;
		world.name = 'world';
		world.day = state.days;
		setCorruption(40);
		world.calmed = 0;
		world.deepest = 0;
		world.put();
	}
	// The jungle grows a little every day
	if (world.day !== state.days) {
		days = clamp(state.days - world.day, 1, 30);
		setCorruption(corruption() + days * DAILY_GROWTH);
		world.day = state.days;
		if (corruption() >= STAMPEDE_AT && !stampedeActive()) {
			world.calmed = 1;
			log_line('  `4An `%Ohmu stampede `4is heading for the `3Valley of the Wind`4!');
		}
		world.put();
	}
	if (!found) {
		vRec = vFile.new();
		vRec.lrdrecord = player.Record;
		vRec.name = '';
		newDay();
	}
	if (vRec.name === null) {
		vRec.name = '';
	}
	if (found && vRec.name !== '' && vRec.name !== player.name) {
		vRec.samples = 0;
		vRec.shells = 0;
		vRec.seeds = 0;
		vRec.harmony = 0;
		vRec.planted = 0;
		vRec.calmed = 0;
		vRec.deepest = 0;
		newDay();
	}
	vRec.name = player.name;
	if (vRec.day !== state.days) {
		newDay();
	}
	vRec.put();
}

/* ====================================================================== */
/* GLIDING INTO THE TOXIC JUNGLE                                           */
/* ====================================================================== */

function insectEncounter(kind, haul) {
	var ch;
	var chance = calmChance(kind === 'ohmu' ? 25 : 35);

	if (kind === 'ohmu') {
		say('The ground shakes. A huge Ohmu, armored and many-eyed, rises out of the fungus. Its eyes glow blue... for now.');
	}
	else {
		say('A swarm of giant insects boils up out of the trees, wings buzzing like a storm.');
	}
	lln('`2    (`0C`2)alm '+(kind === 'ohmu' ? 'the Ohmu' : 'the swarm')+' with a whistle and open hands  `8('+chance+'%)');
	lln('`2    (`0F`2)ight your way through');
	lln('`2    (`0E`2)scape on the glider  `8(costs air)');
	ch = choose('`2  What do you do? ', 'CFE');
	if (ch === 'C') {
		if (random(100) < chance) {
			vRec.calmed += 1;
			if (kind === 'ohmu') {
				say('Slowly, the Ohmu\'s eyes stay blue. Golden tendrils brush your face, gentle as feathers. As it turns away, a piece of shed shell is left behind.', '`!');
				haul.shells += 1;
				lln('`%     YOU GATHER A PIECE OF OHMU SHELL!');
			}
			else {
				say('The swarm circles once, then drifts back into the trees. In its wake, spores glitter in the air.', '`!');
				haul.samples += 2;
				lln('`%     YOU COLLECT 2 SPORE SAMPLES!');
			}
			return 0;
		}
		say('Your whistle is lost in the noise. You have to flee!', '`4');
		return 15;
	}
	if (ch === 'F') {
		player.hp = Math.max(1, player.hp - Math.max(1, Math.round(player.hp_max * (15 + random(16)) / 100)));
		setCorruption(corruption() + 1);
		say('You cut your way out, but the jungle remembers. Spores burst from every wounded insect. (The Corruption grows.)', '`4');
		lln('`4     YOU TAKE DAMAGE. HIT POINTS NOW '+player.hp+'.');
		return 5;
	}
	say('You bank hard and climb, burning precious air to outrun them.');
	return 12;
}

function glide() {
	var air = 100;
	var depth = 0;
	var haul = {samples:0, shells:0};
	var ch;
	var roll;
	var cost;
	var n;
	var extra;

	header('The Toxic Jungle');
	if (vRec.glided) {
		say('Your glider\'s sail is drying in the hangar after today\'s flight. Tomorrow.');
		sln('');
		pressKey();
		return;
	}
	if (player.forest_fights < 1) {
		say('You are too tired to fly. (A flight costs 1 forest fight.)');
		sln('');
		pressKey();
		return;
	}
	say('{Mito} rolls out a small white glider and checks the straps on your gas mask. "Mind the air gauge. The jungle doesn\'t forgive."');
	sln('');
	lln('`2  A flight costs `01`2 forest fight. Each step deeper uses mask air, and the');
	lln('`2  deeper you go the better the finds. Run out of air and you crash out,');
	lln('`2  losing half of what you gathered.');
	sln('');
	if (!askYN('`2  Take off?')) {
		sclrscr();
		return;
	}
	addStat('forest_fights', -1);
	vRec.glided = true;
	saveAll();
	sln('');
	say('The wind catches the sail and you swoop down over a sea of giant fungus, spore clouds drifting like snow.', '`3');

	while (true) {
		sln('');
		lln('`2  Depth `0'+depth+'`2   Mask air `'+(air > 50 ? '0' : air > 25 ? '$' : '@')+air+'%`2   Samples `0'+haul.samples+'`2   Shell pieces `0'+haul.shells);
		ch = choose('`2  (`0D`2)eeper, or (`0R`2)eturn to the valley: ', 'DR');
		if (ch === 'R') {
			sln('');
			say('You ride a thermal up and out of the spores, back toward the windmills of home.', '`3');
			break;
		}
		depth += 1;
		cost = 7 + depth * 2 + Math.floor(corruption() / 20);
		air -= cost;
		sln('');
		roll = random(100);
		extra = 0;
		if (roll < 30) {
			n = 1 + Math.floor(depth / 3);
			haul.samples += n;
			say('Strange spores glitter on the fungus here. You seal '+n+' sample'+(n === 1 ? '' : 's')+' into glass tubes.');
		}
		else if (roll < 43) {
			air = Math.min(100, air + 30);
			haul.samples += 1;
			say('You drop through a hole into a hidden world beneath the jungle: petrified trees and pure, clean water. You breathe without the mask for a while. (Air +30)', '`!');
		}
		else if (roll < 58) {
			extra = insectEncounter('swarm', haul);
		}
		else if (roll < 68 + Math.floor(depth / 2)) {
			extra = insectEncounter('ohmu', haul);
		}
		else if (roll < 82) {
			extra = 12;
			say('A cloud of poison spores bursts from a giant fungus. Your mask filter strains.', '`4');
		}
		else if (roll < 92) {
			say('A Tolmekian gunship drones overhead, searching. You dive into the fungus and wait it out.');
			extra = 8;
		}
		else {
			say('A tiny fox-squirrel peeks out of the fungus, trembling. You hold out a hand... it bites, then climbs onto your shoulder. A new friend, at least for today.', '`!');
			addStat('cha', 1);
			lln('`%     YOU GAIN 1 CHARM!');
		}
		air -= extra;
		if (depth > vRec.deepest) {
			vRec.deepest = depth;
		}
		if (air <= 0) {
			sln('');
			say('Your mask gasps empty. Choking, you spiral up and out of the jungle and crash-land in the valley\'s fields. Half your samples are lost on the way down.', '`4');
			haul.samples = Math.floor(haul.samples / 2);
			haul.shells = Math.floor(haul.shells / 2);
			player.hp = Math.max(1, Math.floor(player.hp / 2));
			break;
		}
	}
	vRec.samples = clamp(vRec.samples + haul.samples, 0, 32000);
	vRec.shells = clamp(vRec.shells + haul.shells, 0, 32000);
	addStat('exp', forestReward(FOREST_EXP, 0.2 * Math.max(1, depth)));
	sln('');
	lln('`%     YOU BRING HOME '+haul.samples+' SAMPLE'+(haul.samples === 1 ? '' : 'S')+' AND '+haul.shells+' SHELL PIECE'+(haul.shells === 1 ? '' : 'S')+'.');
	lln('`2  (Deepest flight so far: `0'+vRec.deepest+'`2.)');
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* THE SECRET GARDEN                                                       */
/* ====================================================================== */

function garden() {
	var ch;
	var n;
	var e;
	var before;

	while (true) {
		header('The Secret Garden');
		say('Deep under the castle, {Nausicaa} grows jungle plants in pure well water. Grown clean, the deadly plants give off no poison at all.');
		sln('');
		lln('`2  Spore samples: `0'+vRec.samples+'`2    Purified seeds: `0'+vRec.seeds);
		lln('`2  Realm corruption: '+corruptionWord());
		sln('');
		lln('`2    (`0P`2)urify samples into seeds  `8('+SEEDS_PER_SAMPLES+' samples each)');
		lln('`2    (`0S`2)ow seeds at the jungle\'s edge  `8(each lowers the realm\'s corruption by 1)');
		lln('`2    (`0L`2)eave the garden');
		ch = choose('`2  Choice: ', 'PSL');
		sln('');
		if (ch === 'L') {
			sclrscr();
			return;
		}
		if (ch === 'P') {
			n = Math.floor(vRec.samples / SEEDS_PER_SAMPLES);
			if (n < 1) {
				say('You need at least '+SEEDS_PER_SAMPLES+' samples. Fly into the jungle to gather more.');
			}
			else {
				vRec.samples -= n * SEEDS_PER_SAMPLES;
				vRec.seeds += n;
				say('You tend the clean water beds for hours. '+n+' new seed'+(n === 1 ? '' : 's')+' sprout, harmless and green.');
				saveAll();
			}
		}
		else {
			if (vRec.seeds < 1) {
				say('You have no purified seeds yet.');
			}
			else {
				n = vRec.seeds;
				before = corruption();
				vRec.seeds = 0;
				vRec.planted += n;
				setCorruption(corruption() - n);
				e = forestReward(FOREST_EXP, 0.3 * n);
				addStat('exp', e);
				say('You plant '+n+' seed'+(n === 1 ? '' : 's')+' along the jungle\'s edge. Where they take root, the poison fades. (Realm corruption '+before+' to '+corruption()+'.)', '`!');
				lln('`%     YOU GAIN '+pretty_int(e)+' EXPERIENCE!');
				if (before > 0 && corruption() === 0) {
					world.deepest += 1;
					log_line('  `%'+player.name+' `2planted the seeds that pushed the `3Toxic Jungle `2all the way back!');
					say('The last of the poison fades from the valley\'s edge. The whole realm breathes easier.', '`!');
				}
				saveAll();
			}
		}
		sln('');
		pressKey();
	}
}

/* ====================================================================== */
/* THE VALLEY                                                              */
/* ====================================================================== */

var chores = [
	{text:'You help {Mito} repair a windmill sail torn in last night\'s gale.'},
	{text:'You scrub spores off the castle walls before they can take root. {Jihl} thanks you from the window.'},
	{text:'You stand watch on the cliffs with the valley guard, scanning the sky for Tolmekian ships.'},
	{text:'You help the farmers burn a patch of spores that drifted into the orchard. Grim work.'},
	{text:'You carry water up from the well for the whole village.'},
	{text:'{Obaba} asks you to read aloud from the old prophecy scrolls. The words make the villagers hopeful.'}
];

function valleyChore() {
	var c;
	var g;

	header('The Valley');
	say('Windmills turn on every hill. The sea wind keeps the poison spores away, mostly.');
	sln('');
	if (vRec.chore) {
		say('The villagers wave. "You\'ve done plenty today. Rest!"');
		sln('');
		pressKey();
		return;
	}
	vRec.chore = true;
	c = chores[random(chores.length)];
	say(c.text);
	g = forestReward(FOREST_GOLD, 0.3 + corruption() / 200);
	addStat('gold', g);
	sln('');
	lln('`%     THE VILLAGE PAYS YOU '+pretty_int(g)+' GOLD.');
	lln('`8  (Pay rises as the jungle spreads and the work gets more dangerous.)');
	saveAll();
	sln('');
	pressKey();
}

function obaba() {
	header('Old Obaba');
	say('The blind old woman sits by the fire, running wrinkled fingers over the threads of an ancient tapestry.');
	sln('');
	say('"The jungle stands at '+corruptionWord()+'`2," {Obaba} says.', '`0');
	sln('');
	if (stampedeActive()) {
		say('"The Ohmu are coming. Red-eyed, thousands of them. Only one who walks with the insects can turn them back."', '`0');
	}
	else if (corruption() >= 60) {
		say('"Every day it creeps closer. Plant the clean seeds, child, or the valley will be swallowed."', '`0');
	}
	else if (corruption() <= 10) {
		say('"I can smell the clean wind again. I never thought I would live to see this."', '`0');
	}
	else {
		say('"Harm the insects and the jungle grows angry. Calm them, and it may yet forgive us."', '`0');
	}
	sln('');
	say('"And the legend says: one clad in blue shall descend onto a golden field..."', '`8');
	sln('');
	pressKey();
}

function yupa() {
	var cost;
	var ch;

	header('Lord Yupa');
	say('{Yupa}, the wandering swordsman, sits cleaning a blade. "The best warriors are the ones who know when not to draw a sword."');
	sln('');
	lln('`2  Your harmony with insects: `0'+vRec.harmony+'`2 of `0'+MAX_HARMONY+'`2  (calm chance against a swarm: `0'+calmChance(35)+'%`2)');
	if (vRec.harmony >= MAX_HARMONY) {
		say('"There is nothing left I can teach you. Even the Ohmu know you now."');
		sln('');
		pressKey();
		return;
	}
	cost = (vRec.harmony + 1) * 3;
	lln('`2  Studying the next lesson needs `0'+cost+'`2 spore samples. You have `0'+vRec.samples+'`2.');
	sln('');
	ch = choose('`2  (`0S`2)tudy with '+T('{Yupa}')+', or (`0L`2)eave: ', 'SL');
	sln('');
	if (ch === 'S') {
		if (vRec.samples < cost) {
			say('"Bring me more samples. We learn the insects through what they leave behind."');
		}
		else {
			vRec.samples -= cost;
			vRec.harmony += 1;
			say('Late into the night, you and {Yupa} study the samples and the old insect lore. You understand the jungle a little better.', '`!');
			lln('`%     HARMONY RISES TO '+vRec.harmony+'!');
			saveAll();
		}
		sln('');
		pressKey();
		return;
	}
	sclrscr();
}

function sellShells() {
	var g;

	header('The Pejite Traders');
	say('A trader from Pejite, the city of craftsmen, eyes your pack. "Ohmu shell? Lighter than steel and harder too. I\'ll pay well."');
	sln('');
	if (vRec.shells < 1) {
		say('You have no shell pieces to sell. They are only shed by Ohmu you have calmed.');
		sln('');
		pressKey();
		return;
	}
	g = 0;
	while (vRec.shells > 0) {
		g += forestReward(FOREST_GOLD, 1.2);
		vRec.shells -= 1;
	}
	addStat('gold', g);
	lln('`%     YOU SELL YOUR SHELL PIECES FOR '+pretty_int(g)+' GOLD!');
	saveAll();
	sln('');
	pressKey();
}

function stampede() {
	var chance = calmChance(-10);
	var g;
	var e;

	header('The Ohmu Stampede');
	if (!stampedeActive()) {
		say('The fields are quiet. No stampede threatens the valley. Let\'s keep it that way.');
		sln('');
		pressKey();
		return;
	}
	say('From the cliffs you see them: thousands of Ohmu pouring out of the jungle, eyes burning red with rage, heading straight for the valley.', '`4');
	sln('');
	if (vRec.stampede_try) {
		say('You already tried today and barely made it back alive. The valley guard holds the line for now.');
		sln('');
		pressKey();
		return;
	}
	lln('`2  Walking out to meet them is the bravest, or most foolish, thing you could do.');
	lln('`2  Your chance to turn them back: `0'+chance+'%`2 (harmony and charm help).');
	sln('');
	if (!askYN('`2  Walk out to meet the stampede?')) {
		sclrscr();
		return;
	}
	vRec.stampede_try = true;
	sln('');
	lw('`7  You walk alone into the path of the herd');
	slow('.......', 300);
	sln('');
	sln('');
	if (random(100) < chance) {
		world.calmed = 0;
		setCorruption(corruption() - 20);
		vRec.calmed += 5;
		g = forestReward(FOREST_GOLD, 2.5);
		e = forestReward(FOREST_EXP, 2.5);
		addStat('gold', g);
		addStat('exp', e);
		say('The Ohmu thunder down on you... and stop. One by one, red eyes fade to blue. Golden tendrils lift you up, glowing, over a field that shines like gold. The herd turns back to the jungle.', '`!');
		sln('');
		lln('`%     THE VALLEY IS SAVED! YOU RECEIVE '+pretty_int(g)+' GOLD AND '+pretty_int(e)+' EXPERIENCE!');
		lln('`!     The realm\'s corruption falls by 20.');
		log_line('  `%'+player.name+' `2walked into an `%Ohmu stampede `2and turned it back, saving the `3Valley of the Wind`2!');
	}
	else {
		player.hp = 1;
		say('The herd sweeps over you. When you wake, you are lying in the grass at the valley\'s edge, barely breathing. The stampede rolls on.', '`4');
		lln('`4     YOU ARE LEFT WITH 1 HIT POINT.');
	}
	saveAll();
	sln('');
	pressKey();
}

function status() {
	var i;
	var r;
	var list = [];

	header('The State of the Realm');
	lln('`2  Realm corruption: '+corruptionWord());
	lln('`2  It grows by `0'+DAILY_GROWTH+'`2 every day. At `0'+STAMPEDE_AT+'`2, the Ohmu stampede.');
	lln('`2  Times the jungle has been pushed all the way back: `0'+world.deepest);
	if (stampedeActive()) {
		lln('`@  AN OHMU STAMPEDE THREATENS THE VALLEY!');
	}
	sln('');
	lln('`2  You: harmony `0'+vRec.harmony+'`2, samples `0'+vRec.samples+'`2, seeds `0'+vRec.seeds+'`2, shell pieces `0'+vRec.shells);
	lln('`2       seeds planted `0'+vRec.planted+'`2, insects calmed `0'+vRec.calmed+'`2, deepest flight `0'+vRec.deepest);
	sln('');
	for (i = 0; i < vFile.length; i++) {
		r = vFile.get(i);
		if (r.lrdrecord !== WORLD && r.name && r.planted > 0) {
			list.push({name:r.name, planted:r.planted, calmed:r.calmed});
		}
	}
	list.sort(function(a, b) {
		return b.planted - a.planted;
	});
	lln('`2  Healers of the land:            Seeds planted   Insects calmed');
	if (list.length === 0) {
		lln('`8  (nobody yet)');
	}
	for (i = 0; i < list.length && i < 10; i++) {
		lln('`2  `0'+list[i].name+'`2'+new Array(Math.max(2, 33 - vlen(list[i].name))).join(' ')+
			'`0'+list[i].planted+new Array(Math.max(2, 17 - String(list[i].planted).length)).join(' ')+list[i].calmed);
	}
	sln('');
	pressKey();
}

function about() {
	header(vName+' '+vVersion);
	lln('`2  A Nausica\x84 of the Valley of the Wind fan tribute for `%Silver Millennium BBS`2.');
	lln('`2  The story and its characters belong to their creators.');
	sln('');
	say('Fly into the Toxic Jungle once a day (1 forest fight). Go deeper for better finds, but watch your mask\'s air. Calm the insects instead of fighting: it is safer for the realm, and Ohmu you calm leave shell pieces that Pejite traders buy.');
	say('Purify samples in the secret garden and plant the seeds to push the jungle back for everyone. Study with {Yupa} to grow your harmony with insects. If the jungle reaches '+STAMPEDE_AT+', an Ohmu stampede threatens the valley, and someone will have to face it.');
	sln('');
	pressKey();
}

/* ---------------------------------------------------------------------- */
/* Main menu                                                               */
/* ---------------------------------------------------------------------- */

function mainMenu() {
	var ch;
	var redraw = true;
	var keys = 'GSYPCOTRAVL?';

	while (true) {
		if (redraw) {
			sclrscr();
			sln('');
			lln('`3  \xB0\xB1\xB2\xDB `%T H E   V A L L E Y   O F   T H E   W I N D `3\xDB\xB2\xB1\xB0');
			lln('`7  Windmills turn above green fields between the cliffs and the sea.');
			lln('`2  Realm corruption: '+corruptionWord());
			if (stampedeActive()) {
				lln('`@  * AN OHMU STAMPEDE IS COMING! *');
			}
			sln('');
			lln('`2    (`0G`2)lide into the Toxic Jungle  '+(vRec.glided ? '`8(done today)' : '`8(1 forest fight)'));
			lln('`2    (`0S`2)ecret garden: purify and plant');
			lln('`2    (`0Y`2)upa: study harmony with insects');
			lln('`2    (`0P`2)ejite traders: sell Ohmu shell');
			lln('`2    (`0C`2)hores around the valley  '+(vRec.chore ? '`8(done today)' : ''));
			lln('`2    (`0O`2)ld '+T('{Obaba}')+'\'s fireside');
			if (stampedeActive()) {
				lln('`@    (`0T`@)urn back the Ohmu stampede '+(vRec.stampede_try ? '`8(tried today)' : ''));
			}
			lln('`2    (`0R`2)ealm status and healers');
			lln('`2    (`0A`2)bout this place');
			lln('`2    (`0V`2)iew your stats');
			lln('`2    (`0L`2)eave');
			redraw = false;
		}
		sln('');
		lw('`2  The Valley of the Wind `8(? for menu)`2: ');
		do {
			ch = getkey().toUpperCase();
		} while (keys.indexOf(ch) === -1);
		lln('`0'+ch);
		redraw = true;
		switch (ch) {
			case 'G': glide(); break;
			case 'S': garden(); break;
			case 'Y': yupa(); break;
			case 'P': sellShells(); break;
			case 'C': valleyChore(); break;
			case 'O': obaba(); break;
			case 'T': stampede(); break;
			case 'R': status(); break;
			case 'A': about(); break;
			case 'V': show_stats(); break;
			case '?': break;
			case 'L':
				sln('');
				say('The sea wind pushes you gently back along the cliff road toward town.');
				sln('');
				pressKey();
				return;
		}
	}
}

function main() {
	vInit();
	foreground(2);
	background(0);
	sclrscr();
	sln('');
	say('A cliff road leads west from town to the sea. Over the last rise, a green valley opens up, full of windmills, protected from the poison spores by the endless sea wind.');
	sln('');
	more_nomail();
	mainMenu();
	saveAll();
	vFile.file.close();
}

if (argc === 1 && argv[0] === 'INSTALL') {
	var install = {
		desc: vNameFancy
	};
	exit(0);
}
else {
	main();
	exit(0);
}
