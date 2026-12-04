'use strict';
/*
	The Devils of Kimon - a Ninja Scroll themed fan add-on for LORD JS (Synchronet's
	Legend of the Red Dragon v5). Written for Silver Millennium BBS, 2026.
	Ninja Scroll and its characters belong to their creators; this is an unofficial
	fan tribute.

	A game about deduction:
	  - The Eight Devils : seven monstrous ninja with uncanny powers, and their master,
	                       Gemma. Each devil has exactly one real weakness among three
	                       possible tactics.
	  - Clues            : ask around in the villages (free, but some rumors are false),
	                       send Kagero to investigate (1 forest fight, always true), or
	                       pay Dakuan's spies (gold, always true). Each clue rules a tactic
	                       out. Then confront the devil with the tactic you believe in.
	  - The poison       : Dakuan has slipped you a slow poison. Every devil you kill
	                       earns a dose of antidote. Let it run out and you collapse.
	  - Shared           : the devils' weaknesses are the same for every player, and the
	                       news reports which tactic killed each one. When anyone kills
	                       Gemma, the devils return and every weakness is reshuffled.

	Character text uses names instead of pronouns. Women's names show in pink, men's in blue.
	Player and world data are kept in ninja.dat beside this script.
	Install from the LORD directory:  jsexec lord.js +IGM ninja/ninja.js
*/

var nName = 'The Devils of Kimon';
var nNameFancy = '`8T`7he `8D`7evils of `8K`7imon `8(`7Ninja Scroll`8)';
var nVersion = 'v1.0';

/* ---- Tunables ---- */
var POISON_START = 10;     // days before Dakuan's poison takes hold
var ANTIDOTE_DAYS = 4;     // days each dose buys
var POISON_MAX = 20;
var RUMOR_TRUE = 75;       // percent of village rumors that are true
var WIN_RIGHT = 85;        // chance to win with the right tactic
var WIN_WRONG = 15;        // ...and with the wrong one

var FOREST_GOLD = [85, 196, 598, 1274, 3247, 6337, 12173, 23229, 34578, 54233, 147555, 350182];
var FOREST_EXP = [4, 11, 24, 45, 166, 441, 743, 3335, 8086, 13558, 27673, 71397];

/* ---- Characters: names coloured by sex, no pronouns in any text ---- */
var PINK = '`#';
var BLUE = '`9';
var NAMES = {
	'Jubei': [BLUE, 'Jubei'], 'Kagero': [PINK, 'Kagero'], 'Dakuan': [BLUE, 'Dakuan'],
	'Gemma': [BLUE, 'Gemma'], 'Tessai': [BLUE, 'Tessai'], 'Benisato': [PINK, 'Benisato'],
	'Mushizo': [BLUE, 'Mushizo'], 'Yurimaru': [BLUE, 'Yurimaru'], 'Shijima': [BLUE, 'Shijima'],
	'Zakuro': [PINK, 'Zakuro'], 'Mujuro': [BLUE, 'Mujuro']
};

