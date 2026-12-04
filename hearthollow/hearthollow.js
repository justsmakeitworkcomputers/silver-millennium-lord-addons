'use strict';
/*
	Hearthollow - an original courtship and marriage add-on for LORD JS
	(Synchronet's Legend of the Red Dragon v5). Written for Silver Millennium BBS, 2026.

	A quiet village past the forest where nine residents live, each with
	different tastes. Anyone may court anyone. Win a resident's heart and marry.
	Like Violet, each resident can be married to only one warrior at a time.

	  - Court someone       : talk, give a gift, pay a compliment (one courtship a day)
	  - Propose             : once a heart is won and your charm is high enough
	  - Go home             : married players visit their spouse once a day for a gift
	  - Village notices     : who is married to whom

	The add-on respects LORD's own marriages: a warrior married to another player,
	to Violet or to Seth cannot marry here, and a village marriage ends if the warrior
	later marries in the main game.

	Player data is kept in hearthollow.dat beside this script.
	Install from the LORD directory:  jsexec lord.js +IGM hearthollow/hearthollow.js
*/

var hhName = 'Hearthollow';
var hhNameFancy = '`#V`5isit `#H`5earthollow `8(`5marry`8)';
var hhVersion = 'v1.2';

/* ---- Tunables ---- */
var HEART_TO_PROPOSE = 20;    // affection needed before a proposal is accepted
var NEGLECT_DAYS = 14;        // a spouse leaves if you don't come home for this many days

var FOREST_GOLD = [85, 196, 598, 1274, 3247, 6337, 12173, 23229, 34578, 54233, 147555, 350182];
var FOREST_EXP = [4, 11, 24, 45, 166, 441, 743, 3335, 8086, 13558, 27673, 71397];

