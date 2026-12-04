'use strict';
/*
	Cephiro - a Magic Knight Rayearth themed fan add-on for LORD JS (Synchronet's Legend
	of the Red Dragon v5). Written for Silver Millennium BBS, 2026.
	Magic Knight Rayearth and its characters belong to their creators; this is an
	unofficial fan tribute.

	A game about teamwork:
	  - Battles       : you command all three Magic Knights, turn by turn. Hikaru (fire),
	                    Umi (water) and Fuu (wind) each attack, cast, defend, or (Fuu) heal.
	                    Water beats fire, fire beats wind, wind beats water.
	  - Will          : spells draw on the trio's shared Will. Defending restores it;
	                    a knight falling drains it. In Cephiro, will is power.
	  - The journey   : the Forest of Silence, then the three Rune-God trials (Selece,
	                    Windam, Rayearth), then Zagato's castle. Each awakened Rune-God
	                    gives its knight a once-per-battle finishing strike.
	  - Escudo        : the legendary ore. Presea forges it into stronger weapons.
	  - Cephiro's Hope: one realm-wide value shared by all players. Every victory and
	                    every prayer raises it; it fades a little each day. High hope
	                    means better rewards for EVERYONE; low hope makes monsters stronger.

	Character text uses names instead of pronouns. Women's names show in pink, men's in blue.
	Player and world data are kept in rayearth.dat beside this script.
	Install from the LORD directory:  jsexec lord.js +IGM rayearth/rayearth.js
*/

var cName = 'Cephiro';
var cNameFancy = '`%C`#ephiro `8(`#Magic Knight Rayearth`8)';
var cVersion = 'v1.0';

/* ---- Tunables ---- */
var HOPE_DECAY = 2;        // hope lost per day
var HOPE_HIGH = 75;        // at or above: rewards +25%
var HOPE_LOW = 40;         // below: monsters +20% stamina
var WINS_TO_GUARDIAN = 3;  // region battles before the trial
var MAX_ESCUDO = 5;
var WILL_START = 60;
var WILL_MAX = 100;
var SPELL_COST = 20;

var FOREST_GOLD = [85, 196, 598, 1274, 3247, 6337, 12173, 23229, 34578, 54233, 147555, 350182];
var FOREST_EXP = [4, 11, 24, 45, 166, 441, 743, 3335, 8086, 13558, 27673, 71397];

/* ---- Characters: names coloured by sex, no pronouns in any text ---- */
var PINK = '`#';
var BLUE = '`9';
var NAMES = {
	'Hikaru': [PINK, 'Hikaru'], 'Umi': [PINK, 'Umi'], 'Fuu': [PINK, 'Fuu'],
	'Clef': [BLUE, 'Guru Clef'], 'Presea': [PINK, 'Presea'], 'Mokona': ['`%', 'Mokona'],
	'Ferio': [BLUE, 'Ferio'], 'Lantis': [BLUE, 'Lantis'], 'Zagato': [BLUE, 'Zagato'],
	'Emeraude': [PINK, 'Princess Emeraude'], 'Alcyone': [PINK, 'Alcyone'], 'Ascot': [BLUE, 'Ascot'],
	'Caldina': [PINK, 'Caldina'], 'Lafarga': [BLUE, 'Lafarga']
};

/* ---- Elements ---- */
var EL = {
	fire:  {name:'Fire',  col:'`4', beats:'wind'},
	water: {name:'Water', col:'`9', beats:'fire'},
	wind:  {name:'Wind',  col:'`2', beats:'water'},
	none:  {name:'None',  col:'`7', beats:''}
};

var KNIGHTS = [
	{n:'Hikaru', el:'fire', max:60, spell:'Flame Arrow', rune:'Rayearth', bit:4,
	 sword:'{Hikaru} charges in, sword blazing.', cast:'{Hikaru} raises a hand, and arrows of fire streak across the sky.',
	 mashin:'RAYEARTH, the flame lion, roars, and a blade of fire splits the sky.'},
	{n:'Umi', el:'water', max:55, spell:'Water Dragon', rune:'Selece', bit:1,
	 sword:'{Umi} lunges with a fencer\'s grace.', cast:'{Umi} calls, and a dragon of rushing water coils out of the air.',
	 mashin:'SELECE, the sea dragon, rises, and the whole ocean comes crashing down.'},
	{n:'Fuu', el:'wind', max:50, spell:'Emerald Typhoon', rune:'Windam', bit:2,
	 sword:'{Fuu} looses an arrow, then follows with a blade.', cast:'{Fuu} folds both hands, and a green typhoon howls into the enemy.',
	 mashin:'WINDAM, the great wind bird, spreads vast wings, and a storm of blades tears loose.'}
];

