'use strict';
/*
	The Ruins of Lodoss - a Record of Lodoss War themed fan add-on for LORD JS
	(Synchronet's Legend of the Red Dragon v5). Written for Silver Millennium BBS, 2026.
	Record of Lodoss War and its characters belong to their creators; this is an
	unofficial fan tribute.

	A game about choosing your party:
	  - Delve           : once a day (1 forest fight), hire up to three companions and
	                      clear the three rooms of the next floor. Every room is a problem
	                      for a particular specialist: traps, wards, undead, spirits, or
	                      brute force. Bring the right people.
	  - Companions      : Deedlit, Ghim, Etoh, Slayn, Woodchuck and Leylia. Each has a role,
	                      a hiring fee, and a bond with you that grows every delve together.
	  - Ten floors      : on floor 10 waits Shooting Star, the fire dragon, guarding the
	                      Grey Witch Karla's circlet.
	  - Karla's Circlet : only ONE player in the realm can hold it. The holder earns tribute
	                      every day, but Karla sows discord among the holder's companions.
	                      Anyone who clears floor 10 can take it from the holder, and the
	                      holder may destroy it at the Temple of Marfa.

	Character text uses names instead of pronouns. Women's names show in pink, men's in blue.
	Player and world data are kept in lodoss.dat beside this script.
	Install from the LORD directory:  jsexec lord.js +IGM lodoss/lodoss.js
*/

var lName = 'The Ruins of Lodoss';
var lNameFancy = '`2T`0he `2R`0uins of `2L`0odoss `8(`0Record of Lodoss War`8)';
var lVersion = 'v1.0';

/* ---- Tunables ---- */
var FLOORS = 10;
var ROOMS_PER_FLOOR = 3;
var PARTY_MAX = 3;
var MAX_BOND = 10;

var FOREST_GOLD = [85, 196, 598, 1274, 3247, 6337, 12173, 23229, 34578, 54233, 147555, 350182];
var FOREST_EXP = [4, 11, 24, 45, 166, 441, 743, 3335, 8086, 13558, 27673, 71397];

/* ---- Characters: names coloured by sex, no pronouns in any text ---- */
var PINK = '`#';
var BLUE = '`9';
var NAMES = {
	'Parn': [BLUE, 'Parn'], 'Deedlit': [PINK, 'Deedlit'], 'Ghim': [BLUE, 'Ghim'],
	'Etoh': [BLUE, 'Etoh'], 'Slayn': [BLUE, 'Slayn'], 'Woodchuck': [BLUE, 'Woodchuck'],
	'Leylia': [PINK, 'Leylia'], 'Karla': [PINK, 'Karla'], 'Ashram': [BLUE, 'Ashram'],
	'Pirotess': [PINK, 'Pirotess'], 'Wagnard': [BLUE, 'Wagnard'], 'Fahn': [BLUE, 'King Fahn'],
	'Wort': [BLUE, 'Wort'], 'Neese': [PINK, 'Neese']
};

/* ---- Roles ---- */
var ROLES = {
	force:  {name:'Force',  col:'`6', alone:'brute strength'},
	trap:   {name:'Traps',  col:'`7', alone:'careful fingers'},
	arcane: {name:'Arcane', col:'`5', alone:'guesswork'},
	holy:   {name:'Holy',   col:'`%', alone:'a prayer'},
	spirit: {name:'Spirit', col:'`3', alone:'stubbornness'}
};

var COMPANIONS = [
	{key:'1', n:'Deedlit', roles:['spirit'], title:'high elf, spirit magic',
	 solve:'{Deedlit} calls a sylph, and the wind does the rest.'},
	{key:'2', n:'Ghim', roles:['force'], title:'dwarf warrior, battle axe',
	 solve:'{Ghim} spits on both palms and goes to work with the axe.'},
	{key:'3', n:'Etoh', roles:['holy'], title:'priest of Pharis, heals',
	 solve:'{Etoh} raises a holy symbol and speaks the god\'s name.', heals:true},
	{key:'4', n:'Slayn', roles:['arcane'], title:'sorcerer, ancient magic',
	 solve:'{Slayn} studies the runes for a moment, then speaks a single word.'},
	{key:'5', n:'Woodchuck', roles:['trap'], title:'thief, nimble fingers',
	 solve:'{Woodchuck} cracks both knuckles. "Amateurs." A minute later, it\'s done.'},
	{key:'6', n:'Leylia', roles:['holy', 'spirit'], title:'priestess of Marfa, heals',
	 solve:'{Leylia} kneels in prayer, and a soft light fills the room.', heals:true, weak:true}
];