/* ---- The devils, each with three possible weaknesses ---- */
var DEVILS = [
	{n:'Tessai', power:'a giant whose skin turns to living stone',
	 lair:'a quarry at the edge of the mountains',
	 tactics:['Strike the eyes', 'Strike the joints', 'Drown in the river'],
	 win:['Your blade finds the one soft place, and the stone giant topples like a statue.',
	      'You slip inside the reach of those huge arms and cut where the stone must bend.',
	      'You lure {Tessai} onto the river ice. The stone sinks, and does not come up.']},
	{n:'Benisato', power:'a tattooed assassin whose body is made of snakes',
	 lair:'a burned-out shrine in the forest',
	 tactics:['Fire', 'Kill the lead serpent', 'Bitter herbs on your skin'],
	 win:['The oil catches, and the serpents scatter, shrieking. Nothing is left but ash.',
	      'Among a hundred serpents, one moves first. You cut it, and the rest fall still.',
	      'The snakes recoil from the bitter sap on your arms, and {Benisato} has nothing left.']},
	{n:'Mushizo', power:'a hunchback whose hump is a living hornets\' nest',
	 lair:'a sunken forest where the air hums',
	 tactics:['Smoke', 'Dive into water', 'Burn the nest'],
	 win:['The smoke drugs the hornets into a stupor, and {Mushizo} stands alone.',
	      'You hold your breath under the pond until the hornets give up. Then you strike.',
	      'One burning arrow into the hump. The hornets turn on their own master.']},
	{n:'Yurimaru', power:'a beautiful killer who sends lightning down a steel wire',
	 lair:'a field of tall reeds on a stormy plain',
	 tactics:['Ground the wire in water', 'Cut the wire', 'Wait for the rain'],
	 win:['The wire hisses into the stream, and the lightning runs back to its owner.',
	      'You cut the wire mid-strike. The lightning has nowhere to go but home.',
	      'The rain comes, and every bolt scatters across the wet reeds harmlessly.']},
	{n:'Shijima', power:'a shadow that walks, striking from any darkness',
	 lair:'a bamboo grove where the light never reaches the ground',
	 tactics:['Bright light', 'Total darkness', 'A mirror'],
	 win:['You light the lantern and lift it high. With no shadow to hide in, {Shijima} has nowhere to run.',
	      'You snuff every light. In true darkness, a shadow has no shape at all.',
	      'You turn the mirror, and {Shijima} strikes at the wrong shadow: yours, reflected.']},
	{n:'Zakuro', power:'a mistress of puppets, who makes the dead walk',
	 lair:'a village where every villager is already dead',
	 tactics:['Find the puppeteer', 'Cut the threads', 'Burn the puppets'],
	 win:['You ignore the dead and hunt the one who breathes. The puppets fall all at once.',
	      'You see the silver threads in the moonlight, and cut them all in one stroke.',
	      'The village burns, puppets and all. {Zakuro} flees the fire and runs onto your blade.']},
	{n:'Mujuro', power:'a blind swordsman who hears every heartbeat',
	 lair:'a silent mountain temple',
	 tactics:['Make no sound', 'Ring the temple bells', 'Fight under the waterfall'],
	 win:['You slow your breath to nothing. The blind blade swings at empty air.',
	      'The great bells roar, and in all that noise, the blind swordsman is truly blind.',
	      'Under the thundering falls, no heartbeat can be heard, not even yours.']},
	{n:'Gemma', power:'the master of the devils, whose body heals any wound',
	 lair:'the hold of a treasure ship loaded with the Shogun\'s gold',
	 tactics:['Molten gold', 'Sever and burn', 'The bottom of the sea'],
	 win:['The gold melts in the burning hold and pours over {Gemma}. Healed or not, gold does not let go.',
	      'You take the head, and burn it, and do not stop until nothing is left to heal.',
	      'The gold-heavy ship goes down, and {Gemma} with it, regenerating forever in the dark.']}
];
var GEMMA = 7;

var WORLD = -2;   // lrdrecord value of the shared world record

var nFile;
var nRec;
var world;

