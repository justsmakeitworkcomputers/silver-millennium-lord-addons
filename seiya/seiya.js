'use strict';
/*
	The Sanctuary - a Saint Seiya (Knights of the Zodiac) themed fan add-on for LORD JS
	(Synchronet's Legend of the Red Dragon v5). Written for Silver Millennium BBS, 2026.
	Saint Seiya and its characters belong to their creators; this is an unofficial
	fan tribute.

	A gauntlet against the clock:
	  - The Twelve Houses: once a day (1 forest fight), climb the Sanctuary in a single
	                       run while the Fire Clock burns: 12 hours. HP and Cosmo carry
	                       from house to house. Long fights burn more time.
	  - Cosmo            : strike and guard to build it, burn 40 on your technique, or
	                       save 100 for the Seventh Sense.
	  - Your Saint       : Pegasus, Dragon, Cygnus, Andromeda or Phoenix, each with a perk.
	  - Gold Saints      : each changes the rules of the fight. Some houses offer help
	                       instead (Aries, Libra, Sagittarius).
	  - Shared           : the Sanctuary's record board. The best climb in the realm is
	                       announced in the news whenever it is beaten.

	Character text uses names instead of pronouns. Women's names show in pink, men's in blue.
	Player and world data are kept in seiya.dat beside this script.
	Install from the LORD directory:  jsexec lord.js +IGM seiya/seiya.js
*/

var sName = 'The Sanctuary';
var sNameFancy = '`$T`6he `$S`6anctuary `8(`6Saint Seiya`8)';
var sVersion = 'v1.0';

/* ---- Tunables ---- */
var CLOCK_HOURS = 12;
var SAINT_HP = 150;
var TECH_COST = 40;
var SEVENTH_COST = 100;
var MAX_TRAIN = 40;         // highest starting Cosmo from training

var FOREST_GOLD = [85, 196, 598, 1274, 3247, 6337, 12173, 23229, 34578, 54233, 147555, 350182];
var FOREST_EXP = [4, 11, 24, 45, 166, 441, 743, 3335, 8086, 13558, 27673, 71397];

/* ---- Characters: names coloured by sex, no pronouns in any text ---- */
var PINK = '`#';
var BLUE = '`9';
var NAMES = {
	'Seiya': [BLUE, 'Seiya'], 'Shiryu': [BLUE, 'Shiryu'], 'Hyoga': [BLUE, 'Hyoga'],
	'Shun': [BLUE, 'Shun'], 'Ikki': [BLUE, 'Ikki'], 'Saori': [PINK, 'Saori'],
	'Athena': [PINK, 'Athena'], 'Marin': [PINK, 'Marin'], 'Shaina': [PINK, 'Shaina'],
	'Mu': [BLUE, 'Mu'], 'Aldebaran': [BLUE, 'Aldebaran'], 'Saga': [BLUE, 'Saga'],
	'Deathmask': [BLUE, 'Deathmask'], 'Aiolia': [BLUE, 'Aiolia'], 'Shaka': [BLUE, 'Shaka'],
	'Dohko': [BLUE, 'Dohko'], 'Milo': [BLUE, 'Milo'], 'Aiolos': [BLUE, 'Aiolos'],
	'Shura': [BLUE, 'Shura'], 'Camus': [BLUE, 'Camus'], 'Aphrodite': [BLUE, 'Aphrodite'],
	'Pope': [BLUE, 'the Pope'], 'Tatsumi': [BLUE, 'Tatsumi']
};

/* ---- The five Bronze constellations ---- */
var SAINTS = [
	{key:'1', name:'Pegasus', who:'Seiya', tech:'Pegasus Meteor Fist', perk:'technique hits five times: more damage',
	 techText:'You throw a hundred punches a second, streaking like meteors.'},
	{key:'2', name:'Dragon', who:'Shiryu', tech:'Rising Dragon', perk:'the Dragon Shield: guarding blocks far more',
	 techText:'A great dragon of Cosmo erupts upward with your fist.'},
	{key:'3', name:'Cygnus', who:'Hyoga', tech:'Diamond Dust', perk:'immune to freezing; Cosmo builds faster',
	 techText:'A storm of glittering ice crystals swirls from your hands.'},
	{key:'4', name:'Andromeda', who:'Shun', tech:'Nebula Chain', perk:'guarding heals you a little',
	 techText:'Your chains fly out, homing in like living things.'},
	{key:'5', name:'Phoenix', who:'Ikki', tech:'Phoenix Illusion Strike', perk:'rise from defeat once per climb',
	 techText:'Burning wings unfold, and the strike shakes your foe\'s very mind.'}
];