var WORLD = -2;   // lrdrecord value of the shared world record

var lFile;
var lRec;
var world;

var Lodoss_Defs = [
	{prop:'lrdrecord', name:'LORD player record # (-2 = world)', type:'SignedInteger', def:-1},
	{prop:'name', name:'Player name / world: circlet holder name', type:'String:40', def:''},
	{prop:'day', name:'LORD day last visited', type:'Integer', def:123456},
	{prop:'delved', name:'Delved today', type:'Boolean', def:false},
	{prop:'healed', name:'Healed at the temple today', type:'Boolean', def:false},
	{prop:'floor', name:'Current floor (1-10)', type:'SignedInteger8', def:1},
	{prop:'bond0', name:'Bond with Deedlit', type:'SignedInteger8', def:0},
	{prop:'bond1', name:'Bond with Ghim', type:'SignedInteger8', def:0},
	{prop:'bond2', name:'Bond with Etoh', type:'SignedInteger8', def:0},
	{prop:'bond3', name:'Bond with Slayn', type:'SignedInteger8', def:0},
	{prop:'bond4', name:'Bond with Woodchuck', type:'SignedInteger8', def:0},
	{prop:'bond5', name:'Bond with Leylia', type:'SignedInteger8', def:0},
	{prop:'rooms', name:'Rooms cleared (lifetime)', type:'SignedInteger16', def:0},
	{prop:'dragons', name:'Floor 10 cleared (lifetime)', type:'SignedInteger16', def:0},
	{prop:'held_days', name:'Days holding the circlet (lifetime) / world: days held', type:'SignedInteger16', def:0},
	{prop:'holder', name:'World: circlet holder record (-1 = in the ruins)', type:'SignedInteger', def:-1},
	{prop:'destroyed', name:'World: times the circlet was destroyed', type:'SignedInteger16', def:0}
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
	lw(' `2\xF9 `%Press a key `2\xF9');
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
	lln('  `2~ `%'+T(title, '`%')+' `2~');
	lln('`2  -=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-');
}

function saveAll() {
	player.put();
	lRec.put();
	world.put();
}

function getBond(i) {
	return lRec['bond'+i];
}

function addBond(i, n) {
	lRec['bond'+i] = clamp(lRec['bond'+i] + n, 0, MAX_BOND);
}

function hireCost() {
	return Math.max(5, Math.round(FOREST_GOLD[lvl() - 1] * 0.12));
}

function iHold() {
	return world.holder === player.Record && world.holder >= 0;
}

function holderText() {
	if (world.holder < 0) {
		return '`8lost in the ruins, beyond floor '+FLOORS;
	}
	if (iHold()) {
		return '`#worn by YOU`2 ('+world.held_days+' day'+(world.held_days === 1 ? '' : 's')+')';
	}
	return '`#worn by `0'+world.name+'`2 ('+world.held_days+' day'+(world.held_days === 1 ? '' : 's')+')';
}

/* ---------------------------------------------------------------------- */
/* Data                                                                    */
/* ---------------------------------------------------------------------- */

function newDay() {
	lRec.day = state.days;
	lRec.delved = false;
	lRec.healed = false;
}

function resetPlayer() {
	var i;
	lRec.floor = 1;
	for (i = 0; i < 6; i++) {
		lRec['bond'+i] = 0;
	}
	lRec.rooms = 0;
	lRec.dragons = 0;
	lRec.held_days = 0;
}

var tributeToday = 0;
var discordToday = -1;

