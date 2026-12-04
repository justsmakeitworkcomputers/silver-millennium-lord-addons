'use strict';
/*
	The Masaki Shrine - a Tenchi Muyo! themed fan add-on for LORD JS
	(Synchronet's Legend of the Red Dragon v5). Written for Silver Millennium BBS, 2026.
	Tenchi Muyo! and its characters belong to their creators; this is an unofficial fan tribute.

	Three ways to play, each feeding the others:
	  - Episodes      : one story episode a day, with choices. Later episodes need
	                    friendships from the house or victories in space.
	  - Ryo-Ohki      : turn-based space battles against five bounty hunters and Kagato.
	                    Washu upgrades the ship for gold.
	  - Masaki house  : spend the day with a housemate to build friendship; Washu's lab
	                    experiments; something chaotic happens every day.

	Character text uses names instead of pronouns. Women's names show in pink, men's in blue.
	Player data is kept in masaki.dat beside this script.
	Install from the LORD directory:  jsexec lord.js +IGM masaki/masaki.js
*/

var msName = 'The Masaki Shrine';
var msNameFancy = '`#T`5he `#M`5asaki `#S`5hrine `8(`5Tenchi Muyo`8)';
var msVersion = 'v1.0';

/* ---- Tunables ---- */
var BATTLES_PER_DAY = 3;      // Ryo-Ohki sorties per day (1 forest fight each)
var MAX_UPGRADE = 5;          // highest level for each ship system

var FOREST_GOLD = [85, 196, 598, 1274, 3247, 6337, 12173, 23229, 34578, 54233, 147555, 350182];
var FOREST_EXP = [4, 11, 24, 45, 166, 441, 743, 3335, 8086, 13558, 27673, 71397];

/* ---- Characters (no pronouns anywhere; names are coloured by sex) ---- */
var PINK = '`#';
var BLUE = '`9';
var NAMES = {
	'Ryoko': PINK, 'Ayeka': PINK, 'Sasami': PINK, 'Washu': PINK, 'Mihoshi': PINK, 'Kiyone': PINK,
	'Ryo-Ohki': PINK, 'Tenchi': BLUE, 'Katsuhito': BLUE, 'Nobuyuki': BLUE, 'Kagato': BLUE
};

// Housemates you can spend the day with. likes: 1 spar, 2 cook/garden, 3 talk, 4 help with work
var mates = [
	{name:'Ryoko', likes:1, gift:'str', giftText:'{Ryoko} shows you a trick for putting real power behind a punch.'},
	{name:'Ayeka', likes:3, gift:'cha', giftText:'{Ayeka} teaches you the manners of the Jurai royal court.'},
	{name:'Sasami', likes:2, gift:'hp', giftText:'{Sasami} cooks you a feast that mends every bruise.'},
	{name:'Washu', likes:4, gift:'exp', giftText:'{Washu} downloads a little "genius" straight into your brain. Ouch.'},
	{name:'Mihoshi', likes:3, gift:'gem', giftText:'{Mihoshi} trips, and a gem falls out of a Galaxy Police evidence bag. "Oops! Keep it?"'},
	{name:'Kiyone', likes:1, gift:'def', giftText:'{Kiyone} drills you in Galaxy Police defensive tactics.'},
	{name:'Tenchi', likes:2, gift:'ff', giftText:'{Tenchi} takes over your chores so you have time for one more trip to the forest.'}
];
var ACTIVITIES = ['', 'Spar together', 'Cook or garden together', 'Talk and stargaze', 'Help with work'];

var msFile;
var msRec;

var Masaki_Defs = [
	{prop:'lrdrecord', name:'LORD player record #', type:'SignedInteger', def:-1},
	{prop:'name', name:'Player name', type:'String:40', def:''},
	{prop:'day', name:'LORD day last visited', type:'Integer', def:123456},
	{prop:'ep_today', name:'Played an episode today', type:'Boolean', def:false},
	{prop:'episode', name:'Next episode (0-6)', type:'SignedInteger8', def:0},
	{prop:'season', name:'Season', type:'SignedInteger8', def:1},
	{prop:'battles', name:'Sorties today', type:'SignedInteger8', def:0},
	{prop:'hull', name:'Ship hull level', type:'SignedInteger8', def:0},
	{prop:'laser', name:'Ship laser level', type:'SignedInteger8', def:0},
	{prop:'shield', name:'Ship shield level', type:'SignedInteger8', def:0},
	{prop:'engine', name:'Ship engine level', type:'SignedInteger8', def:0},
	{prop:'tier', name:'Highest bounty hunter beaten (0-6)', type:'SignedInteger8', def:0},
	{prop:'kagato', name:'Times Kagato beaten', type:'SignedInteger16', def:0},
	{prop:'house_today', name:'Spent time at the house today', type:'Boolean', def:false},
	{prop:'lab_today', name:'Did a lab experiment today', type:'Boolean', def:false},
	{prop:'chaos_today', name:'Saw today\'s house chaos', type:'Boolean', def:false},
	{prop:'flags', name:'Story flags', type:'SignedInteger', def:0},
	{prop:'f0', name:'Friendship: Ryoko', type:'SignedInteger16', def:0},
	{prop:'f1', name:'Friendship: Ayeka', type:'SignedInteger16', def:0},
	{prop:'f2', name:'Friendship: Sasami', type:'SignedInteger16', def:0},
	{prop:'f3', name:'Friendship: Washu', type:'SignedInteger16', def:0},
	{prop:'f4', name:'Friendship: Mihoshi', type:'SignedInteger16', def:0},
	{prop:'f5', name:'Friendship: Kiyone', type:'SignedInteger16', def:0},
	{prop:'f6', name:'Friendship: Tenchi', type:'SignedInteger16', def:0}
];

// Story flags
var F_RYOKO = 1;       // freed Ryoko from the cave
var F_AYEKA = 2;       // Ayeka moved in
var F_LAB = 4;         // found Washu's lab
var F_POLICE = 8;      // Mihoshi and Kiyone moved in
var F_SHIP = 16;       // Ryo-Ohki will fly for you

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