/* ---- The Twelve Houses, then the Pope's chamber ---- */
var HOUSES = [
	{sign:'Aries', n:'Mu', help:'repair',
	 text:'{Mu}, the Aries Gold Saint and cloth-smith of the Sanctuary, does not fight. "Your cloth is a mess. Hold still." In minutes, it gleams like new.'},
	{sign:'Taurus', n:'Aldebaran', hp:110, dmg:8, flags:{horn:true},
	 text:'{Aldebaran}, a giant in golden armor, stands with arms folded. "Great Horn. Your little punches will bounce off me."',
	 rule:'Great Horn: plain strikes do half damage.'},
	{sign:'Gemini', n:'Saga', hp:120, dmg:11, flags:{illusion:true},
	 text:'The House of Gemini is empty... and endless. The halls loop back on themselves, and a laughing voice echoes from nowhere.',
	 rule:'The illusion maze costs an extra hour, unless you defeat it with a technique or the Seventh Sense.'},
	{sign:'Cancer', n:'Deathmask', hp:100, dmg:9, flags:{yomotsu:true},
	 text:'Faces of the dead cover the walls. {Deathmask} grins. "Let\'s send you to Yomotsu Hirasaka, the entrance to the underworld."',
	 rule:'Fall below 25 HP at the end of a turn, and you are sent to the underworld: burn 50 Cosmo to escape, or lose 20 HP and an hour climbing back.'},
	{sign:'Leo', n:'Aiolia', hp:110, dmg:6, flags:{double:true},
	 text:'{Aiolia}\'s fists crackle with golden lightning. "Lightning Plasma. You will not see a single strike."',
	 rule:'Lightning Plasma: Aiolia attacks twice every turn.'},
	{sign:'Virgo', n:'Shaka', hp:140, dmg:9, flags:{senses:true},
	 text:'{Shaka}, the man closest to god, sits in meditation, eyes closed. "Tenbu Horin. I will take your senses one by one."',
	 rule:'Treasure of Heaven: each turn you lose one action (Strike, then Guard, then Technique). Only the Seventh Sense remains.'},
	{sign:'Libra', n:'Dohko', help:'weapons',
	 text:'The House of Libra is empty. The Libra cloth stands alone, its twelve weapons gleaming. A voice from far-off Rozan speaks in your mind: "{Dohko} lends these to you. Use them only for justice."'},
	{sign:'Scorpio', n:'Milo', hp:120, dmg:7, flags:{needles:true},
	 text:'{Milo} raises one finger, and the nail glows crimson. "Scarlet Needle. Fourteen stings, and then the fifteenth: Antares."',
	 rule:'Every hit is a sting. The fifteenth sting, Antares, deals 50 damage.'},
	{sign:'Sagittarius', n:'Aiolos', help:'testament',
	 text:'The House of Sagittarius is silent. Carved into the wall, an old message from {Aiolos}: "To the young who come here, I entrust Athena." Reading it, you feel your Cosmo blaze.'},
	{sign:'Capricorn', n:'Shura', hp:130, dmg:13, flags:{},
	 text:'{Shura} raises a bare right arm. "This arm is Excalibur, the holy sword. It cuts anything."',
	 rule:'Excalibur: every hit cuts deep.'},
	{sign:'Aquarius', n:'Camus', hp:130, dmg:9, flags:{freeze:true},
	 text:'Frost spreads across the floor. {Camus} speaks calmly. "Absolute zero. Even Cosmo freezes here."',
	 rule:'Freezing: your Cosmo builds at half speed (Cygnus is immune).'},
	{sign:'Pisces', n:'Aphrodite', hp:130, dmg:8, flags:{poison:true},
	 text:'The stairs are carpeted with red roses. {Aphrodite}, the most beautiful of the Gold Saints, smiles. "Royal Demon Rose. Breathe deeply."',
	 rule:'The roses\' poison costs you 4 HP every turn.'},
	{sign:'Pope', n:'Pope', hp:260, dmg:13, flags:{pope:true},
	 text:'In the chamber at the top, {Pope} rises from the throne. The mask falls, and a darker face looks out from beneath it. "Did you think you could reach Athena?"',
	 rule:'The final battle. Galaxian Explosion strikes hard every few turns.'}
];

var WORLD = -2;   // lrdrecord value of the shared world record

var sFile;
var sRec;
var world;

