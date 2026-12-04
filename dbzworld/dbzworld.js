'use strict';
/*
	The Dragon World - a Dragon Ball Z themed fan add-on for LORD JS
	(Synchronet's Legend of the Red Dragon v5). Written for Silver Millennium BBS, 2026.
	Dragon Ball Z and its characters belong to their creators; this is an unofficial fan tribute.

	  - Kame House            : train with the old master (1 forest fight, once a day)
	  - Capsule Corp          : gravity chamber training at 10x-300x (risk of injury)
	  - Korin Tower           : climb for a Senzu Bean (full heal, carried until eaten)
	  - World Tournament      : five-round tournament, once a day
	  - Dragon Radar          : search for the seven Dragon Balls and make a wish. A failed
	                            search is never just bad luck: friends distract you, thieves
	                            try to steal the balls you have, or an overpowered villain
	                            shows up holding one. Win and it is yours; lose and the villain
	                            takes one, some, or all of yours, depending on how badly you lost.
	  - Scouter               : read your power level
	  - Hall of Champions     : tournament titles and wishes granted

	Player data is kept in dbzworld.dat beside this script.
	Install from the LORD directory:  jsexec lord.js +IGM dbzworld/dbzworld.js
*/

var dbName = 'The Dragon World';
var dbNameFancy = '`6T`2he `6D`2ragon `6W`2orld `8(`6DBZ`8)';
var dbVersion = 'v1.1';

/* ---- Tunables ---- */
var GRAVITY_PER_DAY = 2;      // gravity chamber sessions per day
var RADAR_FIND_CHANCE = 40;   // percent chance a radar search finds a ball
var TOURNEY_FF_COST = 1;      // forest fights to enter the tournament

// Average forest-monster gold / experience for levels 1-12 (scales rewards to the game)
var FOREST_GOLD = [85, 196, 598, 1274, 3247, 6337, 12173, 23229, 34578, 54233, 147555, 350182];
var FOREST_EXP = [4, 11, 24, 45, 166, 441, 743, 3335, 8086, 13558, 27673, 71397];

var dbFile;
var dbRec;

