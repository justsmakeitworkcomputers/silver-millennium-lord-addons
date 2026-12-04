'use strict';
/*
	The Forest of the Deer God - a Princess Mononoke themed fan add-on for LORD JS
	(Synchronet's Legend of the Red Dragon v5). Written for Silver Millennium BBS, 2026.
	Princess Mononoke and its characters belong to their creators; this is an
	unofficial fan tribute.

	A game about choices and balance:
	  - Walk the road        : one dilemma a day. Every choice moves your trust with
	                           Irontown, your trust with the forest gods, and the realm's
	                           Balance. There is rarely a choice that pleases everyone.
	  - The Balance          : one realm-wide value shared by all players, from -50 (the
	                           forest gods rise) to +50 (Irontown rules). Irontown grows a
	                           little every day. At -40 or +40 a crisis begins, and only
	                           someone trusted by BOTH sides can end it.
	  - The curse mark       : killing in anger leaves a demon mark on your arm. It makes
	                           fights pay more, but if it reaches 100 it overwhelms you. The
	                           Forest Spirit's pool can draw it back down.
	  - Follow the kodama    : a daily memory game. Repeat the pattern of rattling heads.
	  - Irontown and the forest: bellows work, Lady Eboshi, the pool, Moro's den.

	Character text uses names instead of pronouns. Women's names show in pink, men's in blue.
	Player and world data are kept in mononoke.dat beside this script.
	Install from the LORD directory:  jsexec lord.js +IGM mononoke/mononoke.js
*/

var mName = 'The Forest of the Deer God';
var mNameFancy = '`2T`0he `2F`0orest of the `2D`0eer `2G`0od `8(`0Princess Mononoke`8)';
var mVersion = 'v1.0';

/* ---- Tunables ---- */
var DAILY_DRIFT = 1;      // Irontown grows: balance moves this much toward Irontown each day
var CRISIS_AT = 40;       // |balance| that starts a crisis
var MARK_MAX = 100;

var FOREST_GOLD = [85, 196, 598, 1274, 3247, 6337, 12173, 23229, 34578, 54233, 147555, 350182];
var FOREST_EXP = [4, 11, 24, 45, 166, 441, 743, 3335, 8086, 13558, 27673, 71397];

/* ---- Characters: names coloured by sex, no pronouns in any text ---- */
var PINK = '`#';
var BLUE = '`9';
var NAMES = {
	'Ashitaka': [BLUE, 'Ashitaka'], 'San': [PINK, 'San'], 'Eboshi': [PINK, 'Lady Eboshi'],
	'Toki': [PINK, 'Toki'], 'Jigo': [BLUE, 'Jigo'], 'Kohroku': [BLUE, 'Kohroku'],
	'Moro': [PINK, 'Moro'], 'Okkoto': [BLUE, 'Okkoto'], 'Gonza': [BLUE, 'Gonza'],
	'Hii': [PINK, 'Hii-sama'], 'Yakul': ['`6', 'Yakul']
};

var WORLD = -2;   // lrdrecord value of the shared world record

var mFile;
var mRec;
var world;

var Mononoke_Defs = [
	{prop:'lrdrecord', name:'LORD player record # (-2 = world)', type:'SignedInteger', def:-1},
	{prop:'name', name:'Player name', type:'String:40', def:''},
	{prop:'day', name:'LORD day last visited', type:'Integer', def:123456},
	{prop:'walked', name:'Walked the road today', type:'Boolean', def:false},
	{prop:'kodama', name:'Followed the kodama today', type:'Boolean', def:false},
	{prop:'bellows', name:'Worked the bellows today', type:'Boolean', def:false},
	{prop:'pool', name:'Visited the pool today', type:'Boolean', def:false},
	{prop:'crisis_try', name:'Faced the crisis today', type:'Boolean', def:false},
	{prop:'iron', name:'Trust with Irontown (0-100)', type:'SignedInteger8', def:20},
	{prop:'forest', name:'Trust with the forest (0-100)', type:'SignedInteger8', def:20},
	{prop:'mark', name:'Curse mark (0-100)', type:'SignedInteger8', def:0},
	{prop:'best', name:'Longest kodama pattern', type:'SignedInteger8', def:0},
	{prop:'mediated', name:'Crises ended', type:'SignedInteger16', def:0},
	{prop:'last_dil', name:'Last dilemma seen', type:'SignedInteger8', def:-1},
	{prop:'balance', name:'World: realm balance (-50..50)', type:'SignedInteger16', def:0},
	{prop:'crisis', name:'World: active crisis (0 none, 1 boars, 2 deer god)', type:'SignedInteger8', def:0},
	{prop:'resolved', name:'World: crises ended (all players)', type:'SignedInteger16', def:0}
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
	mRec.put();
	world.put();
}

/* ---- Trust, mark and the shared Balance ---- */

function trustWord(v) {
	if (v >= 80) {
		return '`%'+v+' (honored)';
	}
	if (v >= 50) {
		return '`0'+v+' (trusted)';
	}
	if (v >= 25) {
		return '`2'+v+' (tolerated)';
	}
	if (v >= 10) {
		return '`6'+v+' (wary)';
	}
	return '`4'+v+' (hostile)';
}