function seasonMult() {
	return Math.min(2, 1 + (msRec.season - 1) * 0.25);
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

// Replace {Name} with the coloured name, then return to the colour given (default green)
function T(text, after) {
	after = after || '`2';
	return String(text).replace(/\{([A-Za-z-]+)\}/g, function(m, n) {
		if (NAMES[n] !== undefined) {
			return NAMES[n] + n + after;
		}
		return m;
	});
}

// Visible length of a string with LORD colour codes
function vlen(str) {
	return String(str).replace(/`./g, '').length;
}

// Print text indented 2 spaces, word-wrapped to fit an 80-column screen
function say(text, color, width) {
	var words;
	var line = '';
	var i;
	color = color || '`2';
	width = width || 76;
	words = T(text, color).split(' ');
	for (i = 0; i < words.length; i++) {
		if (line !== '' && vlen(line) + 1 + vlen(words[i]) > width) {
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
	lln('  `5\xFE `%'+T(title, '`%')+' `5\xFE');
	lln('`5  -=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-');
}

function saveAll() {
	player.put();
	msRec.put();
}

function fr(i) {
	return msRec['f'+i];
}

function addFr(i, amt) {
	msRec['f'+i] = clamp(msRec['f'+i] + amt, 0, 100);
}

function frWord(v) {
	if (v >= 50) {
		return '`#family';
	}
	if (v >= 25) {
		return '`5close friend';
	}
	if (v >= 10) {
		return '`0friend';
	}
	if (v >= 1) {
		return '`2acquaintance';
	}
	return '`8stranger';
}

function hasFlag(f) {
	return (msRec.flags & f) !== 0;
}

function setFlag(f) {
	msRec.flags = msRec.flags | f;
}

function mateIndex(name) {
	var i;
	for (i = 0; i < mates.length; i++) {
		if (mates[i].name === name) {
			return i;
		}
	}
	return -1;
}

/* ---------------------------------------------------------------------- */
/* Data                                                                    */
/* ---------------------------------------------------------------------- */

function newDay() {
	msRec.day = state.days;
	msRec.ep_today = false;
	msRec.battles = 0;
	msRec.house_today = false;
	msRec.lab_today = false;
	msRec.chaos_today = false;
}

function freshStart() {
	var i;
	msRec.episode = 0;
	msRec.season = 1;
	msRec.hull = 0;
	msRec.laser = 0;
	msRec.shield = 0;
	msRec.engine = 0;
	msRec.tier = 0;
	msRec.kagato = 0;
	msRec.flags = 0;
	for (i = 0; i < mates.length; i++) {
		msRec['f'+i] = 0;
	}
}

function msInit() {
	var i;
	var r;
	var found = false;

	msFile = new RecordFile(js.exec_dir+'masaki.dat', Masaki_Defs);
	js.on_exit('msFile.locks.forEach(function(x) {msFile.unLock(x); msFile.file.close()});');

	for (i = 0; i < msFile.length; i++) {
		r = msFile.get(i);
		if (r.lrdrecord === player.Record) {
			msRec = r;
			found = true;
			break;
		}
	}
	if (!found) {
		msRec = msFile.new();
		msRec.lrdrecord = player.Record;
		msRec.name = '';
		freshStart();
		newDay();
	}
	if (msRec.name === null) {
		msRec.name = '';
	}
	if (found && msRec.name !== '' && msRec.name !== player.name) {
		freshStart();
		newDay();
	}
	msRec.name = player.name;
	if (msRec.day !== state.days) {
		newDay();
	}
	msRec.put();
}

/* ====================================================================== */
/* EPISODES                                                                */
/* ====================================================================== */
/*
	Each episode is a small branching script. A node has text and choices.
	A choice may need something: {fr:['Ryoko', 10]}, {tier:2}, {cha:40}, {flag:F_LAB}.
	Effects (fx): gold / exp (multiples of a forest monster's reward), fr: [['Ryoko', 3], ...],
	str/def/cha/gem/hp, flag, news. Reaching a node with end:true finishes the episode.
*/
var episodes = [
	{title:'No Need for a Sealed Demon', nodes:{
		start:{text:['Behind the Masaki shrine, a cave is sealed with an old wooden gate. {Katsuhito},',
			'the shrine priest, warns everyone to stay out. {Tenchi} is already sneaking in.',
			'Inside, a rusted sword rests on a stone, humming faintly.'],
			choices:[
				{k:'D', t:'Draw the sword', go:'draw'},
				{k:'S', t:'Stop {Tenchi} and leave the cave sealed', go:'leave'},
				{k:'K', t:'Fetch {Katsuhito} first', go:'priest'}]},
		draw:{text:['You pull the sword free. The cave shakes. A figure with spiky cyan hair floats',
			'out of the dark, laughing. "Seven hundred years! Thanks, whoever you are."',
			'{Ryoko}, the space pirate, is free.'],
			choices:[
				{k:'F', t:'Fight {Ryoko}', go:'fight'},
				{k:'T', t:'Try to talk', go:'talk'}]},
		fight:{text:['{Ryoko} blasts the cave apart, but you hold your ground long enough for {Tenchi}',
			'to raise the sword. Grinning, {Ryoko} backs off. "You two are fun. I think I\'ll stay."'],
			end:true, fx:{exp:1, fr:[['Ryoko', 3], ['Tenchi', 2]], flag:F_RYOKO, str:1}},
		talk:{text:['"Where are you going to go?" you ask. {Ryoko} looks around at the stars through',
			'the broken cave roof and shrugs. "Here sounds good." A new housemate.'],
			end:true, fx:{exp:0.5, fr:[['Ryoko', 5]], flag:F_RYOKO, cha:1}},
		leave:{text:['You drag {Tenchi} out by the collar. {Katsuhito} nods approvingly and sends you',
			'both to sweep the shrine steps. Somewhere in the dark, something sighs.'],
			end:true, fx:{exp:0.5, fr:[['Tenchi', 2]], flag:F_RYOKO}},
		priest:{text:['{Katsuhito} sighs, picks up a wooden practice sword and walks into the cave.',
			'There is a flash, a lot of shouting, and {Katsuhito} walks out again with {Ryoko}',
			'trailing behind, sulking. "Fine. But I get the best room."'],
			end:true, fx:{exp:0.75, fr:[['Ryoko', 2], ['Tenchi', 1]], flag:F_RYOKO, def:1}}
	}},
	{title:'No Need for a Princess', nodes:{
		start:{text:['A huge wooden starship lands in the lake. Out steps {Ayeka}, First Princess of',
			'Jurai, searching for a lost brother. {Ryoko} takes one look and starts a fight.'],
			choices:[
				{k:'A', t:'Side with {Ayeka}', go:'ayeka'},
				{k:'R', t:'Side with {Ryoko}', go:'ryoko'},
				{k:'M', t:'Calm {Ryoko} and {Ayeka} down', go:'mediate', req:{cha:25}}]},
		ayeka:{text:['You stand beside {Ayeka}. {Ryoko} storms off in a huff, but {Ayeka} gives you a',
			'small, regal nod. The princess decides to stay "until matters are settled."'],
			end:true, fx:{exp:1, fr:[['Ayeka', 5], ['Ryoko', -2]], flag:F_AYEKA}},
		ryoko:{text:['You back {Ryoko}, and the princess\'s guardian logs fire a little too close.',
			'In the end {Ayeka}\'s ship sinks in the lake, and the princess has nowhere to go but',
			'the Masaki house. Awkward.'],
			end:true, fx:{exp:1, fr:[['Ryoko', 5], ['Ayeka', -1]], flag:F_AYEKA}},
		mediate:{text:['You step in between {Ryoko} and {Ayeka} and talk fast. Somehow it works. Both',
			'princess and pirate glare at you instead of each other, then agree on a truce.'],
			end:true, fx:{exp:1.5, fr:[['Ryoko', 3], ['Ayeka', 3]], flag:F_AYEKA, cha:2}}
	}},
	{title:'No Need for a Kitchen', nodes:{
		start:{text:['{Sasami} has arrived to look after {Ayeka}, with a little brown cabbit named',
			'{Ryo-Ohki} riding on one shoulder. Dinner is in an hour, and {Sasami} needs help.'],
			choices:[
				{k:'C', t:'Gather carrots from the field', go:'carrots'},
				{k:'F', t:'Go fishing in the lake', go:'fish'},
				{k:'S', t:'Sneak a taste of everything', go:'taste'}]},
		carrots:{text:['You pull an armful of carrots from {Tenchi}\'s field. {Ryo-Ohki} goes wild,',
			'squeaking with joy. {Sasami} laughs. "You made a friend! That one is a spaceship,',
			'you know." You are not sure if {Sasami} is joking.'],
			end:true, fx:{exp:0.75, fr:[['Sasami', 4], ['Tenchi', 1]], flag:F_SHIP, hp:1}},
		fish:{text:['You come back with three fish and a boot. {Sasami} cooks all of it, somehow,',
			'and it is the best meal you have had in months.'],
			end:true, fx:{exp:0.75, fr:[['Sasami', 3]], hp:1}},
		taste:{text:['You get caught with a spoon in every pot. {Sasami} puts you on dish duty.',
			'{Ryo-Ohki} watches you scrub, munching a carrot, unimpressed.'],
			end:true, fx:{exp:0.5, fr:[['Sasami', 1]], flag:F_SHIP}}
	}},
	{title:'No Need for a Genius', nodes:{
		start:{text:['A storage closet under the stairs has a door you have never noticed. Behind it',
			'is an impossible laboratory the size of a city, and a red-haired genius named {Washu}.',
			'"Ah, a test subject! I mean... a guest!"'],
			choices:[
				{k:'V', t:'Volunteer for an experiment', go:'volunteer'},
				{k:'H', t:'Offer to help with the research', go:'help', req:{fr:['Sasami', 5]}},
				{k:'R', t:'Run', go:'run'}]},
		volunteer:{text:['{Washu} straps you into a chair, presses a button, and you see colors that',
			'do not exist. When it stops, you feel... stronger? "Fascinating," says {Washu}.'],
			end:true, fx:{exp:1, fr:[['Washu', 5]], flag:F_LAB, str:2}},
		help:{text:['{Sasami} vouched for you, so {Washu} hands you a clipboard. Hours later, the',
			'two of you have a working plan to upgrade {Ryo-Ohki}\'s weapons. "You\'re not bad,"',
			'{Washu} says. "For a non-genius."'],
			end:true, fx:{exp:1.25, fr:[['Washu', 6], ['Sasami', 1]], flag:F_LAB}},
		run:{text:['You flee down a corridor that keeps getting longer. A robotic arm sets you back',
			'in the closet. {Washu}\'s voice echoes: "Come back any time! The door is always there."'],
			end:true, fx:{exp:0.5, fr:[['Washu', 2]], flag:F_LAB}}
	}},
	{title:'No Need for the Galaxy Police', nodes:{
		start:{text:['A Galaxy Police patrol ship crashes into the carrot field. Out tumbles {Mihoshi},',
			'cheerfully lost, chasing a bounty hunter who is now circling the house.'],
			choices:[
				{k:'R', t:'Launch {Ryo-Ohki} and drive the hunter off', go:'launch', req:{tier:1}},
				{k:'H', t:'Hide everyone in the house', go:'hide'},
				{k:'C', t:'Call for backup', go:'backup'}]},
		launch:{text:['You have flown {Ryo-Ohki} before, and it shows. The bounty hunter flees into',
			'space. {Mihoshi} files a glowing report and is assigned here "permanently". Partner',
			'{Kiyone} arrives the next day, looking tired already.'],
			end:true, fx:{exp:1.5, gold:1, fr:[['Mihoshi', 5], ['Kiyone', 3]], flag:F_POLICE}},
		hide:{text:['Everyone crams into {Washu}\'s lab while the hunter blasts the roof. {Mihoshi} falls',
			'asleep. Eventually the hunter gets bored and leaves. {Kiyone} arrives to collect',
			'{Mihoshi} and ends up staying too.'],
			end:true, fx:{exp:0.75, fr:[['Mihoshi', 3], ['Kiyone', 1]], flag:F_POLICE}},
		backup:{text:['Backup arrives: {Kiyone}, who takes one look at {Mihoshi}, groans, and chases the',
			'hunter off alone. "Thanks for the call," {Kiyone} says. "Really. Nobody ever calls."'],
			end:true, fx:{exp:1, fr:[['Kiyone', 5], ['Mihoshi', 2]], flag:F_POLICE}}
	}},
	{title:'No Need for a Festival', nodes:{
		start:{text:['The village summer festival lights up the night: lanterns, food stalls and',
			'fireworks over the lake. Everyone from the house wants to go with you.'],
			choices:[
				{k:'1', t:'Go with {Ryoko}', go:'w0'},
				{k:'2', t:'Go with {Ayeka}', go:'w1'},
				{k:'3', t:'Go with {Sasami}', go:'w2'},
				{k:'4', t:'Go with {Washu}', go:'w3'},
				{k:'5', t:'Go with {Mihoshi} and {Kiyone}', go:'w4'},
				{k:'6', t:'Go with {Tenchi}', go:'w6'},
				{k:'A', t:'Take everyone', go:'all', req:{cha:60}}]},
		w0:{text:['{Ryoko} wins every game stall prize by "accidentally" phasing through the walls.'], end:true, fx:{exp:0.75, fr:[['Ryoko', 6]]}},
		w1:{text:['{Ayeka} has never been to a village festival and is delighted by everything.'], end:true, fx:{exp:0.75, fr:[['Ayeka', 6]]}},
		w2:{text:['{Sasami} drags you to every food stall. {Ryo-Ohki} eats a whole bag of carrot candy.'], end:true, fx:{exp:0.75, fr:[['Sasami', 6]], hp:1}},
		w3:{text:['{Washu} improves the fireworks. The whole village will be talking about it for years.'], end:true, fx:{exp:0.75, fr:[['Washu', 6]]}},
		w4:{text:['{Mihoshi} wins the goldfish scooping game. {Kiyone} pays for the broken tank.'], end:true, fx:{exp:0.75, fr:[['Mihoshi', 4], ['Kiyone', 4]]}},
		w6:{text:['{Tenchi} finds the quiet spot on the hill with the best view of the fireworks.'], end:true, fx:{exp:0.75, fr:[['Tenchi', 6]]}},
		all:{text:['Somehow you keep the whole household together all night without a single',
			'explosion. Well, one explosion. The fireworks count.'],
			end:true, fx:{exp:1.5, fr:[['Ryoko', 2], ['Ayeka', 2], ['Sasami', 2], ['Washu', 2], ['Mihoshi', 2], ['Kiyone', 2], ['Tenchi', 2]], cha:2}}
	}},
	{title:'No Need for Kagato', nodes:{
		start:{text:['A black ship blots out the stars over the shrine. {Kagato}, the pirate who once',
			'controlled {Ryoko}, has come for the house, the lab and everyone in it.'],
			choices:[
				{k:'R', t:'Take {Ryo-Ohki} up to fight', go:'ship', req:{tier:5}},
				{k:'T', t:'Stand with {Tenchi} at the shrine', go:'shrine', req:{fr:['Tenchi', 25]}},
				{k:'S', t:'Surrender and wait for a chance', go:'wait'}]},
		ship:{text:['You have beaten every bounty hunter in the sector, and {Kagato} knows your name.',
			'The battle lights up the whole sky. When it ends, the black ship is drifting',
			'wreckage, and the house cheers so loudly the village hears it.'],
			end:true, fx:{exp:3, gold:3, fr:[['Ryoko', 5], ['Washu', 5], ['Tenchi', 5]], str:2, def:2, news:'saved the Masaki house from {Kagato}!'}},
		shrine:{text:['{Tenchi} raises the sword from the cave, and with you at {Tenchi}\'s side, the',
			'blade blazes with light. {Kagato} is thrown back into the sky and does not return.'],
			end:true, fx:{exp:2.5, gold:2, fr:[['Tenchi', 8], ['Ayeka', 3]], def:2, news:'stood with {Tenchi} and drove off {Kagato}!'}},
		wait:{text:['You are taken aboard the black ship with everyone else. In the end it is {Washu}',
			'who breaks you all out, muttering about "amateurs". You escape, but {Kagato} gets away.'],
			end:true, fx:{exp:1, fr:[['Washu', 3]]}}
	}}
];

function reqText(req) {
	if (!req) {
		return '';
	}
	if (req.fr) {
		return T('{'+req.fr[0]+'}', '`8')+' friendship '+req.fr[1];
	}
	if (req.tier) {
		return 'beat bounty hunter #'+req.tier+' in space';
	}
	if (req.cha) {
		return req.cha+' charm';
	}
	return 'something more';
}

function reqMet(req) {
	if (!req) {
		return true;
	}
	if (req.fr) {
		return fr(mateIndex(req.fr[0])) >= req.fr[1];
	}
	if (req.tier) {
		return msRec.tier >= req.tier;
	}
	if (req.cha) {
		return player.cha >= req.cha;
	}
	if (req.flag) {
		return hasFlag(req.flag);
	}
	return true;
}

function applyFx(fx) {
	var i;
	var g;
	var e;
	var mi;
	var m = seasonMult();

	if (!fx) {
		return;
	}
	sln('');
	if (fx.gold) {
		g = forestReward(FOREST_GOLD, fx.gold * m);
		addStat('gold', g);
		lln('`%     YOU RECEIVE '+pretty_int(g)+' GOLD!');
	}
	if (fx.exp) {
		e = forestReward(FOREST_EXP, fx.exp * m);
		addStat('exp', e);
		lln('`%     YOU GAIN '+pretty_int(e)+' EXPERIENCE!');
	}
	['str', 'def', 'cha'].forEach(function(s) {
		if (fx[s]) {
			addStat(s, fx[s]);
			lln('`%     YOU GAIN '+fx[s]+' '+{str:'STRENGTH', def:'DEFENSE', cha:'CHARM'}[s]+'!');
		}
	});
	if (fx.hp) {
		player.hp = Math.max(player.hp, player.hp_max);
		lln('`%     YOUR HIT POINTS ARE FULLY RESTORED!');
	}
	if (fx.fr) {
		for (i = 0; i < fx.fr.length; i++) {
			mi = mateIndex(fx.fr[i][0]);
			addFr(mi, fx.fr[i][1]);
			lln('`5     '+T('{'+fx.fr[i][0]+'}', '`5')+(fx.fr[i][1] >= 0 ? ': friendship +'+fx.fr[i][1] : ': friendship '+fx.fr[i][1]));
		}
	}
	if (fx.flag) {
		setFlag(fx.flag);
	}
	if (fx.news) {
		log_line('  `%'+player.name+' `2'+T(fx.news));
	}
}

function playEpisode() {
	var ep = episodes[msRec.episode];
	var node;
	var key = 'start';
	var i;
	var keys;
	var ch;
	var c;

	header('Episode '+(msRec.episode + 1)+': '+ep.title);
	if (msRec.season > 1) {
		lln('`8  (Season '+msRec.season+': rewards x'+seasonMult()+')');
	}
	if (msRec.ep_today) {
		say('Today\'s episode is over. Tune in tomorrow!');
		sln('');
		pressKey();
		return;
	}
	while (true) {
		node = ep.nodes[key];
		sln('');
		say(node.text.join(' '));
		if (node.end) {
			applyFx(node.fx);
			break;
		}
		sln('');
		keys = '';
		for (i = 0; i < node.choices.length; i++) {
			c = node.choices[i];
			if (reqMet(c.req)) {
				lln('`2    (`0'+c.k+'`2) '+T(c.t));
				keys += c.k;
			}
			else {
				lln('`8    ('+c.k+') '+T(c.t, '`8'));
				lln('`8        (needs '+reqText(c.req)+')');
			}
		}
		sln('');
		ch = choose('`2  What do you do? ', keys);
		for (i = 0; i < node.choices.length; i++) {
			if (node.choices[i].k === ch) {
				key = node.choices[i].go;
			}
		}
	}
	msRec.ep_today = true;
	msRec.episode += 1;
	if (msRec.episode >= episodes.length) {
		msRec.episode = 0;
		msRec.season = Math.min(99, msRec.season + 1);
		sln('');
		lln('`#  * SEASON FINALE! *  `2Season '+msRec.season+' starts tomorrow, with bigger rewards.');
	}
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* RYO-OHKI SPACE BATTLES                                                  */
/* ====================================================================== */

var hunters = [
	{name:'Space Pirate Raider', hull:104, dmg:[10, 17], acc:60, likes:'far', text:'A battered raider swings in, guns blazing.'},
	{name:'Bounty Hunter Nagi\'s Rival', hull:196, dmg:[13, 22], acc:65, likes:'close', text:'A sleek hunter ship dives straight at you.'},
	{name:'Mercenary Gunship', hull:299, dmg:[17, 28], acc:68, likes:'far', text:'A heavy gunship opens fire from long range.'},
	{name:'Twin Hunter Wing', hull:414, dmg:[21, 34], acc:72, likes:'close', text:'Two fighters weave in, trying to box you in.'},
	{name:'Royal Defector Cruiser', hull:541, dmg:[25, 41], acc:75, likes:'far', text:'A stolen Jurai cruiser powers its beam guns.'},
	{name:'Kagato\'s Black Ship', hull:713, dmg:[31, 48], acc:78, likes:'close', text:'{Kagato}\'s black ship fills the viewscreen.'}
];

function shipHullMax() {
	return 150 + msRec.hull * 50;
}

function shipBlock() {
	return 10 + msRec.shield * 8;	// percent of damage the shields stop
}

function laserDmg() {
	return [14 + msRec.laser * 6, 22 + msRec.laser * 8];
}

function upgradeCost(level) {
	return Math.max(100, Math.round(FOREST_GOLD[lvl() - 1] * (level + 1) * 1.2));
}

function battle() {
	var t;
	var foe;
	var fHull;
	var hull;
	var energy = 100;
	var range = 'far';
	var shieldsUp = false;
	var evading = false;
	var ch;
	var keys;
	var hit;
	var chance;
	var d;
	var won = false;
	var g;
	var e;

	header('Aboard Ryo-Ohki');
	if (!hasFlag(F_SHIP)) {
		say('{Ryo-Ohki} just nibbles a carrot and looks at you blankly. Maybe after you');
		say('get to know {Sasami} and the little cabbit better... (play the episodes)');
		sln('');
		pressKey();
		return;
	}
	if (msRec.battles >= BATTLES_PER_DAY) {
		say('{Ryo-Ohki} is curled up asleep in the carrot patch. Tomorrow.');
		sln('');
		pressKey();
		return;
	}
	if (player.forest_fights < 1) {
		say('You are too tired to fly. (Each sortie costs 1 forest fight.)');
		sln('');
		pressKey();
		return;
	}
	say('{Ryo-Ohki} squeaks and transforms into a crystal-spined starship. You climb in.');
	sln('');
	lln('`2  Ship: hull `0'+shipHullMax()+'`2, lasers `0'+laserDmg()[0]+'-'+laserDmg()[1]+'`2, shields stop `0'+shipBlock()+'%`2, engine `0'+msRec.engine);
	lln('`2  Sorties left today: `0'+(BATTLES_PER_DAY - msRec.battles)+'`2 (1 forest fight each)');
	sln('');
	lln('`2  Targets:');
	keys = 'L';
	for (t = 0; t < hunters.length; t++) {
		if (t <= msRec.tier) {
			lln('`2    (`0'+(t + 1)+'`2) '+T(hunters[t].name)+(t < msRec.tier ? ' `8(beaten)' : ' `@(next challenge)'));
			keys += String(t + 1);
		}
		else {
			lln('`8    ('+(t + 1)+') ????');
		}
	}
	lln('`2    (`0L`2) Land');
	ch = choose('`2  Target: ', keys);
	if (ch === 'L') {
		sclrscr();
		return;
	}
	t = parseInt(ch, 10) - 1;
	foe = hunters[t];
	addStat('forest_fights', -1);
	msRec.battles += 1;
	saveAll();
	fHull = foe.hull;
	hull = shipHullMax();
	sln('');
	say(foe.text, '`4');

	while (true) {
		sln('');
		lln('`2  Hull `0'+hull+'`2/`0'+shipHullMax()+'`2   Energy `0'+energy+'`2   Range: `%'+range.toUpperCase()+
			'`2   Enemy hull `0'+Math.max(0, fHull)+'`2/`0'+foe.hull);
		lln('`2  (`0F`2)ire lasers  (`0B`2)eam cannon `8[40 energy]`2  (`0S`2)hields up  (`0E`2)vade');
		lln('`2  (`0M`2)ove '+(range === 'far' ? 'in close' : 'out to range')+'  (`0R`2)etreat');
		ch = choose('`2  Order: ', 'FBSEMR');
		shieldsUp = false;
		evading = false;
		if (ch === 'R') {
			say('You break off and run for the moon. No reward, but {Ryo-Ohki} is safe.');
			break;
		}
		if (ch === 'B' && energy < 40) {
			lln('`4  Not enough energy! The cannon fizzles.');
		}
		else if (ch === 'F' || ch === 'B') {
			chance = range === 'close' ? 85 : 60;
			chance += msRec.engine * 2;
			if (random(100) < chance) {
				d = laserDmg();
				hit = d[0] + random(d[1] - d[0] + 1);
				if (ch === 'B') {
					hit = Math.round(hit * 2.5);
					energy -= 40;
					lln('`%  The beam cannon lances out and hits for `0'+hit+'`%!');
				}
				else {
					lln('`2  Lasers hit for `0'+hit+'`2 damage!');
				}
				fHull -= hit;
			}
			else {
				if (ch === 'B') {
					energy -= 40;
				}
				lln('`2  Your shot goes wide.');
			}
		}
		else if (ch === 'S') {
			shieldsUp = true;
			energy = Math.min(100, energy + 10);
			lln('`2  You pour power into the shields.');
		}
		else if (ch === 'E') {
			evading = true;
			energy = Math.min(100, energy + 20);
			say('{Ryo-Ohki} rolls and weaves, gathering energy.');
		}
		else if (ch === 'M') {
			range = range === 'far' ? 'close' : 'far';
			energy = Math.min(100, energy + 10);
			lln('`2  You swing the ship '+(range === 'close' ? 'in close.' : 'back out to range.'));
		}
		if (fHull <= 0) {
			won = true;
			break;
		}
		// Enemy turn
		chance = foe.acc - msRec.engine * 3 - (evading ? 35 : 0) + (range === 'close' ? 10 : 0);
		if (random(100) < chance) {
			hit = foe.dmg[0] + random(foe.dmg[1] - foe.dmg[0] + 1);
			if (range === foe.likes) {
				hit = Math.round(hit * 1.4);
			}
			hit = Math.round(hit * (100 - shipBlock() - (shieldsUp ? 45 : 0)) / 100);
			hit = Math.max(1, hit);
			hull -= hit;
			lln('`4  The enemy hits you for `@'+hit+'`4!'+(range === foe.likes ? ' `8(it fights best at '+foe.likes+' range)' : ''));
		}
		else {
			lln('`2  The enemy misses.');
		}
		energy = Math.min(100, energy + 5);
		if (hull <= 0) {
			sln('');
			say('{Ryo-Ohki}\'s hull cracks and the cabbit-ship tumbles back to Earth, smoking. You', '`4');
			say('crawl out of the crater bruised but alive. No reward this time.', '`4');
			player.hp = Math.max(1, Math.floor(player.hp / 2));
			break;
		}
	}
	if (won) {
		sln('');
		say('The '+foe.name+' breaks apart and limps away. Victory!', '`!');
		g = forestReward(FOREST_GOLD, (0.6 + 0.2 * t) * seasonMult());
		e = forestReward(FOREST_EXP, (0.5 + 0.2 * t) * seasonMult());
		addStat('gold', g);
		addStat('exp', e);
		lln('`%     THE GALAXY POLICE BOUNTY: '+pretty_int(g)+' GOLD AND '+pretty_int(e)+' EXPERIENCE!');
		if (t === msRec.tier && msRec.tier < hunters.length - 1) {
			msRec.tier += 1;
			lln('`#     A NEW, TOUGHER TARGET APPEARS ON THE SCANNER!');
		}
		if (t === hunters.length - 1) {
			msRec.kagato += 1;
			if (msRec.tier < hunters.length) {
				msRec.tier = hunters.length;
			}
			log_line('  `%'+player.name+' `2flew '+T('{Ryo-Ohki}')+' into battle and destroyed '+T('{Kagato}')+'\'s black ship!');
		}
	}
	saveAll();
	sln('');
	pressKey();
}

function upgrades() {
	var ch;
	var sys;
	var cost;
	var names = {H:'hull', W:'laser', S:'shield', E:'engine'};
	var keyOf = {hull:'H', laser:'W', shield:'S', engine:'E'};
	var label = {hull:'Hull plating', laser:'Weapons (lasers)', shield:'Shields', engine:'Engines'};

	while (true) {
		header('Washu\'s Ship Upgrades');
		if (!hasFlag(F_LAB)) {
			say('There is a closet under the stairs. Just a closet. (Find it in the episodes.)');
			sln('');
			pressKey();
			return;
		}
		if (!hasFlag(F_SHIP)) {
			say('"Upgrade what? You don\'t have a ship!" {Washu} says. (Meet {Ryo-Ohki} first.)');
			sln('');
			pressKey();
			return;
		}
		say('{Washu} cracks knuckles over a glowing console. "What shall the greatest');
		say('scientific genius in the universe improve today?"');
		sln('');
		['hull', 'laser', 'shield', 'engine'].forEach(function(s) {
			var lv = msRec[s];
			lln('`2    (`0'+keyOf[s]+'`2) '+label[s]+new Array(Math.max(2, 19 - label[s].length)).join(' ')+'level `0'+lv+'`2/'+MAX_UPGRADE+
				(lv < MAX_UPGRADE ? '   `$'+pretty_int(upgradeCost(lv))+'`2 gold' : '   `8maxed'));
		});
		lln('`2    (`0L`2) Leave the lab');
		sln('');
		lln('`2  You have `$'+pretty_int(player.gold)+'`2 gold.');
		ch = choose('`2  Upgrade: ', 'HWSEL');
		if (ch === 'L') {
			sclrscr();
			return;
		}
		sys = names[ch];
		sln('');
		if (msRec[sys] >= MAX_UPGRADE) {
			say('"Even I can\'t improve perfection," {Washu} says. Smugly.');
		}
		else {
			cost = upgradeCost(msRec[sys]);
			if (player.gold < cost) {
				say('"Genius isn\'t free," {Washu} says. You need `$'+pretty_int(cost)+'`2 gold.');
			}
			else {
				addStat('gold', -cost);
				msRec[sys] += 1;
				say('Sparks fly. {Ryo-Ohki} squeaks. '+label[sys]+' upgraded to level `0'+msRec[sys]+'`2!');
				saveAll();
			}
		}
		sln('');
		pressKey();
	}
}

/* ====================================================================== */
/* MASAKI HOUSE                                                            */
/* ====================================================================== */

function mateAvailable(i) {
	var n = mates[i].name;
	if (n === 'Ryoko') {
		return hasFlag(F_RYOKO);
	}
	if (n === 'Ayeka' || n === 'Sasami') {
		return hasFlag(F_AYEKA);
	}
	if (n === 'Washu') {
		return hasFlag(F_LAB);
	}
	if (n === 'Mihoshi' || n === 'Kiyone') {
		return hasFlag(F_POLICE);
	}
	return true;
}

var chaos = [
	{text:'{Ryoko} and {Ayeka} are fighting again. Half the roof is gone. You chip in for repairs.', gold:-0.2},
	{text:'{Mihoshi} tried to help with the laundry. Everything is pink now, including your armor.', cha:-1},
	{text:'One of {Washu}\'s experiments escaped and is eating the furniture. You catch it.', exp:0.3},
	{text:'{Ryo-Ohki} got into the carrot stores. {Sasami} is not amused, but you find a gem in the field.', gem:1},
	{text:'{Nobuyuki}, {Tenchi}\'s dad, brought home way too much takeout. You eat well.', hp:true},
	{text:'{Kiyone} is doing paperwork at the kitchen table and drafts you to help file reports.', exp:0.2},
	{text:'{Katsuhito} spots you and makes you sweep the 200 shrine steps. Good exercise, anyway.', def:1},
	{text:'It is a quiet day. Suspiciously quiet. Nobody knows why, and everyone is nervous.'}
];

function houseChaos() {
	var c;
	var amt;

	if (msRec.chaos_today) {
		return;
	}
	msRec.chaos_today = true;
	c = chaos[random(chaos.length)];
	sln('');
	lln('`#  Today at the Masaki house:');
	say(c.text);
	if (c.gold) {
		amt = Math.min(player.gold, Math.round(FOREST_GOLD[lvl() - 1] * -c.gold));
		addStat('gold', -amt);
		if (amt > 0) {
			lln('`4     YOU SPEND '+pretty_int(amt)+' GOLD.');
		}
	}
	if (c.cha) {
		addStat('cha', c.cha);
		lln('`4     YOU LOSE 1 CHARM. (It\'ll wash out. Probably.)');
	}
	if (c.exp) {
		amt = forestReward(FOREST_EXP, c.exp);
		addStat('exp', amt);
		lln('`%     YOU GAIN '+pretty_int(amt)+' EXPERIENCE.');
	}
	if (c.gem) {
		addStat('gem', c.gem);
		lln('`%     YOU FIND A GEM!');
	}
	if (c.hp) {
		player.hp = Math.max(player.hp, player.hp_max);
		lln('`%     YOUR HIT POINTS ARE FULLY RESTORED!');
	}
	if (c.def) {
		addStat('def', c.def);
		lln('`%     YOU GAIN 1 DEFENSE.');
	}
	saveAll();
}

function spendDay() {
	var i;
	var keys = 'L';
	var ch;
	var who;
	var act;
	var m;
	var gain;
	var amt;

	header('The Masaki House');
	houseChaos();
	sln('');
	if (msRec.house_today) {
		say('You have already spent today with someone. Tomorrow!');
		sln('');
		pressKey();
		return;
	}
	say('Who will you spend the day with?');
	sln('');
	for (i = 0; i < mates.length; i++) {
		if (mateAvailable(i)) {
			lln('`2    (`0'+(i + 1)+'`2) '+T('{'+mates[i].name+'}')+new Array(Math.max(2, 12 - mates[i].name.length)).join(' ')+frWord(fr(i)));
			keys += String(i + 1);
		}
		else {
			lln('`8    ('+(i + 1)+') ???          `8(not living here yet)');
		}
	}
	lln('`2    (`0L`2) Leave');
	sln('');
	ch = choose('`2  Choose: ', keys);
	if (ch === 'L') {
		sclrscr();
		return;
	}
	who = parseInt(ch, 10) - 1;
	m = mates[who];
	sln('');
	lln('`2  What do you do with '+T('{'+m.name+'}')+'?');
	for (i = 1; i <= 4; i++) {
		lln('`2    (`0'+i+'`2) '+ACTIVITIES[i]);
	}
	act = parseInt(choose('`2  Choose: ', '1234'), 10);
	sln('');
	msRec.house_today = true;
	if (act === m.likes) {
		gain = 4;
		say('{'+m.name+'} has a wonderful time. Exactly the right choice!');
	}
	else {
		gain = 2;
		say('{'+m.name+'} enjoys the company, if not the activity.');
	}
	addFr(who, gain);
	lln('`5     '+T('{'+m.name+'}', '`5')+': friendship +'+gain+' (now '+fr(who)+', '+frWord(fr(who))+'`5)');
	if (fr(who) >= 25) {
		sln('');
		say(m.giftText);
		if (m.gift === 'str' || m.gift === 'def' || m.gift === 'cha') {
			addStat(m.gift, 1);
			lln('`%     YOU GAIN 1 '+{str:'STRENGTH', def:'DEFENSE', cha:'CHARM'}[m.gift]+'!');
		}
		else if (m.gift === 'hp') {
			player.hp = Math.max(player.hp, player.hp_max);
			lln('`%     YOUR HIT POINTS ARE FULLY RESTORED!');
		}
		else if (m.gift === 'exp') {
			amt = forestReward(FOREST_EXP, 0.5);
			addStat('exp', amt);
			lln('`%     YOU GAIN '+pretty_int(amt)+' EXPERIENCE!');
		}
		else if (m.gift === 'gem') {
			if (random(2) === 0) {
				addStat('gem', 1);
				lln('`%     YOU RECEIVE A GEM!');
			}
			else {
				say('...and then {Mihoshi} remembers it is evidence and takes it back.');
			}
		}
		else if (m.gift === 'ff') {
			addStat('forest_fights', 1);
			lln('`%     YOU GAIN 1 FOREST FIGHT!');
		}
	}
	saveAll();
	sln('');
	pressKey();
}

function labExperiment() {
	var roll;

	header('Washu\'s Laboratory');
	if (!hasFlag(F_LAB)) {
		say('There is a closet under the stairs. Just a closet. (Find it in the episodes.)');
		sln('');
		pressKey();
		return;
	}
	if (msRec.lab_today) {
		say('{Washu} waves you off. "Come back tomorrow. The last test subject is still glowing."');
		sln('');
		pressKey();
		return;
	}
	say('"A volunteer! How wonderful," {Washu} says, already strapping you in. "This');
	say('is perfectly safe. Probably. Seventy percent sure."');
	sln('');
	if (!askYN('`2  Let '+T('{Washu}')+' experiment on you?')) {
		sclrscr();
		return;
	}
	msRec.lab_today = true;
	sln('');
	lw('`7  Lights flash and machines whir');
	slow('......', 250);
	sln('');
	sln('');
	roll = random(10);
	if (roll < 2) {
		addStat('str', 2);
		say('Your muscles tingle. "Hm, increased muscle density," {Washu} notes.');
		lln('`%     YOU GAIN 2 STRENGTH!');
	}
	else if (roll < 4) {
		addStat('def', 2);
		say('Your skin feels tougher. "Nice. Like a turtle," {Washu} says.');
		lln('`%     YOU GAIN 2 DEFENSE!');
	}
	else if (roll < 5) {
		addStat('hp_max', 3);
		addStat('hp', 3);
		say('You feel more alive than ever. {Washu} looks genuinely surprised.');
		lln('`%     YOU GAIN 3 MAXIMUM HIT POINTS!');
	}
	else if (roll < 7) {
		addStat('cha', 2);
		say('You start to sparkle. Literally. "Side effect," {Washu} shrugs. People seem to like it.');
		lln('`%     YOU GAIN 2 CHARM!');
	}
	else if (roll < 9) {
		player.hp = Math.max(1, Math.floor(player.hp / 2));
		say('BOOM. You wake up on the ceiling. "Data is data!" {Washu} calls cheerfully.', '`4');
		lln('`4     YOU LOSE HALF YOUR HIT POINTS.');
	}
	else {
		addStat('cha', -2);
		say('You grow cat ears for an hour. {Ryo-Ohki} is delighted. Everyone else is not.', '`4');
		lln('`4     YOU LOSE 2 CHARM.');
	}
	saveAll();
	sln('');
	pressKey();
}

function friendships() {
	var i;

	header('Friendships');
	for (i = 0; i < mates.length; i++) {
		if (mateAvailable(i)) {
			lln('`2  '+T('{'+mates[i].name+'}')+new Array(Math.max(2, 12 - mates[i].name.length)).join(' ')+
				'`0'+fr(i)+new Array(Math.max(2, 6 - String(fr(i)).length)).join(' ')+frWord(fr(i))+
				'  `8(likes: '+ACTIVITIES[mates[i].likes].toLowerCase()+')');
		}
	}
	sln('');
	lln('`2  Episode `0'+(msRec.episode + 1)+'`2 of `0'+episodes.length+'`2, season `0'+msRec.season+
		'`2.  Bounty hunters beaten: `0'+Math.min(msRec.tier, 6)+'`2 of 6.  '+T('{Kagato}')+' beaten: `0'+msRec.kagato);
	lln('`2  Close friends (25+) give you a gift when you spend the day together.');
	sln('');
	pressKey();
}

function about() {
	header(msName+' '+msVersion);
	lln('`2  A Tenchi Muyo! fan tribute written for `%Silver Millennium BBS`2.');
	lln('`2  Tenchi Muyo! and its characters belong to their creators.');
	sln('');
	lln('`2  Every day: one story episode, up to `0'+BATTLES_PER_DAY+'`2 space battles (1 forest fight each),');
	lln('`2  one day spent with a housemate and one lab experiment.');
	sln('');
	lln('`2  Episodes unlock housemates, the lab and the ship. Some episode choices need');
	lln('`2  friendships or space victories. Finish all seven for a new season with');
	lln('`2  bigger rewards.');
	sln('');
	pressKey();
}

/* ---------------------------------------------------------------------- */
/* Main menu                                                               */
/* ---------------------------------------------------------------------- */

function mainMenu() {
	var ch;
	var redraw = true;
	var keys = 'ERUHXFAVL?';

	while (true) {
		if (redraw) {
			sclrscr();
			sln('');
			lln('`5  \xDA\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xBF');
			lln('`5  \xB3   `%T H E   M A S A K I   S H R I N E    `5\xB3');
			lln('`5  \xC0\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xC4\xD9');
			lln('`7  Stone steps climb to a shrine above a farmhouse, a lake and a carrot field.');
			sln('');
			lln('`2    (`0E`2)pisode '+(msRec.episode + 1)+': '+episodes[msRec.episode].title+
				(msRec.ep_today ? ' `8(watched today)' : ''));
			lln('`2    (`0R`2)yo-Ohki space battles   '+(hasFlag(F_SHIP) ? '`8('+(BATTLES_PER_DAY - msRec.battles)+' left today)' : '`8(locked)'));
			lln('`2    (`0U`2)pgrade the ship         '+(hasFlag(F_LAB) && hasFlag(F_SHIP) ? '' : '`8(locked)'));
			lln('`2    (`0H`2)ouse: spend the day     '+(msRec.house_today ? '`8(done today)' : ''));
			lln('`2    (`0X`2) Washu\'s lab experiment '+(hasFlag(F_LAB) ? (msRec.lab_today ? '`8(done today)' : '') : '`8(locked)'));
			lln('`2    (`0F`2)riendships and progress');
			lln('`2    (`0A`2)bout this place');
			lln('`2    (`0V`2)iew your stats');
			lln('`2    (`0L`2)eave');
			redraw = false;
		}
		sln('');
		lw('`2  The Masaki Shrine `8(? for menu)`2: ');
		do {
			ch = getkey().toUpperCase();
		} while (keys.indexOf(ch) === -1);
		lln('`0'+ch);
		redraw = true;
		switch (ch) {
			case 'E': playEpisode(); break;
			case 'R': battle(); break;
			case 'U': upgrades(); break;
			case 'H': spendDay(); break;
			case 'X': labExperiment(); break;
			case 'F': friendships(); break;
			case 'A': about(); break;
			case 'V': show_stats(); break;
			case '?': break;
			case 'L':
				sln('');
				say('You walk back down the long shrine steps toward town.');
				sln('');
				pressKey();
				return;
		}
	}
}

function main() {
	msInit();
	foreground(2);
	background(0);
	sclrscr();
	sln('');
	say('A long stone stairway climbs a wooded hill outside town. At the top, an old');
	say('shrine looks down on a farmhouse beside a lake. Something just exploded in the');
	say('farmhouse. Nobody seems surprised.');
	sln('');
	more_nomail();
	mainMenu();
	saveAll();
	msFile.file.close();
}

if (argc === 1 && argv[0] === 'INSTALL') {
	var install = {
		desc: msNameFancy
	};
	exit(0);
}
else {
	main();
	exit(0);
}