/* ---- The journey ---- */
var CHAPTERS = [
	{name:'The Forest of Silence', intro:'A quiet forest where magic does not work. Monsters do, though.',
	 foes:[{disp:'a shadow wolf', hp:70, dmg:9, el:'none'}, {disp:'a thorn beast', hp:80, dmg:10, el:'wind'}, {disp:'a mud crawler', hp:85, dmg:9, el:'water'}],
	 guardian:{disp:'the forest\'s ancient guardian', hp:150, dmg:12, el:'none',
	           intro:'Deep in the forest, a vast beast of bark and stone blocks the way. Behind it, something glitters: escudo, the legendary ore.',
	           win:'The guardian crumbles to leaf and stone. In the hollow beneath it lies a vein of escudo. {Presea} will be thrilled.'}},
	{name:'The Frozen Sea', intro:'An ocean frozen solid, with a Rune-God sleeping somewhere beneath the ice.',
	 foes:[{disp:'an ice serpent', hp:95, dmg:11, el:'water'}, {disp:'a frost wraith', hp:90, dmg:12, el:'water'}, {disp:'a snow golem', hp:110, dmg:11, el:'none'}],
	 guardian:{disp:'Selece\'s trial', hp:190, dmg:14, el:'water',
	           intro:'The ice splits open. A colossal sea dragon of silver and blue rises from the dark water. "Prove your heart, Magic Knights."',
	           win:'The sea dragon lowers a great head before {Umi}. "My name is SELECE. From now on, I fight beside you." The Rune-God of water has awakened.'},
	 rune:1},
	{name:'The Tower in the Clouds', intro:'A tower rising through the clouds, buffeted by endless gales.',
	 foes:[{disp:'a sky harpy', hp:100, dmg:13, el:'wind'}, {disp:'a storm kite', hp:95, dmg:14, el:'wind'}, {disp:'a cloud manta', hp:115, dmg:12, el:'none'}],
	 guardian:{disp:'Windam\'s trial', hp:210, dmg:15, el:'wind',
	           intro:'At the summit, an immense bird of green and gold spreads wings wide enough to blot out the sun. "Show me what you protect."',
	           win:'The great bird bows to {Fuu}. "I am WINDAM. My wings are yours." The Rune-God of wind has awakened.'},
	 rune:2},
	{name:'The Volcano', intro:'A mountain of fire, where the lava glows like a heartbeat.',
	 foes:[{disp:'a lava golem', hp:120, dmg:14, el:'fire'}, {disp:'a fire salamander', hp:105, dmg:15, el:'fire'}, {disp:'an ash spirit', hp:110, dmg:14, el:'none'}],
	 guardian:{disp:'Rayearth\'s trial', hp:230, dmg:16, el:'fire',
	           intro:'From the lava rises a lion of red and gold, mane burning like the sun. "Your heart is strong. Is it strong enough?"',
	           win:'The flame lion kneels before {Hikaru}. "I am RAYEARTH. I will be your strength." The last Rune-God has awakened.'},
	 rune:4},
	{name:'Zagato\'s Castle', intro:'A dark castle floating above Cephiro, where Princess Emeraude is held.',
	 foes:[{disp:'{Ascot}\'s summoned beast', hp:130, dmg:15, el:'none'}, {disp:'{Alcyone}\'s ice phantom', hp:120, dmg:16, el:'water'}, {disp:'{Caldina}\'s illusion', hp:115, dmg:16, el:'wind'}],
	 guardian:{disp:'{Zagato}', hp:380, dmg:18, el:'none', hits:2,
	           intro:'{Zagato}, high priest of Cephiro, waits in the throne room, dark armor gleaming. "You do not understand what you are fighting for, Magic Knights."',
	           win:'{Zagato} falls. In the silence, {Emeraude}\'s voice fills the castle, sad and grateful at once. Cephiro\'s skies begin to clear.'}}
];
var LAST = CHAPTERS.length - 1;

var WORLD = -2;   // lrdrecord value of the shared world record

var cFile;
var cRec;
var world;