/*
	The residents. likes: 'gold', 'gem' or 'flower' (a flower costs 1 forest fight to pick).
	charm: charm needed for compliments to land and for a proposal to be accepted.
	gift: what a spouse gets on coming home; homeText describes it ({weapon}/{arm} are filled in).
	All text uses names rather than pronouns.
*/
var residents = [
	{name:'Elowen', title:'the herbalist', color:'`#', likes:'gem', charm:30,
		home:'a cottage hung with drying herbs',
		look:'Elowen kneels in the herb garden, sleeves rolled up, humming to the bees.',
		talk:['Elowen points out which mushrooms heal and which kill. You listen closely.',
			'Elowen asks about the forest and laughs at your stories of the dragon.',
			'You help Elowen carry baskets of lavender to the drying shed.'],
		gift:'hp', homeText:'Elowen cleans and bandages every scratch with herbal salves.'},
	{name:'Brienne', title:'the blacksmith\'s daughter', color:'`#', likes:'gold', charm:40,
		home:'the rooms above the forge',
		look:'Brienne swings a hammer at the anvil, sparks flying all around.',
		talk:['Brienne critiques your weapon grip and fixes it with a firm hand.',
			'You arm-wrestle Brienne. Brienne wins, and seems pleased that you tried.',
			'Brienne shows you a sword a whole year in the making.'],
		gift:'str', homeText:'Brienne has sharpened and rebalanced your {weapon} while you were away.'},
	{name:'Seraphine', title:'the traveling bard', color:'`#', likes:'flower', charm:60,
		home:'a painted wagon at the edge of the green',
		look:'Seraphine sits on the fountain\'s edge, tuning a silver lute.',
		talk:['Seraphine plays you a song about a knight who loved the moon.',
			'Seraphine asks for a story. A ballad about you is in the works.',
			'You sing along badly. Seraphine laughs until tears come.'],
		gift:'cha', homeText:'Seraphine plays the newest verse of your ballad. The whole village is humming it by morning.'},
	{name:'Isolde', title:'captain of the village guard', color:'`#', likes:'gem', charm:80,
		home:'the stone house by the watchtower',
		look:'Captain Isolde drills the guards in the square, voice ringing like a bell.',
		talk:['Isolde quizzes you on tactics. You get most of it right.',
			'You walk the walls with Isolde at sunset and talk about old battles.',
			'Isolde spars with you and puts you on your back three times.'],
		gift:'def', homeText:'Isolde has patched and reinforced your {arm} with guard-issue steel.'},
	{name:'Marigold', title:'keeper of the Crossroads Inn', color:'`#', likes:'gold', charm:100,
		home:'the Crossroads Inn',
		look:'Marigold polishes the bar of the Crossroads Inn, greeting everyone by name.',
		talk:['Marigold pours you a cider and shares the village gossip.',
			'You help Marigold roll a barrel up from the cellar. Dinner is on the house.',
			'Marigold tells you about the Inn\'s ghost. You can\'t tell if it\'s a joke.'],
		gift:'gold', homeText:'Marigold slides a small purse across the table. "Your share of the Inn\'s takings."'},
	{name:'Rowan', title:'the woodcutter', color:'`9', likes:'gold', charm:30,
		home:'a log cabin at the edge of the woods',
		look:'Rowan splits logs outside a cabin, axe rising and falling in a steady rhythm.',
		talk:['Rowan teaches you to read the forest: which trails are safe, which are not.',
			'You stack firewood with Rowan and talk until the sun goes down.',
			'Rowan shows you a carving of a dragon, whittled from a single block of oak.'],
		gift:'ff', homeText:'Rowan has packed you a hearty lunch and marked a shortcut through the forest.'},
	{name:'Tobias', title:'the village scholar', color:'`9', likes:'gem', charm:50,
		home:'the tower full of books behind the library',
		look:'Tobias sits under a tree with a stack of books, scribbling notes in the margins.',
		talk:['Tobias reads you a passage about the first dragon slayers.',
			'Tobias asks a riddle. You solve it, and Tobias grins.',
			'You help Tobias catalogue a crate of old maps.'],
		gift:'exp', homeText:'Tobias has written out notes on every monster in the forest, just for you.'},
	{name:'Gareth', title:'the retired knight', color:'`9', likes:'gold', charm:70,
		home:'the old manor on the hill',
		look:'Sir Gareth trims the roses outside the manor, a battered shield on the wall behind.',
		talk:['Gareth tells you about the day the old king was crowned.',
			'Gareth spars with you using wooden swords and still wins easily.',
			'You share tea with Gareth and hear stories of a dozen campaigns.'],
		gift:'hp_max', homeText:'Gareth puts you through the old knightly conditioning drills.'},
	{name:'Lucien', title:'the river ferryman', color:'`9', likes:'flower', charm:90,
		home:'a houseboat moored on the river',
		look:'Lucien poles a flat ferry across the river, singing to the current.',
		talk:['Lucien shows you where the river fish hide on hot days.',
			'You ride the ferry back and forth with Lucien until the stars come out.',
			'Lucien skips a stone eleven times and refuses to say how.'],
		gift:'gem', homeText:'Lucien found something glittering in the riverbed and saved it for you.'}
];

var hhFile;
var hhRec;

