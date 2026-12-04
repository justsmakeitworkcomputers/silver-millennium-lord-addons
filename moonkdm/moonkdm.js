'use strict';
/*
	The Moon Kingdom
	An original IGM for LORD JS (Synchronet's Legend of the Red Dragon v5)
	Written for Silver Millennium BBS (bbs.silvermillennium.net), 2026.

	A silver palace on the moon, reached by a moonbeam stairway.
	  - Moon Shrine       : one blessing a day
	  - Reflecting Pool   : a fortune a day, and sometimes a gem in the water
	  - Lunar Trial       : spar with a Moon Guardian (costs a forest fight)
	  - Queen Selene      : offer gems for a lasting gift and her favor
	  - Hall of Knights   : players who have earned the Queen's favor

	Player data is kept in moonkdm.dat beside this script.
	Install from the LORD directory:  jsexec lord.js +IGM moonkdm/moonkdm.js
*/

var mkName = 'The Moon Kingdom';
var mkNameFancy = '`$C`2limb the `$M`2oonbeam to `%The Moon Kingdom';
var mkVersion = 'v1.0';

/* ---- Tunables (change these to adjust the balance) ---- */
var TRIALS_PER_DAY = 2;       // Lunar Trials allowed per game day
var OFFERING_GEMS = 5;        // gems the Queen asks for
var FAVOR_FOR_KNIGHT = 10;    // offerings needed to be named Knight of the Moon
var POOL_GLINT_CHANCE = 25;   // percent chance of a gem glinting in the pool
var POOL_GRAB_CHANCE = 60;    // percent chance of grabbing it
var POOL_FALL_LOSS = 10;      // percent of gold on hand lost on a fall

// Average gold and experience of LORD's forest monsters at each level
// (levels 1-12), used to scale rewards so they stay in line with the game.
var FOREST_GOLD = [85, 196, 598, 1274, 3247, 6337, 12173, 23229, 34578, 54233, 147555, 350182];
var FOREST_EXP = [4, 11, 24, 45, 166, 441, 743, 3335, 8086, 13558, 27673, 71397];

var mkFile;
var mkRec;

var MoonKingdom_Defs = [
	{prop:'lrdrecord', name:'LORD player record #', type:'SignedInteger', def:-1},
	{prop:'name', name:'Player name', type:'String:20', def:''},
	{prop:'day', name:'LORD day last visited', type:'Integer', def:123456},
	{prop:'prayed', name:'Prayed at the shrine today', type:'Boolean', def:false},
	{prop:'gazed', name:'Gazed into the pool today', type:'Boolean', def:false},
	{prop:'trials', name:'Lunar Trials today', type:'SignedInteger8', def:0},
	{prop:'offered', name:'Made an offering today', type:'Boolean', def:false},
	{prop:'favor', name:'Offerings made (lifetime)', type:'SignedInteger16', def:0},
	{prop:'knighted', name:'Knight of the Moon', type:'Boolean', def:false},
	{prop:'trials_won', name:'Lunar Trials won (lifetime)', type:'SignedInteger16', def:0}
];

/* ---------------------------------------------------------------------- */
/* Helpers                                                                 */
/* ---------------------------------------------------------------------- */

function clamp(v, lo, hi) {
	v = parseInt(v, 10);
	if (isNaN(v)) {
		v = 0;
	}
	if (v < lo) {
		return lo;
	}
	if (v > hi) {
		return hi;
	}
	return v;
}

function addStat(stat, amt) {
	var max = 32000;
	if (stat === 'gold' || stat === 'exp' || stat === 'bank') {
		max = 2000000000;
	}
	player[stat] = clamp(player[stat] + amt, 0, max);
}