var DragonWorld_Defs = [
	{prop:'lrdrecord', name:'LORD player record #', type:'SignedInteger', def:-1},
	{prop:'name', name:'Player name', type:'String:40', def:''},
	{prop:'day', name:'LORD day last visited', type:'Integer', def:123456},
	{prop:'trained', name:'Trained at Kame House today', type:'Boolean', def:false},
	{prop:'gravity', name:'Gravity sessions today', type:'SignedInteger8', def:0},
	{prop:'climbed', name:'Climbed Korin Tower today', type:'Boolean', def:false},
	{prop:'senzu', name:'Carrying a Senzu Bean', type:'Boolean', def:false},
	{prop:'tourney', name:'Entered the tournament today', type:'Boolean', def:false},
	{prop:'searched', name:'Used the Dragon Radar today', type:'Boolean', def:false},
	{prop:'balls', name:'Dragon Balls held (bit mask)', type:'SignedInteger16', def:0},
	{prop:'titles', name:'Tournaments won (lifetime)', type:'SignedInteger16', def:0},
	{prop:'wishes', name:'Wishes granted (lifetime)', type:'SignedInteger16', def:0}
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

/* ---- Characters in the radar scenes: names coloured by sex, no pronouns ---- */
var NAMES = {
	'Goku': '`9Goku', 'Gohan': '`9Gohan', 'ChiChi': '`#Chi-Chi', 'Bulma': '`#Bulma',
	'Krillin': '`9Krillin', 'Android18': '`#Android 18', 'Oolong': '`9Oolong', 'Puar': '`9Puar',
	'Yamcha': '`9Yamcha', 'Yajirobe': '`9Yajirobe', 'MrSatan': '`9Mr. Satan', 'Roshi': '`9Master Roshi',
	'Pilaf': '`9Emperor Pilaf', 'Mai': '`#Mai', 'Shu': '`9Shu', 'Launch': '`#Launch',
	'Raditz': '`9Raditz', 'Nappa': '`9Nappa', 'Vegeta': '`9Vegeta', 'Frieza': '`9Frieza',
	'Cell': '`9Cell', 'Buu': '`9Majin Buu', 'Broly': '`9Broly'
};

function T(text, after) {
	after = after || '`2';
	return String(text).replace(/\{([A-Za-z0-9]+)\}/g, function(m, n) {
		return NAMES[n] !== undefined ? NAMES[n] + after : m;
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

function header(title) {
	sclrscr();
	sln('');
	lln('  `6\xAF`$\xAF `%'+title+' `$\xAE`6\xAE');
	lln('`6  -=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-');
}

function saveAll() {
	player.put();
	dbRec.put();
}

function powerLevel() {
	return Math.max(1, player.str * 10 + player.def * 6 + player.hp_max * 2 + player.level * 50);
}

function ballCount() {
	var n = 0;
	var i;
	for (i = 0; i < 7; i++) {
		if (dbRec.balls & (1 << i)) {
			n++;
		}
	}
	return n;
}

function ballList() {
	var i;
	var s = '';
	for (i = 0; i < 7; i++) {
		s += (dbRec.balls & (1 << i)) ? '`$'+(i + 1)+'\xFE ' : '`8'+(i + 1)+'\xFA ';
	}
	return s;
}

/* ---------------------------------------------------------------------- */
/* Data                                                                    */
/* ---------------------------------------------------------------------- */

function newDay() {
	dbRec.day = state.days;
	dbRec.trained = false;
	dbRec.gravity = 0;
	dbRec.climbed = false;
	dbRec.tourney = false;
	dbRec.searched = false;
}

function dbInit() {
	var i;
	var r;
	var found = false;

	dbFile = new RecordFile(js.exec_dir+'dbzworld.dat', DragonWorld_Defs);
	js.on_exit('dbFile.locks.forEach(function(x) {dbFile.unLock(x); dbFile.file.close()});');

	for (i = 0; i < dbFile.length; i++) {
		r = dbFile.get(i);
		if (r.lrdrecord === player.Record) {
			dbRec = r;
			found = true;
			break;
		}
	}
	if (!found) {
		dbRec = dbFile.new();
		dbRec.lrdrecord = player.Record;
		dbRec.name = '';
		newDay();
	}
	if (dbRec.name === null) {
		dbRec.name = '';
	}
	// A new character took over this player slot: start them fresh.
	if (found && dbRec.name !== '' && dbRec.name !== player.name) {
		dbRec.senzu = false;
		dbRec.balls = 0;
		dbRec.titles = 0;
		dbRec.wishes = 0;
		newDay();
	}
	dbRec.name = player.name;
	if (dbRec.day !== state.days) {
		newDay();
	}
	dbRec.put();
}

/* ---------------------------------------------------------------------- */
/* Places                                                                  */
/* ---------------------------------------------------------------------- */

function eatSenzu(inFight) {
	if (!dbRec.senzu) {
		lln('`2  You pat your pockets. No Senzu Bean.');
		return false;
	}
	dbRec.senzu = false;
	player.hp = player.hp_max;
	lln('`0  You crunch the Senzu Bean. `%Your strength comes roaring back!');
	lln('`%     YOUR HIT POINTS ARE FULLY RESTORED!');
	if (!inFight) {
		saveAll();
	}
	return true;
}

function kameHouse() {
	var roll;

	header('Kame House');
	lln('`2  A little pink house sits alone on a tiny island ringed with palm');
	lln('`2  trees. An old man in sunglasses and a turtle shell squints at you.');
	sln('');
	if (dbRec.trained) {
		lln('`0  "Back again? Even the Turtle Hermit needs his afternoon nap.');
		lln('`0   Come back tomorrow, kid."');
		sln('');
		pressKey();
		return;
	}
	if (player.forest_fights < 1) {
		lln('`0  "You look exhausted. Rest up and come back tomorrow."');
		sln('');
		pressKey();
		return;
	}
	lln('`0  "So you want to train with Master Roshi? It\'ll cost you a day of');
	lln('`0   hard work." `2(1 forest fight)');
	sln('');
	if (!askYN('`2  Train with the old master?')) {
		sclrscr();
		return;
	}
	addStat('forest_fights', -1);
	dbRec.trained = true;
	sln('');
	roll = random(4);
	if (roll === 0) {
		lln('`2  You deliver milk across the countryside with a heavy turtle shell');
		lln('`2  strapped to your back. Your legs burn. Your will grows.');
		addStat('def', 2);
		sln('');
		lln('`%     YOU GAIN 2 DEFENSE!');
	}
	else if (roll === 1) {
		lln('`2  You plow a field with your bare hands while Roshi reads a magazine');
		lln('`2  in a deck chair.');
		addStat('str', 2);
		sln('');
		lln('`%     YOU GAIN 2 STRENGTH!');
	}
	else if (roll === 2) {
		lln('`2  "Work hard, study well, eat and sleep plenty. That is the Turtle');
		lln('`2   Hermit way." You feel calmer and more confident.');
		addStat('cha', 2);
		addStat('def', 1);
		sln('');
		lln('`%     YOU GAIN 2 CHARM AND 1 DEFENSE!');
	}
	else {
		lln('`2  Roshi plants his feet and cups his hands. "Watch closely!" A blue');
		lln('`2  beam blasts out across the ocean. You try it yourself... and almost');
		lln('`2  manage a spark.');
		addStat('exp', forestReward(FOREST_EXP, 0.5));
		addStat('str', 1);
		sln('');
		lln('`%     YOU GAIN 1 STRENGTH AND SOME EXPERIENCE!');
	}
	saveAll();
	sln('');
	pressKey();
}

function capsuleCorp() {
	var ch;
	var cost;
	var gain;
	var risk;
	var levels = {
		'1': {name:'10x', cost:1, gain:1, risk:0},
		'2': {name:'50x', cost:1, gain:Math.ceil(lvl() / 3), risk:10},
		'3': {name:'100x', cost:2, gain:Math.ceil(lvl() / 2), risk:25},
		'4': {name:'300x', cost:3, gain:lvl(), risk:50}
	};
	var g;

	header('Capsule Corporation - Gravity Chamber');
	lln('`2  A round white dome on the Capsule Corp lawn hums with power. A');
	lln('`2  blue-haired genius waves you over without looking up from her tablet.');
	sln('');
	if (dbRec.gravity >= GRAVITY_PER_DAY) {
		lln('`0  "The chamber\'s cooling down. Some of us have to rebuild it every');
		lln('`0   time a certain prince breaks it. Tomorrow!"');
		sln('');
		pressKey();
		return;
	}
	lln('`0  "Pick a setting. Higher gravity, faster gains... if you can take it."');
	sln('');
	lln('`2    (`01`2) `%10x  `2- 1 forest fight,  +1 strength, safe');
	lln('`2    (`02`2) `%50x  `2- 1 forest fight,  +'+levels['2'].gain+' strength, 10% injury risk');
	lln('`2    (`03`2) `%100x `2- 2 forest fights, +'+levels['3'].gain+' strength and defense, 25% risk');
	lln('`2    (`04`2) `%300x `2- 3 forest fights, +'+levels['4'].gain+' strength and defense, 50% risk');
	lln('`2    (`0L`2) Leave');
	sln('');
	lln('`2  Forest fights left: `0'+player.forest_fights+'`2    Sessions left today: `0'+(GRAVITY_PER_DAY - dbRec.gravity));
	ch = choose('`2  Setting: ', '1234L');
	if (ch === 'L') {
		sclrscr();
		return;
	}
	g = levels[ch];
	cost = g.cost;
	gain = g.gain;
	risk = g.risk;
	if (player.forest_fights < cost) {
		sln('');
		lln('`0  "You don\'t have the energy for that. Try something lighter."');
		sln('');
		pressKey();
		return;
	}
	addStat('forest_fights', -cost);
	dbRec.gravity += 1;
	sln('');
	lw('`7  The door seals. The floor presses up at you at `%'+g.name+'`7 gravity');
	slow('.....', 250);
	sln('');
	sln('');
	if (random(100) < risk) {
		player.hp = Math.max(1, Math.floor(player.hp / 2));
		lln('`4  Your knees buckle and you hit the floor hard. The robots drag you out.');
		lln('`4  "Should\'ve started lower," she sighs, patching you up.');
		sln('');
		lln('`4     YOU LOSE HALF YOUR HIT POINTS, AND GAIN NOTHING.');
	}
	else {
		addStat('str', gain);
		if (ch === '3' || ch === '4') {
			addStat('def', gain);
			lln('`2  Sweat pours off you, but you stay on your feet the whole session.');
			sln('');
			lln('`%     YOU GAIN '+gain+' STRENGTH AND '+gain+' DEFENSE!');
		}
		else {
			lln('`2  You push through rep after rep until the timer chimes.');
			sln('');
			lln('`%     YOU GAIN '+gain+' STRENGTH!');
		}
	}
	saveAll();
	sln('');
	pressKey();
}

function korinTower() {
	header('Korin Tower');
	lln('`2  A white tower rises out of the forest and disappears into the');
	lln('`2  clouds. At the top, they say, lives a cat who grows magic beans.');
	sln('');
	if (dbRec.climbed) {
		lln('`2  Your arms are still shaking from this morning\'s climb. Tomorrow.');
		sln('');
		pressKey();
		return;
	}
	if (!askYN('`2  Climb the tower?')) {
		sclrscr();
		return;
	}
	dbRec.climbed = true;
	sln('');
	lw('`7  You climb hand over hand for hours');
	slow('........', 250);
	sln('');
	sln('');
	if (dbRec.senzu) {
		lln('`0  The old white cat leans on his staff. "You already have a bean.');
		lln('`0   Greed is the enemy of training." He tosses you a few gold coins');
		lln('`0   for the effort instead.');
		addStat('gold', forestReward(FOREST_GOLD, 0.5));
	}
	else if (random(10) === 0) {
		lln('`0  A chubby swordsman is sitting on the bag of beans, chewing. "Sorry,');
		lln('`0   they\'re gone." Korin rolls his eyes. "Come back tomorrow."');
	}
	else {
		dbRec.senzu = true;
		lln('`0  "You climbed all the way up here? Fine." The cat drops a single');
		lln('`0   small bean into your palm. "Eat it when you really need it."');
		sln('');
		lln('`%     YOU RECEIVE A SENZU BEAN!');
		lln('`2  (Eat it from the main menu, or during a tournament fight, to fully heal.)');
	}
	saveAll();
	sln('');
	pressKey();
}

var opponents = [
	{name:'Yamcha', hp:0.5, hit:[6, 11], line:'"Wolf Fang Fist!"'},
	{name:'Krillin', hp:0.65, hit:[7, 13], line:'"Destructo Disc!"'},
	{name:'Tien Shinhan', hp:0.8, hit:[8, 16], line:'"Tri-Beam!"'},
	{name:'Piccolo', hp:0.95, hit:[10, 18], line:'"Special Beam Cannon!"'}
];
var finals = [
	{name:'Vegeta', line:'"Galick Gun!"'},
	{name:'Frieza', line:'"Death Beam!"'},
	{name:'Perfect Cell', line:'"Solar Kamehameha!"'},
	{name:'Majin Buu', line:'"Candy Beam!"'}
];

// One fight. Returns true if the player wins.
var lastFightLeft = 1;     // fraction of the opponent's stamina left when the last fight ended
var lastFightForfeit = false;

function fight(opp, round) {
	var oMax = Math.max(10, Math.round(player.hp_max * opp.hp));
	var oHp = oMax;
	var kiUsed = false;
	var ch;
	var hit;
	var keys;

	sln('');
	lastFightLeft = 1;
	lastFightForfeit = false;
	if (opp.field) {
		lln('`2  `%'+player.name+' `2vs. `%'+opp.name+'`2!');
	}
	else {
		lln('`2  Round `0'+round+'`2: `%'+player.name+' `2vs. `%'+opp.name+'`2!');
	}
	while (true) {
		sln('');
		lln('`2  You: `0'+player.hp+'`2/`0'+player.hp_max+'`2 HP    '+opp.name+': `0'+Math.max(0, oHp)+'`2 of `0'+oMax);
		keys = 'AF';
		lw('`2  (`0A`2)ttack');
		if (!kiUsed) {
			lw(', (`0K`2)i blast');
			keys += 'K';
		}
		if (dbRec.senzu) {
			lw(', (`0S`2)enzu Bean');
			keys += 'S';
		}
		ch = choose('`2, (`0F`2)orfeit: ', keys);
		if (ch === 'F') {
			lastFightForfeit = true;
			lastFightLeft = Math.max(0, oHp) / oMax;
			lln(opp.field ? '`2  You break away and fly off as fast as you can.' : '`2  You step out of the ring. The crowd groans.');
			return false;
		}
		if (ch === 'S') {
			eatSenzu(true);
		}
		else if (ch === 'K') {
			kiUsed = true;
			hit = Math.round(oMax * (45 + random(26)) / 100 / (opp.tough || 1));
			lln('`%  You cup your hands and unleash everything you have! `2It hits for `0'+hit+'`2!');
			oHp -= hit;
		}
		else {
			hit = Math.max(1, Math.round(oMax * (12 + random(19)) / 100 / (opp.tough || 1)));
			if (random(10) === 0) {
				hit *= 2;
				lln('`%  A blur of fists! `2You hit for `0'+hit+'`2 damage!');
			}
			else {
				lln('`2  You land a solid blow for `0'+hit+'`2 damage!');
			}
			oHp -= hit;
		}
		if (oHp <= 0) {
			lastFightLeft = 0;
			lln(opp.field ? '`!  '+opp.name+' crashes into the ground and stays down!' : '`!  '+opp.name+' goes flying out of the ring! You win the round!');
			return true;
		}
		hit = Math.max(1, Math.round(player.hp_max * (opp.hit[0] + random(opp.hit[1] - opp.hit[0] + 1)) / 100));
		if (random(5) === 0) {
			lln('`4  '+opp.name+' shouts '+opp.line+' `4You take `@'+(hit * 2)+'`4 damage!');
			hit *= 2;
		}
		else {
			lln('`4  '+opp.name+' strikes you for `@'+hit+'`4 damage!');
		}
		player.hp -= hit;
		if (player.hp <= 0) {
			player.hp = 1;
			lastFightLeft = Math.max(0, oHp) / oMax;
			lln(opp.field ? '`4  You slam into the rocks, and everything goes dark.' : '`4  You crash to the mat and the referee counts to ten. You\'re out.');
			return false;
		}
	}
}

function tournament() {
	var round;
	var won = true;
	var fin;
	var gold;
	var exp;
	var prize = 0;

	header('The World Martial Arts Tournament');
	lln('`2  Crowds pack the stands around the great stone ring. An announcer');
	lln('`2  in sunglasses grips his microphone, ready for the next fighter.');
	sln('');
	if (dbRec.tourney) {
		lln('`0  "You already fought today! Come back for tomorrow\'s bracket!"');
		sln('');
		pressKey();
		return;
	}
	if (player.forest_fights < TOURNEY_FF_COST) {
		lln('`2  You are too tired to compete. Rest and come back tomorrow.');
		sln('');
		pressKey();
		return;
	}
	if (player.hp < 1) {
		lln('`2  You are in no shape to fight.');
		sln('');
		pressKey();
		return;
	}
	lln('`2  Entry costs `0'+TOURNEY_FF_COST+'`2 forest fight. Five rounds stand between you and');
	lln('`2  the title. Your hit points do not recover between rounds, but nobody');
	lln('`2  dies in this ring. You get one Ki blast per round.');
	sln('');
	if (!askYN('`2  Enter the tournament?')) {
		sclrscr();
		return;
	}
	addStat('forest_fights', -TOURNEY_FF_COST);
	dbRec.tourney = true;
	saveAll();

	fin = finals[random(finals.length)];
	for (round = 1; round <= 5 && won; round++) {
		if (round <= 4) {
			won = fight(opponents[round - 1], round);
		}
		else {
			sln('');
			lln('`%  The sky darkens. `4'+fin.name+'`% steps into the ring for the final!');
			won = fight({name:fin.name, hp:1.2, hit:[11, 20], line:fin.line}, round);
		}
		if (won) {
			prize += forestReward(FOREST_GOLD, 0.15);
			if (round < 5) {
				pressKey(true);
			}
		}
	}
	sln('');
	if (won) {
		gold = forestReward(FOREST_GOLD, 1.5);
		exp = forestReward(FOREST_EXP, 1.5);
		addStat('gold', gold + prize);
		addStat('exp', exp);
		dbRec.titles += 1;
		lln('`%  "AND THE NEW WORLD CHAMPION IS... `0'+player.name+'`%!"');
		sln('');
		lln('`%     YOU WIN '+pretty_int(gold + prize)+' GOLD AND '+pretty_int(exp)+' EXPERIENCE!');
		log_line('  `%'+player.name+' `2won the `6World Martial Arts Tournament`2, defeating `4'+fin.name+'`2!');
	}
	else if (prize > 0) {
		addStat('gold', prize);
		lln('`2  You leave the arena with `$'+pretty_int(prize)+'`2 gold in round prizes.');
	}
	else {
		lln('`2  Better luck in tomorrow\'s bracket.');
	}
	saveAll();
	sln('');
	pressKey();
}

function shenron() {
	var ch;
	var amt;

	sln('');
	lln('`0  The seven balls begin to pulse with light. The sky turns black.');
	wait(800);
	lln('`0  A colossal green dragon uncoils into the heavens, eyes blazing red.');
	sln('');
	lln('`@  "I AM THE ETERNAL DRAGON. I SHALL GRANT YOU ONE WISH. SPEAK."');
	sln('');
	lln('`2    (`0G`2) A mountain of gold   - `$'+pretty_int(forestReward(FOREST_GOLD, 25))+'`2 gold, give or take');
	lln('`2    (`0S`2) Unmatched strength   - `0+'+(lvl() * 3)+'`2 strength');
	lln('`2    (`0D`2) An unbreakable body  - `0+'+(lvl() * 3)+'`2 defense');
	lln('`2    (`0V`2) Boundless vitality   - `0+'+(lvl() * 5)+'`2 max hit points');
	sln('');
	ch = choose('`2  Your wish: ', 'GSDV');
	sln('');
	if (ch === 'G') {
		amt = forestReward(FOREST_GOLD, 25);
		addStat('gold', amt);
		lln('`@  "YOUR WISH HAS BEEN GRANTED."`% Gold rains from the sky: '+pretty_int(amt)+' pieces!');
	}
	else if (ch === 'S') {
		addStat('str', lvl() * 3);
		lln('`@  "YOUR WISH HAS BEEN GRANTED."`% Power surges through you: +'+(lvl() * 3)+' strength!');
	}
	else if (ch === 'D') {
		addStat('def', lvl() * 3);
		lln('`@  "YOUR WISH HAS BEEN GRANTED."`% Your skin feels like steel: +'+(lvl() * 3)+' defense!');
	}
	else {
		addStat('hp_max', lvl() * 5);
		addStat('hp', lvl() * 5);
		lln('`@  "YOUR WISH HAS BEEN GRANTED."`% Life floods your body: +'+(lvl() * 5)+' max hit points!');
	}
	sln('');
	lln('`0  The dragon vanishes. The seven balls rise into the sky and scatter');
	lln('`0  across the world, turning to stone for another year... or at least');
	lln('`0  until tomorrow\'s search.');
	dbRec.balls = 0;
	dbRec.wishes += 1;
	log_line('  `%'+player.name+' `2gathered all seven `6Dragon Balls `2and summoned the Eternal Dragon!');
}

function radar() {
	var missing = [];
	var i;
	var b;

	header('The Dragon Radar');
	lln('`2  The little round device beeps as you click it on. Glowing dots');
	lln('`2  blink across a green grid.');
	sln('');
	lln('`2  Your Dragon Balls: '+ballList());
	sln('');
	if (dbRec.searched) {
		lln('`2  The battery is flat. It will recharge by tomorrow.');
		sln('');
		pressKey();
		return;
	}
	if (!askYN('`2  Follow the signal?')) {
		sclrscr();
		return;
	}
	dbRec.searched = true;
	sln('');
	lw('`7  You follow the blips across mountains and deserts');
	slow('......', 250);
	sln('');
	sln('');
	for (i = 0; i < 7; i++) {
		if (!(dbRec.balls & (1 << i))) {
			missing.push(i);
		}
	}
	if (missing.length > 0 && random(100) < RADAR_FIND_CHANCE) {
		b = missing[random(missing.length)];
		dbRec.balls |= (1 << b);
		lln('`0  Half buried in the sand, an orange ball glows with `$'+(b + 1)+'`0 red star'+(b === 0 ? '' : 's')+'!');
		sln('');
		lln('`%     YOU FOUND THE '+(b + 1)+'-STAR DRAGON BALL!  ('+ballCount()+' of 7)');
		if (ballCount() === 7) {
			saveAll();
			pressKey(true);
			shenron();
		}
	}
	else {
		radarMishap();
	}
	saveAll();
	sln('');
	pressKey();
}

/* ---- When the radar search goes wrong ---- */

var RADAR_DISTRACT = 45;   // of failed searches: percent that are distractions
var RADAR_THIEF = 25;      // ...percent that are thieves (the rest are villain fights)

var distractions = [
	'{ChiChi} marches up, grabs you by the ear, and drags you off. "Enough flying around after magic balls! You have homework!" You spend the day on math problems.',
	'{Goku} drops out of the sky with a grin. "Hey! Want to spar? Actually, let\'s eat first." A mountain of empty bowls later, the blip on the radar is long gone.',
	'You finally spot an orange ball glowing in the grass... and it sprouts legs. {Oolong} changes back, howling with laughter, and runs off before you can catch the little pig.',
	'{MrSatan} lands a helicopter right on top of the signal, poses for a crowd of reporters, and announces that the World Champion will find the Dragon Ball personally. The crowd tramples everything.',
	'{Yajirobe} offers to help you search, eats your entire packed lunch while you are not looking, and wanders off. You are too hungry to keep going.',
	'The radar beeps twice and dies. You call {Bulma}, who sighs. "You left it on all night again, didn\'t you? Bring it back and I\'ll charge it."',
	'{Krillin} begs for help picking out a present for {Android18}. Somehow the whole day disappears into shopping, and nothing is ever good enough.',
	'A giant dinosaur steps squarely on the radar. It still works, but by the time you have dug it out of the mud, the blip has wandered off.',
	'{Gohan} is out searching too, and the two of you spend the afternoon chasing the same blip in circles... from opposite sides of a mountain.',
	'{Launch} sneezes, turns blonde, and opens fire at everything in sight, you included. You spend the rest of the day hiding behind a boulder.'
];

var thieves = [
	{intro:'A ridiculous walking robot stomps out of the trees. In the cockpit sit {Pilaf}, {Mai} and {Shu}. "The Dragon Balls belong to the future ruler of the world! Hand them over!"',
	 grab:'A mechanical claw snatches the @ right out of your hands, and the robot clanks away at top speed.',
	 back:'You catch the robot in three seconds flat and pull it apart like a toy. {Pilaf} throws a tantrum in the wreckage while you take the @ back.',
	 gone:'The robot launches a smoke bomb and vanishes. Somewhere, {Pilaf} cackles about world domination.',
	 none:'{Shu} searches your pockets and finds nothing but lint. {Pilaf} stamps on the cockpit floor in a fury, and the robot stomps off again.'},
	{intro:'A desert bandit on a hover-bike screams out of a dust cloud: {Yamcha}, back in the bandit days, with {Puar} riding along. "Your money or your capsules!"',
	 grab:'{Puar} turns into a bat, swoops down, and carries off the @. {Yamcha} roars away with a whoop.',
	 back:'You run the hover-bike down. {Yamcha} takes one look at a pretty girl in a nearby village, freezes up completely, and you take the @ back without a fight.',
	 gone:'The bike vanishes into the dunes. All that is left is a cloud of sand and a distant "Wolf Fang Fist!"',
	 none:'{Yamcha} finds no balls and no money. {Puar} offers you a mint, apologetically, and {Yamcha} and {Puar} roar off.'},
	{intro:'A squad of Red Ribbon Army soldiers surrounds you, rifles raised. Their commander points at your bag. "By order of the Red Ribbon Army: all Dragon Balls are confiscated!"',
	 grab:'In the confusion, a soldier grabs the @ and the whole squad runs for their truck.',
	 back:'You catch the truck, flip it onto its back, and calmly pick the @ out of the wreckage.',
	 gone:'The truck reaches an airship, and the airship disappears into the clouds.',
	 none:'The soldiers search you and find nothing. The commander grumbles into a radio and the squad marches off.'}
];

var villains = [
	{name:'Raditz', minLvl:1, hp:1.15, tough:1.45, hit:[11, 18], line:'"Double Sunday!"',
	 intro:'A long-haired Saiyan in armor lands in a crater ahead of you, a Dragon Ball tucked under one arm. {Raditz} sneers. "A weakling, here? Come and take it, if you dare."'},
	{name:'Nappa', minLvl:2, hp:1.25, tough:1.5, hit:[11, 18], line:'"Bomber DX!"',
	 intro:'A huge bald Saiyan cracks both knuckles, tossing a Dragon Ball from hand to hand. {Nappa} laughs. "Vegeta, can I play with this one first?"'},
	{name:'Vegeta', minLvl:4, hp:1.35, tough:1.55, hit:[12, 19], line:'"Galick Gun!"',
	 intro:'{Vegeta} stands on a cliff, arms folded, a Dragon Ball at the Saiyan Prince\'s feet. "The Dragon Balls are mine. Kneel, or be destroyed."'},
	{name:'Frieza', minLvl:6, hp:1.45, tough:1.6, hit:[12, 19], line:'"Death Beam!"',
	 intro:'A hover-pod glides down. {Frieza} smiles politely, a Dragon Ball resting in one small purple hand. "How rude of you to interrupt my collection."'},
	{name:'Cell', minLvl:8, hp:1.5, tough:1.62, hit:[12, 20], line:'"Kamehameha!"',
	 intro:'{Cell} lands lightly beside the glowing ball. "Perfect timing. I was hoping for a warm-up before my tournament."'},
	{name:'Majin Buu', minLvl:9, hp:1.55, tough:1.65, hit:[13, 20], line:'"Turn into chocolate!"',
	 intro:'{Buu} is bouncing a Dragon Ball like a toy. "Buu found shiny ball! You want? Then play with Buu!"'},
	{name:'Broly', minLvl:11, hp:1.65, tough:1.7, hit:[13, 21], line:'"Eraser Cannon!"',
	 intro:'The ground shakes. A towering Saiyan with a green aura crushes boulders underfoot, a Dragon Ball clenched in one fist. {Broly} only growls.'}
];

function heldBalls() {
	var a = [];
	var i;
	for (i = 0; i < 7; i++) {
		if (dbRec.balls & (1 << i)) {
			a.push(i);
		}
	}
	return a;
}

function missingBalls() {
	var a = [];
	var i;
	for (i = 0; i < 7; i++) {
		if (!(dbRec.balls & (1 << i))) {
			a.push(i);
		}
	}
	return a;
}

function ballName(b) {
	return (b + 1)+'-star Dragon Ball';
}

function radarMishap() {
	var r = random(100);
	if (r < RADAR_DISTRACT) {
		say(distractions[random(distractions.length)]);
		sln('');
		lln('`8  (No Dragon Ball today.)');
	}
	else if (r < RADAR_DISTRACT + RADAR_THIEF) {
		radarThief();
	}
	else {
		radarVillain();
	}
}

function radarThief() {
	var t = thieves[random(thieves.length)];
	var held = heldBalls();
	var b;
	var chance;

	say(t.intro, '`6');
	sln('');
	if (held.length === 0) {
		say(t.none);
		sln('');
		lln('`8  (You had nothing to steal. No Dragon Ball today, either.)');
		return;
	}
	b = held[random(held.length)];
	say(t.grab.replace('@', ballName(b)), '`4');
	dbRec.balls &= ~(1 << b);
	sln('');
	chance = clamp(35 + Math.floor(player.cha / 4) + lvl() * 2, 20, 85);
	if (!askYN('`2  Give chase? `8('+chance+'% chance)`2')) {
		sln('');
		lln('`4     THE '+ballName(b).toUpperCase()+' IS GONE.  (You have '+ballCount()+' of 7.)');
		return;
	}
	sln('');
	if (random(100) < chance) {
		dbRec.balls |= (1 << b);
		say(t.back.replace('@', ballName(b)), '`!');
		lln('`%     YOU GET THE '+ballName(b).toUpperCase()+' BACK!');
	}
	else {
		say(t.gone);
		lln('`4     THE '+ballName(b).toUpperCase()+' IS GONE.  (You have '+ballCount()+' of 7.)');
	}
}

function radarVillain() {
	var pool = [];
	var v;
	var i;
	var won;
	var held;
	var lose;
	var taken = [];
	var b;
	var e;

	for (i = 0; i < villains.length; i++) {
		if (villains[i].minLvl <= lvl()) {
			pool.push(villains[i]);
		}
	}
	// Usually one of the strongest villains you can meet; sometimes a weaker one
	v = pool[Math.max(0, pool.length - 1 - random(3))];
	say(v.intro, '`4');
	sln('');
	lln('`2  This one is far stronger than anyone in the tournament. Win, and the');
	lln('`2  Dragon Ball is yours. Lose, and you may lose some of your own, or all');
	lln('`2  of them, depending on how badly you lose.');
	lln('`2  Your hit points: `0'+player.hp+'`2 of `0'+player.hp_max+(dbRec.senzu ? '`2   (you have a Senzu Bean)' : '`2   (no Senzu Bean)'));
	sln('');
	if (!askYN('`2  Fight '+T('{'+(v.name === 'Majin Buu' ? 'Buu' : v.name)+'}')+'?')) {
		sln('');
		say('You decide to live to fight another day, and fly off at full speed. A mocking laugh follows you for miles.', '`6');
		lln('`8  (No Dragon Ball today, but you keep the ones you have.)');
		return;
	}
	won = fight({name:v.name, hp:v.hp, hit:v.hit, line:v.line, tough:v.tough, field:true}, 0);
	sln('');
	if (won) {
		e = forestReward(FOREST_EXP, 1.5);
		addStat('exp', e);
		held = missingBalls();
		b = held[random(held.length)];
		dbRec.balls |= (1 << b);
		say('Against all odds, you win! The '+ballName(b)+' rolls out of the villain\'s grip and into your hands.', '`!');
		lln('`%     YOU WIN THE '+ballName(b).toUpperCase()+'!  ('+ballCount()+' of 7)  +'+pretty_int(e)+' EXPERIENCE');
		log_line('  `%'+player.name+' `2defeated `%'+v.name+' `2and took a `6Dragon Ball`2!');
		if (ballCount() === 7) {
			saveAll();
			pressKey(true);
			shenron();
		}
		return;
	}
	held = heldBalls();
	if (held.length === 0) {
		say('Lying in the dirt, you hear the villain laugh. "Not even a single Dragon Ball? Pathetic." At least there was nothing to take.', '`4');
		return;
	}
	// How badly did it go? The more stamina the villain had left, the more is taken.
	if (lastFightForfeit || lastFightLeft <= 0.33) {
		lose = 1;
		say(lastFightForfeit ? 'You got away, but not cleanly. One Dragon Ball tumbled out of your bag as you fled.' :
			'It was close, so close. The villain staggers over, bruised and furious, and takes one Dragon Ball as a trophy.', '`4');
	}
	else if (lastFightLeft <= 0.7) {
		lose = Math.ceil(held.length / 2);
		say('The villain shakes off the fight, rummages through your bag, and takes half your Dragon Balls.', '`4');
	}
	else {
		lose = held.length;
		say('You barely left a scratch. The villain laughs, empties your bag, and flies off with every Dragon Ball you had.', '`@');
	}
	for (i = 0; i < lose; i++) {
		b = held.splice(random(held.length), 1)[0];
		dbRec.balls &= ~(1 << b);
		taken.push(b + 1);
	}
	lln('`4     LOST: '+taken.sort().join('-star, ')+'-star.  (You have '+ballCount()+' of 7.)');
	if (lose >= 3) {
		log_line('  `%'+v.name+' `4beat `%'+player.name+' `4and stole '+lose+' `6Dragon Balls`4!');
	}
}

function scouter() {
	var pl = powerLevel();

	header('Scouter Reading');
	lln('`2  You clip a green-lensed scouter over your eye. Numbers race across');
	lln('`2  the glass...');
	sln('');
	lln('`2  Power level: `%'+pretty_int(pl));
	sln('');
	if (pl > 9000) {
		lln('`@  The scouter sparks and cracks. `%"IT\'S OVER 9000!"');
	}
	else if (pl > 4000) {
		lln('`0  An elite warrior. Most of this realm would tremble.');
	}
	else if (pl > 1000) {
		lln('`0  Respectable. You could give a Saiyan scout a real fight.');
	}
	else {
		lln('`0  A fighter with potential. Keep training.');
	}
	sln('');
	lln('`2  Senzu Bean: '+(dbRec.senzu ? '`0yes' : '`8none')+'`2    Dragon Balls: '+ballList());
	lln('`2  Tournament titles: `0'+dbRec.titles+'`2    Wishes granted: `0'+dbRec.wishes);
	sln('');
	pressKey();
}

function hall() {
	var list = [];
	var i;
	var r;

	header('Hall of Champions');
	for (i = 0; i < dbFile.length; i++) {
		r = dbFile.get(i);
		if (r.name && (r.titles > 0 || r.wishes > 0)) {
			list.push({name:r.name, titles:r.titles, wishes:r.wishes});
		}
	}
	list.sort(function(a, b) {
		return (b.titles - a.titles) || (b.wishes - a.wishes);
	});
	if (list.length === 0) {
		lln('`2  The trophy case is empty. Be the first champion!');
	}
	else {
		lln('`2  Name                      Titles   Wishes');
		for (i = 0; i < list.length && i < 15; i++) {
			lln('`2  `0'+list[i].name+'`2'+new Array(Math.max(1, 27 - list[i].name.replace(/`./g, '').length)).join(' ')+
				'`0'+list[i].titles+new Array(Math.max(1, 10 - String(list[i].titles).length)).join(' ')+list[i].wishes);
		}
	}
	sln('');
	pressKey();
}

function about() {
	header(dbName+' '+dbVersion);
	lln('`2  A Dragon Ball Z fan tribute written for `%Silver Millennium BBS`2.');
	lln('`2  Dragon Ball Z and its characters belong to their creators.');
	sln('');
	lln('`2  Each day: train once at Kame House, use the gravity chamber up to');
	lln('`2  `0'+GRAVITY_PER_DAY+'`2 times, climb Korin Tower once, enter the tournament once, and');
	lln('`2  search for one Dragon Ball. Collect all seven to make a wish.');
	sln('');
	lln('`2  The radar finds a ball '+RADAR_FIND_CHANCE+'% of the time. Otherwise, something happens:');
	lln('`2  a friend distracts you, thieves try to steal a ball you already have');
	lln('`2  (chase them to get it back), or an overpowered villain appears holding');
	lln('`2  one. Beat the villain to win it. Lose, and the villain takes one, half,');
	lln('`2  or all of your balls, depending on how close the fight was.');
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
	var keys = 'KCTWDPEHAVL?';

	while (true) {
		if (redraw) {
			sclrscr();
			sln('');
			lln('`6  \xC9\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xBB');
			lln('`6  \xBA   `$T H E   D R A G O N   W O R L D   `8(DBZ)`6     \xBA');
			lln('`6  \xC8\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xCD\xBC');
			lln('`7  A yellow cloud drops you at the edge of a world of martial artists,');
			lln('`7  flying warriors and legends of seven magic orbs.');
			sln('');
			lln('`2    (`0K`2)ame House               '+(dbRec.trained ? '`8(done today)' : ''));
			lln('`2    (`0C`2)apsule Corp gravity     `8('+(GRAVITY_PER_DAY - dbRec.gravity)+' left today)');
			lln('`2    (`0T`2)he Korin Tower          '+(dbRec.climbed ? '`8(done today)' : ''));
			lln('`2    (`0W`2)orld Tournament         '+(dbRec.tourney ? '`8(done today)' : ''));
			lln('`2    (`0D`2)ragon Radar             `8('+ballCount()+' of 7 balls)'+(dbRec.searched ? ' (done today)' : ''));
			lln('`2    (`0P`2)ower level (scouter)');
			if (dbRec.senzu) {
				lln('`2    (`0E`2)at your Senzu Bean');
			}
			lln('`2    (`0H`2)all of Champions');
			lln('`2    (`0A`2)bout this place');
			lln('`2    (`0V`2)iew your stats');
			lln('`2    (`0L`2)eave');
			redraw = false;
		}
		sln('');
		lw('`2  The Dragon World `8(? for menu)`2: ');
		do {
			ch = getkey().toUpperCase();
		} while (keys.indexOf(ch) === -1);
		lln('`0'+ch);
		redraw = true;
		switch (ch) {
			case 'K': kameHouse(); break;
			case 'C': capsuleCorp(); break;
			case 'T': korinTower(); break;
			case 'W': tournament(); break;
			case 'D': radar(); break;
			case 'P': scouter(); break;
			case 'E':
				sln('');
				eatSenzu(false);
				sln('');
				pressKey();
				break;
			case 'H': hall(); break;
			case 'A': about(); break;
			case 'V': show_stats(); break;
			case '?': break;
			case 'L':
				sln('');
				lln('`2  You whistle, and the little yellow cloud carries you back to town.');
				sln('');
				pressKey();
				return;
		}
	}
}

function main() {
	dbInit();
	foreground(2);
	background(0);
	sclrscr();
	sln('');
	lln('`2  Behind the stables you find a small capsule lying in the grass. You');
	lln('`2  press the button on top. POP! In a puff of smoke, a little yellow');
	lln('`2  cloud appears and waits for you to hop on.');
	sln('');
	lw('`7  You fly off over the clouds');
	slow('.......', 250);
	sln('');
	sln('');
	more_nomail();
	mainMenu();
	saveAll();
	dbFile.file.close();
}

if (argc === 1 && argv[0] === 'INSTALL') {
	var install = {
		desc: dbNameFancy
	};
	exit(0);
}
else {
	main();
	exit(0);
}