var Cephiro_Defs = [
	{prop:'lrdrecord', name:'LORD player record # (-2 = world)', type:'SignedInteger', def:-1},
	{prop:'name', name:'Player name', type:'String:40', def:''},
	{prop:'day', name:'LORD day last visited', type:'Integer', def:123456},
	{prop:'explored', name:'Explored today', type:'Boolean', def:false},
	{prop:'prayed', name:'Prayed today', type:'Boolean', def:false},
	{prop:'mokona', name:'Played with Mokona today', type:'Boolean', def:false},
	{prop:'chapter', name:'Chapter (0-4)', type:'SignedInteger8', def:0},
	{prop:'progress', name:'Region wins this chapter', type:'SignedInteger8', def:0},
	{prop:'runes', name:'Rune-Gods awakened (bits)', type:'SignedInteger8', def:0},
	{prop:'escudo', name:'Escudo weapon level (0-5)', type:'SignedInteger8', def:0},
	{prop:'ore', name:'Escudo ore', type:'SignedInteger16', def:0},
	{prop:'wins', name:'Battles won (lifetime)', type:'SignedInteger16', def:0},
	{prop:'zagato', name:'Times Zagato was defeated', type:'SignedInteger16', def:0},
	{prop:'hope', name:'World: Cephiro\'s Hope (0-100)', type:'SignedInteger16', def:50}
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
	return Math.max(1, Math.round(table[lvl() - 1] * mult * hopeMult() * (80 + random(41)) / 100));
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

function capFirst(str) {
	return String(str).replace(/^((?:`.)*)([a-z])/, function(m, codes, c) {
		return codes + c.toUpperCase();
	});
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
	lw(' `#\xF9 `%Press a key `#\xF9');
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
	lln('  `#~ `%'+T(title, '`%')+' `#~');
	lln('`#  -=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-');
}

function saveAll() {
	player.put();
	cRec.put();
	world.put();
}

/* ---- Cephiro's Hope (shared) ---- */

function hopeMult() {
	return world && world.hope >= HOPE_HIGH ? 1.25 : 1;
}

function hopeWord() {
	var h = world.hope;
	if (h >= HOPE_HIGH) {
		return '`%'+h+' (shining: rewards +25%)';
	}
	if (h >= HOPE_LOW) {
		return '`0'+h+' (the land holds)';
	}
	return '`4'+h+' (crumbling: monsters stronger)';
}

function addHope(n) {
	var before = world.hope;
	world.hope = clamp(world.hope + n, 0, 100);
	if (before < HOPE_HIGH && world.hope >= HOPE_HIGH) {
		log_line('  `#Cephiro `2shines with hope! Rewards there are richer for everyone.');
	}
	else if (before >= HOPE_LOW && world.hope < HOPE_LOW) {
		log_line('  `#Cephiro `4is crumbling. The skies darken and monsters grow bold.');
	}
}

function hopeBar() {
	var n = Math.round(world.hope / 5);
	return '`#'+new Array(n + 1).join('\x03')+'`8'+new Array(21 - n).join('\xFA');
}

/* ---------------------------------------------------------------------- */
/* Data                                                                    */
/* ---------------------------------------------------------------------- */

function newDay() {
	cRec.day = state.days;
	cRec.explored = false;
	cRec.prayed = false;
	cRec.mokona = false;
}

function resetPlayer() {
	cRec.chapter = 0;
	cRec.progress = 0;
	cRec.runes = 0;
	cRec.escudo = 0;
	cRec.ore = 0;
	cRec.wins = 0;
	cRec.zagato = 0;
}

var firstVisit = false;

function cInit() {
	var i;
	var r;
	var found = false;
	var days;

	cFile = new RecordFile(js.exec_dir+'rayearth.dat', Cephiro_Defs);
	js.on_exit('cFile.locks.forEach(function(x) {cFile.unLock(x); cFile.file.close()});');

	world = null;
	for (i = 0; i < cFile.length; i++) {
		r = cFile.get(i);
		if (r.lrdrecord === WORLD && world === null) {
			world = r;
		}
		else if (r.lrdrecord === player.Record && !found) {
			cRec = r;
			found = true;
		}
	}
	if (world === null) {
		world = cFile.new();
		world.lrdrecord = WORLD;
		world.name = 'world';
		world.day = state.days;
		world.hope = 50;
		world.put();
	}
	if (world.day !== state.days) {
		days = clamp(state.days - world.day, 1, 30);
		world.day = state.days;
		addHope(-days * HOPE_DECAY);
		world.put();
	}
	if (!found) {
		cRec = cFile.new();
		cRec.lrdrecord = player.Record;
		cRec.name = '';
		resetPlayer();
		newDay();
		firstVisit = true;
	}
	if (cRec.name === null) {
		cRec.name = '';
	}
	if (found && cRec.name !== '' && cRec.name !== player.name) {
		resetPlayer();
		newDay();
		firstVisit = true;
	}
	cRec.name = player.name;
	if (cRec.day !== state.days) {
		newDay();
	}
	cRec.put();
}

/* ====================================================================== */
/* THE BATTLE ENGINE                                                       */
/* ====================================================================== */

function elMult(atk, def, strong, weak) {
	if (EL[atk].beats === def) {
		return strong;
	}
	if (EL[def].beats === atk) {
		return weak;
	}
	return 1;
}

function hpBar(cur, max) {
	var n = Math.round(clamp(cur, 0, max) * 8 / max);
	return (n > 4 ? '`0' : n > 2 ? '`$' : '`@')+new Array(n + 1).join('\xDB')+'`8'+new Array(9 - n).join('\xB0');
}

/*
	foe: {disp, hp, dmg, el, hits?}. Returns 'win', 'lose' or 'flee'.
*/
function battle(foe) {
	var k = [];
	var i;
	var j;
	var will = WILL_START;
	var fhp = Math.round(foe.hp * (world.hope < HOPE_LOW ? 1.2 : 1));
	var fmax = fhp;
	var used = {};
	var defend;
	var ch;
	var keys;
	var kn;
	var dmg;
	var mult;
	var alive;
	var t;
	var hits = foe.hits || 1;
	var fd = capFirst(T(foe.disp, '`7'));
	var turn = 0;

	for (i = 0; i < KNIGHTS.length; i++) {
		k.push({hp:KNIGHTS[i].max});
	}
	sln('');
	lln('`#  -=-=- `%'+fd+' `8['+EL[foe.el].col+EL[foe.el].name+'`8] `#-=-=-');
	while (true) {
		turn += 1;
		sln('');
		lln('`2  '+pad(fd, 26)+hpBar(fhp, fmax)+' `0'+Math.max(0, fhp)+'`2   Will `%'+will+'`2/'+WILL_MAX);
		lln('`2  '+pad(T('{Hikaru}'), 8)+hpBar(k[0].hp, KNIGHTS[0].max)+'`2 '+pad(String(Math.max(0, k[0].hp)), 4)+
			pad(T('{Umi}'), 5)+hpBar(k[1].hp, KNIGHTS[1].max)+'`2 '+pad(String(Math.max(0, k[1].hp)), 4)+
			pad(T('{Fuu}'), 5)+hpBar(k[2].hp, KNIGHTS[2].max)+'`2 '+Math.max(0, k[2].hp));
		defend = [false, false, false];
		for (i = 0; i < KNIGHTS.length; i++) {
			kn = KNIGHTS[i];
			if (k[i].hp <= 0 || fhp <= 0) {
				continue;
			}
			keys = 'ASDF';
			t = '`2  '+pad(T('{'+kn.n+'}'), 8)+'(`0A`2)ttack (`0S`2)'+kn.spell+' `8'+SPELL_COST+'`2 (`0D`2)efend';
			if (i === 2) {
				keys += 'H';
				t += ' (`0H`2)eal `8'+SPELL_COST+'`2';
			}
			if ((cRec.runes & kn.bit) && !used[i]) {
				keys += 'M';
				t += ' `%(`0M`%)'+kn.rune;
			}
			t += ' `2(`0F`2)lee';
			lln(t);
			ch = choose('`2    > ', keys);
			if (ch === 'F') {
				return 'flee';
			}
			if ((ch === 'S' || ch === 'H') && will < SPELL_COST) {
				lln('`8      Not enough Will. '+kn.n+' attacks instead.');
				ch = 'A';
			}
			if (ch === 'A') {
				mult = elMult(kn.el, foe.el, 1.5, 0.75);
				dmg = Math.round((8 + cRec.escudo * 3 + random(6)) * mult);
				fhp -= dmg;
				say(kn.sword+' '+dmg+' damage'+(mult > 1 ? ', super effective!' : mult < 1 ? ', resisted.' : '.'), '`7');
			}
			else if (ch === 'S') {
				will -= SPELL_COST;
				mult = elMult(kn.el, foe.el, 2, 0.5);
				dmg = Math.round((18 + cRec.escudo * 2 + random(9)) * mult);
				fhp -= dmg;
				say(kn.cast+' '+dmg+' damage'+(mult > 1 ? ', super effective!' : mult < 1 ? ', resisted.' : '.'), EL[kn.el].col);
			}
			else if (ch === 'H') {
				will -= SPELL_COST;
				for (j = 0; j < 3; j++) {
					if (k[j].hp > 0) {
						k[j].hp = Math.min(KNIGHTS[j].max, k[j].hp + 15);
					}
				}
				say('{Fuu} prays, and a gentle green wind wraps around everyone. (All knights +15)', '`2');
			}
			else if (ch === 'M') {
				used[i] = true;
				mult = elMult(kn.el, foe.el, 1.5, 0.75);
				dmg = Math.round(60 * mult);
				fhp -= dmg;
				say(kn.mashin+' '+dmg+' damage!', '`%');
			}
			else {
				defend[i] = true;
				will = Math.min(WILL_MAX, will + 5);
				say('{'+kn.n+'} braces, and steadies everyone\'s heart. (Will +5)', '`8');
			}
		}
		if (fhp <= 0) {
			return 'win';
		}
		// The foe strikes
		for (j = 0; j < hits; j++) {
			alive = [];
			for (i = 0; i < 3; i++) {
				if (k[i].hp > 0) {
					alive.push(i);
				}
			}
			if (alive.length === 0) {
				break;
			}
			i = alive[random(alive.length)];
			dmg = foe.dmg + random(Math.floor(foe.dmg / 2) + 1);
			if (defend[i]) {
				dmg = Math.ceil(dmg / 2);
			}
			k[i].hp -= dmg;
			lln('`4    '+fd+'`4 strikes '+T('{'+KNIGHTS[i].n+'}', '`4')+' for '+dmg+(defend[i] ? ' (guarded)' : '')+'.');
			if (k[i].hp <= 0) {
				will = Math.max(0, will - 15);
				lln('`@    '+T('{'+KNIGHTS[i].n+'}', '`@')+' falls! The others\' hearts waver. (Will -15)');
			}
		}
		if (k[0].hp <= 0 && k[1].hp <= 0 && k[2].hp <= 0) {
			return 'lose';
		}
		will = Math.min(WILL_MAX, will + 8);
	}
}

/* ====================================================================== */
/* EXPLORING                                                               */
/* ====================================================================== */

function explore() {
	var ch = CHAPTERS[cRec.chapter];
	var guardian = cRec.progress >= WINS_TO_GUARDIAN;
	var foe;
	var res;
	var g;
	var e;
	var ore;

	header(ch.name);
	if (cRec.explored) {
		say('{Hikaru}, {Umi} and {Fuu} are fast asleep by the campfire. {Mokona} is standing guard over the three, sort of. Tomorrow.');
		sln('');
		pressKey();
		return;
	}
	if (player.forest_fights < 1) {
		say('You are too tired to travel. (Exploring costs 1 forest fight.)');
		sln('');
		pressKey();
		return;
	}
	say(ch.intro, '`7');
	lln('`2  Progress here: `0'+Math.min(cRec.progress, WINS_TO_GUARDIAN)+'`2 of '+WINS_TO_GUARDIAN+
		(guardian ? '   `%The '+(cRec.chapter === LAST ? 'final battle' : 'trial')+' awaits!' : ''));
	sln('');
	if (!askYN('`2  Set out? `8(1 forest fight)`2')) {
		sclrscr();
		return;
	}
	addStat('forest_fights', -1);
	cRec.explored = true;
	saveAll();
	sln('');
	if (guardian) {
		foe = ch.guardian;
		say(foe.intro, '`%');
	}
	else {
		foe = ch.foes[random(ch.foes.length)];
		say(capFirst(T(foe.disp))+' blocks the path!', '`4');
	}
	res = battle(foe);
	sln('');
	if (res === 'win') {
		cRec.wins += 1;
		g = forestReward(FOREST_GOLD, guardian ? (cRec.chapter === LAST ? 4.0 : 2.5) : 1.0 + cRec.chapter * 0.1);
		e = forestReward(FOREST_EXP, guardian ? (cRec.chapter === LAST ? 4.0 : 2.5) : 1.0 + cRec.chapter * 0.1);
		addStat('gold', g);
		addStat('exp', e);
		ore = guardian ? 4 : random(3);
		cRec.ore += ore;
		if (guardian) {
			say(foe.win, '`!');
			if (ch.rune) {
				cRec.runes |= ch.rune;
				addHope(5);
				log_line('  `%'+player.name+' `2and the Magic Knights awakened the Rune-God `%'+(ch.rune === 1 ? 'Selece' : ch.rune === 2 ? 'Windam' : 'Rayearth')+'`2!');
			}
			if (cRec.chapter === LAST) {
				cRec.zagato += 1;
				addHope(15);
				log_line('  `%'+player.name+' `2and the Magic Knights defeated `9Zagato`2! Hope returns to `#Cephiro`2.');
				sln('');
				say('The Magic Knights are sent home in a flash of light... and summoned back again, because Cephiro still needs the Magic Knights. The Rune-Gods return to slumber, waiting to be called once more.', '`8');
				cRec.chapter = 1;
				cRec.runes = 0;
			}
			else {
				cRec.chapter += 1;
				sln('');
				lln('`%     ONWARD TO: '+CHAPTERS[cRec.chapter].name.toUpperCase());
			}
			cRec.progress = 0;
		}
		else {
			cRec.progress += 1;
			addHope(1);
			say('The knights catch a breath and grin at each other. Another step forward.', '`!');
		}
		lln('`%     VICTORY! '+pretty_int(g)+' GOLD AND '+pretty_int(e)+' EXPERIENCE'+(ore > 0 ? ', AND '+ore+' ESCUDO ORE!' : '!'));
	}
	else if (res === 'flee') {
		say('{Umi} grabs everyone\'s hands. "RUN!" You live to try again tomorrow.', '`6');
	}
	else {
		player.hp = Math.max(1, Math.floor(player.hp / 2));
		say('The knights fall. {Mokona} puffs up and spits out a magic gate, and everyone tumbles through it to safety, battered.', '`4');
		lln('`4     YOU LOSE HALF YOUR HIT POINTS (now '+player.hp+').');
	}
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* PRESEA'S FORGE, THE CASTLE, MOKONA                                      */
/* ====================================================================== */

function forge() {
	var need;
	var cost;

	header('Presea\'s Workshop');
	say('Weapons hang on every wall. {Presea}, the master smith, looks up from the anvil with a confident smile.');
	sln('');
	lln('`2  Escudo weapons: level `0'+cRec.escudo+'`2 of '+MAX_ESCUDO+'   (sword +`0'+(cRec.escudo * 3)+'`2, spells +`0'+(cRec.escudo * 2)+'`2)');
	lln('`2  Escudo ore: `0'+cRec.ore);
	sln('');
	if (cRec.escudo >= MAX_ESCUDO) {
		say('"These weapons are as strong as escudo can be. Now they grow only with your hearts."', '`0');
		sln('');
		pressKey();
		return;
	}
	need = (cRec.escudo + 1) * 3;
	cost = Math.max(10, Math.round(FOREST_GOLD[lvl() - 1] * 0.4 * (cRec.escudo + 1)));
	lln('`2  The next level needs `0'+need+'`2 escudo ore and `0'+pretty_int(cost)+'`2 gold.');
	sln('');
	if (cRec.ore < need) {
		say('"Bring me more escudo. Monsters in Cephiro sometimes carry it, and the guardians always do."', '`0');
		sln('');
		pressKey();
		return;
	}
	if (player.gold < cost) {
		say('"I don\'t work for free. Even for Magic Knights."', '`0');
		sln('');
		pressKey();
		return;
	}
	if (!askYN('`2  Have '+T('{Presea}')+' forge?')) {
		sclrscr();
		return;
	}
	cRec.ore -= need;
	addStat('gold', -cost);
	cRec.escudo += 1;
	sln('');
	say('Sparks fly all night. In the morning, {Presea} hands each knight a weapon that hums with power. "A weapon of escudo grows with the heart of its wielder. Take care of it."', '`!');
	lln('`%     ESCUDO WEAPONS RISE TO LEVEL '+cRec.escudo+'!');
	saveAll();
	sln('');
	pressKey();
}

function castle() {
	var heal;

	header('The Castle of Cephiro');
	say('In a great hall of crystal, {Clef}, the master mage, who looks like a child and is over seven hundred years old, leans on a tall staff.');
	sln('');
	lln('`2  Cephiro\'s Hope: '+hopeBar()+' '+hopeWord());
	sln('');
	if (cRec.prayed) {
		say('"You have prayed already today. Go and rest. Hope needs rest too."', '`0');
		sln('');
		pressKey();
		return;
	}
	cRec.prayed = true;
	addHope(2);
	heal = Math.round(player.hp_max / 2);
	player.hp = Math.min(player.hp_max, player.hp + heal);
	say('"In Cephiro, the will of the heart is everything. Pray, and Cephiro will hear you."', '`0');
	sln('');
	say('You kneel with the knights. For a moment, the crystal walls glow, and the whole land seems to breathe a little easier.', '`!');
	lln('`%     CEPHIRO\'S HOPE +2 (now '+world.hope+'). YOU RECOVER HIT POINTS (now '+player.hp+').');
	saveAll();
	sln('');
	pressKey();
}

var mokonaGifts = [
	{text:'{Mokona} spits out a small pile of gold coins. Nobody asks where they came from.', gold:0.2},
	{text:'{Mokona} spits out a chunk of escudo ore! "Puu!"', ore:1},
	{text:'{Mokona} spits out a perfect cream puff. It is delicious. Somehow you feel stronger.', hp:true},
	{text:'{Mokona} bounces on your head for an hour. That is all. "Puu puu!"'},
	{text:'{Mokona} spits out an umbrella, a teacup and a very confused fish. {Umi} screams.', gold:0.1}
];

function mokona() {
	var m;
	var g;

	header('Mokona');
	say('A round white creature with a red jewel on the forehead bounces over. "Puu!" Nobody really knows what {Mokona} is.');
	sln('');
	if (cRec.mokona) {
		say('{Mokona} is asleep in {Hikaru}\'s lap, snoring tiny snores.');
		sln('');
		pressKey();
		return;
	}
	cRec.mokona = true;
	m = mokonaGifts[random(mokonaGifts.length)];
	say(m.text, '`0');
	if (m.gold) {
		g = forestReward(FOREST_GOLD, m.gold);
		addStat('gold', g);
		lln('`%     +'+pretty_int(g)+' GOLD');
	}
	if (m.ore) {
		cRec.ore += m.ore;
		lln('`%     +1 ESCUDO ORE');
	}
	if (m.hp) {
		player.hp = player.hp_max;
		lln('`%     YOUR HIT POINTS ARE FULLY RESTORED!');
	}
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* STATUS AND ABOUT                                                        */
/* ====================================================================== */

function runeList(bits) {
	return ((bits & 1) ? '`9Selece ' : '`8------ ')+((bits & 2) ? '`2Windam ' : '`8------ ')+((bits & 4) ? '`4Rayearth' : '`8--------');
}

function status() {
	var i;
	var r;
	var list = [];

	header('The Chronicle of Cephiro');
	lln('`2  Cephiro\'s Hope: '+hopeBar()+' '+hopeWord());
	lln('`2  It fades by `0'+HOPE_DECAY+'`2 a day. Victories add 1, prayers 2, Rune-Gods 5, Zagato 15.');
	sln('');
	lln('`2  You: `0'+CHAPTERS[cRec.chapter].name+'`2, escudo level `0'+cRec.escudo+'`2, ore `0'+cRec.ore+'`2, wins `0'+cRec.wins);
	lln('`2       Rune-Gods: '+runeList(cRec.runes)+'`2   Zagato defeated: `0'+cRec.zagato);
	sln('');
	for (i = 0; i < cFile.length; i++) {
		r = cFile.get(i);
		if (r.lrdrecord !== WORLD && r.name) {
			list.push({name:r.name, ch:r.chapter, w:r.wins, z:r.zagato, e:r.escudo});
		}
	}
	list.sort(function(a, b) {
		if (b.z !== a.z) {
			return b.z - a.z;
		}
		if (b.ch !== a.ch) {
			return b.ch - a.ch;
		}
		return b.w - a.w;
	});
	lln('`2  Guide:                 Journey                    Wins  Escudo  Zagato');
	if (list.length === 0) {
		lln('`8  (nobody yet)');
	}
	for (i = 0; i < list.length && i < 10; i++) {
		lln('`2  '+pad('`0'+list[i].name, 24)+pad('`7'+CHAPTERS[list[i].ch].name, 27)+pad('`0'+list[i].w, 6)+pad('`0'+list[i].e, 8)+'`0'+list[i].z);
	}
	sln('');
	pressKey();
}

function about() {
	header(cName+' '+cVersion);
	lln('`2  A Magic Knight Rayearth fan tribute for `%Silver Millennium BBS`2.');
	lln('`2  The story and its characters belong to their creators.');
	sln('');
	say('Explore once a day (1 forest fight). In battle you command all three Magic Knights each turn: Attack, cast a Spell ('+SPELL_COST+' Will), Defend (halves damage, +5 Will), or for Fuu, Heal everyone. Will refills 8 a turn and drops 15 when a knight falls. Water beats fire, fire beats wind, wind beats water.');
	say('Win '+WINS_TO_GUARDIAN+' battles in a region to face its trial. Awakened Rune-Gods give each knight a once-per-battle finishing strike. Bring escudo ore to Presea for stronger weapons. Defeat Zagato, and the journey begins again.');
	say('Cephiro\'s Hope is shared by every player. At '+HOPE_HIGH+' or more, everyone earns 25% more here. Below '+HOPE_LOW+', monsters grow stronger. Keep winning, and keep praying.');
	sln('');
	pressKey();
}

/* ---------------------------------------------------------------------- */
/* Main menu                                                               */
/* ---------------------------------------------------------------------- */

function mainMenu() {
	var ch;
	var redraw = true;
	var keys = 'EPCMRAVL?';

	while (true) {
		if (redraw) {
			sclrscr();
			sln('');
			lln('`#  \xB0\xB1\xB2\xDB `%C E P H I R O `#\xDB\xB2\xB1\xB0');
			lln('`7  A world of floating islands, where will is power.');
			lln('`2  Hope: '+hopeBar()+' '+hopeWord());
			lln('`2  Journey: `0'+CHAPTERS[cRec.chapter].name+'`2   Rune-Gods: '+runeList(cRec.runes));
			sln('');
			lln('`2    (`0E`2)xplore with the Magic Knights  '+(cRec.explored ? '`8(done today)' : '`8(1 forest fight)'));
			lln('`2    (`0P`2)resea\'s workshop: escudo weapons');
			lln('`2    (`0C`2)astle of Cephiro: pray with '+T('{Clef}')+'  '+(cRec.prayed ? '`8(done today)' : ''));
			lln('`2    (`0M`2)okona  '+(cRec.mokona ? '`8(done today)' : '`8(puu?)'));
			lln('`2    (`0R`2)ecord of the guides');
			lln('`2    (`0A`2)bout this place');
			lln('`2    (`0V`2)iew your stats');
			lln('`2    (`0L`2)eave');
			redraw = false;
		}
		sln('');
		lw('`2  Cephiro `8(? for menu)`2: ');
		do {
			ch = getkey().toUpperCase();
		} while (keys.indexOf(ch) === -1);
		lln('`0'+ch);
		redraw = true;
		switch (ch) {
			case 'E': explore(); break;
			case 'P': forge(); break;
			case 'C': castle(); break;
			case 'M': mokona(); break;
			case 'R': status(); break;
			case 'A': about(); break;
			case 'V': show_stats(); break;
			case '?': break;
			case 'L':
				sln('');
				say('A circle of light opens, and you step through it, back toward town.');
				sln('');
				pressKey();
				return;
		}
	}
}

function main() {
	cInit();
	foreground(2);
	background(0);
	sclrscr();
	sln('');
	say('In the town square, a light flashes and a voice calls out for help. The ground falls away, and you tumble through the sky into a world of floating islands.');
	if (firstVisit) {
		sln('');
		say('You land in a heap beside three girls in school uniforms: fiery {Hikaru}, proud {Umi}, and gentle {Fuu}, newly summoned from Tokyo to be the legendary Magic Knights. A small mage with a big staff looks you over. "Another one? Well. Someone has to guide the Magic Knights," says {Clef}.', '`0');
	}
	sln('');
	more_nomail();
	mainMenu();
	saveAll();
	cFile.file.close();
}

if (argc === 1 && argv[0] === 'INSTALL') {
	var install = {
		desc: cNameFancy
	};
	exit(0);
}
else {
	main();
	exit(0);
}
