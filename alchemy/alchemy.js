'use strict';
/*
	The Alchemist's Road - a Fullmetal Alchemist themed fan add-on for LORD JS
	(Synchronet's Legend of the Red Dragon v5). Written for Silver Millennium BBS, 2026.
	Fullmetal Alchemist and its characters belong to their creators; this is an
	unofficial fan tribute.

	A game about Equivalent Exchange:
	  - Commissions       : three transmutation jobs a day. Each is a little puzzle: offer
	                        materials whose total mass EXACTLY matches the target. Too much
	                        wastes material, too little causes a rebound.
	  - Gather and buy    : scavenge the Rockbell scrapyard (1 forest fight) or buy materials
	                        at the Central market.
	  - State Alchemist   : pass the exam (a harder puzzle) to rise in rank. Rank raises your
	                        pay, earns a daily research grant, and lets you hunt Homunculi.
	  - Philosopher's Stone: the Fifth Laboratory hands out stone shards for free. A shard
	                        solves any commission perfectly, or helps in a fight... but every
	                        shard brings the Promised Day closer for EVERYONE.
	  - The Promised Day  : one realm-wide countdown shared by all players. It creeps up
	                        each day and jumps with every shard taken. Defeating Homunculi
	                        pushes it back. At 100, Father's nationwide circle activates.

	Character text uses names instead of pronouns. Women's names show in pink, men's in blue.
	Player and world data are kept in alchemy.dat beside this script.
	Install from the LORD directory:  jsexec lord.js +IGM alchemy/alchemy.js
*/

var aName = 'The Alchemist\'s Road';
var aNameFancy = '`$T`6he `$A`6lchemist\'s `$R`6oad `8(`6Fullmetal Alchemist`8)';
var aVersion = 'v1.0';

/* ---- Tunables ---- */
var COMMISSIONS_PER_DAY = 3;
var DAILY_CREEP = 1;        // Promised Day advances this much per day
var SHARD_COST = 4;         // ...and this much per Philosopher's Stone shard taken
var HOMUNCULUS_PUSH = 8;    // each Homunculus defeated pushes it back this much
var PROMISED_DAY = 100;
var MAX_STONES = 5;
var MAX_RANK = 5;

var FOREST_GOLD = [85, 196, 598, 1274, 3247, 6337, 12173, 23229, 34578, 54233, 147555, 350182];
var FOREST_EXP = [4, 11, 24, 45, 166, 441, 743, 3335, 8086, 13558, 27673, 71397];

/* ---- Materials: name and mass ---- */
var MATS = [
	{name:'Water', mass:1, col:'`9'},
	{name:'Salt', mass:2, col:'`7'},
	{name:'Carbon', mass:3, col:'`8'},
	{name:'Copper', mass:5, col:'`6'},
	{name:'Iron', mass:7, col:'`3'},
	{name:'Silver', mass:11, col:'`%'}
];

var RANKS = ['Unlicensed', 'State Alchemist', 'Major', 'Lieutenant Colonel', 'Colonel', 'Brigadier General'];

/* ---- Characters: names coloured by sex, no pronouns in any text ---- */
var PINK = '`#';
var BLUE = '`9';
var NAMES = {
	'Edward': [BLUE, 'Edward'], 'Alphonse': [BLUE, 'Alphonse'], 'Winry': [PINK, 'Winry'],
	'Pinako': [PINK, 'Pinako'], 'Mustang': [BLUE, 'Colonel Mustang'], 'Hawkeye': [PINK, 'Lieutenant Hawkeye'],
	'Izumi': [PINK, 'Izumi'], 'Hughes': [BLUE, 'Hughes'], 'Armstrong': [BLUE, 'Major Armstrong'],
	'Tucker': [BLUE, 'Shou Tucker'], 'Father': ['`4', 'Father'],
	'Lust': [PINK, 'Lust'], 'Gluttony': [BLUE, 'Gluttony'], 'Envy': ['`5', 'Envy'],
	'Greed': [BLUE, 'Greed'], 'Sloth': [BLUE, 'Sloth'], 'Wrath': [BLUE, 'Wrath'], 'Pride': [BLUE, 'Pride']
};

var WORLD = -2;   // lrdrecord value of the shared world record

var aFile;
var aRec;
var world;