function lInit() {
	var i;
	var r;
	var found = false;
	var newday = false;

	lFile = new RecordFile(js.exec_dir+'lodoss.dat', Lodoss_Defs);
	js.on_exit('lFile.locks.forEach(function(x) {lFile.unLock(x); lFile.file.close()});');

	world = null;
	for (i = 0; i < lFile.length; i++) {
		r = lFile.get(i);
		if (r.lrdrecord === WORLD && world === null) {
			world = r;
		}
		else if (r.lrdrecord === player.Record && !found) {
			lRec = r;
			found = true;
		}
	}
	if (world === null) {
		world = lFile.new();
		world.lrdrecord = WORLD;
		world.name = '';
		world.day = state.days;
		world.holder = -1;
		world.held_days = 0;
		world.destroyed = 0;
		world.put();
	}
	if (world.name === null) {
		world.name = '';
	}
	if (world.day !== state.days) {
		world.day = state.days;
		if (world.holder >= 0) {
			world.held_days += 1;
		}
		world.put();
	}
	if (!found) {
		lRec = lFile.new();
		lRec.lrdrecord = player.Record;
		lRec.name = '';
		resetPlayer();
		newDay();
	}
	if (lRec.name === null) {
		lRec.name = '';
	}
	if (found && lRec.name !== '' && lRec.name !== player.name) {
		// A new character took over this LORD slot; the old one's circlet goes back to the ruins
		resetPlayer();
		newDay();
		if (world.holder === player.Record) {
			world.holder = -1;
			world.name = '';
			world.held_days = 0;
		}
	}
	lRec.name = player.name;
	if (lRec.day !== state.days) {
		newDay();
		newday = true;
	}
	// Karla's circlet: tribute, and discord
	if (newday && iHold()) {
		lRec.held_days += 1;
		world.name = player.name;
		tributeToday = forestReward(FOREST_GOLD, 1.2);
		addStat('gold', tributeToday);
		discordToday = random(6);
		addBond(discordToday, -2);
	}
	lRec.put();
	world.put();
	player.put();
}

/* ====================================================================== */
/* THE DELVE                                                               */
/* ====================================================================== */

var ROOMS = {
	force: [
		'A cave-in blocks the passage. Somewhere behind the rubble, a draft whispers.',
		'An ogre squats in the doorway, gnawing on something that used to be an adventurer.',
		'A rusted iron portcullis bars the way. The winch is long gone.'
	],
	trap: [
		'Tiny holes dot the corridor walls, and the floor tiles are suspiciously clean.',
		'A treasure chest sits alone in the middle of the room. Far too alone.',
		'A thin wire glints at ankle height across the doorway.'
	],
	arcane: [
		'A door is sealed by glowing runes of the ancient Kingdom of Kastuul.',
		'The room loops back on itself. Every exit leads back in. An illusion?',
		'A stone golem stands motionless, a command word carved on its brow.'
	],
	holy: [
		'Bones rattle in the crypt niches, then the skeletons begin to climb out.',
		'A wraith drifts through the wall, and the torches gutter and die.',
		'A cursed altar weeps black water, and the air grows cold and heavy.'
	],
	spirit: [
		'A wall of living fire, a salamander gone wild, fills the corridor.',
		'An underground lake blocks the way, and something in the water is singing.',
		'A shade of darkness, an angry spirit of the deep earth, coils in the corner.'
	]
};
var ROOM_TYPES = ['force', 'trap', 'arcane', 'holy', 'spirit'];

// The best companion in the party for a room type: {who: index or -1, score: chance}
function partyHas(party, role) {
	var i;
	var c;
	var sc;
	var best = {who:-1, score:0};
	for (i = 0; i < party.length; i++) {
		c = COMPANIONS[party[i]];
		if (c.roles.indexOf(role) !== -1) {
			sc = (c.weak ? 55 : 70) + getBond(party[i]) * 3;
			if (sc > best.score) {
				best = {who:party[i], score:sc};
			}
		}
	}
	return best;
}

function soloChance() {
	return clamp(25 + lvl() * 2, 5, 60);
}