function balanceWord() {
	var b = world.balance;
	if (b <= -CRISIS_AT) {
		return '`@'+b+' (the forest gods are rising!)';
	}
	if (b >= CRISIS_AT) {
		return '`@+'+b+' (Irontown is unstoppable!)';
	}
	if (b <= -15) {
		return '`0'+b+' (the forest is strong)';
	}
	if (b >= 15) {
		return '`7+'+b+' (Irontown is strong)';
	}
	return '`%'+(b > 0 ? '+' : '')+b+' (in balance)';
}

// A 41-character bar from Forest to Irontown with a marker at the current balance
function balanceBar() {
	var pos = Math.round((clamp(world.balance, -50, 50) + 50) * 40 / 100);
	var s = '';
	var i;
	for (i = 0; i <= 40; i++) {
		if (i === pos) {
			s += '`%\x04';
		}
		else if (i === 20) {
			s += '`8|';
		}
		else if (i < 8 || i > 32) {
			s += '`4\xC4';
		}
		else {
			s += (i < 20 ? '`2' : '`8')+'\xC4';
		}
	}
	return '`0  Forest '+s+'`7 Irontown';
}

function changeBalance(n) {
	world.balance = clamp(world.balance + n, -50, 50);
	checkCrisisStart();
}

function checkCrisisStart() {
	if (world.crisis !== 0) {
		return;
	}
	if (world.balance <= -CRISIS_AT) {
		world.crisis = 1;
		log_line('  `0The boar clans gather under `9Okkoto `0for a final charge on `7Irontown`0!');
	}
	else if (world.balance >= CRISIS_AT) {
		world.crisis = 2;
		log_line('  `7Irontown `2has shot the `%Forest Spirit`2! Where the Night-Walker passes, everything dies!');
	}
}

function markMult() {
	return 1 + mRec.mark / 100;
}

function checkMark() {
	var lost;
	if (mRec.mark < MARK_MAX) {
		return;
	}
	lost = Math.floor(player.gold / 4);
	addStat('gold', -lost);
	player.hp = 1;
	mRec.mark = 60;
	sln('');
	say('The curse mark writhes up your arm and over your heart. Dark tendrils burst from your skin and the world goes black. You wake in a ditch, weak, robbed of '+pretty_int(lost)+' gold. The mark has drawn back, a little.', '`4');
	lln('`4     YOU ARE LEFT WITH 1 HIT POINT.');
}

// Chance (percent) that both sides listen to you
function mediateChance(base) {
	return clamp(base + Math.floor(Math.min(mRec.iron, mRec.forest) * 0.8) + Math.floor(player.cha / 20), 5, 90);
}

/* ---------------------------------------------------------------------- */
/* Data                                                                    */
/* ---------------------------------------------------------------------- */

function newDay() {
	mRec.day = state.days;
	mRec.walked = false;
	mRec.kodama = false;
	mRec.bellows = false;
	mRec.pool = false;
	mRec.crisis_try = false;
}

function resetPlayer() {
	mRec.iron = 20;
	mRec.forest = 20;
	mRec.mark = 0;
	mRec.best = 0;
	mRec.mediated = 0;
	mRec.last_dil = -1;
}

function mInit() {
	var i;
	var r;
	var found = false;
	var days;

	mFile = new RecordFile(js.exec_dir+'mononoke.dat', Mononoke_Defs);
	js.on_exit('mFile.locks.forEach(function(x) {mFile.unLock(x); mFile.file.close()});');

	world = null;
	for (i = 0; i < mFile.length; i++) {
		r = mFile.get(i);
		if (r.lrdrecord === WORLD && world === null) {
			world = r;
		}
		else if (r.lrdrecord === player.Record && !found) {
			mRec = r;
			found = true;
		}
	}
	if (world === null) {
		world = mFile.new();
		world.lrdrecord = WORLD;
		world.name = 'world';
		world.day = state.days;
		world.balance = 0;
		world.crisis = 0;
		world.resolved = 0;
		world.put();
	}
	// Irontown grows a little every day
	if (world.day !== state.days) {
		days = clamp(state.days - world.day, 1, 30);
		world.day = state.days;
		changeBalance(days * DAILY_DRIFT);
		world.put();
	}
	if (!found) {
		mRec = mFile.new();
		mRec.lrdrecord = player.Record;
		mRec.name = '';
		resetPlayer();
		newDay();
	}
	if (mRec.name === null) {
		mRec.name = '';
	}
	if (found && mRec.name !== '' && mRec.name !== player.name) {
		resetPlayer();
		newDay();
	}
	mRec.name = player.name;
	if (mRec.day !== state.days) {
		newDay();
	}
	mRec.put();
}