var Ninja_Defs = [
	{prop:'lrdrecord', name:'LORD player record # (-2 = world)', type:'SignedInteger', def:-1},
	{prop:'name', name:'Player name', type:'String:40', def:''},
	{prop:'day', name:'LORD day last visited', type:'Integer', def:123456},
	{prop:'asked', name:'Asked around today', type:'Boolean', def:false},
	{prop:'kagero', name:'Sent Kagero today', type:'Boolean', def:false},
	{prop:'spies', name:'Paid the spies today', type:'Boolean', def:false},
	{prop:'confronted', name:'Confronted a devil today', type:'Boolean', def:false},
	{prop:'tea', name:'Rested at the teahouse today', type:'Boolean', def:false},
	{prop:'poison', name:'Days before the poison takes hold', type:'SignedInteger8', def:POISON_START},
	{prop:'defeated', name:'Devils defeated this hunt (bits)', type:'SignedInteger16', def:0},
	{prop:'n0', name:'Notes: tactics ruled out (bits)', type:'SignedInteger8', def:0},
	{prop:'n1', name:'Notes', type:'SignedInteger8', def:0},
	{prop:'n2', name:'Notes', type:'SignedInteger8', def:0},
	{prop:'n3', name:'Notes', type:'SignedInteger8', def:0},
	{prop:'n4', name:'Notes', type:'SignedInteger8', def:0},
	{prop:'n5', name:'Notes', type:'SignedInteger8', def:0},
	{prop:'n6', name:'Notes', type:'SignedInteger8', def:0},
	{prop:'n7', name:'Notes', type:'SignedInteger8', def:0},
	{prop:'kills', name:'Devils killed (lifetime)', type:'SignedInteger16', def:0},
	{prop:'gemmas', name:'Times Gemma was killed', type:'SignedInteger16', def:0},
	{prop:'cycle', name:'Hunt cycle seen / world: current cycle', type:'SignedInteger16', def:0},
	{prop:'w0', name:'World: weakness of devil 0 (0-2)', type:'SignedInteger8', def:0},
	{prop:'w1', name:'World: weakness', type:'SignedInteger8', def:0},
	{prop:'w2', name:'World: weakness', type:'SignedInteger8', def:0},
	{prop:'w3', name:'World: weakness', type:'SignedInteger8', def:0},
	{prop:'w4', name:'World: weakness', type:'SignedInteger8', def:0},
	{prop:'w5', name:'World: weakness', type:'SignedInteger8', def:0},
	{prop:'w6', name:'World: weakness', type:'SignedInteger8', def:0},
	{prop:'w7', name:'World: weakness', type:'SignedInteger8', def:0}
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
	lw(' `8\xF9 `%Press a key `8\xF9');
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
	lln('  `8~ `%'+T(title, '`%')+' `8~');
	lln('`8  -=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-');
}

function saveAll() {
	player.put();
	nRec.put();
	world.put();
}

/* ---- Devils, notes and weaknesses ---- */

function dname(i) {
	return T('{'+DEVILS[i].n+'}', '`2');
}

function weakness(i) {
	return clamp(world['w'+i], 0, 2);
}

function notes(i) {
	return nRec['n'+i] & 7;
}

function ruleOut(i, t) {
	nRec['n'+i] = (nRec['n'+i] | (1 << t)) & 7;
}

function isDefeated(i) {
	return (nRec.defeated & (1 << i)) !== 0;
}

function defeatedCount() {
	var i;
	var n = 0;
	for (i = 0; i < GEMMA; i++) {
		if (isDefeated(i)) {
			n += 1;
		}
	}
	return n;
}

function gemmaOpen() {
	return defeatedCount() >= GEMMA;
}

function huntable(i) {
	return !isDefeated(i) && (i !== GEMMA || gemmaOpen());
}

function shuffleWeaknesses() {
	var i;
	for (i = 0; i < DEVILS.length; i++) {
		world['w'+i] = random(3);
	}
}

function poisonWord() {
	var p = nRec.poison;
	if (p <= 2) {
		return '`@'+p+' day'+(p === 1 ? '' : 's')+' (your hands are shaking)';
	}
	if (p <= 5) {
		return '`4'+p+' days (a dull ache behind the eyes)';
	}
	return '`0'+p+' days';
}

/* ---------------------------------------------------------------------- */
/* Data                                                                    */
/* ---------------------------------------------------------------------- */

function newDay() {
	nRec.day = state.days;
	nRec.asked = false;
	nRec.kagero = false;
	nRec.spies = false;
	nRec.confronted = false;
	nRec.tea = false;
}

function newHunt() {
	var i;
	nRec.defeated = 0;
	for (i = 0; i < DEVILS.length; i++) {
		nRec['n'+i] = 0;
	}
	nRec.cycle = world.cycle;
}

function resetPlayer() {
	newHunt();
	nRec.poison = POISON_START;
	nRec.kills = 0;
	nRec.gemmas = 0;
}

var firstVisit = false;
var huntReset = false;
var collapsed = 0;