function choosePartyScreen() {
	var party = [];
	var ch;
	var i;
	var c;
	var cost = hireCost();
	var keys;

	while (true) {
		header('The Adventurers\' Guild of Alania');
		say('Your companions are waiting at the guild hall, sharpening blades and arguing about the last job. Pick up to '+PARTY_MAX+'.');
		lln('`2  Each costs `0'+pretty_int(cost)+'`2 gold for the day. Gold on hand: `%'+pretty_int(player.gold));
		sln('');
		for (i = 0; i < COMPANIONS.length; i++) {
			c = COMPANIONS[i];
			lln('`2  '+(party.indexOf(i) !== -1 ? '`0[\xFB]' : '`8[ ]')+'`2 (`0'+c.key+'`2) '+pad(T('{'+c.n+'}'), 11)+
				pad(roleTags(c), 15)+pad('`8'+c.title, 28)+'`2bond `0'+getBond(i));
		}
		sln('');
		lln('`2    (`0G`2)o into the ruins with '+(party.length === 0 ? 'nobody (alone!)' : partyNames(party)));
		lln('`2    (`0Q`2)uit, no delve today');
		keys = '123456GQ';
		lw('`2  Toggle a companion, or go: ');
		do {
			ch = getkey().toUpperCase();
		} while (keys.indexOf(ch) === -1);
		lln('`0'+ch);
		if (ch === 'Q') {
			return null;
		}
		if (ch === 'G') {
			if (party.length * cost > player.gold) {
				say('You cannot afford that many companions. ({Woodchuck} does not work for free. Nobody does.)', '`4');
				pressKey();
				continue;
			}
			return party;
		}
		i = parseInt(ch, 10) - 1;
		if (party.indexOf(i) !== -1) {
			party.splice(party.indexOf(i), 1);
		}
		else if (party.length < PARTY_MAX) {
			party.push(i);
		}
	}
}

function roleTags(c) {
	var i;
	var s = '';
	for (i = 0; i < c.roles.length; i++) {
		s += (i > 0 ? '`8/' : '')+ROLES[c.roles[i]].col+ROLES[c.roles[i]].name;
	}
	return s;
}

function partyNames(party) {
	var i;
	var a = [];
	for (i = 0; i < party.length; i++) {
		a.push(T('{'+COMPANIONS[party[i]].n+'}'));
	}
	return a.join('`2, ');
}

function partyHeals(party) {
	var i;
	for (i = 0; i < party.length; i++) {
		if (COMPANIONS[party[i]].heals) {
			return party[i];
		}
	}
	return -1;
}