var Seiya_Defs = [
	{prop:'lrdrecord', name:'LORD player record # (-2 = world)', type:'SignedInteger', def:-1},
	{prop:'name', name:'Player name / world: record holder', type:'String:40', def:''},
	{prop:'day', name:'LORD day last visited', type:'Integer', def:123456},
	{prop:'climbed', name:'Climbed today', type:'Boolean', def:false},
	{prop:'trained', name:'Trained today', type:'Boolean', def:false},
	{prop:'healed', name:'Healed today', type:'Boolean', def:false},
	{prop:'saint', name:'Constellation (-1 = none)', type:'SignedInteger8', def:-1},
	{prop:'cosmo_start', name:'Starting Cosmo from training', type:'SignedInteger8', def:0},
	{prop:'best', name:'Best climb score / world: record score', type:'SignedInteger16', def:0},
	{prop:'climbs', name:'Full climbs (lifetime) / world: all players', type:'SignedInteger16', def:0},
	{prop:'houses', name:'Houses cleared (lifetime)', type:'SignedInteger16', def:0}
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
	sRec.put();
	world.put();
}

function saint() {
	return SAINTS[clamp(sRec.saint, 0, SAINTS.length - 1)];
}

/* ---- Scores: houses cleared x 100 + hours left (only counts for a full climb) ---- */
function scoreWord(sc) {
	var h = Math.floor(sc / 100);
	var left = sc % 100;
	if (sc <= 0) {
		return '`8none yet';
	}
	if (h >= HOUSES.length) {
		return '`%full climb, '+left+' hour'+(left === 1 ? '' : 's')+' to spare';
	}
	return '`0'+h+' of '+HOUSES.length+' houses';
}

function clockBar(hours) {
	var s = '';
	var i;
	for (i = 0; i < CLOCK_HOURS; i++) {
		s += i < hours ? '`$\xDB' : '`8\xFA';
	}
	return s;
}

/* ---------------------------------------------------------------------- */
/* Data                                                                    */
/* ---------------------------------------------------------------------- */

function newDay() {
	sRec.day = state.days;
	sRec.climbed = false;
	sRec.trained = false;
	sRec.healed = false;
}

function resetPlayer() {
	sRec.saint = -1;
	sRec.cosmo_start = 0;
	sRec.best = 0;
	sRec.climbs = 0;
	sRec.houses = 0;
}

function sInit() {
	var i;
	var r;
	var found = false;

	sFile = new RecordFile(js.exec_dir+'seiya.dat', Seiya_Defs);
	js.on_exit('sFile.locks.forEach(function(x) {sFile.unLock(x); sFile.file.close()});');

	world = null;
	for (i = 0; i < sFile.length; i++) {
		r = sFile.get(i);
		if (r.lrdrecord === WORLD && world === null) {
			world = r;
		}
		else if (r.lrdrecord === player.Record && !found) {
			sRec = r;
			found = true;
		}
	}
	if (world === null) {
		world = sFile.new();
		world.lrdrecord = WORLD;
		world.name = '';
		world.best = 0;
		world.climbs = 0;
		world.put();
	}
	if (world.name === null) {
		world.name = '';
	}
	if (!found) {
		sRec = sFile.new();
		sRec.lrdrecord = player.Record;
		sRec.name = '';
		resetPlayer();
		newDay();
	}
	if (sRec.name === null) {
		sRec.name = '';
	}
	if (found && sRec.name !== '' && sRec.name !== player.name) {
		resetPlayer();
		newDay();
	}
	sRec.name = player.name;
	if (sRec.day !== state.days) {
		newDay();
	}
	sRec.put();
}

/* ====================================================================== */
/* CHOOSING A CONSTELLATION                                                */
/* ====================================================================== */

function chooseSaint() {
	var i;
	var s;
	var ch;

	header('The Bronze Cloths');
	say('In the Graude Foundation\'s vault, five Bronze Cloths stand in their boxes. {Saori} watches you. "A cloth chooses its Saint as much as a Saint chooses a cloth."');
	sln('');
	for (i = 0; i < SAINTS.length; i++) {
		s = SAINTS[i];
		lln('`2    (`0'+s.key+'`2) '+pad('`%'+s.name, 12)+'`8like '+T('{'+s.who+'}', '`8')+': '+s.perk);
	}
	lln('`2    (`0Q`2)uit');
	ch = choose('`2  Which cloth? ', '12345Q');
	if (ch === 'Q') {
		return false;
	}
	sRec.saint = parseInt(ch, 10) - 1;
	sln('');
	say('The '+saint().name+' cloth springs apart and assembles itself around you, piece by piece. It fits as if it was made for you.', '`!');
	saveAll();
	sln('');
	pressKey();
	return true;
}