function nInit() {
	var i;
	var r;
	var found = false;
	var days;

	nFile = new RecordFile(js.exec_dir+'ninja.dat', Ninja_Defs);
	js.on_exit('nFile.locks.forEach(function(x) {nFile.unLock(x); nFile.file.close()});');

	world = null;
	for (i = 0; i < nFile.length; i++) {
		r = nFile.get(i);
		if (r.lrdrecord === WORLD && world === null) {
			world = r;
		}
		else if (r.lrdrecord === player.Record && !found) {
			nRec = r;
			found = true;
		}
	}
	if (world === null) {
		world = nFile.new();
		world.lrdrecord = WORLD;
		world.name = 'world';
		world.cycle = 0;
		shuffleWeaknesses();
		world.put();
	}
	if (!found) {
		nRec = nFile.new();
		nRec.lrdrecord = player.Record;
		nRec.name = '';
		resetPlayer();
		newDay();
		firstVisit = true;
	}
	if (nRec.name === null) {
		nRec.name = '';
	}
	if (found && nRec.name !== '' && nRec.name !== player.name) {
		resetPlayer();
		newDay();
		firstVisit = true;
	}
	nRec.name = player.name;
	// The devils returned, changed, since your last visit
	if (nRec.cycle !== world.cycle) {
		newHunt();
		huntReset = !firstVisit;
	}
	if (nRec.day !== state.days) {
		days = firstVisit ? 0 : clamp(state.days - nRec.day, 1, 30);
		newDay();
		nRec.poison = clamp(nRec.poison - days, -30, POISON_MAX);
		if (nRec.poison <= 0) {
			collapsed = Math.floor(player.gold / 4);
			addStat('gold', -collapsed);
			player.hp = 1;
			nRec.poison = ANTIDOTE_DAYS;
		}
	}
	nRec.put();
	player.put();
}

/* ====================================================================== */
/* CHOOSING A DEVIL, AND THE DOSSIER                                       */
/* ====================================================================== */

function pickDevil(prompt, onlyHuntable) {
	var i;
	var keys = 'Q';
	var mark;

	sln('');
	for (i = 0; i < DEVILS.length; i++) {
		if (onlyHuntable && !huntable(i)) {
			continue;
		}
		if (i === GEMMA && !gemmaOpen()) {
			continue;
		}
		keys += String(i + 1);
		lln('`2    (`0'+(i + 1)+'`2) '+pad(dname(i), 12)+'`8'+DEVILS[i].power);
	}
	lln('`2    (`0Q`2)uit');
	mark = choose(prompt, keys);
	return mark === 'Q' ? -1 : parseInt(mark, 10) - 1;
}

function showNotes(i) {
	var t;
	var mark;
	for (t = 0; t < 3; t++) {
		mark = (notes(i) & (1 << t)) ? '`8 \xD7 ruled out' : '`0 ? possible';
		lln('`2      '+pad(String.fromCharCode(65 + t)+') '+DEVILS[i].tactics[t], 30)+mark);
	}
}

function dossier() {
	var i;

	header('Dakuan\'s Dossier');
	say('{Dakuan}, the little monk who is not really a monk, unrolls a scroll by the fire. "Eight devils. Every one of them can be killed. The trick is knowing how."');
	sln('');
	lln('`2  Devils killed this hunt: `0'+defeatedCount()+'`2 of 7'+(gemmaOpen() ? '   `@Gemma can now be found!' : ''));
	lln('`2  Poison: '+poisonWord());
	for (i = 0; i < DEVILS.length; i++) {
		sln('');
		lln('`2  '+pad(dname(i), 12)+(isDefeated(i) ? '`4(dead) ' : (i === GEMMA && !gemmaOpen() ? '`8(hidden) ' : ''))+'`8'+DEVILS[i].power);
		if (!isDefeated(i)) {
			showNotes(i);
		}
		if (i === 3) {
			sln('');
			pressKey();
			header('Dakuan\'s Dossier (continued)');
		}
	}
	sln('');
	pressKey();
}

/* ====================================================================== */
/* CLUES                                                                   */
/* ====================================================================== */

var RULE_OUT_LINES = [
	'Someone tried "@" against #. It did not end well.',
	'An old woman spits. "@? Against #? My son tried that. I buried what was left."',
	'A wounded ronin laughs bitterly. "@ does nothing to #. Nothing!"',
	'A child whispers: "I saw # shrug off @ like it was rain."'
];