var Alchemy_Defs = [
	{prop:'lrdrecord', name:'LORD player record # (-2 = world)', type:'SignedInteger', def:-1},
	{prop:'name', name:'Player name', type:'String:40', def:''},
	{prop:'day', name:'LORD day last visited', type:'Integer', def:123456},
	{prop:'comm_done', name:'Commissions done today', type:'SignedInteger8', def:0},
	{prop:'gathered', name:'Scavenged today', type:'Boolean', def:false},
	{prop:'exam', name:'Took the exam today', type:'Boolean', def:false},
	{prop:'hunt', name:'Hunted a Homunculus today', type:'Boolean', def:false},
	{prop:'lab', name:'Visited the Fifth Laboratory today', type:'Boolean', def:false},
	{prop:'tuneup', name:'Automail tune-up today', type:'Boolean', def:false},
	{prop:'mat0', name:'Water', type:'SignedInteger16', def:0},
	{prop:'mat1', name:'Salt', type:'SignedInteger16', def:0},
	{prop:'mat2', name:'Carbon', type:'SignedInteger16', def:0},
	{prop:'mat3', name:'Copper', type:'SignedInteger16', def:0},
	{prop:'mat4', name:'Iron', type:'SignedInteger16', def:0},
	{prop:'mat5', name:'Silver', type:'SignedInteger16', def:0},
	{prop:'rank', name:'State Alchemist rank (0-5)', type:'SignedInteger8', def:0},
	{prop:'stones', name:'Philosopher\'s Stone shards held', type:'SignedInteger8', def:0},
	{prop:'shards_taken', name:'Shards taken (lifetime)', type:'SignedInteger16', def:0},
	{prop:'hidx', name:'Next Homunculus to face (0-6)', type:'SignedInteger8', def:0},
	{prop:'slain', name:'Homunculi defeated (lifetime)', type:'SignedInteger16', def:0},
	{prop:'perfect', name:'Perfect transmutations (lifetime)', type:'SignedInteger16', def:0},
	{prop:'cycle', name:'Promised Day cycle seen / world: current cycle', type:'SignedInteger16', def:0},
	{prop:'circle', name:'World: Promised Day progress (0-100)', type:'SignedInteger16', def:0}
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

function pad(str, n) {
	return str + new Array(Math.max(1, n - vlen(str) + 1)).join(' ');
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
	lw(' `6\xF9 `%Press a key `6\xF9');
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
	lln('  `6~ `%'+T(title, '`%')+' `6~');
	lln('`6  -=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-');
}

function saveAll() {
	player.put();
	aRec.put();
	world.put();
}

/* ---- Inventory ---- */

function inv() {
	return [aRec.mat0, aRec.mat1, aRec.mat2, aRec.mat3, aRec.mat4, aRec.mat5];
}

function setInv(a) {
	aRec.mat0 = clamp(a[0], 0, 9999);
	aRec.mat1 = clamp(a[1], 0, 9999);
	aRec.mat2 = clamp(a[2], 0, 9999);
	aRec.mat3 = clamp(a[3], 0, 9999);
	aRec.mat4 = clamp(a[4], 0, 9999);
	aRec.mat5 = clamp(a[5], 0, 9999);
}

function invUnits(a) {
	var i;
	var n = 0;
	for (i = 0; i < a.length; i++) {
		n += a[i];
	}
	return n;
}

function showInv(a) {
	var i;
	var line = '';
	for (i = 0; i < MATS.length; i++) {
		line += pad('`2  (`0'+(i + 1)+'`2) '+MATS[i].col+MATS[i].name+' `8['+MATS[i].mass+']`2 x`0'+a[i], 24);
		if (i === 2 || i === 5) {
			lln(line.replace(/ +$/, ''));
			line = '';
		}
	}
}

// A random material, weighted toward the light ones
function randomMat() {
	var r = random(100);
	if (r < 24) {
		return 0;
	}
	if (r < 44) {
		return 1;
	}
	if (r < 62) {
		return 2;
	}
	if (r < 78) {
		return 3;
	}
	if (r < 92) {
		return 4;
	}
	return 5;
}

function rankMult() {
	return 1 + aRec.rank * 0.15;
}

/* ---- The Promised Day (shared) ---- */

function circleWord() {
	var c = world.circle;
	if (c >= 80) {
		return '`@'+c+'% (the circle is almost complete!)';
	}
	if (c >= 50) {
		return '`4'+c+'% (taking shape)';
	}
	if (c >= 25) {
		return '`6'+c+'% (blood crests are spreading)';
	}
	return '`0'+c+'% (far off)';
}

function advanceCircle(n) {
	world.circle = clamp(world.circle + n, 0, PROMISED_DAY);
	if (world.circle >= PROMISED_DAY) {
		promisedDay();
	}
}

function promisedDay() {
	world.circle = 20;
	world.cycle += 1;
	aRec.stones = 0;
	aRec.cycle = world.cycle;
	log_line('  `4The `%Promised Day `4has come! Father\'s circle swallowed Amestris for one terrible moment, and every Philosopher\'s Stone crumbled to dust.');
}

/* ---------------------------------------------------------------------- */
/* Data                                                                    */
/* ---------------------------------------------------------------------- */

function newDay() {
	aRec.day = state.days;
	aRec.comm_done = 0;
	aRec.gathered = false;
	aRec.exam = false;
	aRec.hunt = false;
	aRec.lab = false;
	aRec.tuneup = false;
}

function resetPlayer() {
	setInv([4, 3, 2, 1, 1, 0]);
	aRec.rank = 0;
	aRec.stones = 0;
	aRec.shards_taken = 0;
	aRec.hidx = 0;
	aRec.slain = 0;
	aRec.perfect = 0;
	aRec.cycle = world.cycle;
}

var grantToday = 0;

function aInit() {
	var i;
	var r;
	var found = false;
	var days;

	aFile = new RecordFile(js.exec_dir+'alchemy.dat', Alchemy_Defs);
	js.on_exit('aFile.locks.forEach(function(x) {aFile.unLock(x); aFile.file.close()});');

	world = null;
	for (i = 0; i < aFile.length; i++) {
		r = aFile.get(i);
		if (r.lrdrecord === WORLD && world === null) {
			world = r;
		}
		else if (r.lrdrecord === player.Record && !found) {
			aRec = r;
			found = true;
		}
	}
	if (world === null) {
		world = aFile.new();
		world.lrdrecord = WORLD;
		world.name = 'world';
		world.day = state.days;
		world.circle = 10;
		world.cycle = 0;
		world.put();
	}
	if (!found) {
		aRec = aFile.new();
		aRec.lrdrecord = player.Record;
		aRec.name = '';
		resetPlayer();
		newDay();
	}
	if (aRec.name === null) {
		aRec.name = '';
	}
	if (found && aRec.name !== '' && aRec.name !== player.name) {
		resetPlayer();
		newDay();
	}
	aRec.name = player.name;
	// Father's plans creep forward every day
	if (world.day !== state.days) {
		days = clamp(state.days - world.day, 1, 30);
		world.day = state.days;
		advanceCircle(days * DAILY_CREEP);
		world.put();
	}
	// A Promised Day that came while you were away took your stones too
	if (aRec.cycle !== world.cycle) {
		aRec.stones = 0;
		aRec.cycle = world.cycle;
	}
	if (aRec.day !== state.days) {
		newDay();
		if (aRec.rank > 0) {
			grantToday = forestReward(FOREST_GOLD, 0.12 * aRec.rank);
			addStat('gold', grantToday);
		}
	}
	aRec.put();
	player.put();
}

/* ====================================================================== */
/* THE TRANSMUTATION PUZZLE                                                */
/* ====================================================================== */
/*
	Offer materials from `pool` (an array of counts) until the total mass matches
	`target`. Returns {result:'exact'|'over'|'under'|'quit'|'stone', mass:n}.
	Materials offered are taken out of `pool` unless the player quits.
*/
function transmute(title, target, pool, allowStone) {
	var offer = [0, 0, 0, 0, 0, 0];
	var order = [];
	var mass = 0;
	var ch;
	var i;
	var keys = '123456UTQ' + (allowStone ? 'P' : '');
	var redraw = true;

	while (true) {
		if (redraw) {
			header(title);
			say('Equivalent Exchange: to gain something, something of equal value must be lost. Offer materials whose mass adds up to exactly the target.', '`8');
			sln('');
			lln('`2  Target mass: `%'+target);
			sln('');
			showInv(pool);
			sln('');
			lln('`2    (`01`2-`06`2) offer one  (`0U`2)ndo  (`0T`2)ransmute  (`0Q`2)uit'+
				(allowStone ? '  `4(`0P`4)hilosopher\'s Stone `8('+aRec.stones+')' : ''));
			redraw = false;
		}
		lw('`2  Offering `0'+mass+'`2 of `%'+target+'`2: ');
		do {
			ch = getkey().toUpperCase();
		} while (keys.indexOf(ch) === -1);
		if (ch >= '1' && ch <= '6') {
			i = parseInt(ch, 10) - 1;
			if (pool[i] - offer[i] < 1) {
				lln('`4no '+MATS[i].name+' left');
				continue;
			}
			offer[i] += 1;
			order.push(i);
			mass += MATS[i].mass;
			lln(MATS[i].col+'+'+MATS[i].name+' `8(now '+mass+')');
			continue;
		}
		if (ch === 'U') {
			if (order.length === 0) {
				lln('`8nothing to undo');
				continue;
			}
			i = order.pop();
			offer[i] -= 1;
			mass -= MATS[i].mass;
			lln('`8-'+MATS[i].name+' (now '+mass+')');
			continue;
		}
		if (ch === 'Q') {
			lln('`0Quit');
			return {result:'quit', mass:0};
		}
		if (ch === 'P') {
			if (aRec.stones < 1) {
				lln('`4you have no shards');
				continue;
			}
			lln('`4Philosopher\'s Stone');
			aRec.stones -= 1;
			return {result:'stone', mass:target};
		}
		// Transmute
		if (mass === 0) {
			lln('`8offer something first');
			continue;
		}
		lln('`0Transmute');
		for (i = 0; i < 6; i++) {
			pool[i] -= offer[i];
		}
		sln('');
		lw('`6  You draw the circle and press your palms down');
		slow('...', 300);
		sln('');
		if (mass === target) {
			return {result:'exact', mass:mass};
		}
		return {result:(mass > target ? 'over' : 'under'), mass:mass};
	}
}

/* ====================================================================== */
/* COMMISSIONS                                                             */
/* ====================================================================== */

var jobs = [
	'A farmer in Resembool needs a broken plough blade made whole.',
	'{Pinako} wants a new chimney flue for the Rockbell house.',
	'The bakery in East City needs a cracked oven door repaired.',
	'A stonemason in Liore needs a shattered statue put back together.',
	'{Hughes} wants a picture frame for the newest photo of Elicia. And another. And another.',
	'A train conductor needs a bent coupling straightened before the 3:15 to Central.',
	'A child in Rush Valley broke a toy radio and is crying about it.',
	'The Central library needs a rusted gate rebuilt.',
	'{Winry} needs a set of fine tools for automail work.',
	'A Youswell miner needs a lantern hook and a new pickaxe head.',
	'{Armstrong} wants a commemorative statue. Of {Armstrong}. Flexing.',
	'A fountain in the Central square has cracked, and the water is everywhere.'
];

// Build a target the player can reach from what is in the bag right now
function makeTarget(pool) {
	var units = [];
	var i;
	var j;
	var k;
	var t = 0;
	var pick;
	for (i = 0; i < 6; i++) {
		for (j = 0; j < pool[i]; j++) {
			units.push(i);
		}
	}
	k = Math.min(units.length, 3 + random(3));
	for (i = 0; i < k; i++) {
		pick = random(units.length);
		t += MATS[units[pick]].mass;
		units.splice(pick, 1);
	}
	return t;
}

function commissions() {
	var pool;
	var target;
	var job;
	var r;
	var g;
	var e;
	var hp;

	header('Commissions');
	if (aRec.comm_done >= COMMISSIONS_PER_DAY) {
		say('The job board is empty. Come back tomorrow for more work.');
		sln('');
		pressKey();
		return;
	}
	pool = inv();
	if (invUnits(pool) < 2) {
		say('Your bag is nearly empty. Scavenge the scrapyard or buy materials in Central first. (You need at least 2 materials.)');
		sln('');
		pressKey();
		return;
	}
	target = makeTarget(pool);
	job = jobs[random(jobs.length)];
	say('Commission '+(aRec.comm_done + 1)+' of '+COMMISSIONS_PER_DAY+' today:');
	say(job, '`0');
	sln('');
	lln('`2  The job needs a transmutation of mass `%'+target+'`2.');
	sln('');
	if (!askYN('`2  Take the job?')) {
		sclrscr();
		return;
	}
	r = transmute('Commission', target, pool, true);
	if (r.result === 'quit') {
		sclrscr();
		return;
	}
	aRec.comm_done += 1;
	setInv(pool);
	sln('');
	if (r.result === 'exact' || r.result === 'stone') {
		g = forestReward(FOREST_GOLD, 0.045 * target * rankMult());
		e = forestReward(FOREST_EXP, 0.035 * target * rankMult());
		addStat('gold', g);
		addStat('exp', e);
		if (r.result === 'stone') {
			say('The red shard flares, and the transmutation completes itself, perfect, with nothing given in return. It feels wrong. It feels wonderful.', '`4');
			lln('`8     (A stone transmutation does not count as a perfect one.)');
		}
		else {
			aRec.perfect += 1;
			say('Blue light crackles across the circle. When it fades, the work is flawless. Equivalent Exchange, perfectly balanced.', '`!');
		}
		lln('`%     PAID '+pretty_int(g)+' GOLD AND '+pretty_int(e)+' EXPERIENCE!');
	}
	else if (r.result === 'over') {
		g = forestReward(FOREST_GOLD, 0.018 * target * rankMult());
		e = forestReward(FOREST_EXP, 0.014 * target * rankMult());
		addStat('gold', g);
		addStat('exp', e);
		say('It works, but '+(r.mass - target)+' mass worth of material turns to useless slag. The customer pays, but not happily.', '`6');
		lln('`%     PAID '+pretty_int(g)+' GOLD AND '+pretty_int(e)+' EXPERIENCE.');
	}
	else {
		hp = Math.max(1, Math.round(player.hp_max / 10));
		player.hp = Math.max(1, player.hp - hp);
		say('Not enough! The circle flickers red and the reaction rebounds, throwing you across the room. Your materials are gone.', '`4');
		lln('`4     REBOUND! YOU LOSE '+hp+' HP. (You were '+(target - r.mass)+' short.)');
	}
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* GATHERING AND THE MARKET                                                */
/* ====================================================================== */

function gather() {
	var pool;
	var found = [0, 0, 0, 0, 0, 0];
	var n;
	var i;
	var list = [];

	header('The Rockbell Scrapyard');
	if (aRec.gathered) {
		say('{Pinako} squints at you over a pipe. "You already picked the yard clean today."');
		sln('');
		pressKey();
		return;
	}
	if (player.forest_fights < 1) {
		say('You are too tired to dig through scrap. (Scavenging costs 1 forest fight.)');
		sln('');
		pressKey();
		return;
	}
	say('Behind the Rockbell automail shop, broken machines and old parts are piled high. {Pinako} lets you dig, for a price: one forest fight\'s worth of sweat.');
	sln('');
	if (!askYN('`2  Spend a forest fight scavenging?')) {
		sclrscr();
		return;
	}
	addStat('forest_fights', -1);
	aRec.gathered = true;
	pool = inv();
	n = 7 + random(5) + Math.floor(lvl() / 3);
	for (i = 0; i < n; i++) {
		found[randomMat()] += 1;
	}
	for (i = 0; i < 6; i++) {
		pool[i] += found[i];
		if (found[i] > 0) {
			list.push(found[i]+' '+MATS[i].name);
		}
	}
	setInv(pool);
	sln('');
	say('Hours later, filthy and pleased, you have: '+list.join(', ')+'.', '`0');
	saveAll();
	sln('');
	pressKey();
}

function market() {
	var ch;
	var i;
	var price;
	var n;
	var cost;

	while (true) {
		header('The Central Market');
		say('Stalls line the street below Central Command, selling everything from spices to scrap metal.');
		sln('');
		lln('`2  Gold on hand: `%'+pretty_int(player.gold));
		sln('');
		for (i = 0; i < MATS.length; i++) {
			price = matPrice(i);
			lln('`2    (`0'+(i + 1)+'`2) '+pad(MATS[i].col+MATS[i].name+' `8['+MATS[i].mass+']', 16)+'`2'+pad(pretty_int(price)+' gold each', 20)+
				'`8you have '+inv()[i]);
		}
		lln('`2    (`0L`2)eave the market');
		ch = choose('`2  Buy which? ', '123456L');
		if (ch === 'L') {
			sclrscr();
			return;
		}
		i = parseInt(ch, 10) - 1;
		price = matPrice(i);
		lln('`2  How many? `0(1`2) `0(5`2) `0(T`2)en, or `0(N`2)one');
		ch = choose('`2  ', '15TN');
		n = ch === 'T' ? 10 : (ch === 'N' ? 0 : parseInt(ch, 10));
		if (n > 0) {
			cost = price * n;
			if (cost > player.gold) {
				say('"You can\'t afford that, kid," the merchant says.', '`4');
			}
			else {
				addStat('gold', -cost);
				buyAdd(i, n);
				say('You buy '+n+' '+MATS[i].name+' for '+pretty_int(cost)+' gold.', '`0');
				saveAll();
			}
			sln('');
			pressKey();
		}
	}
}

function buyAdd(i, n) {
	var p = inv();
	p[i] += n;
	setInv(p);
}

function matPrice(i) {
	return Math.max(1, Math.round(FOREST_GOLD[lvl() - 1] * 0.025 * MATS[i].mass));
}

/* ====================================================================== */
/* THE STATE ALCHEMIST EXAM                                                */
/* ====================================================================== */

function exam() {
	var pool = [0, 0, 0, 0, 0, 0];
	var units;
	var target;
	var r;
	var i;
	var k;
	var pick;
	var list = [];
	var g;

	header('The State Alchemist Exam');
	lln('`2  Your rank: `%'+RANKS[aRec.rank]);
	sln('');
	if (aRec.rank >= MAX_RANK) {
		say('{Mustang} grins. "There\'s nothing higher for you, unless you want my job. You can\'t have it."');
		sln('');
		pressKey();
		return;
	}
	if (aRec.exam) {
		say('The examiners have gone home. You can try again tomorrow.');
		sln('');
		pressKey();
		return;
	}
	say(aRec.rank === 0 ?
		'In a hall at Central Command, {Armstrong} hands you a tray of materials. "Show the Fuhrer what you can do! Exactly the target, no more, no less!"' :
		'{Mustang} slides a tray of materials across the desk. "A promotion needs proof. Use only what is on this tray. And no stones."');
	sln('');
	lln('`2  Exam for `%'+RANKS[aRec.rank + 1]+'`2:');
	lln('`2  Hit the target EXACTLY using only the materials provided.');
	lln('`2  Your own bag is not used. One try a day.');
	sln('');
	if (!askYN('`2  Begin the exam?')) {
		sclrscr();
		return;
	}
	aRec.exam = true;
	saveAll();
	units = 8 + aRec.rank * 2;
	for (i = 0; i < units; i++) {
		pool[randomMat()] += 1;
	}
	// target from a random subset of the tray
	list = [];
	for (i = 0; i < 6; i++) {
		for (k = 0; k < pool[i]; k++) {
			list.push(i);
		}
	}
	target = 0;
	k = 3 + aRec.rank;
	for (i = 0; i < k; i++) {
		pick = random(list.length);
		target += MATS[list[pick]].mass;
		list.splice(pick, 1);
	}
	r = transmute('Exam: '+RANKS[aRec.rank + 1], target, pool, false);
	sln('');
	if (r.result === 'exact') {
		aRec.rank += 1;
		g = forestReward(FOREST_GOLD, 0.5 * aRec.rank);
		addStat('gold', g);
		addStat('exp', forestReward(FOREST_EXP, 0.4 * aRec.rank));
		if (aRec.rank === 1) {
			say('The Fuhrer personally hands you a silver pocket watch engraved with the State emblem. "Welcome, State Alchemist." You will receive a research grant every day.', '`!');
			log_line('  `%'+player.name+' `2passed the exam and became a `6State Alchemist`2!');
		}
		else {
			say('{Hawkeye} stamps the papers without a word, then, almost too quietly to hear: "Congratulations." You are now a '+RANKS[aRec.rank]+'.', '`!');
		}
		lln('`%     RANK: '+RANKS[aRec.rank].toUpperCase()+'!  BONUS: '+pretty_int(g)+' GOLD.');
	}
	else if (r.result === 'quit') {
		say('You walk out of the exam. The examiners write something unkind in their notes.', '`4');
	}
	else {
		say('The examiners shake their heads. '+(r.result === 'over' ? 'Too much mass. Wasteful.' : 'Not enough mass. The reaction fizzles.')+' Try again tomorrow.', '`4');
	}
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* HOMUNCULI                                                               */
/* ====================================================================== */

var homunculi = [
	{n:'Lust', intro:'In the ruins beneath Lab Five, {Lust} smiles and stretches out one hand. The fingernails grow into blades, faster than bullets.',
	 win:'You transmute the walls into a cage of iron, again and again, faster than {Lust} can regenerate. The red stone at the center finally cracks.'},
	{n:'Gluttony', intro:'{Gluttony} lumbers out of the dark, drooling, a mouth opening where no mouth should be.',
	 win:'You turn the floor to glue-thick mud and seal {Gluttony} in a tomb of stone. It will hold, for a long while.'},
	{n:'Envy', intro:'A familiar face walks toward you... no. The smile is wrong. {Envy} laughs and the disguise melts away.',
	 win:'Stripped of every stolen face, {Envy} is revealed as a tiny, jealous creature. The red stone shatters in your hand.'},
	{n:'Greed', intro:'{Greed} leans on a bar in the Devil\'s Nest, skin turning black and hard as diamond. "I want everything. Including you."',
	 win:'You transmute the carbon out of {Greed}\'s shield, turning diamond into brittle graphite. One blow, and {Greed} goes down laughing.'},
	{n:'Sloth', intro:'Deep in the tunnels, {Sloth} yawns. "Digging is such a pain..." Then {Sloth} moves, faster than anything that size should.',
	 win:'You and {Armstrong} pin {Sloth} again and again, until even {Sloth} is too tired to get back up.'},
	{n:'Wrath', intro:'Fuhrer Bradley draws two sabers. The eyepatch comes off. {Wrath} sees every move before you make it.',
	 win:'{Wrath} can see every move you make, but not the transmutation buried under the floor. The swords finally fall.'},
	{n:'Pride', intro:'Shadows peel off the walls, full of eyes and mouths. {Pride} speaks from all of them at once.',
	 win:'You flood the tunnel with light. Without shadows, {Pride} is only a small, frightened child.'}
];

function huntChance(useStone) {
	return clamp(30 + aRec.rank * 10 + lvl() * 2 - aRec.hidx * 6 + (useStone ? 30 : 0), 5, 95);
}

function hunt() {
	var h;
	var useStone = false;
	var chance;
	var g;
	var e;

	header('The Homunculi');
	if (aRec.rank < 1) {
		say('{Mustang} wags a gloved finger at you. "Civilians don\'t chase Homunculi. Become a State Alchemist first."');
		sln('');
		pressKey();
		return;
	}
	if (aRec.hunt) {
		say('You are still recovering from today\'s fight. Tomorrow.');
		sln('');
		pressKey();
		return;
	}
	h = homunculi[aRec.hidx];
	lln('`2  Promised Day: '+circleWord());
	lln('`2  Next foe: '+T('{'+h.n+'}')+' `8('+(aRec.hidx + 1)+' of 7)');
	sln('');
	say(h.intro, '`4');
	sln('');
	chance = huntChance(false);
	lln('`2  Your chance: `0'+chance+'%`2'+(aRec.stones > 0 ? '   With a Philosopher\'s Stone shard: `0'+huntChance(true)+'%' : ''));
	sln('');
	if (!askYN('`2  Fight?')) {
		sclrscr();
		return;
	}
	if (aRec.stones > 0) {
		useStone = askYN('`4  Burn a Philosopher\'s Stone shard for power?');
	}
	aRec.hunt = true;
	if (useStone) {
		aRec.stones -= 1;
	}
	chance = huntChance(useStone);
	sln('');
	lw('`6  You clap your hands together');
	slow('...', 300);
	sln('');
	sln('');
	if (random(100) < chance) {
		say(h.win, '`!');
		aRec.slain += 1;
		g = forestReward(FOREST_GOLD, 1.4 * (world.circle >= 70 ? 2 : 1));
		e = forestReward(FOREST_EXP, 1.4 * (world.circle >= 70 ? 2 : 1));
		world.circle = clamp(world.circle - HOMUNCULUS_PUSH, 0, PROMISED_DAY);
		addStat('gold', g);
		addStat('exp', e);
		sln('');
		lln('`%     VICTORY! '+pretty_int(g)+' GOLD AND '+pretty_int(e)+' EXPERIENCE!');
		lln('`!     The Promised Day is pushed back by '+HOMUNCULUS_PUSH+' (now '+world.circle+'%).');
		log_line('  `%'+player.name+' `2defeated the Homunculus `%'+h.n+'`2!');
		aRec.hidx += 1;
		if (aRec.hidx >= homunculi.length) {
			aRec.hidx = 0;
			say('All seven have fallen... for now. Homunculi are made from stones, and {Father} can always make more.', '`8');
		}
	}
	else {
		player.hp = 1;
		say('The fight goes badly. You barely escape into the sewers, bleeding.', '`4');
		lln('`4     YOU ARE LEFT WITH 1 HIT POINT.');
	}
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* THE FIFTH LABORATORY                                                    */
/* ====================================================================== */

function lab() {
	header('The Fifth Laboratory');
	say('A "closed" prison laboratory at the edge of Central. The guards let you straight in. A thin, smiling researcher holds out a tiny red stone.');
	sln('');
	lln('`2  Shards held: `0'+aRec.stones+'`2 of '+MAX_STONES+'.');
	lln('`2  Promised Day: '+circleWord());
	sln('');
	say('A shard will complete any commission perfectly with no materials, or add 30% to a fight against a Homunculus. But a Philosopher\'s Stone is made of human lives, and every shard taken advances the Promised Day by '+SHARD_COST+' for everyone in the realm.', '`8');
	sln('');
	if (aRec.lab) {
		say('"One a day," the researcher says. "We wouldn\'t want anyone to get greedy."');
		sln('');
		pressKey();
		return;
	}
	if (aRec.stones >= MAX_STONES) {
		say('Your pockets already glow red. Even the researcher looks uneasy.');
		sln('');
		pressKey();
		return;
	}
	if (!askYN('`4  Take a shard?')) {
		sln('');
		say('You turn and walk out. Somewhere in the walls, something sighs in disappointment.', '`0');
		sln('');
		pressKey();
		return;
	}
	aRec.lab = true;
	aRec.shards_taken += 1;
	sln('');
	if (world.circle + SHARD_COST >= PROMISED_DAY) {
		advanceCircle(SHARD_COST);
		say('The moment the shard touches your palm, the ground glows red. All across Amestris, the blood crests ignite, and the whole country screams at once. {Father}\'s circle is complete. When the light fades, every Philosopher\'s Stone in the land, yours included, has crumbled to dust.', '`4');
		lln('`4     THE PROMISED DAY HAS COME. (The countdown starts over at '+world.circle+'%.)');
	}
	else {
		aRec.stones += 1;
		say('The shard is warm, almost alive. For a moment you hear voices crying out from inside it.', '`4');
		lln('`4     YOU NOW HOLD '+aRec.stones+' SHARD'+(aRec.stones === 1 ? '' : 'S')+'.');
		advanceCircle(SHARD_COST);
		lln('`4     The Promised Day draws closer: '+circleWord());
	}
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* RESEMBOOL: THE ROCKBELL HOUSE                                           */
/* ====================================================================== */

function rockbell() {
	var heal;
	var line;

	header('The Rockbell House');
	say('A yellow house on a green hill in Resembool. A dog barks. Inside, {Winry} is elbow-deep in automail, humming.');
	sln('');
	if (aRec.tuneup) {
		line = [
			'{Pinako} is telling stories about {Edward} and {Alphonse} as children. Most of them are embarrassing.',
			'{Winry} is yelling at {Edward} over the phone about a broken arm. Again.',
			'{Alphonse} sits in the yard, armor gleaming, letting kittens climb all over.'
		];
		say(line[random(line.length)]);
		sln('');
		pressKey();
		return;
	}
	aRec.tuneup = true;
	heal = Math.max(0, Math.round(player.hp_max / 2));
	player.hp = Math.min(player.hp_max, player.hp + heal);
	say('{Winry} looks you over with a mechanic\'s eye, tightens a few bolts on your gear, patches you up, and feeds you {Pinako}\'s stew. "There. Now don\'t break anything!"', '`!');
	lln('`%     YOU RECOVER HIT POINTS (now '+player.hp+' of '+player.hp_max+').');
	sln('');
	say('"Remember," {Izumi} calls from the doorway, visiting, "All is One, and One is All."', '`8');
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* STATUS AND ABOUT                                                        */
/* ====================================================================== */

function status() {
	var i;
	var r;
	var list = [];

	header('State of Amestris');
	lln('`2  The Promised Day: '+circleWord());
	lln('`2  It advances `0'+DAILY_CREEP+'`2 a day and `0'+SHARD_COST+'`2 for every stone shard taken.');
	lln('`2  Each Homunculus defeated pushes it back `0'+HOMUNCULUS_PUSH+'`2. Promised Days so far: `0'+world.cycle);
	sln('');
	lln('`2  You: `%'+RANKS[aRec.rank]+'`2, perfect transmutations `0'+aRec.perfect+'`2, Homunculi defeated `0'+aRec.slain);
	lln('`2       shards held `4'+aRec.stones+'`2, shards taken in all `4'+aRec.shards_taken);
	sln('');
	for (i = 0; i < aFile.length; i++) {
		r = aFile.get(i);
		if (r.lrdrecord !== WORLD && r.name) {
			list.push({name:r.name, rank:r.rank, perfect:r.perfect, slain:r.slain, shards:r.shards_taken});
		}
	}
	list.sort(function(a, b) {
		if (b.rank !== a.rank) {
			return b.rank - a.rank;
		}
		return b.perfect - a.perfect;
	});
	lln('`2  Alchemists:              Rank                Perfect  Slain  Shards');
	if (list.length === 0) {
		lln('`8  (nobody yet)');
	}
	for (i = 0; i < list.length && i < 10; i++) {
		lln('`2  '+pad('`0'+list[i].name, 25)+pad('`6'+RANKS[list[i].rank], 20)+pad('`0'+list[i].perfect, 9)+
			pad('`0'+list[i].slain, 7)+'`4'+list[i].shards);
	}
	sln('');
	pressKey();
}

function about() {
	header(aName+' '+aVersion);
	lln('`2  A Fullmetal Alchemist fan tribute for `%Silver Millennium BBS`2.');
	lln('`2  The story and its characters belong to their creators.');
	sln('');
	say('Take up to '+COMMISSIONS_PER_DAY+' commissions a day. Each is a puzzle: offer materials from your bag until the total mass matches the target exactly. Overshoot and the extra is wasted (less pay); fall short and the reaction rebounds (you get hurt). Every target can be made from what is in your bag.');
	say('Scavenge the scrapyard (1 forest fight) or buy materials in Central. Pass the State Alchemist exam to earn rank, a daily research grant and better pay, and to hunt the seven Homunculi.');
	say('The Fifth Laboratory gives away Philosopher\'s Stone shards. A shard makes things easy... and moves the Promised Day closer for every player. Defeat Homunculi to push it back.');
	sln('');
	pressKey();
}

/* ---------------------------------------------------------------------- */
/* Main menu                                                               */
/* ---------------------------------------------------------------------- */

function mainMenu() {
	var ch;
	var redraw = true;
	var keys = 'CGMEHFWSAVL?';

	while (true) {
		if (redraw) {
			sclrscr();
			sln('');
			lln('`6  \xB0\xB1\xB2\xDB `%T H E   A L C H E M I S T \' S   R O A D `6\xDB\xB2\xB1\xB0');
			lln('`8  Amestris: trains, soldiers, and alchemists on every corner.');
			lln('`2  You are: `%'+RANKS[aRec.rank]+'`2.');
			lln('`2  Promised Day: '+circleWord());
			sln('');
			lln('`2    (`0C`2)ommissions  `8('+(COMMISSIONS_PER_DAY - aRec.comm_done)+' left today)');
			lln('`2    (`0G`2)ather at the Rockbell scrapyard  '+(aRec.gathered ? '`8(done today)' : '`8(1 forest fight)'));
			lln('`2    (`0M`2)arket in Central: buy materials');
			lln('`2    (`0E`2)xam: State Alchemist  '+(aRec.exam ? '`8(taken today)' : ''));
			lln('`2    (`0H`2)unt the Homunculi  '+(aRec.hunt ? '`8(done today)' : aRec.rank < 1 ? '`8(State Alchemists only)' : ''));
			lln('`4    (`0F`4)ifth Laboratory  `8(Philosopher\'s Stone: '+aRec.stones+' held)');
			lln('`2    (`0W`2)inry\'s place in Resembool  '+(aRec.tuneup ? '`8(visited today)' : '`8(heal up)'));
			lln('`2    (`0S`2)tate of Amestris');
			lln('`2    (`0A`2)bout this place');
			lln('`2    (`0V`2)iew your stats');
			lln('`2    (`0L`2)eave');
			redraw = false;
		}
		sln('');
		lw('`2  The Alchemist\'s Road `8(? for menu)`2: ');
		do {
			ch = getkey().toUpperCase();
		} while (keys.indexOf(ch) === -1);
		lln('`0'+ch);
		redraw = true;
		switch (ch) {
			case 'C': commissions(); break;
			case 'G': gather(); break;
			case 'M': market(); break;
			case 'E': exam(); break;
			case 'H': hunt(); break;
			case 'F': lab(); break;
			case 'W': rockbell(); break;
			case 'S': status(); break;
			case 'A': about(); break;
			case 'V': show_stats(); break;
			case '?': break;
			case 'L':
				sln('');
				say('You catch the next train back toward town, pocket watch ticking.');
				sln('');
				pressKey();
				return;
		}
	}
}

function main() {
	aInit();
	foreground(2);
	background(0);
	sclrscr();
	sln('');
	say('Beyond the town gate, a railway line runs off toward the distant country of Amestris, where alchemists bend the very elements to their will.');
	if (grantToday > 0) {
		sln('');
		say('A letter from Central Command waits for you: your daily State research grant of '+pretty_int(grantToday)+' gold.', '`%');
	}
	sln('');
	more_nomail();
	mainMenu();
	saveAll();
	aFile.file.close();
}

if (argc === 1 && argv[0] === 'INSTALL') {
	var install = {
		desc: aNameFancy
	};
	exit(0);
}
else {
	main();
	exit(0);
}