function delve() {
	var party;
	var vigor = 100;
	var room;
	var type;
	var who;
	var chance;
	var ok;
	var loss;
	var g;
	var e;
	var totalG = 0;
	var totalE = 0;
	var healer;
	var i;
	var fl;
	var ch;
	var cleared = false;

	if (lRec.delved) {
		header('The Ruins');
		say('Your companions have scattered to the taverns of Alania for the night. Tomorrow.');
		sln('');
		pressKey();
		return;
	}
	if (player.forest_fights < 1) {
		header('The Ruins');
		say('You are too tired to go underground. (A delve costs 1 forest fight.)');
		sln('');
		pressKey();
		return;
	}
	party = choosePartyScreen();
	if (party === null) {
		sclrscr();
		return;
	}
	addStat('forest_fights', -1);
	addStat('gold', -party.length * hireCost());
	lRec.delved = true;
	saveAll();
	fl = lRec.floor;
	if (fl >= FLOORS) {
		floorTen(party);
		return;
	}
	header('Floor '+fl+' of '+FLOORS);
	say(party.length === 0 ? 'You light a torch and go down alone. Brave, or foolish.' :
		'You light torches and go down the crumbling stairs with '+partyNames(party)+'`2.', '`7');
	healer = partyHeals(party);
	for (room = 1; room <= ROOMS_PER_FLOOR; room++) {
		type = ROOM_TYPES[random(ROOM_TYPES.length)];
		sln('');
		lln('`2  Room `0'+room+'`2 of '+ROOMS_PER_FLOOR+'   Party vigor `'+(vigor > 50 ? '0' : vigor > 25 ? '$' : '@')+vigor+'`2   '+
			ROLES[type].col+'['+ROLES[type].name+']');
		say(ROOMS[type][random(3)]);
		who = partyHas(party, type);
		chance = clamp(who.score, 5, 95);
		who = who.who;
		if (who >= 0) {
			lln('`8  ('+T('{'+COMPANIONS[who].n+'}', '`8')+' can handle this: '+chance+'%)');
		}
		else {
			chance = soloChance();
			lln('`8  (Nobody here is suited to this. You try '+ROLES[type].alone+': '+chance+'%)');
		}
		wait(500);
		ok = random(100) < chance;
		if (ok) {
			lRec.rooms += 1;
			if (who >= 0) {
				say(COMPANIONS[who].solve, '`!');
			}
			else {
				say('Somehow, it works. You will not try that again.', '`!');
			}
			g = forestReward(FOREST_GOLD, 0.25 + fl * 0.04);
			e = forestReward(FOREST_EXP, 0.25 + fl * 0.04);
			totalG += g;
			totalE += e;
		}
		else {
			loss = 18 + fl * 2 + random(10);
			vigor -= loss;
			if (who >= 0) {
				say(T('Not even {'+COMPANIONS[who].n+'} can get it right the first time. The party pushes through, battered. (Vigor -'+loss+')'), '`4');
			}
			else {
				say('It goes badly. The party pushes through, bloodied. (Vigor -'+loss+')', '`4');
			}
		}
		if (vigor <= 0) {
			break;
		}
		if (healer >= 0 && vigor < 100) {
			vigor = Math.min(100, vigor + 8);
			say(T('{'+COMPANIONS[healer].n+'} tends the wounded. (Vigor +8)'), '`8');
		}
		if (room < ROOMS_PER_FLOOR) {
			ch = choose('`2  (`0C`2)ontinue, or (`0R`2)etreat to the surface with what you have? ', 'CR');
			if (ch === 'R') {
				break;
			}
		}
		else {
			cleared = true;
		}
	}
	sln('');
	if (vigor <= 0) {
		player.hp = Math.max(1, Math.floor(player.hp / 2));
		totalG = Math.floor(totalG / 2);
		say('The party is spent. You drag each other back up the stairs, leaving half the loot behind.', '`4');
		lln('`4     YOU LOSE HALF YOUR HIT POINTS (now '+player.hp+').');
	}
	else if (cleared) {
		lRec.floor = fl + 1;
		g = forestReward(FOREST_GOLD, 0.5 + fl * 0.05);
		totalG += g;
		say('Floor '+fl+' is cleared. Beyond the last room, stairs lead down into the dark, to floor '+(fl + 1)+'.', '`!');
		if (fl + 1 === FLOORS) {
			say('From far below comes the smell of smoke and sulfur. Something enormous is breathing down there.', '`4');
		}
	}
	else {
		say('You climb back out into the daylight. The floor will still be waiting tomorrow.', '`6');
	}
	for (i = 0; i < party.length; i++) {
		addBond(party[i], 1);
	}
	addStat('gold', totalG);
	addStat('exp', totalE);
	lln('`%     THE DELVE EARNED '+pretty_int(totalG)+' GOLD AND '+pretty_int(totalE)+' EXPERIENCE.');
	if (party.length > 0) {
		lln('`0     Your bond with '+partyNames(party)+'`0 grows.');
	}
	saveAll();
	sln('');
	pressKey();
}

/* ---- Floor 10: Shooting Star, or the circlet's holder ---- */

function floorTenChance(party, against) {
	var c = 15;
	var i;
	var roles = {};
	var bonds = 0;
	for (i = 0; i < party.length; i++) {
		roles[COMPANIONS[party[i]].roles[0]] = true;
		if (COMPANIONS[party[i]].roles[1]) {
			roles[COMPANIONS[party[i]].roles[1]] = true;
		}
		bonds += getBond(party[i]);
	}
	if (against === 'dragon') {
		c += (roles.force ? 18 : 0) + (roles.spirit ? 18 : 0) + (roles.arcane ? 12 : 0) + (roles.holy ? 6 : 0);
	}
	else {
		c += (roles.arcane ? 18 : 0) + (roles.holy ? 18 : 0) + (roles.spirit ? 12 : 0) + (roles.force ? 6 : 0);
	}
	c += bonds + lvl() * 2;
	return clamp(c, 5, 90);
}