// Rule out one tactic for devil i. reliable: always a wrong tactic.
// Returns the tactic index ruled out, or -1 if nothing new could be learned.
function clue(i, reliable) {
	var cands = [];
	var t;
	var w = weakness(i);
	var lie = !reliable && random(100) >= RUMOR_TRUE;
	for (t = 0; t < 3; t++) {
		if ((notes(i) & (1 << t)) !== 0) {
			continue;
		}
		if (lie ? t === w : t !== w) {
			cands.push(t);
		}
	}
	if (cands.length === 0) {
		return -1;
	}
	t = cands[random(cands.length)];
	ruleOut(i, t);
	return t;
}

function tellClue(i, t) {
	var line = RULE_OUT_LINES[random(RULE_OUT_LINES.length)];
	say(line.replace('@', DEVILS[i].tactics[t]).replace('#', '{'+DEVILS[i].n+'}'), '`0');
	say('(Noted: "'+DEVILS[i].tactics[t]+'" ruled out for '+DEVILS[i].n+'.)', '`8');
}

function askAround() {
	var i;
	var t;

	header('Asking Around');
	if (nRec.asked) {
		say('The villagers have started closing their shutters when they see you coming. Try tomorrow.');
		sln('');
		pressKey();
		return;
	}
	say('Villages, roadside stalls, teahouses. Everyone has heard something about the devils. Not everyone is right. (About one rumor in four is false.)');
	i = pickDevil('`2  Ask about which devil? ', true);
	if (i < 0) {
		sclrscr();
		return;
	}
	nRec.asked = true;
	sln('');
	t = clue(i, false);
	if (t < 0) {
		say('Nobody has anything new to say about '+DEVILS[i].n+'. Your notes are as complete as rumor can make them.');
	}
	else {
		tellClue(i, t);
	}
	sln('');
	showNotes(i);
	saveAll();
	sln('');
	pressKey();
}

function kagero() {
	var i;
	var t;

	header('Kagero');
	say('{Kagero}, a kunoichi of the Koga clan, sits apart from everyone, as always. {Kagero}\'s body is poisonous to the touch, the result of years as a poison taster. "You want me to scout? Fine. I can get close to things that would kill anyone else."');
	sln('');
	if (nRec.kagero) {
		say('{Kagero} is still out scouting from this morning.');
		sln('');
		pressKey();
		return;
	}
	if (player.forest_fights < 1) {
		say('You are too tired to follow {Kagero} into danger. (Scouting costs 1 forest fight.)');
		sln('');
		pressKey();
		return;
	}
	lln('`2  Scouting costs `01`2 forest fight. What '+T('{Kagero}')+'`2 learns is always true.');
	i = pickDevil('`2  Scout which devil? ', true);
	if (i < 0) {
		sclrscr();
		return;
	}
	addStat('forest_fights', -1);
	nRec.kagero = true;
	sln('');
	say('You and {Kagero} creep to '+DEVILS[i].lair+' and watch '+dname(i)+'`2 for hours.', '`7');
	t = clue(i, true);
	if (t < 0) {
		say('"There is nothing left to rule out," {Kagero} says. "Whatever you have not crossed off is the answer. Unless your rumors lied to you."', '`0');
	}
	else {
		say('"I watched it happen," {Kagero} says flatly. "'+DEVILS[i].tactics[t]+' does not work on '+DEVILS[i].n+'."', '`0');
		say('(Noted: "'+DEVILS[i].tactics[t]+'" ruled out for '+DEVILS[i].n+'. This one is certain.)', '`8');
	}
	sln('');
	showNotes(i);
	saveAll();
	sln('');
	pressKey();
}