/* ====================================================================== */
/* THE BATTLE ENGINE                                                       */
/* ====================================================================== */

/*
	run: {hp, cosmo, hours, rose (phoenix used), libra}
	Returns {result:'win'|'lose'|'retreat', turns:n, finisher:bool}
*/
function battle(h, run) {
	var fl = h.flags || {};
	var ehp = h.hp;
	var turn = 0;
	var keys;
	var ch;
	var dmg;
	var gain;
	var guard;
	var stings = 0;
	var hits;
	var j;
	var s = saint();
	var finisher = false;
	var line;
	var lost = [];
	var stunned = false;

	sln('');
	lln('`6  -=-=- `%'+T('{'+h.n+'}', '`%')+' of '+h.sign+' `6-=-=-');
	say(h.rule, '`8');
	while (true) {
		turn += 1;
		if (fl.senses) {
			if (turn === 2) {
				lost.push('S');
				say('{Shaka} raises a hand. Your sense of touch is gone. You cannot STRIKE.', '`4');
			}
			else if (turn === 3) {
				lost.push('G');
				say('Your sense of sight is gone. You cannot GUARD.', '`4');
			}
			else if (turn === 4) {
				lost.push('T');
				say('Your sense of hearing is gone. You cannot use your TECHNIQUE. Only the Seventh Sense remains.', '`4');
			}
		}
		sln('');
		lln('`2  '+pad(T('{'+h.n+'}'), 12)+'`4'+pad(String(Math.max(0, ehp)), 6)+'`2You `0'+Math.max(0, run.hp)+'`2 HP   Cosmo `%'+run.cosmo+
			'`2   Clock '+clockBar(run.hours)+(fl.needles ? '   `4Stings '+stings+'/15' : ''));
		keys = 'R';
		line = '`2    ';
		if (lost.indexOf('S') === -1) {
			keys += 'S';
			line += '(`0S`2)trike ';
		}
		if (lost.indexOf('G') === -1) {
			keys += 'G';
			line += '(`0G`2)uard ';
		}
		if (lost.indexOf('T') === -1) {
			keys += 'T';
			line += '(`0T`2)'+s.tech+' `8'+TECH_COST+'`2 ';
		}
		keys += '7';
		line += '`%(`07`%)th Sense `8'+SEVENTH_COST+'`2 (`0R`2)etreat';
		if (fl.senses && turn >= 4) {
			keys += 'E';
			line = '`2    (`0E`2)ndure and burn  `%(`07`%)th Sense `8'+SEVENTH_COST+'`2  (`0R`2)etreat';
		}
		lln(line);
		ch = choose('`2    > ', keys);
		if (ch === 'R') {
			return {result:'retreat', turns:turn};
		}
		if ((ch === 'T' && run.cosmo < TECH_COST) || (ch === '7' && run.cosmo < SEVENTH_COST)) {
			say('Your Cosmo is not burning hot enough yet.', '`8');
			ch = lost.indexOf('S') === -1 ? 'S' : 'E';
		}
		guard = false;
		gain = 0;
		if (ch === 'S') {
			dmg = 16 + random(9) + run.libra;
			if (fl.horn) {
				dmg = Math.ceil(dmg / 2);
			}
			ehp -= dmg;
			gain = 15;
			say('You strike for '+dmg+(fl.horn ? ' (it bounces off the Great Horn)' : '')+'.', '`7');
		}
		else if (ch === 'G') {
			guard = true;
			gain = 25;
			say(s.name === 'Dragon' ? 'You raise the Dragon Shield, the hardest shield in the world.' : 'You brace and gather your Cosmo.', '`7');
			if (s.name === 'Andromeda') {
				run.hp = Math.min(SAINT_HP, run.hp + 6);
				lln('`2      The chains coil around you protectively. (+6 HP)');
			}
		}
		else if (ch === 'E') {
			gain = 15;
			say('With no senses left, you sink deeper into your Cosmo, past pain and sight and sound.', '`7');
		}
		else if (ch === 'T') {
			run.cosmo -= TECH_COST;
			dmg = 42 + random(13) + run.libra;
			if (s.name === 'Pegasus') {
				dmg = 0;
				for (j = 0; j < 5; j++) {
					dmg += 10 + random(5);
				}
			}
			if (s.name === 'Phoenix' && random(2) === 0) {
				stunned = true;
			}
			ehp -= dmg;
			finisher = ehp <= 0;
			say(s.tech.toUpperCase()+'! '+s.techText+' '+dmg+' damage!'+(stunned ? ' The foe reels, lost in illusion!' : ''), '`%');
		}
		else {
			run.cosmo -= SEVENTH_COST;
			dmg = 120 + random(26);
			ehp -= dmg;
			finisher = ehp <= 0;
			say('You burn your Cosmo to its limit and awaken the SEVENTH SENSE. The whole Sanctuary shakes. '+dmg+' damage!', '`%');
		}
		if (gain > 0) {
			if (fl.freeze && s.name !== 'Cygnus') {
				gain = Math.ceil(gain / 2);
			}
			if (s.name === 'Cygnus') {
				gain += 5;
			}
			run.cosmo = Math.min(SEVENTH_COST, run.cosmo + gain);
		}
		if (ehp <= 0) {
			return {result:'win', turns:turn, finisher:finisher};
		}
		// The Gold Saint strikes
		hits = fl.double ? 2 : 1;
		if (stunned) {
			hits = 0;
			stunned = false;
		}
		for (j = 0; j < hits; j++) {
			dmg = h.dmg + random(Math.floor(h.dmg / 2) + 1);
			if (fl.pope && turn % 4 === 0) {
				dmg = 30 + random(10);
				say('GALAXIAN EXPLOSION! The stars themselves collide around you.', '`4');
			}
			if (guard) {
				dmg = Math.ceil(dmg * (s.name === 'Dragon' ? 0.25 : 0.4));
			}
			run.hp -= dmg;
			lln('`4      '+T('{'+h.n+'}', '`4')+' hits you for '+dmg+(guard ? ' (guarded)' : '')+'.');
			if (fl.needles) {
				stings += 1;
				if (stings >= 15) {
					run.hp -= 50;
					stings = 0;
					say('ANTARES! The fifteenth needle pierces you like a falling star. (50 damage)', '`@');
				}
			}
		}
		if (fl.poison) {
			run.hp -= 4;
			lln('`5      The roses\' poison burns in your veins. (-4)');
		}
		if (fl.yomotsu && run.hp > 0 && run.hp < 25) {
			if (run.cosmo >= 50) {
				run.cosmo -= 50;
				say('Your soul is dragged to the edge of the underworld... and you burn 50 Cosmo to climb back out!', '`%');
			}
			else {
				run.hp -= 20;
				run.yomotsu = (run.yomotsu || 0) + 1;
				say('Your soul is flung into the pit of Yomotsu. You claw your way back up the endless slope, bleeding and losing precious time. (-20 HP, +1 hour)', '`4');
			}
		}
		if (run.hp <= 0) {
			if (s.name === 'Phoenix' && !run.rose) {
				run.rose = true;
				run.hp = Math.round(SAINT_HP / 2);
				say('From the ashes, the Phoenix rises again! (Back to '+run.hp+' HP)', '`@');
			}
			else {
				return {result:'lose', turns:turn};
			}
		}
		run.cosmo = Math.min(SEVENTH_COST, run.cosmo + 2);
	}
}