function floorTen(party) {
	var holder = world.holder >= 0 && !iHold();
	var chance;
	var g;
	var e;

	header('Floor '+FLOORS+': The Dragon\'s Hoard');
	if (world.holder < 0 || iHold()) {
		say('The last stair opens onto a cavern of melted gold. On the hoard lies Shooting Star, the fire dragon, scales like embers. One great eye opens.', '`4');
		if (world.holder < 0) {
			say('Among the coins, a plain silver circlet with a dark stone gleams: the circlet of {Karla}, the Grey Witch.', '`7');
		}
		chance = floorTenChance(party, 'dragon');
		lln('`8  (Against a dragon: Force and Spirit matter most, then Arcane. Your chance: '+chance+'%)');
	}
	else {
		say('The hoard is cold. The dragon is long gone. Instead, a figure steps out of the shadows, wearing a circlet with a dark stone: '+world.name+', or what {Karla} has made of '+world.name+'.', '`4');
		chance = floorTenChance(party, 'karla');
		lln('`8  (Against the Grey Witch: Arcane and Holy matter most, then Spirit. Your chance: '+chance+'%)');
	}
	sln('');
	lw('`7  Your party charges');
	slow('.......', 300);
	sln('');
	sln('');
	if (random(100) < chance) {
		lRec.dragons += 1;
		lRec.floor = 1;
		g = forestReward(FOREST_GOLD, 3.5);
		e = forestReward(FOREST_EXP, 3.5);
		addStat('gold', g);
		addStat('exp', e);
		if (holder) {
			say('The circlet cracks free and rolls across the stone. The figure crumples, only '+world.name+' again, dazed, remembering nothing. You pick up the circlet. A voice that is not your own whispers: "How interesting..."', '`!');
			log_line('  `%'+player.name+' `2took `#Karla`2\'s circlet from `0'+world.name+'`2 in the depths of the ruins!');
		}
		else if (iHold()) {
			say('Shooting Star crashes down, and the cavern shakes. The circlet on your brow pulses, pleased. The dragon\'s gold is yours.', '`!');
		}
		else {
			say('Shooting Star crashes down, and the cavern shakes. In the silence, you lift {Karla}\'s circlet from the hoard. It slides onto your brow as if it was waiting for you.', '`!');
			log_line('  `%'+player.name+' `2slew the dragon `4Shooting Star `2and claimed `#Karla`2\'s circlet!');
		}
		if (!iHold()) {
			world.holder = player.Record;
			world.name = player.name;
			world.held_days = 0;
		}
		lln('`%     VICTORY! '+pretty_int(g)+' GOLD AND '+pretty_int(e)+' EXPERIENCE!');
		lln('`2     The ruins shift and settle. Next time, you start again from floor 1.');
	}
	else {
		player.hp = Math.max(1, Math.floor(player.hp / 2));
		say(holder ? 'Dark magic hurls your party back up the stairs. Behind you, laughter echoes.' :
			'Dragonfire fills the cavern. You barely escape with your eyebrows.', '`4');
		lln('`4     YOU LOSE HALF YOUR HIT POINTS (now '+player.hp+'). Floor '+FLOORS+' waits for another try.');
	}
	for (chance = 0; chance < party.length; chance++) {
		addBond(party[chance], 1);
	}
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* THE INN, THE TEMPLE, THE STATUS BOARD                                   */
/* ====================================================================== */

var innTalk = [
	'{Deedlit} and {Ghim} are arguing again, about whether elves or dwarves are more stubborn. Both are winning.',
	'{Etoh} is writing a letter home. {Woodchuck} is reading it over a shoulder and making helpful suggestions.',
	'{Slayn} is buried in an old book. "The Kastuul Kingdom used wards like these... fascinating... terrifying."',
	'{Parn} sits polishing a battered shield. "Someday I\'ll be a real knight." {Deedlit} rolls both eyes, smiling.',
	'{Leylia} lights a candle at a small shrine to Marfa, and prays a long time.',
	'{Woodchuck} is dealing cards. You check your purse. It is lighter than it was.'
];

function inn() {
	var i;
	var c;

	header('The Inn at Alania');
	say(innTalk[random(innTalk.length)]);
	sln('');
	lln('`2  Your companions:');
	for (i = 0; i < COMPANIONS.length; i++) {
		c = COMPANIONS[i];
		lln('`2    '+pad(T('{'+c.n+'}'), 11)+pad(roleTags(c), 15)+pad('`8'+c.title, 28)+'`2bond `0'+getBond(i)+'`2/'+MAX_BOND);
	}
	sln('');
	say('Each companion handles one kind of room well. Leylia covers Holy and Spirit, but less well than Etoh and Deedlit. Every delve together adds 1 to a companion\'s bond, and each point adds 3% to that companion\'s chance.', '`8');
	if (discordToday >= 0) {
		sln('');
		say(T('{'+COMPANIONS[discordToday].n+'} will not meet your eyes today. The circlet whispered something cruel, in your voice. (Bond -2)'), '`4');
	}
	sln('');
	pressKey();
}

function temple() {
	var ch;
	var e;

	header('The Temple of Marfa');
	say('White stone and quiet hymns. The priestesses of Marfa, goddess of the earth, tend the sick of Alania.');
	sln('');
	if (iHold()) {
		say('The high priestess stares at your brow and goes pale. "The Grey Witch\'s circlet. {Karla} has worn a thousand faces, child, and yours is only the newest."', '`4');
		sln('');
		lln('`2  You have held the circlet for `0'+world.held_days+'`2 day'+(world.held_days === 1 ? '' : 's')+'.');
		lln('`2    (`0D`2)estroy the circlet on Marfa\'s altar  `8(big experience)');
		lln('`2    (`0K`2)eep it');
		ch = choose('`2  Choice: ', 'DK');
		sln('');
		if (ch === 'D') {
			e = forestReward(FOREST_EXP, 2 + Math.min(world.held_days, 10) * 0.3);
			addStat('exp', e);
			world.holder = -1;
			world.name = '';
			world.held_days = 0;
			world.destroyed += 1;
			say('You lay the circlet on the altar and the priestesses begin to sing. The dark stone screams, cracks, and shatters. For a moment you see {Karla}\'s face, furious, and then nothing. Your head is clear for the first time in days.', '`!');
			lln('`%     YOU GAIN '+pretty_int(e)+' EXPERIENCE!');
			say('(But {Karla} is never truly gone. Somewhere deep in the ruins, a new circlet is already waiting.)', '`8');
			log_line('  `%'+player.name+' `2destroyed `#Karla`2\'s circlet at the Temple of Marfa!');
			saveAll();
			sln('');
			pressKey();
			return;
		}
		say('The circlet hums, pleased. The priestess turns away.', '`4');
		sln('');
	}
	if (lRec.healed) {
		say('"You have been blessed today already. Go in peace."');
	}
	else if (player.hp >= player.hp_max) {
		say('"You are whole and well. Marfa\'s blessing on you."');
	}
	else {
		lRec.healed = true;
		player.hp = player.hp_max;
		say('A priestess lays hands on your wounds and prays. Warmth flows through you.', '`!');
		lln('`%     YOUR HIT POINTS ARE FULLY RESTORED!');
		saveAll();
	}
	sln('');
	pressKey();
}

function status() {
	var i;
	var r;
	var list = [];

	header('The Chronicle of Lodoss');
	lln('`2  '+T('{Karla}')+'\'s circlet: '+holderText());
	lln('`2  Times the circlet has been destroyed: `0'+world.destroyed);
	sln('');
	lln('`2  You: floor `0'+lRec.floor+'`2 of '+FLOORS+', rooms cleared `0'+lRec.rooms+'`2, floor '+FLOORS+' cleared `0'+lRec.dragons);
	lln('`2       days with the circlet `0'+lRec.held_days);
	sln('');
	for (i = 0; i < lFile.length; i++) {
		r = lFile.get(i);
		if (r.lrdrecord !== WORLD && r.name) {
			list.push({name:r.name, floor:r.floor, rooms:r.rooms, d:r.dragons, h:r.held_days, rec:r.lrdrecord});
		}
	}
	list.sort(function(a, b) {
		if (b.d !== a.d) {
			return b.d - a.d;
		}
		if (b.floor !== a.floor) {
			return b.floor - a.floor;
		}
		return b.rooms - a.rooms;
	});
	lln('`2  Adventurer:                  Floor   Rooms   Floor 10   Circlet days');
	if (list.length === 0) {
		lln('`8  (nobody yet)');
	}
	for (i = 0; i < list.length && i < 10; i++) {
		lln('`2  '+pad((list[i].rec === world.holder ? '`#' : '`0')+list[i].name, 29)+pad('`0'+list[i].floor, 8)+pad('`0'+list[i].rooms, 8)+
			pad('`0'+list[i].d, 11)+'`#'+list[i].h);
	}
	sln('');
	pressKey();
}

function about() {
	header(lName+' '+lVersion);
	lln('`2  A Record of Lodoss War fan tribute for `%Silver Millennium BBS`2.');
	lln('`2  The story and its characters belong to their creators.');
	sln('');
	say('Delve once a day (1 forest fight). Hire up to three companions for a fee, then clear the three rooms of your current floor. Every room needs a specialist: Force (Ghim), Traps (Woodchuck), Arcane (Slayn), Holy (Etoh, or Leylia), Spirit (Deedlit, or Leylia). Without the right one, you try alone, and fail more often. Failures drain party vigor; Etoh and Leylia heal between rooms. You may retreat between rooms.');
	say('On floor '+FLOORS+', the fire dragon Shooting Star guards {Karla}\'s circlet. Only one player can hold the circlet. The holder earns tribute daily, but the circlet turns a companion against the holder each day. Clear floor '+FLOORS+' while someone else holds it to take it away. The holder may destroy it at the Temple of Marfa.');
	sln('');
	pressKey();
}

/* ---------------------------------------------------------------------- */
/* Main menu                                                               */
/* ---------------------------------------------------------------------- */

function mainMenu() {
	var ch;
	var redraw = true;
	var keys = 'DITCAVL?';

	while (true) {
		if (redraw) {
			sclrscr();
			sln('');
			lln('`2  \xB0\xB1\xB2\xDB `%T H E   R U I N S   O F   L O D O S S `2\xDB\xB2\xB1\xB0');
			lln('`8  The Accursed Island, where gods and dragons once went to war.');
			lln('`2  Your floor: `0'+lRec.floor+'`2 of '+FLOORS+'.');
			lln('`2  '+T('{Karla}')+'\'s circlet: '+holderText());
			sln('');
			lln('`2    (`0D`2)elve into the ruins  '+(lRec.delved ? '`8(done today)' : '`8(1 forest fight)'));
			lln('`2    (`0I`2)nn at Alania: your companions');
			lln('`2    (`0T`2)emple of Marfa  '+(iHold() ? '`4(the circlet...)' : lRec.healed ? '`8(healed today)' : '`8(heal)'));
			lln('`2    (`0C`2)hronicle of Lodoss');
			lln('`2    (`0A`2)bout this place');
			lln('`2    (`0V`2)iew your stats');
			lln('`2    (`0L`2)eave');
			redraw = false;
		}
		sln('');
		lw('`2  The Ruins of Lodoss `8(? for menu)`2: ');
		do {
			ch = getkey().toUpperCase();
		} while (keys.indexOf(ch) === -1);
		lln('`0'+ch);
		redraw = true;
		switch (ch) {
			case 'D': delve(); break;
			case 'I': inn(); break;
			case 'T': temple(); break;
			case 'C': status(); break;
			case 'A': about(); break;
			case 'V': show_stats(); break;
			case '?': break;
			case 'L':
				sln('');
				say('You take the next ship from Alania\'s harbor back across the sea toward town.');
				sln('');
				pressKey();
				return;
		}
	}
}

function main() {
	lInit();
	foreground(2);
	background(0);
	sclrscr();
	sln('');
	say('At the harbor, a ship is boarding for Lodoss, the Accursed Island. The captain spits over the rail. "Ruins, dragons and witches. Get on, if you\'re fool enough."');
	if (tributeToday > 0) {
		sln('');
		say(T('The circlet whispers, and gold finds its way into your purse: '+pretty_int(tributeToday)+' gold in tribute. But {'+COMPANIONS[discordToday].n+'} has started avoiding you.'), '`#');
	}
	sln('');
	more_nomail();
	mainMenu();
	saveAll();
	lFile.file.close();
}

if (argc === 1 && argv[0] === 'INSTALL') {
	var install = {
		desc: lNameFancy
	};
	exit(0);
}
else {
	main();
	exit(0);
}