function spies() {
	var i;
	var t;
	var cost = Math.max(10, Math.round(FOREST_GOLD[lvl() - 1] * 0.6));

	header('Dakuan\'s Spies');
	say('{Dakuan} rubs both hands together. "I work for the Shogunate, you know. We have eyes everywhere. Eyes are expensive."');
	sln('');
	if (nRec.spies) {
		say('"The spies are already out. Come back tomorrow."');
		sln('');
		pressKey();
		return;
	}
	lln('`2  A report costs `0'+pretty_int(cost)+'`2 gold. It is always true. You have `0'+pretty_int(player.gold)+'`2.');
	if (player.gold < cost) {
		sln('');
		say('"No gold, no spies," {Dakuan} says cheerfully.');
		sln('');
		pressKey();
		return;
	}
	i = pickDevil('`2  Buy a report on which devil? ', true);
	if (i < 0) {
		sclrscr();
		return;
	}
	t = clue(i, true);
	sln('');
	if (t < 0) {
		say('"My spies have nothing new," {Dakuan} admits, and does not charge you.');
	}
	else {
		addStat('gold', -cost);
		nRec.spies = true;
		say('A folded note arrives by pigeon: "'+DEVILS[i].tactics[t]+' failed against '+DEVILS[i].n+'. Three agents lost confirming it."', '`0');
		say('(Noted: "'+DEVILS[i].tactics[t]+'" ruled out. This one is certain.)', '`8');
	}
	sln('');
	showNotes(i);
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* THE CONFRONTATION                                                       */
/* ====================================================================== */

function confront() {
	var i;
	var ch;
	var t;
	var right;
	var g;
	var e;
	var gem;

	header('The Hunt');
	if (nRec.confronted) {
		say('One devil a day is all anyone can survive. Rest.');
		sln('');
		pressKey();
		return;
	}
	say('Which devil will you face?');
	i = pickDevil('`2  Hunt which devil? ', true);
	if (i < 0) {
		sclrscr();
		return;
	}
	gem = i === GEMMA;
	header(DEVILS[i].n);
	say('You find '+dname(i)+'`2 in '+DEVILS[i].lair+'.', '`7');
	say(dname(i)+'`2 is '+DEVILS[i].power+'.', '`4');
	sln('');
	lln('`2  Your notes:');
	showNotes(i);
	sln('');
	lln('`2  Strike with which tactic? `8(The right one: '+WIN_RIGHT+'%. A wrong one: '+WIN_WRONG+'%.)');
	ch = choose('`2  (`0A`2), (`0B`2), (`0C`2), or (`0Q`2)uit: ', 'ABCQ');
	if (ch === 'Q') {
		sclrscr();
		return;
	}
	t = ch.charCodeAt(0) - 65;
	nRec.confronted = true;
	saveAll();
	right = t === weakness(i);
	sln('');
	lw('`7  '+DEVILS[i].tactics[t]+'');
	slow('......', 300);
	sln('');
	sln('');
	if (random(100) < (right ? WIN_RIGHT : WIN_WRONG)) {
		nRec.defeated |= (1 << i);
		nRec.kills += 1;
		g = forestReward(FOREST_GOLD, gem ? 4.0 : 1.5 + defeatedCount() * 0.15);
		e = forestReward(FOREST_EXP, gem ? 4.0 : 1.5 + defeatedCount() * 0.15);
		addStat('gold', g);
		addStat('exp', e);
		if (right) {
			say(DEVILS[i].win[t], '`!');
		}
		else {
			say('It should not have worked. Somehow, with luck and desperation, it does. '+dname(i)+'`! falls.', '`!');
		}
		lln('`%     '+DEVILS[i].n.toUpperCase()+' IS DEAD! '+pretty_int(g)+' GOLD AND '+pretty_int(e)+' EXPERIENCE!');
		if (right) {
			log_line('  `%'+player.name+' `2killed '+dname(i)+' of the `8Eight Devils`2 with "`0'+DEVILS[i].tactics[t]+'`2"!');
		}
		else {
			log_line('  `%'+player.name+' `2somehow killed '+dname(i)+' of the `8Eight Devils`2!');
		}
		if (gem) {
			nRec.gemmas += 1;
			nRec.poison = POISON_START;
			world.cycle += 1;
			shuffleWeaknesses();
			newHunt();
			sln('');
			say('{Dakuan} keeps the promise at last, and hands over the true antidote. The poison is gone.', '`!');
			say('But on the shore, the tide washes up a tattered scroll. The Shogun of the Dark has more servants. The devils will return, and they will have learned.', '`8');
			log_line('  `%'+player.name+' `2destroyed `9Gemma`2! The `8Eight Devils `2will return... changed.');
		}
		else {
			nRec.poison = clamp(nRec.poison + ANTIDOTE_DAYS, -30, POISON_MAX);
			lln('`!     '+T('{Dakuan}', '`!')+' tosses you a dose of antidote.');
			lln('`2     Poison: '+poisonWord());
			if (gemmaOpen()) {
				sln('');
				say('With seven devils dead, {Dakuan}\'s spies find the last one: {Gemma}, hiding aboard a treasure ship heavy with the Shogun\'s stolen gold.', '`@');
			}
		}
	}
	else {
		player.hp = Math.max(1, Math.floor(player.hp / 2));
		say(right ? 'You had it right, but '+dname(i)+'`4 was faster tonight. You escape, bleeding.' :
			'It does nothing. '+dname(i)+'`4 laughs, and you barely escape with your life.', '`4');
		lln('`4     YOU LOSE HALF YOUR HIT POINTS (now '+player.hp+').');
		if (!right) {
			ruleOut(i, t);
			say('(Noted: "'+DEVILS[i].tactics[t]+'" ruled out. You learned that the hard way.)', '`8');
		}
	}
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* THE TEAHOUSE, STATUS, ABOUT                                             */
/* ====================================================================== */

function teahouse() {
	var heal;
	header('A Roadside Teahouse');
	if (nRec.tea) {
		say('You have already rested here today. The owner is starting to charge rent.');
		sln('');
		pressKey();
		return;
	}
	nRec.tea = true;
	heal = Math.round(player.hp_max / 2);
	player.hp = Math.min(player.hp_max, player.hp + heal);
	say('Steam rises from the cups. A wandering swordsman with one scarred eyebrow sits in the corner: {Jubei}, eating rice balls and minding everyone else\'s business.');
	sln('');
	say('"Devils, poison, spies... I wanted none of this either," {Jubei} says, without looking up. "Eat. You fight better full."', '`0');
	lln('`%     YOU RECOVER HIT POINTS (now '+player.hp+' of '+player.hp_max+').');
	saveAll();
	sln('');
	pressKey();
}

function status() {
	var i;
	var r;
	var list = [];
	var line = '';

	header('The Hunters');
	lln('`2  Times '+T('{Gemma}')+' has been destroyed: `0'+world.cycle+'`2. (Each time, weaknesses change.)');
	lln('`2  Your hunt: `0'+defeatedCount()+'`2 of 7 devils dead'+(gemmaOpen() ? ', `@Gemma found' : '')+'`2. Poison: '+poisonWord());
	for (i = 0; i < DEVILS.length; i++) {
		line += pad((isDefeated(i) ? '`8\xFB ' : '`4- ')+dname(i), 13);
		if (i === 3 || i === 7) {
			lln('    '+line.replace(/ +$/, ''));
			line = '';
		}
	}
	sln('');
	for (i = 0; i < nFile.length; i++) {
		r = nFile.get(i);
		if (r.lrdrecord !== WORLD && r.name) {
			list.push({name:r.name, k:r.kills, g:r.gemmas, d:r.defeated});
		}
	}
	list.sort(function(a, b) {
		if (b.g !== a.g) {
			return b.g - a.g;
		}
		return b.k - a.k;
	});
	lln('`2  Hunter:                       Devils killed   Gemma destroyed');
	if (list.length === 0) {
		lln('`8  (nobody yet)');
	}
	for (i = 0; i < list.length && i < 10; i++) {
		lln('`2  '+pad('`0'+list[i].name, 32)+pad('`0'+list[i].k, 16)+'`0'+list[i].g);
	}
	sln('');
	say('Tip: the daily news names the tactic that killed each devil. Every hunter faces the same devils.', '`8');
	sln('');
	pressKey();
}

function about() {
	header(nName+' '+nVersion);
	lln('`2  A Ninja Scroll fan tribute for `%Silver Millennium BBS`2.');
	lln('`2  The story and its characters belong to their creators.');
	sln('');
	say('Each of the seven devils, and their master Gemma, has exactly one real weakness among three tactics. Gather clues to rule tactics out: ask around (free once a day, but one rumor in four is false), scout with Kagero (1 forest fight, always true), or buy a report from Dakuan\'s spies (gold, always true). Then confront the devil once a day. The right tactic wins '+WIN_RIGHT+'% of the time; a wrong one '+WIN_WRONG+'%.');
	say('Dakuan has poisoned you. Each devil killed earns '+ANTIDOTE_DAYS+' more days of antidote; if the poison runs out, you collapse and lose a quarter of your gold. Kill all seven to find Gemma. Destroying Gemma cures you, and resets the hunt for everyone with new weaknesses.');
	sln('');
	pressKey();
}

/* ---------------------------------------------------------------------- */
/* Main menu                                                               */
/* ---------------------------------------------------------------------- */

function mainMenu() {
	var ch;
	var redraw = true;
	var keys = 'NAKDHTSIVL?';

	while (true) {
		if (redraw) {
			sclrscr();
			sln('');
			lln('`8  \xB0\xB1\xB2\xDB `%T H E   D E V I L S   O F   K I M O N `8\xDB\xB2\xB1\xB0');
			lln('`7  Feudal Japan. Plague, gold, and eight monsters in the dark.');
			lln('`2  Poison: '+poisonWord());
			lln('`2  Devils dead: `0'+defeatedCount()+'`2 of 7'+(gemmaOpen() ? '   `@* GEMMA HAS BEEN FOUND *' : ''));
			sln('');
			lln('`2    (`0N`2)otes: '+T('{Dakuan}')+'`2\'s dossier');
			lln('`2    (`0A`2)sk around the villages  '+(nRec.asked ? '`8(done today)' : '`8(free; rumors may lie)'));
			lln('`2    (`0K`2)agero scouts  '+(nRec.kagero ? '`8(done today)' : '`8(1 forest fight; always true)'));
			lln('`2    (`0D`2)akuan\'s spies  '+(nRec.spies ? '`8(done today)' : '`8(gold; always true)'));
			lln('`4    (`0H`4)unt a devil  '+(nRec.confronted ? '`8(done today)' : ''));
			lln('`2    (`0T`2)eahouse  '+(nRec.tea ? '`8(done today)' : '`8(heal)'));
			lln('`2    (`0S`2)tanding of the hunters');
			lln('`2    (`0I`2)nstructions');
			lln('`2    (`0V`2)iew your stats');
			lln('`2    (`0L`2)eave');
			redraw = false;
		}
		sln('');
		lw('`2  The Devils of Kimon `8(? for menu)`2: ');
		do {
			ch = getkey().toUpperCase();
		} while (keys.indexOf(ch) === -1);
		lln('`0'+ch);
		redraw = true;
		switch (ch) {
			case 'N': dossier(); break;
			case 'A': askAround(); break;
			case 'K': kagero(); break;
			case 'D': spies(); break;
			case 'H': confront(); break;
			case 'T': teahouse(); break;
			case 'S': status(); break;
			case 'I': about(); break;
			case 'V': show_stats(); break;
			case '?': break;
			case 'L':
				sln('');
				say('You pull your hat low and take the mountain road back toward town.');
				sln('');
				pressKey();
				return;
		}
	}
}

function main() {
	nInit();
	foreground(2);
	background(0);
	sclrscr();
	sln('');
	say('A mountain road winds east, into a land where a plague has emptied whole villages and something worse walks the night.');
	sln('');
	if (firstVisit) {
		say('A little monk falls into step beside you. "Lovely day. Oh, by the way: the tea you drank at the last stall? Poisoned. Slow, painful, very sad." {Dakuan} smiles. "Kill the Eight Devils of Kimon for the Shogunate, and I will keep you alive, one dose at a time."', '`0');
		sln('');
	}
	if (huntReset) {
		say('{Dakuan} looks grim. "{Gemma} has been destroyed... and the devils have come back. Different. Everything we knew about them is worthless now."', '`4');
		sln('');
	}
	if (collapsed > 0) {
		say('The poison takes hold on the road. You collapse, and wake in a ditch, robbed of '+pretty_int(collapsed)+' gold. {Dakuan} is crouched beside you, tutting. "Careless. Here, one dose, on credit."', '`4');
		lln('`4     YOU ARE LEFT WITH 1 HIT POINT.');
		sln('');
	}
	more_nomail();
	mainMenu();
	saveAll();
	nFile.file.close();
}

if (argc === 1 && argv[0] === 'INSTALL') {
	var install = {
		desc: nNameFancy
	};
	exit(0);
}
else {
	main();
	exit(0);
}