var Hearthollow_Defs = [
	{prop:'lrdrecord', name:'LORD player record #', type:'SignedInteger', def:-1},
	{prop:'name', name:'Player name', type:'String:40', def:''},
	{prop:'day', name:'LORD day last visited', type:'Integer', def:123456},
	{prop:'courted', name:'Courted someone today', type:'Boolean', def:false},
	{prop:'home', name:'Went home today', type:'Boolean', def:false},
	{prop:'aff0', name:'Affection: Elowen', type:'SignedInteger16', def:0},
	{prop:'aff1', name:'Affection: Brienne', type:'SignedInteger16', def:0},
	{prop:'aff2', name:'Affection: Seraphine', type:'SignedInteger16', def:0},
	{prop:'aff3', name:'Affection: Isolde', type:'SignedInteger16', def:0},
	{prop:'aff4', name:'Affection: Marigold', type:'SignedInteger16', def:0},
	{prop:'spouse', name:'Married to (-1 = nobody)', type:'SignedInteger8', def:-1},
	{prop:'wed_day', name:'LORD day of the wedding', type:'Integer', def:0},
	{prop:'last_home', name:'LORD day last home', type:'Integer', def:0},
	{prop:'aff5', name:'Affection: Rowan', type:'SignedInteger16', def:0},
	{prop:'aff6', name:'Affection: Tobias', type:'SignedInteger16', def:0},
	{prop:'aff7', name:'Affection: Gareth', type:'SignedInteger16', def:0},
	{prop:'aff8', name:'Affection: Lucien', type:'SignedInteger16', def:0}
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

function wait(ms) {
	try {
		if (__IGM_TEST_NOWAIT) {
			return;	// test harness only
		}
	}
	catch (e) {}
	mswait(ms);
}

function pressKey(noClear) {
	lw(' `5\xF9 `%Press a key `5\xF9');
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
	lln('  `#* `%'+title+' `#*');
	lln('`5  -=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-');
}

function saveAll() {
	player.put();
	hhRec.put();
}

function wName(i) {
	return residents[i].color+residents[i].name+'`2';
}

// Colour every mention of resident i's name inside text (pink for women, blue for men),
// returning to the colour given afterwards (default green).
function nm(i, text, after) {
	return String(text).split(residents[i].name).join(residents[i].color+residents[i].name+(after || '`2'));
}

function aff(i) {
	return hhRec['aff'+i];
}

function setAff(i, v) {
	hhRec['aff'+i] = clamp(v, 0, 100);
}

function heartWord(a) {
	if (a >= HEART_TO_PROPOSE) {
		return '`@in love with you';
	}
	if (a >= 14) {
		return '`#very fond of you';
	}
	if (a >= 8) {
		return '`5fond of you';
	}
	if (a >= 3) {
		return '`0friendly';
	}
	return '`8polite';
}

// Is this warrior married in LORD itself (to a player, Violet or Seth)?
function coreMarriage() {
	if (player.married_to !== undefined && player.married_to > -1) {
		return 'another warrior';
	}
	if (state.married_to_violet === player.Record) {
		return 'Violet';
	}
	if (state.married_to_seth === player.Record) {
		return 'Seth Able';
	}
	return null;
}

// Record index of the warrior married to resident i, or -1
function spouseOf(i) {
	var n;
	var r;
	for (n = 0; n < hhFile.length; n++) {
		r = hhFile.get(n);
		if (r.spouse === i && r.name) {
			return n;
		}
	}
	return -1;
}

function spouseName(i) {
	var n = spouseOf(i);
	if (n === -1) {
		return null;
	}
	return hhFile.get(n).name;
}

/* ---------------------------------------------------------------------- */
/* Data                                                                    */
/* ---------------------------------------------------------------------- */

function newDay() {
	hhRec.day = state.days;
	hhRec.courted = false;
	hhRec.home = false;
}

function resetHearts() {
	var i;
	for (i = 0; i < residents.length; i++) {
		setAff(i, 0);
	}
}

function hhInit() {
	var i;
	var r;
	var found = false;

	hhFile = new RecordFile(js.exec_dir+'hearthollow.dat', Hearthollow_Defs);
	js.on_exit('hhFile.locks.forEach(function(x) {hhFile.unLock(x); hhFile.file.close()});');

	for (i = 0; i < hhFile.length; i++) {
		r = hhFile.get(i);
		if (r.lrdrecord === player.Record) {
			hhRec = r;
			found = true;
			break;
		}
	}
	if (!found) {
		hhRec = hhFile.new();
		hhRec.lrdrecord = player.Record;
		hhRec.name = '';
		hhRec.spouse = -1;
		newDay();
	}
	if (hhRec.name === null) {
		hhRec.name = '';
	}
	// A new character took over this player slot: start fresh, freeing any spouse.
	if (found && hhRec.name !== '' && hhRec.name !== player.name) {
		hhRec.spouse = -1;
		resetHearts();
		newDay();
	}
	hhRec.name = player.name;
	if (hhRec.day !== state.days) {
		newDay();
	}
	hhRec.put();
}

/* ---------------------------------------------------------------------- */
/* Marriage upkeep                                                         */
/* ---------------------------------------------------------------------- */

// Run on entry: end a village marriage if the warrior married in LORD or stayed away too long.
function checkMarriage() {
	var s = hhRec.spouse;
	var other;

	if (s < 0 || s >= residents.length) {
		hhRec.spouse = -1;
		return;
	}
	other = coreMarriage();
	if (other !== null) {
		sclrscr();
		sln('');
		lln('`2  A letter is waiting for you at the village gate, in '+wName(s)+'\'s handwriting:');
		sln('');
		lln('`0  "I heard about you and '+other+'. I hope you will be happy.');
		lln('`0   Please don\'t come to my door again."');
		sln('');
		lln('`4  Your marriage to '+wName(s)+'`4 is over.');
		log_line('  `%'+player.name+' `2and '+wName(s)+' `2of Hearthollow have parted ways.');
		hhRec.spouse = -1;
		setAff(s, 2);
		hhRec.put();
		sln('');
		pressKey();
		return;
	}
	if (hhRec.last_home > 0 && state.days - hhRec.last_home > NEGLECT_DAYS) {
		sclrscr();
		sln('');
		lln('`2  Your home in Hearthollow is dark. A note sits on the empty table:');
		sln('');
		lln('`0  "You stopped coming home. I waited as long as I could.');
		lln('`0   - '+nm(s, residents[s].name, '`0')+'"');
		sln('');
		lln('`4  '+wName(s)+'`4 has left you.');
		log_line('  '+wName(s)+' `2of Hearthollow left `%'+player.name+' `2after being neglected!');
		hhRec.spouse = -1;
		setAff(s, 0);
		hhRec.put();
		sln('');
		pressKey();
	}
}

/* ---------------------------------------------------------------------- */
/* Courtship                                                               */
/* ---------------------------------------------------------------------- */

function giveGift(i) {
	var w = residents[i];
	var cost;

	if (w.likes === 'gem') {
		if (player.gem < 2) {
			lln('`2  '+wName(i)+' loves gems, and you don\'t have two to spare.');
			return false;
		}
		addStat('gem', -2);
		lln('`2  You give '+wName(i)+' two sparkling gems. A delighted smile follows.');
	}
	else if (w.likes === 'gold') {
		cost = Math.max(50, Math.round(FOREST_GOLD[lvl() - 1] * 0.5));
		if (player.gold < cost) {
			lln('`2  You want to buy '+wName(i)+' something nice, but you only have `$'+pretty_int(player.gold)+'`2 gold');
			lln('`2  and a proper gift costs `$'+pretty_int(cost)+'`2.');
			return false;
		}
		addStat('gold', -cost);
		lln('`2  You spend `$'+pretty_int(cost)+'`2 gold on a fine gift. '+wName(i)+' is touched.');
	}
	else {
		if (player.forest_fights < 1) {
			lln('`2  '+wName(i)+' loves wildflowers, but you are too tired to go picking. (1 forest fight)');
			return false;
		}
		addStat('forest_fights', -1);
		lln('`2  You spend an hour in the meadows and bring back an armful of wildflowers.');
		lln('`2  '+wName(i)+' tucks one behind an ear and beams.');
	}
	setAff(i, aff(i) + 3);
	lln('`#     AFFECTION GROWS!');
	return true;
}

function court(i) {
	var w = residents[i];
	var ch;
	var owner = spouseOf(i);
	var keys = 'TGCL';

	header(w.color+w.name+'`%, '+w.title);
	lln('`2  '+nm(i, w.look));
	sln('');
	if (owner !== -1 && hhFile.get(owner).lrdrecord !== player.Record) {
		lln('`2  A wedding ring glints on '+wName(i)+'\'s finger: married to `%'+hhFile.get(owner).name+'`2.');
		lln('`2  '+wName(i)+' smiles politely and goes back to work.');
		sln('');
		pressKey();
		return;
	}
	if (hhRec.spouse === i) {
		lln('`2  '+wName(i)+' lights up at the sight of you. "There you are! Come home soon."');
		sln('');
		pressKey();
		return;
	}
	lln('`2  '+wName(i)+' seems '+heartWord(aff(i))+'`2.  `8(affection '+aff(i)+' of '+HEART_TO_PROPOSE+' to propose)');
	sln('');
	if (hhRec.courted) {
		lln('`2  You have already spent your courting time for today. Tomorrow.');
		sln('');
		pressKey();
		return;
	}
	lln('`2    (`0T`2)alk together           `8(+1 affection)');
	lln('`2    (`0G`2)ive a gift             `8(+3, favorite: '+(w.likes === 'flower' ? 'wildflowers' : w.likes === 'gem' ? 'gems' : 'nice things')+')');
	lln('`2    (`0C`2)ompliment '+wName(i)+new Array(Math.max(2, 14 - residents[i].name.length)).join(' ')+'`8(+2 if your charm is high enough, -1 if not)');
	if (aff(i) >= HEART_TO_PROPOSE) {
		lln('`2    (`0P`2)ropose marriage');
		keys += 'P';
	}
	lln('`2    (`0L`2)eave');
	sln('');
	ch = choose('`2  What do you do? ', keys);
	sln('');
	if (ch === 'L') {
		sclrscr();
		return;
	}
	if (ch === 'T') {
		lln('`2  '+nm(i, w.talk[random(w.talk.length)]));
		setAff(i, aff(i) + 1);
		hhRec.courted = true;
	}
	else if (ch === 'G') {
		if (giveGift(i)) {
			hhRec.courted = true;
		}
	}
	else if (ch === 'C') {
		hhRec.courted = true;
		if (player.cha >= w.charm) {
			lln('`2  You find just the right words. '+wName(i)+' blushes and looks away, smiling.');
			setAff(i, aff(i) + 2);
			lln('`#     AFFECTION GROWS!');
		}
		else {
			lln('`2  You stumble over your words and say something about elbows.');
			lln('`2  '+wName(i)+' raises an eyebrow. `8(Charm needed: '+w.charm+'.)');
			setAff(i, aff(i) - 1);
		}
	}
	else if (ch === 'P') {
		propose(i);
		return;
	}
	saveAll();
	sln('');
	pressKey();
}

function propose(i) {
	var w = residents[i];
	var other = coreMarriage();

	hhRec.courted = true;
	if (hhRec.spouse > -1) {
		lln('`2  You are already married to '+wName(hhRec.spouse)+'`2! You decide not to ask.');
	}
	else if (other !== null) {
		lln('`2  '+wName(i)+' looks away sadly. "Everyone knows you are married to '+other+'."');
	}
	else if (spouseOf(i) !== -1) {
		lln('`2  '+wName(i)+' shows you the wedding ring already worn.');
	}
	else if (player.cha < w.charm) {
		lln('`2  You kneel and ask. '+wName(i)+' takes your hands, then gently lets go.');
		lln('`0  "Not yet. Become someone the whole realm admires first."');
		lln('`8  ('+nm(i, w.name, '`8')+' wants a spouse with at least '+w.charm+' charm. You have '+player.cha+'.)');
		setAff(i, aff(i) - 2);
	}
	else {
		lln('`2  You kneel in the village square and ask '+wName(i)+' to marry you.');
		wait(800);
		lln('`2  The whole village holds its breath...');
		wait(800);
		sln('');
		lln('`@  "Yes! Yes, of course!"');
		sln('');
		lln('`2  The wedding is held that evening under strings of lanterns. You move');
		lln('`2  into '+w.home+'.');
		hhRec.spouse = i;
		hhRec.wed_day = state.days;
		hhRec.last_home = state.days;
		addStat('cha', 5);
		lln('`#     YOU ARE MARRIED! YOU GAIN 5 CHARM!');
		log_line('  `%'+player.name+' `2married '+wName(i)+'`2, '+w.title+', in `5Hearthollow`2!');
	}
	saveAll();
	sln('');
	pressKey();
}

/* ---------------------------------------------------------------------- */
/* Home                                                                    */
/* ---------------------------------------------------------------------- */

function goHome() {
	var s = hhRec.spouse;
	var w;
	var amt;

	if (s < 0) {
		header('Home');
		lln('`2  You don\'t have a home in Hearthollow yet. Win someone\'s heart first.');
		sln('');
		pressKey();
		return;
	}
	w = residents[s];
	header('Home: '+w.home);
	if (hhRec.home) {
		lln('`2  '+wName(s)+' is already asleep. You pull up the blanket and slip out quietly.');
		sln('');
		pressKey();
		return;
	}
	hhRec.home = true;
	hhRec.last_home = state.days;
	lln('`2  '+wName(s)+' meets you at the door and pulls you inside.');
	sln('');
	lln('`2  '+nm(s, w.homeText.replace('{weapon}', player.weapon).replace('{arm}', player.arm)));
	if (w.gift === 'hp') {
		player.hp = Math.max(player.hp, player.hp_max);
		lln('`#     YOUR HIT POINTS ARE FULLY RESTORED!');
	}
	else if (w.gift === 'str' || w.gift === 'def') {
		amt = random(3) === 0 ? 2 : 1;
		addStat(w.gift, amt);
		lln('`#     YOU GAIN '+amt+(w.gift === 'str' ? ' STRENGTH!' : ' DEFENSE!'));
	}
	else if (w.gift === 'cha') {
		addStat('cha', 1);
		lln('`#     YOU GAIN 1 CHARM!');
	}
	else if (w.gift === 'ff') {
		addStat('forest_fights', 1);
		lln('`#     YOU GAIN 1 FOREST FIGHT!');
	}
	else if (w.gift === 'exp') {
		amt = Math.max(5, Math.round(FOREST_EXP[lvl() - 1] * 0.5));
		addStat('exp', amt);
		lln('`#     YOU GAIN '+pretty_int(amt)+' EXPERIENCE!');
	}
	else if (w.gift === 'hp_max') {
		addStat('hp_max', 1);
		addStat('hp', 1);
		lln('`#     YOU GAIN 1 MAXIMUM HIT POINT!');
	}
	else if (w.gift === 'gem') {
		addStat('gem', 1);
		lln('`#     YOU RECEIVE 1 GEM!');
	}
	else {
		amt = Math.max(20, Math.round(FOREST_GOLD[lvl() - 1] * 0.4));
		addStat('gold', amt);
		lln('`#     YOU RECEIVE '+pretty_int(amt)+' GOLD!');
	}
	sln('');
	lln('`2  Married since day `0'+hhRec.wed_day+'`2 of the realm.');
	saveAll();
	sln('');
	if (askYN('`2  Is something wrong? Talk about ending the marriage?')) {
		divorce();
		return;
	}
	sclrscr();
}

function divorce() {
	var s = hhRec.spouse;

	sln('');
	if (!askYN('`4  Really end your marriage to '+wName(s)+'`4?')) {
		sln('');
		lln('`2  You hug '+wName(s)+' and say it was nothing.');
		sln('');
		pressKey();
		return;
	}
	sln('');
	lln('`2  '+wName(s)+' is quiet for a long time, then slips off the wedding ring.');
	lln('`0  "If that\'s what you want."');
	log_line('  `%'+player.name+' `2and '+wName(s)+' `2of Hearthollow have divorced.');
	hhRec.spouse = -1;
	setAff(s, 0);
	addStat('cha', -5);
	lln('`4     YOU LOSE 5 CHARM.');
	saveAll();
	sln('');
	pressKey();
}

/* ---------------------------------------------------------------------- */
/* Notices                                                                 */
/* ---------------------------------------------------------------------- */

function notices() {
	var i;
	var sp;

	header('The Village Notice Board');
	lln('`2  Pinned to the board beside the well:');
	sln('');
	for (i = 0; i < residents.length; i++) {
		sp = spouseName(i);
		lln('`2  '+wName(i)+', '+residents[i].title+new Array(Math.max(2, 41 - residents[i].name.length - residents[i].title.length)).join(' ')+
			(sp ? '`5married to `%'+sp : '`8unmarried'));
	}
	sln('');
	lln('`2  Each can be married to only one warrior at a time.');
	sln('');
	pressKey();
}

function about() {
	header(hhName+' '+hhVersion);
	lln('`2  An original LORD add-on written for `%Silver Millennium BBS`2.');
	sln('');
	lln('`2  Court one resident a day: talk, bring a favorite gift, or try a');
	lln('`2  compliment if your charm is high enough. When a resident is in love');
	lln('`2  with you (affection `0'+HEART_TO_PROPOSE+'`2) and your charm is high enough, propose.');
	lln('`2  Anyone may court anyone.');
	sln('');
	lln('`2  Married warriors can come home once a day for a gift. Stay away more');
	lln('`2  than `0'+NEGLECT_DAYS+'`2 days and your spouse will leave. You can\'t marry here while');
	lln('`2  married to another warrior, Violet or Seth, and a later marriage in');
	lln('`2  the main game ends your Hearthollow marriage.');
	sln('');
	pressKey();
}

/* ---------------------------------------------------------------------- */
/* Main menu                                                               */
/* ---------------------------------------------------------------------- */

function mainMenu() {
	var ch;
	var i;
	var redraw = true;
	var keys = '123456789HNAVL?';

	while (true) {
		if (redraw) {
			sclrscr();
			sln('');
			lln('  `#*  `%H E A R T H O L L O W  `#*');
			lln('`5  -=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-');
			lln('`7  Thatched roofs, a mossy well and lanterns strung between the trees.');
			sln('');
			for (i = 0; i < residents.length; i++) {
				lln('`2    (`0'+(i + 1)+'`2) Visit '+wName(i)+', '+residents[i].title+
					(hhRec.spouse === i ? '  `5(your spouse)' : ''));
			}
			sln('');
			lln('`2    (`0H`2)ome'+(hhRec.spouse > -1 ? '  `8(to '+nm(hhRec.spouse, residents[hhRec.spouse].name, '`8')+')' : ''));
			lln('`2    (`0N`2)otice board');
			lln('`2    (`0A`2)bout this place');
			lln('`2    (`0V`2)iew your stats');
			lln('`2    (`0L`2)eave');
			if (hhRec.courted) {
				lln('`8  (You have already courted someone today.)');
			}
			redraw = false;
		}
		sln('');
		lw('`2  Hearthollow `8(? for menu)`2: ');
		do {
			ch = getkey().toUpperCase();
		} while (keys.indexOf(ch) === -1);
		lln('`0'+ch);
		redraw = true;
		switch (ch) {
			case '1':
			case '2':
			case '3':
			case '4':
			case '5':
			case '6':
			case '7':
			case '8':
			case '9':
				court(parseInt(ch, 10) - 1);
				break;
			case 'H': goHome(); break;
			case 'N': notices(); break;
			case 'A': about(); break;
			case 'V': show_stats(); break;
			case '?': break;
			case 'L':
				sln('');
				lln('`2  You take the forest path back toward town.');
				sln('');
				pressKey();
				return;
		}
	}
}

function main() {
	hhInit();
	foreground(2);
	background(0);
	sclrscr();
	sln('');
	lln('`2  Past the edge of the forest, a narrow path winds down into a green');
	lln('`2  valley. Chimney smoke rises from a little village.');
	sln('');
	more_nomail();
	checkMarriage();
	mainMenu();
	saveAll();
	hhFile.file.close();
}

if (argc === 1 && argv[0] === 'INSTALL') {
	var install = {
		desc: hhNameFancy
	};
	exit(0);
}
else {
	main();
	exit(0);
}
