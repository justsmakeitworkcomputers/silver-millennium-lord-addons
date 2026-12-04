'use strict';
/*
	Meiji Tokyo - a Rurouni Kenshin themed fan add-on for LORD JS (Synchronet's Legend
	of the Red Dragon v5). Written for Silver Millennium BBS, 2026.
	Rurouni Kenshin and its characters belong to their creators; this is an unofficial
	fan tribute.

	A game about reading your opponent:
	  - Duels           : turn by turn, the opponent gives a tell. Sidestep an overhead cut,
	                      parry a thrust, jump a low sweep. The better you read, the more
	                      often the tell is true.
	  - Hiko's mountain : Hiko Seijuro trains your reading, and teaches Hiten Mitsurugi
	                      techniques: Ryu Tsui Sen, Kuzu Ryu Sen, Amakakeru Ryu no Hirameki.
	  - The vow         : every duel, choose the reverse-blade sword or the true edge. The
	                      true edge cuts deeper and pays more, but wakes the Battousai.
	                      Friends turn away, and at 80, Saito comes hunting.
	  - The Juppongatana: a ladder SHARED by all players. Whoever defeats the current
	                      member of Shishio's Ten Swords moves everyone on to the next.
	                      After all ten, anyone may challenge Shishio Makoto.

	Character text uses names instead of pronouns. Women's names show in pink, men's in blue.
	Player and world data are kept in kenshin.dat beside this script.
	Install from the LORD directory:  jsexec lord.js +IGM kenshin/kenshin.js
*/

var kName = 'Meiji Tokyo';
var kNameFancy = '`4M`@eiji `4T`@okyo `8(`@Rurouni Kenshin`8)';
var kVersion = 'v1.0';

/* ---- Tunables ---- */
var MAX_READ = 10;
var SAITO_AT = 80;          // Battousai level at which Saito comes hunting
var DOJO_CLOSED_AT = 50;    // Battousai level at which the Kamiya dojo turns you away
var SHISHIO_BURNOUT = 12;   // survive this many exchanges and Shishio's body burns out

var FOREST_GOLD = [85, 196, 598, 1274, 3247, 6337, 12173, 23229, 34578, 54233, 147555, 350182];
var FOREST_EXP = [4, 11, 24, 45, 166, 441, 743, 3335, 8086, 13558, 27673, 71397];

/* ---- Characters: names coloured by sex, no pronouns in any text ---- */
var PINK = '`#';
var BLUE = '`9';
var NAMES = {
	'Kenshin': [BLUE, 'Kenshin'], 'Kaoru': [PINK, 'Kaoru'], 'Yahiko': [BLUE, 'Yahiko'],
	'Sanosuke': [BLUE, 'Sanosuke'], 'Megumi': [PINK, 'Megumi'], 'Saito': [BLUE, 'Saito'],
	'Aoshi': [BLUE, 'Aoshi'], 'Misao': [PINK, 'Misao'], 'Hiko': [BLUE, 'Hiko Seijuro'],
	'Tae': [PINK, 'Tae'], 'Tsubame': [PINK, 'Tsubame'], 'Shishio': [BLUE, 'Shishio Makoto'],
	'Yumi': [PINK, 'Yumi'], 'Sojiro': [BLUE, 'Sojiro'], 'Kamatari': ['`5', 'Kamatari'],
	'Cho': [BLUE, 'Cho'], 'Henya': [BLUE, 'Henya'], 'Iwanbo': [BLUE, 'Iwanbo'],
	'Fuji': [BLUE, 'Fuji'], 'Usui': [BLUE, 'Usui'], 'Anji': [BLUE, 'Anji'],
	'Hoji': [BLUE, 'Hoji'], 'Saizuchi': [BLUE, 'Saizuchi'], 'Jine': [BLUE, 'Jine'],
	'Raijuta': [BLUE, 'Raijuta']
};

var WORLD = -2;   // lrdrecord value of the shared world record

var kFile;
var kRec;
var world;

var Kenshin_Defs = [
	{prop:'lrdrecord', name:'LORD player record # (-2 = world)', type:'SignedInteger', def:-1},
	{prop:'name', name:'Player name', type:'String:40', def:''},
	{prop:'day', name:'LORD day last visited', type:'Integer', def:123456},
	{prop:'street', name:'Street duel today', type:'Boolean', def:false},
	{prop:'jup', name:'Faced the Juppongatana today', type:'Boolean', def:false},
	{prop:'lesson', name:'Trained with Hiko today', type:'Boolean', def:false},
	{prop:'spar', name:'Sparred with Yahiko today', type:'Boolean', def:false},
	{prop:'atone', name:'Helped around Tokyo today', type:'Boolean', def:false},
	{prop:'rest', name:'Rested at the dojo today', type:'Boolean', def:false},
	{prop:'saito', name:'Met Saito today', type:'Boolean', def:false},
	{prop:'read', name:'Reading skill (0-10)', type:'SignedInteger8', def:0},
	{prop:'batt', name:'Battousai (0-100)', type:'SignedInteger8', def:0},
	{prop:'wins', name:'Duels won (lifetime)', type:'SignedInteger16', def:0},
	{prop:'edge_wins', name:'Duels won with the true edge', type:'SignedInteger16', def:0},
	{prop:'jdefeats', name:'Juppongatana defeated (lifetime)', type:'SignedInteger16', def:0},
	{prop:'shishio', name:'Times Shishio was defeated / world: cycle', type:'SignedInteger16', def:0},
	{prop:'jindex', name:'World: next Juppongatana (0-9, 10 = Shishio)', type:'SignedInteger8', def:0}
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
	lw(' `4\xF9 `%Press a key `4\xF9');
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
	lln('  `4~ `%'+T(title, '`%')+' `4~');
	lln('`4  -=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-');
}