/* ====================================================================== */
/* WALK THE ROAD: the daily dilemma                                        */
/* ====================================================================== */
/*
	Each choice may carry:
	  i, f : trust change with Irontown / the forest
	  b    : balance change (negative toward the forest, positive toward Irontown)
	  g, e : gold / experience as a fraction of a forest fight's reward
	  m    : curse mark added
	  hp   : percent of max HP lost
	  fight: rewards are boosted by the curse mark
	  risk : a mediation attempt; on failure the fail_* fields apply instead
*/
var dilemmas = [
	{text:'A boar god, writhing with black tendrils of hatred, crashes out of the trees toward a farming village.',
	 choices:[
		{k:'A', label:'Shoot it with an arrow before it reaches the village', fight:true, m:20, f:-4, i:3, e:1.0, g:0.5,
		 res:'The arrow flies true. As the boar god dies, a black tendril lashes your arm, leaving a mark that burns like fire.'},
		{k:'B', label:'Lead it away into the hills', hp:25, f:2, i:1, e:0.8,
		 res:'You ride hard with the boar god at your heels and lose it in the gorges. Bruised, but nobody died.'},
		{k:'C', label:'Stand in its path and plead with it', risk:true, f:6, e:1.2,
		 res:'The boar god stops, shuddering. For a moment the hatred lifts, and the great beast turns back to the forest to die in peace.',
		 fail_hp:35, fail_m:10, fail_res:'The boar god does not hear you. A tusk catches your shoulder as it thunders past.'}
	]},
	{text:'{Jigo}, the cheerful monk, jingles a fat purse. "The Emperor pays well for the head of the Forest Spirit. All I need is a guide to the pool."',
	 choices:[
		{k:'A', label:'Take the gold and guide the hunters', g:1.5, i:4, f:-12, b:4,
		 res:'The hunters follow you deep into the forest. The kodama watch in silence as you lead the way.'},
		{k:'B', label:'Refuse', f:3,
		 res:'{Jigo} shrugs and laughs. "Your loss. Someone else will take the gold."'},
		{k:'C', label:'Agree, then lead the hunters into a swamp', f:6, i:-4, b:-2, e:0.8,
		 res:'By the time the hunters wade out of the mud, nobody has the strength to argue. {Jigo} gives you a long, knowing look.'}
	]},
	{text:'After a raid on Irontown, {San} lies wounded at the edge of the woods. Irontown riflemen are closing in.',
	 choices:[
		{k:'A', label:'Carry '+'{San} into the forest to safety', f:8, i:-6, b:-2,
		 res:'You lay {San} down beside the wolves\' den. {Moro} watches with burning eyes, but lets you leave.'},
		{k:'B', label:'Call the riflemen over', i:8, f:-12, b:2, g:0.8,
		 res:'The riflemen cheer. {Eboshi} sends a purse of gold and a cold nod of thanks.'},
		{k:'C', label:'Bind the wounds, then slip away and tell no one', i:1, f:3, e:0.8,
		 res:'When {San} wakes, the bandages are a puzzle. The wolves will be wondering about you.'}
	]},
	{text:'Irontown needs charcoal for the furnaces. The woodcutters have marked an ancient cedar grove for cutting.',
	 choices:[
		{k:'A', label:'Help cut the grove', i:6, f:-8, b:3, g:0.7,
		 res:'The old cedars fall one by one. The furnaces will burn for weeks. Somewhere a kodama stops rattling.'},
		{k:'B', label:'Plant saplings where the last grove fell', f:5, i:-1, b:-1, e:0.6,
		 res:'It is slow, muddy work. In a hundred years, this will be a forest again.'},
		{k:'C', label:'Talk the woodcutters into a smaller cut', risk:true, i:3, f:3, e:1.0,
		 res:'The woodcutters grumble, but agree to take only the fallen and the dying trees. The grove stands.',
		 fail_i:-2, fail_f:-2, fail_res:'The woodcutters call you a meddler, and the forest does not thank you either.'}
	]},
	{text:'Lord Asano\'s samurai ride up the valley road to seize Irontown\'s iron.',
	 choices:[
		{k:'A', label:'Stand with Irontown\'s defenders', fight:true, hp:25, i:8, b:1, e:1.2, g:0.6,
		 res:'Shoulder to shoulder with {Eboshi}\'s riflemen, you hold the gate. The samurai ride off empty-handed.'},
		{k:'B', label:'Stay out of it',
		 res:'Human quarrels. You watch from the ridge until the dust settles.'},
		{k:'C', label:'Ride ahead and warn the gate', i:4, e:0.6,
		 res:'{Gonza} grumbles that nobody asked for help, then mans the walls just in time.'}
	]},
	{text:'In a hidden garden, the bandaged lepers have built a new, lighter rifle. {Eboshi} wants someone to test the rifle on the boars.',
	 choices:[
		{k:'A', label:'Test the rifle on the boars', fight:true, i:6, f:-7, b:2, m:5, g:0.6,
		 res:'The new rifle works all too well. The boars scream and scatter into the trees.'},
		{k:'B', label:'Refuse', i:-2, f:1,
		 res:'{Eboshi} raises an eyebrow. "Squeamish? A pity."'},
		{k:'C', label:'Suggest testing it against samurai armor instead', i:3, e:0.6,
		 res:'The lepers\' elder laughs, coughing. "Clever. Iron against iron, then."'}
	]},
	{text:'A tiny kodama sits alone in a burnt clearing, rattling its head softly.',
	 choices:[
		{k:'A', label:'Carry the kodama home to the deep forest', f:5, b:-1, e:0.5,
		 res:'Deep among the mossy trees, a hundred kodama rattle a welcome. The little one vanishes among them.'},
		{k:'B', label:'Leave it be',
		 res:'The kodama watches you go. When you look back, the clearing is empty.'}
	]},
	{text:'{Okkoto}, the blind old boar god, leads a great army of boars. "Ride with us against the humans, little one!"',
	 choices:[
		{k:'A', label:'Ride with the boars', fight:true, f:7, i:-12, b:-3, m:15, hp:20, e:1.3,
		 res:'The charge breaks against the rifles. You drag yourself out of the smoke as boars fall all around.'},
		{k:'B', label:'Beg '+'{Okkoto} to wait', risk:true, f:4, i:4, e:1.2,
		 res:'{Okkoto} snorts and paws the earth for a long time. "One more day, then. For your sake."',
		 fail_f:-3, fail_res:'"Coward," {Okkoto} growls. The boars turn away in disgust.'},
		{k:'C', label:'Ride to Irontown and warn the town', i:7, f:-10, b:2,
		 res:'Irontown\'s riflemen are ready when the boars come. The forest will remember who warned them.'}
	]},
	{text:'{Toki} and {Kohroku} are shouting at each other again in the middle of the street. The whole town is watching.',
	 choices:[
		{k:'A', label:'Side with '+'{Toki}', i:2, g:0.3,
		 res:'{Toki} wins, obviously. {Kohroku} sulks, and the women of the bellows buy you dinner.'},
		{k:'B', label:'Side with '+'{Kohroku}', i:1,
		 res:'{Kohroku} beams. {Toki} glares at you both. You may want to avoid the bellows for a while.'},
		{k:'C', label:'Slip away quietly',
		 res:'Wise. Nobody has ever won an argument with {Toki}.'}
	]},
	{text:'Someone has set a snare on the forest trail, and {Yakul}, the red elk, is caught in it and panicking.',
	 choices:[
		{k:'A', label:'Cut '+'{Yakul} free', f:2, e:0.4,
		 res:'{Yakul} nuzzles your hand. {Ashitaka} will be grateful.'},
		{k:'B', label:'Free '+'{Yakul}, then track down the trappers', f:3, i:-2, e:0.5,
		 res:'The tracks lead to a pair of Irontown hunters. Words are had. The snares come down.'}
	]},
	{text:'A fever sweeps through Irontown. {Eboshi} asks whether the forest has any herbs that might help the sick.',
	 choices:[
		{k:'A', label:'Gather herbs carefully, leaving the roots', i:5, f:2, e:0.7,
		 res:'The fever breaks in a few days. The herbs will grow back by spring.'},
		{k:'B', label:'Strip the hillside bare, to be sure', i:7, f:-5, b:1, g:0.4,
		 res:'There is plenty of medicine, and the hillside is bare. {Eboshi} pays well.'}
	]},
	{text:'{Moro}\'s wolf pups block the trail, growling. The pups are hungry.',
	 choices:[
		{k:'A', label:'Give the pups your rations', f:3, hp:10,
		 res:'You go hungry, but the pups trot off with their tails high.'},
		{k:'B', label:'Draw your sword', fight:true, f:-6, i:1, m:5, e:0.8,
		 res:'The pups scatter into the trees. Word of this will reach {Moro}.'}
	]}
];