/* ====================================================================== */
/* THE CLIMB                                                               */
/* ====================================================================== */

function climb() {
	var run;
	var i;
	var h;
	var r;
	var cost;
	var cleared = 0;
	var totalG = 0;
	var totalE = 0;
	var g;
	var e;
	var score;
	var full = false;
	var ended = '';

	header('The Twelve Houses');
	if (sRec.saint < 0 && !chooseSaint()) {
		sclrscr();
		return;
	}
	if (sRec.saint < 0) {
		return;
	}
	header('The Twelve Houses');
	if (sRec.climbed) {
		say('The Fire Clock has burned down for today. {Saori} rests. Tomorrow, the climb begins again.');
		sln('');
		pressKey();
		return;
	}
	if (player.forest_fights < 1) {
		say('You are too tired to climb. (A climb costs 1 forest fight.)');
		sln('');
		pressKey();
		return;
	}
	say('A golden arrow is lodged in {Saori}\'s chest. At the foot of the Sanctuary, the Fire Clock is lit: twelve flames, one for each house. When the last flame dies, so does Athena. Only the Pope at the top can remove the arrow.', '`7');
	sln('');
	lln('`2  You climb as the `%'+saint().name+' Saint`2. Starting Cosmo: `%'+sRec.cosmo_start+'`2.');
	lln('`2  Each fight takes 1 hour, plus 1 more for every 6 turns past the first.');
	lln('`2  HP and Cosmo carry from house to house, with a short breather between.');
	sln('');
	if (!askYN('`2  Begin the climb? `8(1 forest fight)`2')) {
		sclrscr();
		return;
	}
	addStat('forest_fights', -1);
	sRec.climbed = true;
	saveAll();
	run = {hp:SAINT_HP, cosmo:sRec.cosmo_start, hours:CLOCK_HOURS, rose:false, libra:0};

	for (i = 0; i < HOUSES.length; i++) {
		h = HOUSES[i];
		header((i < 12 ? 'House '+(i + 1)+': ' : '')+h.sign);
		lln('`2  Clock '+clockBar(run.hours)+' `0'+run.hours+'`2 hours   HP `0'+run.hp+'`2   Cosmo `%'+run.cosmo);
		sln('');
		say(h.text);
		if (h.help) {
			if (h.help === 'repair') {
				run.hp = Math.min(SAINT_HP, run.hp + 40);
				lln('`%     YOUR CLOTH IS REPAIRED. (+40 HP, now '+run.hp+')');
			}
			else if (h.help === 'weapons') {
				run.libra = 6;
				lln('`%     THE LIBRA WEAPONS: +6 to every attack for the rest of the climb.');
			}
			else {
				run.hp = Math.min(SAINT_HP, run.hp + 30);
				run.cosmo = SEVENTH_COST;
				lln('`%     YOUR COSMO BURNS TO THE FULL! (+30 HP, now '+run.hp+')');
			}
			cleared += 1;
			sln('');
			pressKey();
			continue;
		}
		if (i > 0) {
			run.hp = Math.min(SAINT_HP, run.hp + 25);
			run.cosmo = Math.min(SEVENTH_COST, run.cosmo + 10);
		}
		r = battle(h, run);
		if (r.result === 'retreat') {
			ended = 'retreat';
			break;
		}
		if (r.result === 'lose') {
			ended = 'lose';
			break;
		}
		cost = 1 + Math.floor((r.turns - 1) / 6);
		if (run.yomotsu) {
			cost += run.yomotsu;
			run.yomotsu = 0;
		}
		if (h.flags.illusion && !r.finisher) {
			cost += 1;
			say('Even with the illusion broken, finding the way out of the maze takes time. (+1 hour)', '`6');
		}
		run.hours -= cost;
		cleared += 1;
		g = forestReward(FOREST_GOLD, 0.45 + i * 0.05);
		e = forestReward(FOREST_EXP, 0.45 + i * 0.05);
		totalG += g;
		totalE += e;
		sln('');
		if (i === HOUSES.length - 1) {
			say('The dark face shatters, and the gentle face beneath weeps. With the last of {Pope}\'s strength, the golden arrow is drawn out by Athena\'s shield. {Saori} opens both eyes.', '`!');
			full = true;
		}
		else {
			say(T('{'+h.n+'}')+' kneels. "Go. Go on. Save Athena." The fight took '+cost+' hour'+(cost === 1 ? '' : 's')+'.', '`!');
		}
		if (run.hours <= 0 && !full) {
			ended = 'clock';
			break;
		}
		sln('');
		pressKey();
	}

	sln('');
	if (ended === 'lose') {
		player.hp = Math.max(1, Math.floor(player.hp / 2));
		say('You fall in the House of '+h.sign+'. As you black out, you hear the Fire Clock\'s flames flicker... but your friends will carry on the climb.', '`4');
		lln('`4     YOU LOSE HALF YOUR HIT POINTS (now '+player.hp+').');
	}
	else if (ended === 'retreat') {
		say('You turn back down the long stairs. There is no shame in surviving to climb again tomorrow.', '`6');
	}
	else if (ended === 'clock') {
		say('The last flame of the Fire Clock gutters out. For a terrible moment, the Sanctuary is silent. Then {Saori}\'s Cosmo flares, faint but alive, holding on for one more day.', '`4');
	}
	if (full) {
		totalG += forestReward(FOREST_GOLD, 3.5);
		totalE += forestReward(FOREST_EXP, 3.5);
		sRec.climbs += 1;
		world.climbs += 1;
	}
	sRec.houses += cleared;
	addStat('gold', totalG);
	addStat('exp', totalE);
	score = cleared * 100 + (full ? Math.max(0, run.hours) : 0);
	lln('`%     HOUSES CLEARED: '+cleared+' OF '+HOUSES.length+(full ? ', WITH '+run.hours+' HOUR'+(run.hours === 1 ? '' : 'S')+' TO SPARE!' : '.'));
	lln('`%     THE CLIMB EARNED '+pretty_int(totalG)+' GOLD AND '+pretty_int(totalE)+' EXPERIENCE.');
	if (score > sRec.best) {
		sRec.best = score;
		lln('`0     A new personal best!');
	}
	if (full) {
		log_line('  `%'+player.name+' `2climbed all Twelve Houses as the `%'+saint().name+' Saint`2 and saved `#Athena`2, with '+run.hours+' hour'+(run.hours === 1 ? '' : 's')+' to spare!');
	}
	if (score > world.best) {
		world.best = score;
		world.name = player.name;
		lln('`@     A NEW SANCTUARY RECORD!');
		if (cleared >= 3) {
			log_line('  `%'+player.name+' `2set a new `6Sanctuary record`2: '+scoreWord(score).replace(/`./g, '')+'!');
		}
	}
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* TRAINING, HEALING, RECORDS                                              */
/* ====================================================================== */

function train() {
	var who = random(2) === 0 ? 'Marin' : 'Shaina';

	header('The Training Grounds');
	say('Below the Sanctuary, on a rocky field, apprentices spar under the hot Greek sun. {'+who+'}, a masked Silver Saint, watches you with folded arms.');
	sln('');
	lln('`2  Starting Cosmo for each climb: `%'+sRec.cosmo_start+'`2 of '+MAX_TRAIN);
	sln('');
	if (sRec.cosmo_start >= MAX_TRAIN) {
		say('"There is nothing more I can teach you. The rest is in your own heart."', '`0');
		sln('');
		pressKey();
		return;
	}
	if (sRec.trained) {
		say('"Enough for today. Rest, or you will be useless tomorrow."', '`0');
		sln('');
		pressKey();
		return;
	}
	if (player.forest_fights < 1) {
		say('You are too tired to train. (Training costs 1 forest fight.)');
		sln('');
		pressKey();
		return;
	}
	if (!askYN('`2  Train with '+T('{'+who+'}')+'? `8(1 forest fight, +5 starting Cosmo)`2')) {
		sclrscr();
		return;
	}
	addStat('forest_fights', -1);
	sRec.trained = true;
	sRec.cosmo_start = Math.min(MAX_TRAIN, sRec.cosmo_start + 5);
	sln('');
	say(who === 'Marin' ?
		'"Feel the Cosmo inside you, the universe within your body. Burn it!" {Marin} drills you until you can split a boulder with one fist.' :
		'{Shaina} attacks without mercy, again and again. "Get up! A Saint who stays down is no Saint at all!"', '`!');
	lln('`%     STARTING COSMO RISES TO '+sRec.cosmo_start+'!');
	saveAll();
	sln('');
	pressKey();
}

function foundation() {
	header('The Graude Foundation');
	say('{Saori}\'s mansion, where the Bronze Saints recover between battles. {Tatsumi}, the bald butler, grumbles at the mud on your boots.');
	sln('');
	if (sRec.healed) {
		say('"You were treated already today," {Tatsumi} says. "Off with you."');
	}
	else if (player.hp >= player.hp_max) {
		say('"You look fine to me," {Tatsumi} says. "Go away."');
	}
	else {
		sRec.healed = true;
		player.hp = player.hp_max;
		say('The Foundation\'s doctors patch you up, and {Saori} brings tea. "Thank you for fighting for me."', '`!');
		lln('`%     YOUR HIT POINTS ARE FULLY RESTORED!');
		saveAll();
	}
	sln('');
	pressKey();
}

function records() {
	var i;
	var r;
	var list = [];

	header('The Sanctuary Records');
	lln('`2  Sanctuary record: '+scoreWord(world.best)+(world.name ? '`2, set by `0'+world.name : ''));
	lln('`2  Full climbs by all Saints: `0'+world.climbs);
	sln('');
	lln('`2  You: '+(sRec.saint >= 0 ? '`%'+saint().name+' Saint' : '`8no cloth yet')+'`2, starting Cosmo `%'+sRec.cosmo_start+'`2, houses cleared `0'+sRec.houses+'`2, full climbs `0'+sRec.climbs);
	lln('`2       best: '+scoreWord(sRec.best));
	sln('');
	for (i = 0; i < sFile.length; i++) {
		r = sFile.get(i);
		if (r.lrdrecord !== WORLD && r.name) {
			list.push({name:r.name, best:r.best, s:r.saint, c:r.climbs});
		}
	}
	list.sort(function(a, b) {
		if (b.best !== a.best) {
			return b.best - a.best;
		}
		return b.c - a.c;
	});
	lln('`2  Saint:                     Cloth       Best climb                       Full');
	if (list.length === 0) {
		lln('`8  (nobody yet)');
	}
	for (i = 0; i < list.length && i < 10; i++) {
		lln('`2  '+pad('`0'+list[i].name, 27)+pad('`%'+(list[i].s >= 0 ? SAINTS[list[i].s].name : '-'), 12)+pad(scoreWord(list[i].best), 33)+'`0'+list[i].c);
	}
	sln('');
	pressKey();
}

function about() {
	header(sName+' '+sVersion);
	lln('`2  A Saint Seiya (Knights of the Zodiac) fan tribute for `%Silver Millennium BBS`2.');
	lln('`2  The story and its characters belong to their creators.');
	sln('');
	say('Climb the Twelve Houses once a day (1 forest fight) before the Fire Clock\'s 12 hours burn out. Each fight takes 1 hour, plus 1 more for every 6 turns past the first, so finish fast. HP and Cosmo carry over between houses. You may retreat at any time and keep what you earned.');
	say('In battle: STRIKE (+10 Cosmo), GUARD (blocks most damage, +20 Cosmo), your TECHNIQUE ('+TECH_COST+' Cosmo), or the SEVENTH SENSE ('+SEVENTH_COST+' Cosmo). Every Gold Saint bends the rules; read each house\'s warning. Train at the grounds to start each climb with more Cosmo.');
	say('Your best climb goes on the Sanctuary record board. Beat the realm\'s record and the whole realm hears of it.');
	sln('');
	pressKey();
}

/* ---------------------------------------------------------------------- */
/* Main menu                                                               */
/* ---------------------------------------------------------------------- */

function mainMenu() {
	var ch;
	var redraw = true;
	var keys = 'CKTGRAVL?';

	while (true) {
		if (redraw) {
			sclrscr();
			sln('');
			lln('`6  \xB0\xB1\xB2\xDB `%T H E   S A N C T U A R Y `6\xDB\xB2\xB1\xB0');
			lln('`7  Twelve golden temples climb a mountain in Greece, toward Athena.');
			lln('`2  Your cloth: '+(sRec.saint >= 0 ? '`%'+saint().name+' Saint' : '`8none yet')+'`2.   Your best: '+scoreWord(sRec.best));
			lln('`2  Sanctuary record: '+scoreWord(world.best)+(world.name ? '`2 (`0'+world.name+'`2)' : ''));
			sln('');
			lln('`2    (`0C`2)limb the Twelve Houses  '+(sRec.climbed ? '`8(done today)' : '`8(1 forest fight)'));
			lln('`2    (`0K`2)loth: choose your constellation');
			lln('`2    (`0T`2)raining grounds  '+(sRec.trained ? '`8(done today)' : '`8(+5 starting Cosmo)'));
			lln('`2    (`0G`2)raude Foundation  '+(sRec.healed ? '`8(done today)' : '`8(heal)'));
			lln('`2    (`0R`2)ecords of the Sanctuary');
			lln('`2    (`0A`2)bout this place');
			lln('`2    (`0V`2)iew your stats');
			lln('`2    (`0L`2)eave');
			redraw = false;
		}
		sln('');
		lw('`2  The Sanctuary `8(? for menu)`2: ');
		do {
			ch = getkey().toUpperCase();
		} while (keys.indexOf(ch) === -1);
		lln('`0'+ch);
		redraw = true;
		switch (ch) {
			case 'C': climb(); break;
			case 'K': chooseSaint(); break;
			case 'T': train(); break;
			case 'G': foundation(); break;
			case 'R': records(); break;
			case 'A': about(); break;
			case 'V': show_stats(); break;
			case '?': break;
			case 'L':
				sln('');
				say('You pack your cloth into its box, sling it over your shoulder, and head back toward town.');
				sln('');
				pressKey();
				return;
		}
	}
}

function main() {
	sInit();
	foreground(2);
	background(0);
	sclrscr();
	sln('');
	say('Past the town gate, a road climbs to a hidden valley in Greece, where twelve golden temples rise one above another toward a statue of Athena.');
	sln('');
	more_nomail();
	mainMenu();
	saveAll();
	sFile.file.close();
}

if (argc === 1 && argv[0] === 'INSTALL') {
	var install = {
		desc: sNameFancy
	};
	exit(0);
}
else {
	main();
	exit(0);
}