function saveAll() {
	player.put();
	kRec.put();
	world.put();
}

function battWord() {
	var b = kRec.batt;
	if (b >= SAITO_AT) {
		return '`@'+b+' (the Battousai walks again)';
	}
	if (b >= DOJO_CLOSED_AT) {
		return '`4'+b+' (cold eyes; people step aside)';
	}
	if (b >= 20) {
		return '`6'+b+' (something stirs)';
	}
	return '`0'+b+' (a gentle wanderer)';
}

function addBatt(n) {
	kRec.batt = clamp(kRec.batt + n, 0, 100);
}

/* ---------------------------------------------------------------------- */
/* Data                                                                    */
/* ---------------------------------------------------------------------- */

function newDay() {
	kRec.day = state.days;
	kRec.street = false;
	kRec.jup = false;
	kRec.lesson = false;
	kRec.spar = false;
	kRec.atone = false;
	kRec.rest = false;
	kRec.saito = false;
}

function resetPlayer() {
	kRec.read = 0;
	kRec.batt = 0;
	kRec.wins = 0;
	kRec.edge_wins = 0;
	kRec.jdefeats = 0;
	kRec.shishio = 0;
}

function kInit() {
	var i;
	var r;
	var found = false;

	kFile = new RecordFile(js.exec_dir+'kenshin.dat', Kenshin_Defs);
	js.on_exit('kFile.locks.forEach(function(x) {kFile.unLock(x); kFile.file.close()});');

	world = null;
	for (i = 0; i < kFile.length; i++) {
		r = kFile.get(i);
		if (r.lrdrecord === WORLD && world === null) {
			world = r;
		}
		else if (r.lrdrecord === player.Record && !found) {
			kRec = r;
			found = true;
		}
	}
	if (world === null) {
		world = kFile.new();
		world.lrdrecord = WORLD;
		world.name = 'world';
		world.jindex = 0;
		world.shishio = 0;
		world.put();
	}
	if (!found) {
		kRec = kFile.new();
		kRec.lrdrecord = player.Record;
		kRec.name = '';
		resetPlayer();
		newDay();
	}
	if (kRec.name === null) {
		kRec.name = '';
	}
	if (found && kRec.name !== '' && kRec.name !== player.name) {
		resetPlayer();
		newDay();
	}
	kRec.name = player.name;
	if (kRec.day !== state.days) {
		newDay();
	}
	kRec.put();
}

/* ====================================================================== */
/* THE DUEL ENGINE                                                         */
/* ====================================================================== */
/*
	Moves: H = overhead cut (counter: Sidestep), T = thrust (counter: Parry),
	       L = low sweep (counter: Jump).
	Parry against a cut or sweep is the safe choice: half damage, no hit back.
*/
var COUNTER = {H:'S', T:'P', L:'J'};
var MOVE_NAME = {H:'an overhead cut', T:'a thrust', L:'a low sweep'};
var TELLS = {
	H: ['@ raises the blade high overhead.', '@ rocks back onto the heels, arms lifting.', '@\'s eyes flick upward, to your head.'],
	T: ['@ draws an elbow back, point aimed at your chest.', '@ sinks low, blade held level like a spear.', '@\'s front foot slides forward an inch.'],
	L: ['@\'s shoulders dip toward the ground.', '@ turns the hips, blade angled at your knees.', '@ glances down at your feet.']
};

var SPECIALS = [
	{key:'1', name:'Ryu Tsui Sen', need:3, dmg:20, sure:true,
	 text:'You leap high and come down like a dragon\'s hammer.'},
	{key:'2', name:'Kuzu Ryu Sen', need:6, dmg:35, sure:true,
	 text:'Nine strikes at once, every one aimed at a vital point. There is nothing to block.'},
	{key:'3', name:'Amakakeru Ryu no Hirameki', need:10, dmg:60, sure:false,
	 text:'You step forward with the left foot, into death, and draw faster than sound.'}
];