function applyEffects(c, fail) {
	var p = fail ? 'fail_' : '';
	var mult = c.fight ? markMult() : 1;
	var markBefore = mRec.mark;
	var lines = [];
	var g;
	var e;
	var hp;
	var n;

	n = c[p+'i'] || 0;
	if (n) {
		mRec.iron = clamp(mRec.iron + n, 0, 100);
		lines.push('`7Irontown trust '+(n > 0 ? '+' : '')+n);
	}
	n = c[p+'f'] || 0;
	if (n) {
		mRec.forest = clamp(mRec.forest + n, 0, 100);
		lines.push('`0Forest trust '+(n > 0 ? '+' : '')+n);
	}
	n = c[p+'b'] || 0;
	if (n) {
		changeBalance(n);
		lines.push('`%Balance '+(n > 0 ? '+' : '')+n+(n > 0 ? ' (toward Irontown)' : ' (toward the forest)'));
	}
	if (c[p+'g']) {
		g = forestReward(FOREST_GOLD, c[p+'g'] * mult);
		addStat('gold', g);
		lines.push('`%+'+pretty_int(g)+' gold');
	}
	if (c[p+'e']) {
		e = forestReward(FOREST_EXP, c[p+'e'] * mult);
		addStat('exp', e);
		lines.push('`%+'+pretty_int(e)+' experience');
	}
	if (c[p+'hp']) {
		hp = Math.max(1, Math.round(player.hp_max * c[p+'hp'] / 100));
		player.hp = Math.max(1, player.hp - hp);
		lines.push('`4-'+hp+' HP');
	}
	n = c[p+'m'] || 0;
	if (n) {
		mRec.mark = clamp(mRec.mark + n, 0, MARK_MAX);
		lines.push('`4Curse mark +'+n+' (now '+mRec.mark+')');
	}
	if (lines.length > 0) {
		sln('');
		for (n = 0; n < lines.length; n++) {
			lln('     '+lines[n]);
		}
	}
	if (c.fight && markBefore > 0 && (c[p+'g'] || c[p+'e'])) {
		lln('`8     (the curse mark burned, adding '+markBefore+'% to the reward)');
	}
	checkMark();
}