function pressKey(noClear) {
	lw(' `9\xF9 `%Press a key `9\xF9');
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

function slow(str, ms) {
	var i;
	for (i = 0; i < str.length; i++) {
		sw(str[i]);
		mswait(ms);
	}
}

function header(title) {
	sclrscr();
	sln('');
	lln('  `$)`7 \xFA `%'+title+' `7\xFA `$(');
	lln('`9  -=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-');
}

function lvl() {
	return clamp(player.level, 1, 12);
}

// Average forest-monster reward for the player's level times mult, +/- 20%
function forestReward(table, mult) {
	var base = table[lvl() - 1] * mult;
	return Math.max(1, Math.round(base * (80 + random(41)) / 100));
}

function giftSize() {
	return Math.max(1, Math.ceil(lvl() / 2));
}

function saveAll() {
	player.put();
	mkRec.put();
}

/* ---------------------------------------------------------------------- */
/* Data                                                                    */
/* ---------------------------------------------------------------------- */

function newDay() {
	mkRec.day = state.days;
	mkRec.prayed = false;
	mkRec.gazed = false;
	mkRec.trials = 0;
	mkRec.offered = false;
}

function mkInit() {
	var i;
	var r;
	var found = false;

	mkFile = new RecordFile(js.exec_dir+'moonkdm.dat', MoonKingdom_Defs);
	js.on_exit('mkFile.locks.forEach(function(x) {mkFile.unLock(x); mkFile.file.close()});');

	for (i = 0; i < mkFile.length; i++) {
		r = mkFile.get(i);
		if (r.lrdrecord === player.Record) {
			mkRec = r;
			found = true;
			break;
		}
	}
	if (!found) {
		mkRec = mkFile.new();
		mkRec.lrdrecord = player.Record;
		newDay();
	}
	// A new character took over this player slot: start them fresh.
	if (found && mkRec.name !== '' && mkRec.name !== player.name) {
		mkRec.favor = 0;
		mkRec.knighted = false;
		mkRec.trials_won = 0;
		newDay();
	}
	mkRec.name = player.name;
	if (mkRec.day !== state.days) {
		newDay();
	}
	mkRec.put();
}

/* ---------------------------------------------------------------------- */
/* Places                                                                  */
/* ---------------------------------------------------------------------- */

function shrine() {
	var roll;
	var amt;

	header('The Moon Shrine');
	lln('`2  A white marble shrine glows softly beneath the turning Earth. Silver');
	lln('`2  lilies float in a basin of still water before an altar carved with');
	lln('`2  the crescent of the Moon.');
	sln('');
	if (mkRec.prayed) {
		lln('`2  You have already prayed here today. The shrine is quiet; the Moon');
		lln('`2  will hear you again tomorrow.');
		sln('');
		pressKey();
		return;
	}
	if (!askYN('`2  Kneel and pray?')) {
		sclrscr();
		return;
	}
	sln('');
	lw('`7  You close your eyes');
	slow('.....', 300);
	sln('');
	sln('');
	mkRec.prayed = true;
	roll = random(100);
	if (roll < 35) {
		player.hp = player.hp_max;
		lln('`!  Cool moonlight washes over you, and every wound closes.');
		sln('');
		lln('`%     YOUR HIT POINTS ARE FULLY RESTORED!');
	}
	else if (roll < 55) {
		addStat('gem', 1);
		lln('`!  When you open your eyes, a pale gem rests on the altar before you.');
		sln('');
		lln('`%     YOU RECEIVE 1 GEM!');
	}
	else if (roll < 72) {
		addStat('cha', 2);
		lln('`!  A soft silver glow settles over you and stays.');
		sln('');
		lln('`%     YOU GAIN 2 CHARM!');
	}
	else if (roll < 87) {
		addStat('forest_fights', 1);
		lln('`!  Strength floods your tired limbs. The forest can wait no longer.');
		sln('');
		lln('`%     YOU GAIN 1 FOREST FIGHT!');
	}
	else {
		amt = forestReward(FOREST_EXP, 0.5);
		addStat('exp', amt);
		lln('`!  You see a vision of an ancient battle fought beneath a silver sky,');
		lln('`!  and you learn from it.');
		sln('');
		lln('`%     YOU GAIN '+pretty_int(amt)+' EXPERIENCE!');
	}
	saveAll();
	sln('');
	pressKey();
}

var fortunes = [
	'Gems spent at the Healers are gems not offered to the Queen.',
	'The Red Dragon sleeps lightly. Train with your master before you hunt it.',
	'Gold in your pocket can be stolen in the night. Gold in the bank cannot.',
	'A kind word at the Inn is worth more than you think.',
	'Those who rest at the Inn are safe from the blades of other warriors.',
	'Every moon must wane before it waxes full again. So it is with luck.',
	'The forest rewards the patient and punishes the greedy.',
	'Someone in this realm thinks of you more than you know.',
	'The light you see from the Earth left it a moment ago. Act now.',
	'Silver lilies bloom only for those who return.'
];

function pool() {
	var gems;
	var lost;

	header('The Reflecting Pool');
	lln('`2  In a quiet courtyard lies a perfectly round pool. Its surface holds');
	lln('`2  the whole sky: the stars, the black, and the blue Earth rising.');
	sln('');
	if (mkRec.gazed) {
		lln('`2  You gaze again, but the water shows only your own tired face.');
		lln('`2  Perhaps tomorrow.');
		sln('');
		pressKey();
		return;
	}
	mkRec.gazed = true;
	mkRec.put();
	lln('`2  You lean over the water. Words rise to the surface:');
	sln('');
	lln('`!    "'+fortunes[random(fortunes.length)]+'"');
	sln('');
	if (random(100) < POOL_GLINT_CHANCE) {
		lln('`2  Then something glints far below the surface. A gem?');
		sln('');
		if (askYN('`2  Reach in for it?')) {
			sln('');
			if (random(100) < POOL_GRAB_CHANCE) {
				gems = 1 + Math.floor(lvl() / 4);
				addStat('gem', gems);
				lln('`2  Your fingers close around it. Cold, and perfect.');
				sln('');
				lln('`%     YOU FIND '+gems+' GEM'+(gems === 1 ? '' : 'S')+'!');
			}
			else {
				lost = Math.floor(player.gold * POOL_FALL_LOSS / 100);
				addStat('gold', -lost);
				lln('`2  You reach too far and tumble into the pool! You climb out, soaked');
				lln('`2  and embarrassed.');
				if (lost > 0) {
					sln('');
					lln('`4     '+pretty_int(lost)+' GOLD SINKS TO THE BOTTOM!');
				}
			}
			saveAll();
		}
		else {
			lln('`2  You leave it to the Moon.');
		}
		sln('');
	}
	pressKey();
}

var guardians = [
	'a Moon Guardian of living silver',
	'a crystal sentinel',
	'a shadow from the far side of the Moon',
	'a lunar knight in pale armor',
	'a star-beast with a mane of white fire'
];

function trial() {
	var gName;
	var gHp;
	var gMax;
	var hit;
	var ch;
	var gold;
	var exp;
	var done = false;

	header('The Lunar Trial');
	lln('`2  In a ring of white pillars, the Queen\'s guardians test any warrior');
	lln('`2  who asks. No one dies in this ring. Pride, however, can be wounded.');
	sln('');
	if (mkRec.trials >= TRIALS_PER_DAY) {
		lln('`2  The guardians bow. "You have been tested enough for one day."');
		sln('');
		pressKey();
		return;
	}
	if (player.forest_fights < 1) {
		lln('`2  You are too tired to fight. Rest, and return tomorrow.');
		sln('');
		pressKey();
		return;
	}
	if (player.hp < 1) {
		lln('`2  You are in no condition to fight.');
		sln('');
		pressKey();
		return;
	}
	lln('`2  A trial costs `01`2 forest fight. You have `0'+player.forest_fights+'`2 left today,');
	lln('`2  and `0'+(TRIALS_PER_DAY - mkRec.trials)+'`2 trial'+((TRIALS_PER_DAY - mkRec.trials) === 1 ? '' : 's')+' left in the ring.');
	sln('');
	if (!askYN('`2  Step into the ring?')) {
		sclrscr();
		return;
	}
	addStat('forest_fights', -1);
	mkRec.trials += 1;
	saveAll();

	gName = guardians[random(guardians.length)];
	gMax = Math.max(10, Math.round(player.hp_max * 0.8));
	gHp = gMax;
	sln('');
	lln('`2  From the light steps `%'+gName+'`2.');

	while (!done) {
		sln('');
		lln('`2  Your hit points: `0'+player.hp+'`2    Guardian: `0'+gHp+'`2 of `0'+gMax);
		lw('`2  (`0A`2)ttack, (`0R`2)un: ');
		do {
			ch = getkey().toUpperCase();
		} while (ch !== 'A' && ch !== 'R');
		lln('`0'+ch);
		if (ch === 'R') {
			if (random(2) === 0) {
				lln('`2  You step out of the ring. The guardian lowers its weapon.');
				done = true;
				break;
			}
			lln('`2  The guardian cuts you off!');
		}
		else {
			hit = Math.max(1, Math.round(gMax * (15 + random(21)) / 100));
			if (random(10) === 0) {
				hit *= 2;
				lln('`%  A perfect strike! `2You hit for `0'+hit+'`2 damage!');
			}
			else {
				lln('`2  You hit with your `0'+player.weapon+'`2 for `0'+hit+'`2 damage!');
			}
			gHp -= hit;
			if (gHp <= 0) {
				gold = forestReward(FOREST_GOLD, 0.8);
				exp = forestReward(FOREST_EXP, 0.8);
				addStat('gold', gold);
				addStat('exp', exp);
				mkRec.trials_won += 1;
				sln('');
				lln('`!  The guardian kneels and fades into moonlight. You have passed the trial!');
				sln('');
				lln('`%     YOU RECEIVE '+pretty_int(gold)+' GOLD AND '+pretty_int(exp)+' EXPERIENCE!');
				done = true;
				break;
			}
		}
		hit = Math.max(1, Math.round(player.hp_max * (8 + random(13)) / 100));
		player.hp -= hit;
		lln('`4  The guardian strikes you for `@'+hit+'`4 damage!');
		if (player.hp <= 0) {
			player.hp = 1;
			sln('');
			lln('`2  You fall. When you wake, you are lying beside the Reflecting Pool,');
			lln('`2  barely alive. The guardians have spared you, as they always do.');
			done = true;
		}
	}
	saveAll();
	sln('');
	pressKey();
}

function queen() {
	var ch;
	var gain;

	header('The Throne of Queen Selene');
	lln('`2  Queen Selene sits on a throne of white crystal, her hair like');
	lln('`2  falling moonlight. She regards you kindly.');
	sln('');
	if (mkRec.knighted) {
		lln('`!  "Welcome, Knight of the Moon. The Kingdom is glad of you."');
		sln('');
	}
	if (mkRec.offered) {
		lln('`!  "You have given enough today, '+player.name+'`!. Return tomorrow."');
		sln('');
		pressKey();
		return;
	}
	lln('`!  "Offer me `0'+OFFERING_GEMS+'`! gems for the Kingdom, and I will grant you a gift."');
	sln('');
	lln('`2  You carry `0'+player.gem+'`2 gems. Offerings so far: `0'+mkRec.favor);
	sln('');
	if (player.gem < OFFERING_GEMS) {
		lln('`2  You do not have enough gems. You bow and step back.');
		sln('');
		pressKey();
		return;
	}
	if (!askYN('`2  Make the offering?')) {
		sclrscr();
		return;
	}
	sln('');
	lln('`!  "Choose your gift."');
	sln('');
	lln('`2    (`0S`2)trength of the Moon   - `0+'+giftSize()+'`2 strength');
	lln('`2    (`0D`2)efense of the Moon    - `0+'+giftSize()+'`2 defense');
	lln('`2    (`0V`2)itality of the Moon   - `0+'+giftSize()+'`2 max hit points');
	sln('');
	lw('`2  Your choice: ');
	do {
		ch = getkey().toUpperCase();
	} while (ch !== 'S' && ch !== 'D' && ch !== 'V');
	lln('`0'+ch);
	sln('');
	gain = giftSize();
	addStat('gem', -OFFERING_GEMS);
	if (ch === 'S') {
		addStat('str', gain);
		lln('`%     YOU GAIN '+gain+' STRENGTH!');
	}
	else if (ch === 'D') {
		addStat('def', gain);
		lln('`%     YOU GAIN '+gain+' DEFENSE!');
	}
	else {
		addStat('hp_max', gain);
		addStat('hp', gain);
		lln('`%     YOU GAIN '+gain+' MAXIMUM HIT POINTS!');
	}
	mkRec.offered = true;
	mkRec.favor += 1;
	if (!mkRec.knighted && mkRec.favor >= FAVOR_FOR_KNIGHT) {
		mkRec.knighted = true;
		sln('');
		lln('`!  The Queen rises and touches your shoulder with a silver blade.');
		lln('`!  "Rise, '+player.name+'`!, Knight of the Moon."');
		log_line('  `%'+player.name+' `2was named a `!Knight of the Moon `2by Queen Selene!');
	}
	saveAll();
	sln('');
	pressKey();
}

function hall() {
	var list = [];
	var i;
	var r;
	var shown = 0;

	header('The Hall of Moonlit Knights');
	for (i = 0; i < mkFile.length; i++) {
		r = mkFile.get(i);
		if (r.favor > 0 && r.name !== '') {
			list.push({name:r.name, favor:r.favor, knighted:r.knighted, won:r.trials_won});
		}
	}
	list.sort(function(a, b) {
		return b.favor - a.favor;
	});
	if (list.length === 0) {
		lln('`2  The walls are bare. No one has yet earned the Queen\'s favor.');
	}
	else {
		lln('`2  Name                    Offerings   Trials won');
		for (i = 0; i < list.length && shown < 15; i++) {
			lln((list[i].knighted ? '`$ \xFE ' : '`2   ')+'`0'+list[i].name+
				'`2'+new Array(Math.max(1, 25 - list[i].name.replace(/`./g, '').length)).join(' ')+
				'`0'+list[i].favor+'`2'+new Array(Math.max(1, 13 - String(list[i].favor).length)).join(' ')+
				'`0'+list[i].won);
			shown++;
		}
		sln('');
		lln('`$  \xFE`2 = Knight of the Moon ('+FAVOR_FOR_KNIGHT+' offerings)');
	}
	sln('');
	pressKey();
}

function about() {
	header(mkName+' '+mkVersion);
	lln('`2  An original LORD add-on written for `%Silver Millennium BBS`2.');
	sln('');
	lln('`2  Each day you may pray once at the shrine, gaze once into the pool,');
	lln('`2  face the Lunar Trial up to `0'+TRIALS_PER_DAY+'`2 times (1 forest fight each), and');
	lln('`2  make one offering of `0'+OFFERING_GEMS+'`2 gems to Queen Selene.');
	sln('');
	lln('`2  Thanks to Seth Robinson for LORD, and to Stephen Hurd (Deuce)');
	lln('`2  for the JavaScript version.');
	sln('');
	pressKey();
}

/* ---------------------------------------------------------------------- */
/* Main menu                                                               */
/* ---------------------------------------------------------------------- */

function mainMenu() {
	var ch;
	var redraw = true;
	var keys = 'SPTQHAVL?';

	while (true) {
		if (redraw) {
			sclrscr();
			sln('');
			lln('`$        _..._');
			lln('`$      .\'   .-\'`%        T H E   M O O N   K I N G D O M');
			lln('`$     /    /');
			lln('`$     |    |`7       Silver towers rise from grey dust under a');
			lln('`$     \\    \\`7       black sky. The Earth hangs blue above you.');
			lln('`$      \'._  \'-.');
			lln('`$         \'\'\'');
			sln('');
			lln('`2    (`0S`2)hrine of the Moon      '+(mkRec.prayed ? '`8(done today)' : ''));
			lln('`2    (`0P`2)ool of Reflection      '+(mkRec.gazed ? '`8(done today)' : ''));
			lln('`2    (`0T`2)he Lunar Trial         `8('+(TRIALS_PER_DAY - mkRec.trials)+' left today)');
			lln('`2    (`0Q`2)ueen Selene\'s throne   '+(mkRec.offered ? '`8(done today)' : ''));
			lln('`2    (`0H`2)all of Moonlit Knights');
			lln('`2    (`0A`2)bout this place');
			lln('`2    (`0V`2)iew your stats');
			lln('`2    (`0L`2)eave the Moon Kingdom');
			redraw = false;
		}
		sln('');
		lw('`2  The Moon Kingdom `8(? for menu)`2: ');
		do {
			ch = getkey().toUpperCase();
		} while (keys.indexOf(ch) === -1);
		lln('`0'+ch);
		redraw = true;
		switch (ch) {
			case 'S': shrine(); break;
			case 'P': pool(); break;
			case 'T': trial(); break;
			case 'Q': queen(); break;
			case 'H': hall(); break;
			case 'A': about(); break;
			case 'V': show_stats(); break;
			case '?': break;
			case 'L':
				sln('');
				lln('`2  You descend the moonbeam stairway back to the realm.');
				sln('');
				pressKey();
				return;
		}
	}
}

function main() {
	mkInit();
	foreground(2);
	background(0);
	sclrscr();
	sln('');
	lln('`2  You follow a path into the hills at the edge of town. At its end, a');
	lln('`2  beam of moonlight falls to the grass like a silver stairway.');
	sln('');
	lw('`7  You climb');
	slow('.......', 250);
	sln('');
	sln('');
	more_nomail();
	mainMenu();
	saveAll();
	mkFile.file.close();
}

if (argc === 1 && argv[0] === 'INSTALL') {
	var install = {
		desc: mkNameFancy
	};
	exit(0);
}
else {
	main();
	exit(0);
}