// Capitalize the first visible letter, skipping colour codes
function capFirst(str) {
	return String(str).replace(/^((?:`.)*)([a-z])/, function(m, codes, c) {
		return codes + c.toUpperCase();
	});
}

function bar(cur, max, col) {
	var n = Math.round(clamp(cur, 0, max) * 10 / max);
	return col + new Array(n + 1).join('\xDB') + '`8' + new Array(11 - n).join('\xB0');
}

function weightedMove(w) {
	var r = random(w.H + w.T + w.L);
	if (r < w.H) {
		return 'H';
	}
	if (r < w.H + w.T) {
		return 'T';
	}
	return 'L';
}

function readChance(opp) {
	return clamp(55 + kRec.read * 4 - (opp.feint || 0), 25, 95);
}

function chooseEdge() {
	var ch;
	sln('');
	lln('`2  Draw which edge?');
	lln('`2    (`0R`2)everse blade  `8(the vow: no killing)');
	lln('`4    (`0T`4)rue edge  `8(+50% damage, +30% reward, wakes the Battousai)');
	ch = choose('`2  Choice: ', 'RT');
	return ch;
}

/*
	opp: {disp, stam, dmg, w:{H,T,L}, feint, burnout?}
	Returns 'win', 'lose' or 'flee'.
*/
function duel(opp, edge) {
	var you = 100;
	var them = opp.stam;
	var used = {};
	var round = 0;
	var move;
	var shown;
	var tell;
	var ch;
	var keys;
	var i;
	var sp;
	var dmg;
	var specLine;

	sln('');
	lln('`4  -=-=- `%'+opp.disp+'`4 -=-=-');
	while (true) {
		round += 1;
		if (opp.burnout && round > opp.burnout) {
			return 'burnout';
		}
		move = weightedMove(opp.w);
		shown = move;
		if (random(100) >= readChance(opp)) {
			do {
				shown = 'HTL'.charAt(random(3));
			} while (shown === move);
		}
		tell = TELLS[shown][random(3)].replace('@', capFirst(opp.disp)+'`7');
		sln('');
		lln('`2  '+pad(opp.disp, 18)+bar(them, opp.stam, '`4')+'`2  '+pad(String(Math.max(0, them)), 5)+
			'  You '+bar(you, 100, '`0')+'`2  '+Math.max(0, you)+(opp.burnout ? '   `8exchange '+round+'/'+opp.burnout : ''));
		say(tell, '`7');
		keys = 'SPJF';
		specLine = '';
		for (i = 0; i < SPECIALS.length; i++) {
			sp = SPECIALS[i];
			if (kRec.read >= sp.need && !used[sp.key]) {
				keys += sp.key;
				specLine += '  `2(`0'+sp.key+'`2) '+sp.name;
			}
		}
		lln('`2  (`0S`2)idestep  (`0P`2)arry  (`0J`2)ump  (`0F`2)lee');
		if (specLine !== '') {
			lln(specLine);
		}
		ch = choose('`2  > ', keys);
		if (ch === 'F') {
			return 'flee';
		}
		if (ch >= '1' && ch <= '3') {
			sp = SPECIALS[parseInt(ch, 10) - 1];
			used[ch] = true;
			say(sp.name.toUpperCase()+'! '+sp.text, '`%');
			if (sp.sure || random(100) < 80) {
				dmg = Math.round(sp.dmg * (edge === 'T' ? 1.5 : 1));
				them -= dmg;
				lln('`%     It lands for '+dmg+'!');
			}
			else {
				dmg = opp.dmg * 2;
				you -= dmg;
				lln('`4     '+opp.disp+'`4 reads it and counters! You take '+dmg+'.');
			}
		}
		else if (ch === COUNTER[move]) {
			dmg = Math.round((10 + random(8) + kRec.read) * (edge === 'T' ? 1.5 : 1));
			them -= dmg;
			lln('`0     You read '+MOVE_NAME[move]+' and strike back for '+dmg+'!');
		}
		else if (ch === 'P') {
			dmg = Math.max(1, Math.round((opp.dmg + random(Math.floor(opp.dmg / 2) + 1)) / 2));
			you -= dmg;
			lln('`6     It was '+MOVE_NAME[move]+'. Your parry takes the edge off: '+dmg+' damage.');
		}
		else {
			dmg = opp.dmg + random(Math.floor(opp.dmg / 2) + 1);
			you -= dmg;
			lln('`4     Wrong! It was '+MOVE_NAME[move]+'. You take '+dmg+'.');
		}
		if (them <= 0) {
			return 'win';
		}
		if (you <= 0) {
			return 'lose';
		}
	}
}

// Shared after-duel bookkeeping. Returns true on a win.
function settle(result, edge, gMult, eMult, winText, loseText) {
	var g;
	var e;
	var m = edge === 'T' ? 1.3 : 1;

	sln('');
	if (result === 'win' || result === 'burnout') {
		kRec.wins += 1;
		g = forestReward(FOREST_GOLD, gMult * m);
		e = forestReward(FOREST_EXP, eMult * m);
		addStat('gold', g);
		addStat('exp', e);
		say(winText, '`!');
		if (edge === 'T') {
			kRec.edge_wins += 1;
			addBatt(12);
			say('Blood runs along the true edge. Your hands are steady. Too steady. (Battousai +12)', '`4');
		}
		else {
			addBatt(-1);
		}
		lln('`%     YOU EARN '+pretty_int(g)+' GOLD AND '+pretty_int(e)+' EXPERIENCE!');
		saveAll();
		return true;
	}
	if (result === 'flee') {
		say('You break away and run. There is no shame in living to fight again... mostly.', '`6');
		saveAll();
		return false;
	}
	player.hp = Math.max(1, Math.floor(player.hp / 2));
	say(loseText, '`4');
	lln('`4     YOU LOSE HALF YOUR HIT POINTS (now '+player.hp+').');
	saveAll();
	return false;
}

/* ====================================================================== */
/* STREET DUELS                                                            */
/* ====================================================================== */

var rivals = [
	{disp:'`7a drunk ronin', stam:45, dmg:8, w:{H:5, T:2, L:2}, feint:0,
	 intro:'A drunk ronin staggers out of a sake house, sword half drawn. "You! You looked at me!"'},
	{disp:'`7a Hiruma thug', stam:55, dmg:9, w:{H:3, T:3, L:3}, feint:5,
	 intro:'A thug from the Hiruma gang blocks the bridge, grinning. "Toll\'s your purse. Or your teeth."'},
	{disp:'{Sanosuke}', stam:80, dmg:12, w:{H:5, T:3, L:1}, feint:5,
	 intro:'A tall street fighter with "evil" painted on the back of a jacket cracks both knuckles. "Name\'s Zanza. Fighting for hire... or for fun." {Sanosuke} is all fists, no sword.'},
	{disp:'{Raijuta}', stam:90, dmg:13, w:{H:2, T:2, L:5}, feint:10,
	 intro:'{Raijuta}, a swordsman obsessed with ancient techniques, sneers. "Modern sword schools are a joke. Let me show you a real one."'},
	{disp:'{Jine}', stam:110, dmg:15, w:{H:3, T:4, L:2}, feint:15,
	 intro:'A tall man in a wide hat smiles from the shadows. {Jine}, the assassin, likes to kill strong opponents for fun. "Ufufu... you look strong."'}
];

function streetDuel() {
	var tier;
	var r;
	var edge;
	var res;

	header('The Streets of Tokyo');
	if (kRec.street) {
		say('The streets are quiet. Everyone with a grudge has gone home for the night.');
		sln('');
		pressKey();
		return;
	}
	if (player.forest_fights < 1) {
		say('You are too tired to go looking for trouble. (A street duel costs 1 forest fight.)');
		sln('');
		pressKey();
		return;
	}
	tier = clamp(Math.floor((lvl() - 1) / 2.4) + random(2) - 1, 0, rivals.length - 1);
	r = rivals[tier];
	say(T(r.intro));
	lln('`8  (A street duel costs 1 forest fight. Your read chance: '+readChance(r)+'%.)');
	sln('');
	if (!askYN('`2  Accept the duel?')) {
		sclrscr();
		return;
	}
	addStat('forest_fights', -1);
	kRec.street = true;
	saveAll();
	edge = chooseEdge();
	res = duel({disp:T(r.disp, '`7'), stam:r.stam, dmg:r.dmg, w:r.w, feint:r.feint}, edge);
	settle(res, edge, 1.0 + tier * 0.1, 1.0 + tier * 0.1,
		'Your opponent goes down'+(edge === 'T' ? ' and does not get up.' : ', stunned but alive. The reverse blade leaves bruises, not graves.'),
		'You end up face down in the dirt of the street. The crowd drifts away.');
	sln('');
	pressKey();
}

/* ====================================================================== */
/* THE JUPPONGATANA (shared ladder) AND SHISHIO                            */
/* ====================================================================== */

var tenSwords = [
	{n:'Henya', stam:90, dmg:12, w:{H:6, T:2, L:1}, feint:5,
	 intro:'{Henya} swoops down from the sky on cloth wings, laughing. The Flying Henya strikes only from above.'},
	{n:'Iwanbo', stam:140, dmg:13, w:{H:4, T:2, L:4}, feint:0,
	 intro:'{Iwanbo}, a hulking giant in a mask, lumbers forward without a word.'},
	{n:'Fuji', stam:170, dmg:16, w:{H:6, T:1, L:3}, feint:0,
	 intro:'The giant {Fuji} rises over the trees, an enormous sword in hand. On {Fuji}\'s shoulder, {Saizuchi} cackles orders.'},
	{n:'Cho', stam:120, dmg:15, w:{H:3, T:3, L:3}, feint:15,
	 intro:'{Cho} the Sword Hunter, hair like a broom, unwinds a whip-thin blade from around a waist. "Nice sword. I\'ll take it."'},
	{n:'Kamatari', stam:120, dmg:16, w:{H:3, T:1, L:5}, feint:15,
	 intro:'{Kamatari} twirls a huge scythe with a ball and chain, all smiles. "Lord Shishio is mine to adore. You\'re in the way, sweetie."'},
	{n:'Usui', stam:130, dmg:17, w:{H:3, T:5, L:2}, feint:25,
	 intro:'Blind {Usui} hears your heartbeat from across the room. "Your fear is so loud." The Shingan sees through every feint, and makes plenty of its own.'},
	{n:'Anji', stam:180, dmg:19, w:{H:5, T:2, L:2}, feint:10,
	 intro:'{Anji}, the Bright King, a fallen monk, cracks stone with bare fists. "I fight to save this world from itself."'},
	{n:'Hoji', stam:130, dmg:20, w:{H:2, T:6, L:1}, feint:20,
	 intro:'{Hoji}, the strategist, adjusts round glasses. "Lord Shishio cannot be troubled. The Rengoku\'s guns will deal with you."'},
	{n:'Sojiro', stam:160, dmg:20, w:{H:3, T:3, L:3}, feint:30,
	 intro:'{Sojiro} smiles, always smiles. "Shall we?" Then {Sojiro} vanishes. The Shukuchi is faster than the eye can follow.'},
	{n:'Saizuchi', stam:150, dmg:21, w:{H:3, T:4, L:3}, feint:30,
	 intro:'Without {Fuji} to hide behind, {Saizuchi} draws a hidden blade. The little old schemer was the deadliest of them all.'}
];

function juppongatana() {
	var idx = world.jindex;
	var j;
	var edge;
	var res;
	var won;

	if (idx >= tenSwords.length) {
		shishio();
		return;
	}
	j = tenSwords[idx];
	header('The Juppongatana');
	lln('`2  Shishio\'s Ten Swords. Defeated so far (by anyone): `0'+idx+'`2 of 10.');
	sln('');
	if (kRec.jup) {
		say('You have already challenged the Juppongatana today. Rest your sword arm.');
		sln('');
		pressKey();
		return;
	}
	say(j.intro);
	lln('`8  (Your read chance: '+readChance(j)+'%.)');
	sln('');
	if (!askYN('`2  Challenge '+T('{'+j.n+'}')+'?')) {
		sclrscr();
		return;
	}
	kRec.jup = true;
	saveAll();
	edge = chooseEdge();
	res = duel({disp:T('{'+j.n+'}', '`7'), stam:j.stam, dmg:j.dmg, w:j.w, feint:j.feint}, edge);
	won = settle(res, edge, 2.0 + idx * 0.15, 2.0 + idx * 0.15,
		T('{'+j.n+'} falls. One more of the Ten Swords is broken.'),
		T('{'+j.n+'} stands over you, unimpressed, and walks away.'));
	if (won) {
		world.jindex = idx + 1;
		kRec.jdefeats += 1;
		log_line('  `%'+player.name+' `2defeated '+T('{'+j.n+'}', '`2')+' of the `4Juppongatana`2! ('+(idx + 1)+' of 10)');
		if (world.jindex >= tenSwords.length) {
			lln('`@     ALL TEN SWORDS ARE BROKEN. SHISHIO MAKOTO WAITS ON THE RENGOKU.');
			log_line('  `2The `4Juppongatana `2are broken! `9Shishio Makoto `2waits for a challenger.');
		}
		saveAll();
	}
	sln('');
	pressKey();
}

function shishio() {
	var edge;
	var res;
	var won;

	header('Shishio Makoto');
	say('On the deck of the warship Rengoku, {Shishio}, wrapped head to toe in bandages, rises from a throne. {Yumi} watches from the side. The air shimmers with heat.');
	sln('');
	say('"The weak are meat. The strong eat." The blade, Mugenjin, is notched with the fat of countless victims. Every stroke throws sparks, and then fire.', '`4');
	sln('');
	lln('`2  Burned long ago, '+T('{Shishio}')+'`2\'s body cannot sweat. Survive `0'+SHISHIO_BURNOUT+'`2 exchanges and');
	lln('`2  the body will burn out on its own, or defeat '+T('{Shishio}')+'`2 outright.');
	lln('`8  (Your read chance: '+readChance({feint:30})+'%.)');
	sln('');
	if (kRec.jup) {
		say('You have already faced the Rengoku today. Tomorrow.');
		sln('');
		pressKey();
		return;
	}
	if (!askYN('`2  Challenge '+T('{Shishio}')+'?')) {
		sclrscr();
		return;
	}
	kRec.jup = true;
	saveAll();
	edge = chooseEdge();
	res = duel({disp:T('{Shishio}', '`7'), stam:320, dmg:22, w:{H:4, T:3, L:3}, feint:30, burnout:SHISHIO_BURNOUT}, edge);
	if (res === 'burnout') {
		say('Steam pours from the bandages. {Shishio} laughs, and the laugh turns into flame. The body burns from the inside out. "Heh... so this is my limit..."', '`%');
	}
	won = settle(res, edge, 4.0, 4.0,
		'The Rengoku burns and sinks into the bay. The Meiji era will go on, for better or worse.',
		'{Shishio}\'s flaming blade sends you over the rail and into the cold water of the bay.');
	if (won) {
		kRec.shishio += 1;
		world.shishio += 1;
		world.jindex = 0;
		log_line('  `%'+player.name+' `2defeated `9Shishio Makoto`2 and saved Japan! Somewhere, new swords are already gathering...');
		saveAll();
	}
	sln('');
	pressKey();
}

/* ====================================================================== */
/* HIKO'S MOUNTAIN                                                         */
/* ====================================================================== */

function hiko() {
	var cost = Math.max(10, Math.round(FOREST_GOLD[lvl() - 1] * 0.5));
	var need = kRec.read * 2;
	var i;

	header('Hiko\'s Mountain');
	say('Far from Tokyo, in a hut full of clay pots, {Hiko} sits drinking sake under an enormous white cloak. The master of Hiten Mitsurugi-ryu does not look up.');
	sln('');
	lln('`2  Your reading: `0'+kRec.read+'`2 of '+MAX_READ+'   (read chance against a plain opponent: `0'+readChance({feint:0})+'%`2)');
	for (i = 0; i < SPECIALS.length; i++) {
		lln('`2    '+(kRec.read >= SPECIALS[i].need ? '`0\xFB ' : '`8  ')+pad(SPECIALS[i].name, 28)+'`8learned at reading '+SPECIALS[i].need);
	}
	sln('');
	if (kRec.read >= MAX_READ) {
		say('"There is nothing left to teach. Now get off my mountain, idiot apprentice."', '`0');
		sln('');
		pressKey();
		return;
	}
	if (kRec.lesson) {
		say('"One lesson a day. Go away and let it sink in."', '`0');
		sln('');
		pressKey();
		return;
	}
	if (kRec.wins < need) {
		say('"Come back when you\'ve won some real fights. '+need+' wins, at least." (You have '+kRec.wins+'.)', '`0');
		sln('');
		pressKey();
		return;
	}
	lln('`2  A lesson costs `01`2 forest fight and a jug of good sake (`0'+pretty_int(cost)+'`2 gold).');
	sln('');
	if (player.forest_fights < 1 || player.gold < cost) {
		say('"No sake? No lesson." {Hiko} turns away. (You need 1 forest fight and '+pretty_int(cost)+' gold.)', '`0');
		sln('');
		pressKey();
		return;
	}
	if (!askYN('`2  Train with '+T('{Hiko}')+'?')) {
		sclrscr();
		return;
	}
	addStat('forest_fights', -1);
	addStat('gold', -cost);
	kRec.lesson = true;
	kRec.read += 1;
	sln('');
	say('{Hiko} attacks without warning, again and again, until you stop watching the sword and start watching the shoulders, the feet, the breath. "Again!" By sunset you can barely stand.', '`!');
	lln('`%     READING RISES TO '+kRec.read+'!');
	for (i = 0; i < SPECIALS.length; i++) {
		if (SPECIALS[i].need === kRec.read) {
			sln('');
			say('"Fine. Watch closely, because I am only doing this once." {Hiko} teaches you '+SPECIALS[i].name.toUpperCase()+'.', '`%');
			if (i === 2) {
				say('"The secret is not the sword. It is the will to live. Never forget that."', '`0');
				log_line('  `%'+player.name+' `2learned the secret technique of Hiten Mitsurugi-ryu!');
			}
		}
	}
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* AROUND TOKYO                                                            */
/* ====================================================================== */

function dojo() {
	var ch;
	var heal;
	var e;

	while (true) {
		header('The Kamiya Dojo');
		if (kRec.batt >= DOJO_CLOSED_AT) {
			say('{Kaoru} stands in the gate, wooden sword in hand. "I know that look. {Kenshin} had it once. You can come back when it\'s gone." The gate closes.', '`4');
			lln('`8  (The dojo is closed to you until your Battousai falls below '+DOJO_CLOSED_AT+'.)');
			sln('');
			pressKey();
			return;
		}
		say('The Kamiya Kasshin-ryu dojo: "the sword that protects life." {Kenshin} is doing laundry in the yard, humming. {Kaoru} is yelling at {Yahiko}.');
		sln('');
		lln('`2    (`0S`2)par with '+T('{Yahiko}')+'  '+(kRec.spar ? '`8(done today)' : '`8(safe practice)'));
		lln('`2    (`0R`2)est and eat '+T('{Kaoru}')+'`2\'s cooking  '+(kRec.rest ? '`8(done today)' : '`8(heals half)'));
		lln('`2    (`0T`2)alk with '+T('{Kenshin}'));
		lln('`2    (`0L`2)eave');
		ch = choose('`2  Choice: ', 'SRTL');
		sln('');
		if (ch === 'L') {
			sclrscr();
			return;
		}
		if (ch === 'S') {
			if (kRec.spar) {
				say('{Yahiko} is sulking on the porch with a bruised head. "Tomorrow! I\'ll get you tomorrow!"');
			}
			else {
				kRec.spar = true;
				e = forestReward(FOREST_EXP, 0.3);
				addStat('exp', e);
				addBatt(-2);
				say('{Yahiko} charges with a bamboo sword, yelling. Mostly you dodge. Once, {Yahiko} nearly lands a hit, and is unbearable about it for the rest of the day.');
				lln('`%     YOU GAIN '+pretty_int(e)+' EXPERIENCE.  `0(Battousai -2)');
				saveAll();
			}
		}
		else if (ch === 'R') {
			if (kRec.rest) {
				say('You have already eaten. Nobody eats {Kaoru}\'s cooking twice in one day.');
			}
			else {
				kRec.rest = true;
				heal = Math.round(player.hp_max / 2);
				player.hp = Math.min(player.hp_max, player.hp + heal);
				say('{Kaoru}\'s cooking is... an experience. But the tatami is soft, the evening is quiet, and you sleep well.');
				lln('`%     YOU RECOVER HIT POINTS (now '+player.hp+' of '+player.hp_max+').');
				saveAll();
			}
		}
		else {
			if (kRec.batt >= 20) {
				say('{Kenshin} looks at you for a long moment, eyes flashing amber, then gentle again. "A sword is a weapon, that it is. But the one who holds it decides what it is for, that one does."', '`0');
			}
			else if (world.jindex >= tenSwords.length) {
				say('"{Shishio} is waiting on the Rengoku. Be careful, that you should. That one\'s flames burn the one holding the sword as well."', '`0');
			}
			else {
				say('{Kenshin} smiles and goes back to scrubbing. "Oro? Laundry does not wash itself, that it does not."', '`0');
			}
		}
		sln('');
		pressKey();
	}
}

function clinic() {
	var cost = Math.max(5, Math.round(FOREST_GOLD[lvl() - 1] * 0.25));

	header('Dr. Gensai\'s Clinic');
	say('{Megumi} looks up from a tray of herbs, a fox-eared smirk already in place. "Hurt again? Ohohoho! Sit down."');
	sln('');
	if (player.hp >= player.hp_max) {
		say('"You\'re perfectly healthy. Stop wasting my time."');
		sln('');
		pressKey();
		return;
	}
	lln('`2  A full treatment costs `0'+pretty_int(cost)+'`2 gold. You have `0'+pretty_int(player.gold)+'`2.');
	if (player.gold < cost) {
		sln('');
		say('"No money? Then go bleed somewhere else." (But {Megumi} slips you a bandage anyway.)');
		sln('');
		pressKey();
		return;
	}
	sln('');
	if (askYN('`2  Pay for treatment?')) {
		addStat('gold', -cost);
		player.hp = player.hp_max;
		sln('');
		say('{Megumi} cleans, stitches and bandages you with expert hands, and a running commentary about your carelessness.', '`!');
		lln('`%     YOUR HIT POINTS ARE FULLY RESTORED!');
		saveAll();
	}
	sln('');
	pressKey();
}

var atonements = [
	'You help {Tsubame} carry heavy trays at the Akabeko all afternoon.',
	'You rebuild a fisherman\'s shack that washed away in the storm.',
	'You walk an old woman home through the bad part of town, every night this week.',
	'You chop firewood for the whole street, and do not ask for anything.',
	'You sit with a sick child at {Megumi}\'s clinic, telling stories until the fever breaks.',
	'You help the police rebuild a burned police box, under {Saito}\'s cold stare.'
];

function akabeko() {
	var ch;
	var drop;
	var g;

	while (true) {
		header('The Akabeko');
		say('The busiest beef-pot restaurant in Tokyo. {Tae} bustles between tables; shy {Tsubame} hides behind a tray. {Sanosuke} is eating on credit, again.');
		sln('');
		lln('`2  Your Battousai: '+battWord());
		sln('');
		lln('`2    (`0H`2)elp around Tokyo  '+(kRec.atone ? '`8(done today)' : '`8(atone: lowers Battousai)'));
		lln('`2    (`0R`2)umors from '+T('{Tae}'));
		lln('`2    (`0L`2)eave');
		ch = choose('`2  Choice: ', 'HRL');
		sln('');
		if (ch === 'L') {
			sclrscr();
			return;
		}
		if (ch === 'H') {
			if (kRec.atone) {
				say('You have done enough good for one day. Rest.');
			}
			else {
				kRec.atone = true;
				drop = 8 + random(5);
				addBatt(-drop);
				g = forestReward(FOREST_GOLD, 0.15);
				addStat('gold', g);
				say(atonements[random(atonements.length)]);
				lln('`0     Battousai -'+drop+' (now '+kRec.batt+').  `%Thanks and '+pretty_int(g)+' gold.');
				saveAll();
			}
		}
		else {
			if (world.jindex >= tenSwords.length) {
				say('"They say {Shishio}\'s warship is in the bay! Everyone\'s too scared to go fishing!" {Tae} lowers a voice. "Somebody has to do something."', '`0');
			}
			else {
				say('"The customers say '+world.jindex+' of {Shishio}\'s Ten Swords have fallen. The next one is '+T('{'+tenSwords[world.jindex].n+'}', '`0')+'. Oh, be careful!"', '`0');
			}
			if (kRec.batt >= SAITO_AT) {
				say('{Tae} hesitates. "And... a police officer with narrow eyes was asking about you."', '`4');
			}
		}
		sln('');
		pressKey();
	}
}

/* ====================================================================== */
/* SAITO HAJIME                                                            */
/* ====================================================================== */

function saitoCheck() {
	var edge;
	var res;

	if (kRec.batt < SAITO_AT || kRec.saito) {
		return;
	}
	kRec.saito = true;
	header('Saito Hajime');
	say('A tall police officer leans against a wall, smoking, narrow eyes like a wolf\'s. {Saito} drops the cigarette and grinds it out. "Aku. Soku. Zan. Slay evil immediately. You\'ve been busy."', '`4');
	sln('');
	say('{Saito} sinks into the left-handed stance of the Gatotsu, the fang-thrust. There is no running from this one.', '`7');
	saveAll();
	edge = chooseEdge();
	res = duel({disp:T('{Saito}', '`7'), stam:170, dmg:20, w:{H:1, T:7, L:2}, feint:20}, edge);
	if (res === 'win') {
		kRec.wins += 1;
		addBatt(-20);
		addStat('exp', forestReward(FOREST_EXP, 1.5));
		sln('');
		say('{Saito} lowers the sword and lights another cigarette. "Hmph. Not quite a monster yet. I\'ll be watching." Somehow, losing to you seems to satisfy {Saito}. (Battousai -20)', '`!');
	}
	else {
		player.hp = Math.max(1, Math.floor(player.hp / 2));
		addBatt(-10);
		sln('');
		say('The Gatotsu takes you clean through the shoulder. "Next time, I won\'t miss the heart." The pain clears your head a little. (Battousai -10)', '`4');
		lln('`4     YOU LOSE HALF YOUR HIT POINTS (now '+player.hp+').');
	}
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
	var line = '';

	header('The Swordsmen of Tokyo');
	lln('`2  The Juppongatana (shared by everyone):');
	for (i = 0; i < tenSwords.length; i++) {
		line += pad((i < world.jindex ? '`8\xFB ' : '`4- ')+T('{'+tenSwords[i].n+'}', '`2'), 14);
		if (i === 4 || i === 9) {
			lln('    '+line.replace(/ +$/, ''));
			line = '';
		}
	}
	lln('`2  Then: '+T('{Shishio}')+(world.jindex >= tenSwords.length ? '   `@(waiting for a challenger!)' : ''));
	lln('`2  Times '+T('{Shishio}')+' has been defeated: `0'+world.shishio);
	sln('');
	lln('`2  You: reading `0'+kRec.read+'`2, wins `0'+kRec.wins+'`2 (`4'+kRec.edge_wins+'`2 with the true edge), Ten Swords `0'+kRec.jdefeats);
	lln('`2       Battousai '+battWord());
	sln('');
	for (i = 0; i < kFile.length; i++) {
		r = kFile.get(i);
		if (r.lrdrecord !== WORLD && r.name) {
			list.push({name:r.name, wins:r.wins, j:r.jdefeats, s:r.shishio, b:r.batt});
		}
	}
	list.sort(function(a, b) {
		if (b.s !== a.s) {
			return b.s - a.s;
		}
		if (b.j !== a.j) {
			return b.j - a.j;
		}
		return b.wins - a.wins;
	});
	lln('`2  Swordsman:                  Wins   Ten Swords   Shishio   Battousai');
	if (list.length === 0) {
		lln('`8  (nobody yet)');
	}
	for (i = 0; i < list.length && i < 10; i++) {
		lln('`2  '+pad('`0'+list[i].name, 28)+pad('`0'+list[i].wins, 7)+pad('`0'+list[i].j, 13)+pad('`0'+list[i].s, 10)+
			(list[i].b >= DOJO_CLOSED_AT ? '`4' : '`8')+list[i].b);
	}
	sln('');
	pressKey();
}

function about() {
	header(kName+' '+kVersion);
	lln('`2  A Rurouni Kenshin fan tribute for `%Silver Millennium BBS`2.');
	lln('`2  The story and its characters belong to their creators.');
	sln('');
	say('Duels are about reading your opponent. Each exchange, watch the tell: SIDESTEP an overhead cut, PARRY a thrust, JUMP a low sweep. Parrying the wrong attack still halves the damage. Your reading skill decides how often the tell is honest; skilled foes feint more.');
	say('Train with {Hiko} to read better and learn Hiten Mitsurugi techniques, each usable once per duel. Choose the reverse blade or the true edge before every duel. The true edge is stronger and pays better, but raises your Battousai. At '+DOJO_CLOSED_AT+' the Kamiya dojo turns you away; at '+SAITO_AT+', {Saito} comes for you. Helping around Tokyo brings it back down.');
	say('The Juppongatana are shared: every member anyone defeats is gone for everyone. When all ten fall, anyone may challenge {Shishio}.');
	sln('');
	pressKey();
}

/* ---------------------------------------------------------------------- */
/* Main menu                                                               */
/* ---------------------------------------------------------------------- */

function mainMenu() {
	var ch;
	var redraw = true;
	var keys = 'DJHKMBSAVL?';

	while (true) {
		if (redraw) {
			sclrscr();
			sln('');
			lln('`4  \xB0\xB1\xB2\xDB `%M E I J I   T O K Y O `4\xDB\xB2\xB1\xB0');
			lln('`8  Gas lamps and rickshaws, and swords that were supposed to be banned.');
			lln('`2  Battousai: '+battWord());
			if (world.jindex >= tenSwords.length) {
				lln('`@  * SHISHIO MAKOTO WAITS ON THE RENGOKU! *');
			}
			else {
				lln('`2  Juppongatana: `0'+world.jindex+'`2 of 10 defeated. Next: '+T('{'+tenSwords[world.jindex].n+'}'));
			}
			sln('');
			lln('`2    (`0D`2)uel in the streets  '+(kRec.street ? '`8(done today)' : '`8(1 forest fight)'));
			lln('`4    (`0J`4)uppongatana'+(world.jindex >= tenSwords.length ? ': challenge Shishio' : '')+'  '+(kRec.jup ? '`8(done today)' : ''));
			lln('`2    (`0H`2)iko\'s mountain: training  '+(kRec.lesson ? '`8(done today)' : ''));
			lln('`2    (`0K`2)amiya dojo'+(kRec.batt >= DOJO_CLOSED_AT ? '  `4(closed to you)' : ''));
			lln('`2    (`0M`2)egumi\'s clinic  `8(heal for gold)');
			lln('`2    (`0B`2)eef-pot at the Akabeko  `8(help out, rumors)');
			lln('`2    (`0S`2)wordsmen of Tokyo');
			lln('`2    (`0A`2)bout this place');
			lln('`2    (`0V`2)iew your stats');
			lln('`2    (`0L`2)eave');
			redraw = false;
		}
		sln('');
		lw('`2  Meiji Tokyo `8(? for menu)`2: ');
		do {
			ch = getkey().toUpperCase();
		} while (keys.indexOf(ch) === -1);
		lln('`0'+ch);
		redraw = true;
		switch (ch) {
			case 'D': streetDuel(); break;
			case 'J': juppongatana(); break;
			case 'H': hiko(); break;
			case 'K': dojo(); break;
			case 'M': clinic(); break;
			case 'B': akabeko(); break;
			case 'S': status(); break;
			case 'A': about(); break;
			case 'V': show_stats(); break;
			case '?': break;
			case 'L':
				sln('');
				say('You tip your straw hat to the city and walk back toward town.');
				sln('');
				pressKey();
				return;
		}
	}
}

function main() {
	kInit();
	foreground(2);
	background(0);
	sclrscr();
	sln('');
	say('Past the town gate, a road leads into Tokyo in the 11th year of Meiji. Swords are banned, but not everyone has heard. A red-haired wanderer with a cross-shaped scar walks by and nods to you.');
	sln('');
	more_nomail();
	saitoCheck();
	mainMenu();
	saveAll();
	kFile.file.close();
}

if (argc === 1 && argv[0] === 'INSTALL') {
	var install = {
		desc: kNameFancy
	};
	exit(0);
}
else {
	main();
	exit(0);
}