function walkRoad() {
	var d;
	var idx;
	var i;
	var c;
	var keys = '';
	var chance;

	header('The Road');
	if (mRec.walked) {
		say('You have walked far enough for one day. {Yakul} is tired, and so are you.');
		sln('');
		pressKey();
		return;
	}
	do {
		idx = random(dilemmas.length);
	} while (idx === mRec.last_dil && dilemmas.length > 1);
	d = dilemmas[idx];
	mRec.walked = true;
	mRec.last_dil = idx;
	saveAll();
	say('You ride {Yakul} along the old road between Irontown and the forest.', '`8');
	sln('');
	say(d.text);
	sln('');
	for (i = 0; i < d.choices.length; i++) {
		c = d.choices[i];
		keys += c.k;
		lln('`2    (`0'+c.k+'`2) '+T(c.label)+(c.risk ? ' `8('+mediateChance(20)+'%)' : ''));
	}
	sln('');
	c = d.choices[keys.indexOf(choose('`2  What do you do? ', keys))];
	sln('');
	if (c.risk) {
		chance = mediateChance(20);
		if (random(100) < chance) {
			say(c.res, '`!');
			applyEffects(c, false);
		}
		else {
			say(c.fail_res, '`4');
			applyEffects(c, true);
		}
	}
	else {
		say(c.res, c.fight ? '`6' : '`2');
		applyEffects(c, false);
	}
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* FOLLOW THE KODAMA: a memory game                                        */
/* ====================================================================== */

function kodama() {
	var dirs = 'NESW';
	var words = {N:'north', E:'east', S:'south', W:'west'};
	var seq = [];
	var len = 3;
	var i;
	var ch;
	var ok;
	var e;
	var g;
	var totalE = 0;
	var totalG = 0;

	header('Follow the Kodama');
	if (mRec.kodama) {
		say('The kodama have gone quiet for today. Only the wind moves in the trees.');
		sln('');
		pressKey();
		return;
	}
	say('Deep in the forest, little white kodama perch in the trees, rattling their heads. The kodama lead the way to hidden places, but only for someone who can follow.');
	sln('');
	lln('`2  Watch which way the kodama rattle, then repeat the pattern using');
	lln('`2  `0N`2, `0E`2, `0S`2 and `0W`2. Each pattern is one longer than the last.');
	lln('`2  One miss ends the walk. Your longest so far: `0'+mRec.best);
	sln('');
	if (!askYN('`2  Follow the kodama?')) {
		sclrscr();
		return;
	}
	mRec.kodama = true;
	saveAll();
	for (i = 0; i < 2; i++) {
		seq.push(dirs[random(4)]);
	}
	while (len <= 12) {
		seq.push(dirs[random(4)]);
		header('Follow the Kodama');
		lln('`2  Pattern of `0'+len+'`2. Watch...');
		sln('');
		lw('`%  ');
		for (i = 0; i < seq.length; i++) {
			lw('`%'+seq[i]+' ');
			wait(650);
		}
		wait(900 + len * 150);
		header('Follow the Kodama');
		lln('`2  Pattern of `0'+len+'`2. The kodama fall silent. Your turn:');
		sln('');
		lw('`0  ');
		ok = true;
		for (i = 0; i < seq.length; i++) {
			do {
				ch = getkey().toUpperCase();
			} while (dirs.indexOf(ch) === -1);
			lw((ch === seq[i] ? '`0' : '`4')+ch+' ');
			if (ch !== seq[i]) {
				ok = false;
				break;
			}
		}
		sln('');
		sln('');
		if (!ok) {
			say('Wrong way. The kodama were rattling toward the '+words[seq[i]]+'. When you look up, every kodama has vanished.', '`4');
			break;
		}
		if (len > mRec.best) {
			mRec.best = len;
		}
		e = forestReward(FOREST_EXP, 0.08 * len);
		g = forestReward(FOREST_GOLD, 0.03 * len);
		totalE += e;
		totalG += g;
		addStat('exp', e);
		addStat('gold', g);
		if (len === 7) {
			mRec.forest = clamp(mRec.forest + 2, 0, 100);
			say('The kodama lead you to a sunlit glade where the Forest Spirit\'s footprints bloom with flowers. The forest knows you a little better. (Forest trust +2)', '`!');
		}
		else if (len === 10) {
			addStat('cha', 1);
			say('The kodama lead you to a glade where {San} sits washing a wolf\'s fur in the stream. {San} sees you, scowls... and does not run. (+1 charm)', '`!');
		}
		else {
			say('Right! The kodama rattle approvingly and hop deeper into the trees.', '`0');
		}
		sln('');
		if (len >= 12) {
			say('The kodama have no longer path to show. You have walked the whole forest with the kodama.', '`%');
			break;
		}
		pressKey();
		len += 1;
	}
	sln('');
	lln('`%     THE WALK EARNED YOU '+pretty_int(totalE)+' EXPERIENCE AND '+pretty_int(totalG)+' GOLD.');
	lln('`2  (Longest pattern: `0'+mRec.best+'`2.)');
	saveAll();
	sln('');
	pressKey();
}

/* ====================================================================== */
/* IRONTOWN                                                                */
/* ====================================================================== */

function bellows() {
	var g;

	sln('');
	if (mRec.bellows) {
		say('Your arms still ache from this morning. {Toki} waves you off: "Rest, or you\'ll be useless tomorrow."');
		return;
	}
	if (mRec.iron < 10) {
		say('The women at the bellows stop pumping and stare at you until you leave. Nobody here trusts you enough to share the work.');
		return;
	}
	mRec.bellows = true;
	g = forestReward(FOREST_GOLD, 0.25 + mRec.iron / 250);
	addStat('gold', g);
	say('You join the women at the great bellows, pumping in rhythm with the songs. {Toki} keeps up a running stream of jokes, mostly about {Kohroku}.');
	sln('');
	lln('`%     THE WORK PAYS '+pretty_int(g)+' GOLD.  `8(More trust with Irontown, more pay.)');
	saveAll();
}

function eboshiTalk() {
	sln('');
	if (mRec.iron < 30) {
		say('{Gonza} blocks the door, hand on a sword. "Lady Eboshi does not see strangers." (Needs Irontown trust 30.)');
		return;
	}
	say('{Eboshi} receives you on the walls, looking out at the forest.');
	sln('');
	if (world.crisis === 2) {
		say('"It is done. The Forest Spirit\'s head is ours. Why does the forest still not die quietly?" For once, {Eboshi} sounds unsure.', '`0');
	}
	else if (world.balance >= 15) {
		say('"Every year the forest shrinks and Irontown grows. Soon we will take the Forest Spirit\'s head, and the land will be ours."', '`0');
	}
	else if (world.balance <= -15) {
		say('"The beasts are bold this season. Double the guard on the walls. I will not give back one tree."', '`0');
	}
	else {
		say('"I bought these people out of brothels, and gave the lepers a reason to live. Tell the forest that, if the forest ever asks."', '`0');
	}
}

function irontown() {
	var ch;

	while (true) {
		header('Irontown');
		say('Smoke pours from the great furnace inside the walls. The women of the bellows sing as they work, and riflemen walk the walls.');
		sln('');
		lln('`2  Your trust with Irontown: '+trustWord(mRec.iron));
		sln('');
		lln('`2    (`0B`2)ellows work  '+(mRec.bellows ? '`8(done today)' : '`8(daily pay)'));
		lln('`2    (`0E`2)boshi\'s audience');
		lln('`2    (`0L`2)eave Irontown');
		ch = choose('`2  Choice: ', 'BEL');
		if (ch === 'L') {
			sclrscr();
			return;
		}
		if (ch === 'B') {
			bellows();
		}
		else {
			eboshiTalk();
		}
		sln('');
		pressKey();
	}
}

/* ====================================================================== */
/* THE FOREST                                                              */
/* ====================================================================== */

function pool() {
	var drop;

	sln('');
	if (mRec.pool) {
		say('The pool lies still. The Forest Spirit will not come again today.');
		return;
	}
	if (mRec.forest < 15) {
		say('Before you reach the pool, white wolves step out of the ferns, teeth bared. {Moro}\'s pack will not let you pass. (Needs forest trust 15.)');
		return;
	}
	mRec.pool = true;
	player.hp = Math.max(player.hp, player.hp_max);
	say('You kneel by the still green pool on the island. Across the water, the Forest Spirit walks, and flowers bloom and die in each footprint. The Forest Spirit looks at you with a face that is almost human.', '`!');
	sln('');
	lln('`%     YOUR HIT POINTS ARE RESTORED!');
	if (mRec.mark > 0) {
		drop = Math.min(mRec.mark, 15 + random(16));
		mRec.mark -= drop;
		lln('`!     The curse mark draws back by '+drop+' (now '+mRec.mark+').');
	}
	saveAll();
}

function moroDen() {
	var hp;

	sln('');
	if (mRec.forest < 40) {
		hp = Math.max(1, Math.round(player.hp_max / 10));
		player.hp = Math.max(1, player.hp - hp);
		say('A great white wolf god, huge as a horse, rises from the rocks. "Human. You smell of iron." {Moro} chases you all the way down the mountain. (Needs forest trust 40.)', '`4');
		lln('`4     YOU LOSE '+hp+' HP.');
		saveAll();
		return;
	}
	say('{Moro} lies at the mouth of the den, with {San} curled against the white fur.');
	sln('');
	if (world.crisis === 1) {
		say('"{Okkoto} leads the boar clans to die against the rifles. Their hatred will turn the boars into demons. Can you stop it, human? I cannot."', '`0');
	}
	else if (world.crisis === 2) {
		say('"The Forest Spirit is dead and the Night-Walker searches for its head. Return the head, human, or there will be nothing left to save."', '`0');
	}
	else if (world.balance >= 15) {
		say('"Every day the humans cut deeper. I can hear the trees fall from here."', '`0');
	}
	else {
		say('"You are a strange human. {San} says you are no worse than the others. From {San}, that is high praise."', '`0');
	}
}

function forest() {
	var ch;

	while (true) {
		header('The Forest of the Deer God');
		say('Ancient trees rise into green mist. Moss covers everything. Somewhere, kodama are rattling.');
		sln('');
		lln('`2  Your trust with the forest: '+trustWord(mRec.forest));
		lln('`2  Your curse mark: '+(mRec.mark >= 70 ? '`4' : mRec.mark > 0 ? '`6' : '`0')+mRec.mark+'`2 of '+MARK_MAX);
		sln('');
		lln('`2    (`0P`2)ool of the Forest Spirit  '+(mRec.pool ? '`8(done today)' : '`8(heals; draws back the mark)'));
		lln('`2    (`0M`2)oro\'s den');
		lln('`2    (`0L`2)eave the forest');
		ch = choose('`2  Choice: ', 'PML');
		if (ch === 'L') {
			sclrscr();
			return;
		}
		if (ch === 'P') {
			pool();
		}
		else {
			moroDen();
		}
		sln('');
		pressKey();
	}
}

/* ====================================================================== */
/* THE CRISIS                                                              */
/* ====================================================================== */

function crisis() {
	var chance = mediateChance(-10);
	var g;
	var e;
	var boars = world.crisis === 1;

	header(boars ? 'Okkoto\'s March' : 'The Night of the Deer God');
	if (world.crisis === 0) {
		say('There is no crisis in the land today. Keep the balance, and keep it that way.');
		sln('');
		pressKey();
		return;
	}
	if (boars) {
		say('The boar clans pour out of the forest behind {Okkoto}, thousands strong, toward the rifles on Irontown\'s walls. Whichever side wins, the land loses.', '`4');
	}
	else {
		say('{Eboshi}\'s rifle has taken the Forest Spirit\'s head. The headless Night-Walker spreads over the land, and wherever the ooze flows, trees, grass and kodama die.', '`4');
	}
	sln('');
	if (mRec.crisis_try) {
		say('You already tried today, and barely escaped. Rest, and try again tomorrow.');
		sln('');
		pressKey();
		return;
	}
	lln('`2  Only someone trusted by both sides can end this.');
	lln('`2  Your chance: `0'+chance+'%`2 (your LOWER trust counts, plus charm).');
	lln('`2  Irontown trust '+trustWord(mRec.iron)+'`2, forest trust '+trustWord(mRec.forest));
	sln('');
	if (!askYN('`2  Try to end it?')) {
		sclrscr();
		return;
	}
	mRec.crisis_try = true;
	sln('');
	lw(T(boars ? '`7  You ride out between the boars and the rifles' : '`7  You and {San} climb toward the Night-Walker with the head', '`7'));
	slow('.......', 300);
	sln('');
	sln('');
	if (random(100) < chance) {
		world.crisis = 0;
		world.balance = 0;
		world.resolved += 1;
		mRec.mediated += 1;
		g = forestReward(FOREST_GOLD, 2.5);
		e = forestReward(FOREST_EXP, 2.5);
		addStat('gold', g);
		addStat('exp', e);
		if (boars) {
			say('The riflemen know your face, and so do the boars. Both sides hesitate, just long enough. {Okkoto} lowers the great tusks, and the boars melt back into the trees. On the walls, {Eboshi} orders the rifles down.', '`!');
			log_line('  `%'+player.name+' `2rode between the boars and the rifles and stopped `9Okkoto`2\'s march!');
		}
		else {
			say('Together you and {San} hold up the head. "Take it back!" The Night-Walker bends down, and the ooze crashes over the land like a wave. When it passes, green shoots spring up everywhere. The mountains are bare, but alive.', '`!');
			log_line('  `%'+player.name+' `2returned the `%Forest Spirit`2\'s head, and the land turned green again!');
		}
		sln('');
		lln('`%     THE LAND IS SAVED! YOU RECEIVE '+pretty_int(g)+' GOLD AND '+pretty_int(e)+' EXPERIENCE!');
		lln('`!     The realm is back in balance.');
		if (mRec.mark > 0) {
			mRec.mark = Math.max(0, mRec.mark - 30);
			lln('`!     Your curse mark fades to a scar (now '+mRec.mark+').');
		}
	}
	else {
		player.hp = 1;
		if (boars) {
			say('Neither side listens. The charge sweeps over you, and rifles crack from the walls. You crawl out of the smoke after dark.', '`4');
		}
		else {
			say('The ooze washes over you before you can reach the Night-Walker. You wake far down the mountain, barely alive, the head lost somewhere above.', '`4');
		}
		lln('`4     YOU ARE LEFT WITH 1 HIT POINT.');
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

	header('The State of the Land');
	lln(balanceBar());
	lln('`2  Realm balance: '+balanceWord());
	lln('`2  Irontown grows by `0'+DAILY_DRIFT+'`2 a day. At `0-'+CRISIS_AT+'`2 or `0+'+CRISIS_AT+'`2, a crisis begins.');
	lln('`2  Crises ended so far: `0'+world.resolved);
	if (world.crisis === 1) {
		lln('`@  CRISIS: OKKOTO\'S BOARS MARCH ON IRONTOWN!');
	}
	else if (world.crisis === 2) {
		lln('`@  CRISIS: THE NIGHT-WALKER IS LOOSE!');
	}
	sln('');
	lln('`2  You: Irontown trust '+trustWord(mRec.iron)+'`2, forest trust '+trustWord(mRec.forest));
	lln('`2       curse mark `0'+mRec.mark+'`2, longest kodama pattern `0'+mRec.best+'`2, crises ended `0'+mRec.mediated);
	sln('');
	for (i = 0; i < mFile.length; i++) {
		r = mFile.get(i);
		if (r.lrdrecord !== WORLD && r.name) {
			list.push({name:r.name, iron:r.iron, forest:r.forest, med:r.mediated});
		}
	}
	list.sort(function(a, b) {
		if (b.med !== a.med) {
			return b.med - a.med;
		}
		return Math.min(b.iron, b.forest) - Math.min(a.iron, a.forest);
	});
	lln('`2  Those who walk between:        Irontown   Forest   Crises ended');
	if (list.length === 0) {
		lln('`8  (nobody yet)');
	}
	for (i = 0; i < list.length && i < 10; i++) {
		lln('`2  `0'+list[i].name+new Array(Math.max(2, 33 - vlen(list[i].name))).join(' ')+
			'`7'+list[i].iron+new Array(Math.max(2, 12 - String(list[i].iron).length)).join(' ')+
			'`2'+list[i].forest+new Array(Math.max(2, 10 - String(list[i].forest).length)).join(' ')+
			'`%'+list[i].med);
	}
	sln('');
	pressKey();
}

function about() {
	header(mName+' '+mVersion);
	lln('`2  A Princess Mononoke fan tribute for `%Silver Millennium BBS`2.');
	lln('`2  The story and its characters belong to their creators.');
	sln('');
	say('Walk the road once a day and face a choice. Each choice moves your trust with Irontown and with the forest gods, and nudges the Balance of the whole land, which every player shares. Irontown grows a little every day on its own.');
	say('If the Balance tips to -'+CRISIS_AT+' or +'+CRISIS_AT+', a crisis begins. Ending it takes someone trusted by both sides: your lower trust is what counts.');
	say('Killing in anger leaves a curse mark. The mark makes fights pay more, but at '+MARK_MAX+' it overwhelms you. The Forest Spirit\'s pool draws it back. Follow the kodama once a day to test your memory.');
	sln('');
	pressKey();
}

/* ---------------------------------------------------------------------- */
/* Main menu                                                               */
/* ---------------------------------------------------------------------- */

function mainMenu() {
	var ch;
	var redraw = true;
	var keys = 'WKIFCRAVL?';

	while (true) {
		if (redraw) {
			sclrscr();
			sln('');
			lln('`2  \xB0\xB1\xB2\xDB `%T H E   F O R E S T   O F   T H E   D E E R   G O D `2\xDB\xB2\xB1\xB0');
			lln('`8  Between the smoking walls of Irontown and the ancient forest.');
			lln(balanceBar());
			if (world.crisis === 1) {
				lln('`@  * OKKOTO\'S BOARS MARCH ON IRONTOWN! *');
			}
			else if (world.crisis === 2) {
				lln('`@  * THE NIGHT-WALKER IS LOOSE! *');
			}
			sln('');
			lln('`2    (`0W`2)alk the road  '+(mRec.walked ? '`8(done today)' : '`8(a choice a day)'));
			lln('`2    (`0K`2)odama: follow the pattern  '+(mRec.kodama ? '`8(done today)' : ''));
			lln('`2    (`0I`2)rontown');
			lln('`2    (`0F`2)orest of the Deer God');
			if (world.crisis !== 0) {
				lln('`@    (`0C`@)risis: try to end it '+(mRec.crisis_try ? '`8(tried today)' : ''));
			}
			lln('`2    (`0R`2)ealm balance and standings');
			lln('`2    (`0A`2)bout this place');
			lln('`2    (`0V`2)iew your stats');
			lln('`2    (`0L`2)eave');
			redraw = false;
		}
		sln('');
		lw('`2  The Forest of the Deer God `8(? for menu)`2: ');
		do {
			ch = getkey().toUpperCase();
		} while (keys.indexOf(ch) === -1);
		lln('`0'+ch);
		redraw = true;
		switch (ch) {
			case 'W': walkRoad(); break;
			case 'K': kodama(); break;
			case 'I': irontown(); break;
			case 'F': forest(); break;
			case 'C': crisis(); break;
			case 'R': status(); break;
			case 'A': about(); break;
			case 'V': show_stats(); break;
			case '?': break;
			case 'L':
				sln('');
				say('You ride {Yakul} back down the mountain road toward town.');
				sln('');
				pressKey();
				return;
		}
	}
}

function main() {
	mInit();
	foreground(2);
	background(0);
	sclrscr();
	sln('');
	say('A mountain road climbs east out of town. At the top, you can see two worlds: the smoking walls of Irontown on the lake, and beyond, an ancient forest where gods still walk.');
	sln('');
	more_nomail();
	mainMenu();
	saveAll();
	mFile.file.close();
}

if (argc === 1 && argv[0] === 'INSTALL') {
	var install = {
		desc: mNameFancy
	};
	exit(0);
}
else {
	main();
	exit(0);
}
