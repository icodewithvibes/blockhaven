// Talking to people: villagers with names, personalities and side quests, and the aliens.
// A small dialogue engine (typewriter text + numbered choices) drives every conversation.
import { B } from './blocks.js';
import { IT, toolId } from './items.js';
import { hashStr } from './noise.js';

const NAMES = ['Barnaby', 'Odessa', 'Fennick', 'Marigold', 'Tobias', 'Wren', 'Hollis', 'Petra', 'Quincy', 'Juniper', 'Alaric', 'Bramble', 'Cosima', 'Dorian', 'Ezra',
  'Florence', 'Gideon', 'Hazel', 'Ignatius', 'Lark', 'Mabel', 'Nico', 'Ottilie', 'Rosalind', 'Silas', 'Tamsin', 'Ulric', 'Vesper', 'Winifred', 'Agatha', 'Bartholomew', 'Clementine'];
const KID_NAMES = ['Timmy', 'Lulu', 'Bean', 'Pippa', 'Ozzie', 'Kit', 'Mo', 'Dot', 'Sprout', 'Nugget'];
const PROF_NAME = { farmer: 'Farmer', smith: 'Blacksmith', librarian: 'Librarian', cleric: 'Cleric', shepherd: 'Shepherd', baker: 'Baker', fisher: 'Fisher', kid: 'Kid' };

const TRAITS = {
  grumpy: { hi: ['Hmph. Another wanderer tracking mud through my village.', 'What. What do you want. I\'m busy being annoyed.', 'Oh, it\'s you again. Wonderful. Truly.'],
    story: 'I\'ve lived here sixty winters. Know what I\'ve learned? Nothing good comes from talking to strangers. Present company... still included.', bye: 'Finally.' },
  cheerful: { hi: ['Oh! Hello hello! What a day, what a DAY!', 'A visitor! Everybody, a visitor! ...nobody\'s listening. Hi!', 'You look like someone who needs a friend. Lucky you, I\'m right here!'],
    story: 'Every morning I wake up and say: today something AMAZING will happen. Usually it\'s just bread. But bread is amazing!', bye: 'Byeee! Come back soon! Or now! Now is good too!' },
  nervous: { hi: ['Ah! Oh. It\'s you. I thought you were a Shade. You\'re not a Shade, right?', 'D-don\'t sneak up like that! My heart\'s still in the last century.', 'Is it dark yet? It feels dark. Is it just me?'],
    story: 'I keep a lantern lit every night. Three, actually. Okay, eleven. You can never have too many lanterns.', bye: 'Stay in the light! Please!' },
  dramatic: { hi: ['Behold! A traveler arrives, as foretold by... well, nobody, but STILL!', 'At last! The hero this village deserves! Or at least the one it got!', 'Ah, destiny brings you to my door once more!'],
    story: 'I was born during the Great Thunderstorm. Some say it was a sign. I say it was a sign that I am MAGNIFICENT.', bye: 'Go forth! Into legend! Watch the step though.' },
  philosopher: { hi: ['Do you ever think the blocks think about us?', 'If a tree falls and you break it with your fist... who is really being punched?', 'Ah, a fellow wanderer in the great cube of existence.'],
    story: 'Everything is made of blocks. Even us, if you squint. So what are the blocks made of? Smaller blocks? I can\'t sleep.', bye: 'Go well. And remember: the sky has no ceiling.' },
  gossip: { hi: ['Psst. Come here. You did NOT hear this from me.', 'Oh good, someone new to tell things to!', 'You will not BELIEVE what I saw last night.'],
    story: 'I know everything that happens in this village. Who stole the hay. Who talks to their sheep. Who doesn\'t talk to their sheep. Suspicious.', bye: 'Bring me news! Juicy news!' },
  sleepy: { hi: ['*yawn* ...oh, hi. Is it morning already?', 'Mmh? Sorry, I was resting my eyes. For six hours.', 'Shh... I\'m napping standing up. It\'s a skill.'],
    story: 'Some people dream big. I just dream. A lot. Last night I dreamt the moon had people on it. Weird, right?', bye: 'zzz... oh, bye.' },
  braggart: { hi: ['You\'re looking at the finest {prof} in three biomes. Probably four.', 'Ah, a fan! Autographs are free today.', 'Did you hear about the time I punched a tree so hard it became planks? True story.'],
    story: 'I once out-ran a Thornback. Backwards. While carrying a pumpkin. Nobody saw it, which is a shame, because it happened.', bye: 'Tell your friends about me!' },
};
const PROF_LINE = {
  farmer: 'I grow the wheat that becomes the bread that feeds this whole lazy village. Hoe the dirt, plant seeds, wait. That\'s the secret.',
  smith: 'Iron in, tools out. Smelt your ore in a furnace, and remember: a wooden pickaxe won\'t touch iron. Stone first, then iron, then diamond.',
  librarian: 'Every book here is a world. Some of them describe worlds ABOVE us. Above the sky. I think they\'re fiction. Mostly.',
  cleric: 'The Shades come when the sun drops. Stay near the lanterns, eat well, and never let your hunger run empty.',
  shepherd: 'My sheep are my family. Right-click one with an empty hand to shear it, gently. Four silk makes wool too, if you fight Thornbacks.',
  baker: 'Three wheat, one loaf. It\'s the oldest recipe there is. A Crafting Table makes everything easier.',
  fisher: 'Nothing bites when the moon\'s out. Something ELSE does. Cook your meat in a furnace, raw meat barely fills you up.',
  kid: 'Wanna know a secret? I\'m not supposed to go past the hills. But I did. And I saw something GREEN.',
};
const CHATTER = {
  grumpy: ['Hmph.', "Don't step on the wheat.", 'Too sunny.', 'Back in my day the blocks were bigger.'],
  cheerful: ['Hiii!', 'What a day!', 'Lovely to see you!', 'Ooh, a visitor!'],
  nervous: ['Is it getting dark?', 'D-did you hear that?', 'Stay close to the lanterns...', 'Eep!'],
  dramatic: ['Ah! Destiny!', 'A hero walks among us!', 'Behold!'],
  philosopher: ['Hmm... cubes.', 'Why is the sky up?', 'What is a block, really?'],
  gossip: ['Psst! Got news!', 'You will NOT believe this...', 'Come here, come here!'],
  sleepy: ['*yawn*', 'zzz...', 'Five more minutes...'],
  braggart: ['Best villager in town, right here.', 'Admire away.', 'Want an autograph?'],
};
// ----- Cave folk and the advanced folk talk differently -----
const CAVE_NAMES = ['Grok', 'Ug', 'Oog', 'Thak', 'Mog', 'Brak', 'Zug', 'Rrrh', 'Gub', 'Krom', 'Ung', 'Bonk', 'Dag', 'Hruk'];
const CAVE_KIDS = ['Lil Ug', 'Pebble', 'Smol Grok', 'Bonklet'];
const ADV_NAMES = ['Nova', 'Kai-7', 'Vex', 'Lumen', 'Zeta', 'Orion', 'Pixel', 'Juno-X', 'Sol', 'Cipher', 'Echo', 'Aria', 'Quill', 'Rho'];
const ADV_KIDS = ['Bit', 'Byte', 'Nano', 'Glitch'];
const CIV_PROF = [PROF_NAME,
  { farmer: 'Gatherer', smith: 'Rock Basher', librarian: 'Wall Painter', cleric: 'Shaman', shepherd: 'Beast Herder', baker: 'Fire Keeper', fisher: 'Spear Fisher', kid: 'Cave Kid' },
  { farmer: 'Agro-Tech', smith: 'Fabricator', librarian: 'Archivist', cleric: 'Medic', shepherd: 'Bio-Herder', baker: 'Synth-Chef', fisher: 'Hydro-Tech', kid: 'Cadet' }];
const CAVE = {
  hi: ['UGH! New face! Face very flat.', 'Oog? You not from cave. You smell like... soap. Weird.', 'ME SEE YOU. You see me? Good. We see.', 'Hrrm. You tall. Me taller. In heart.'],
  story: 'Me find fire one time. Fire hot. Me touch fire. Now me know fire hot. Is called LEARNING.',
  prof: { farmer: 'Me pick berry. Berry good. Red berry VERY good. Purple berry... no talk about purple berry.', smith: 'Me hit rock with rock. Make sharp rock. Sharp rock hit other rock. Is circle of life.', librarian: 'Me paint wall. This one is mammoth. This one also mammoth. That one? Mammoth. Me like mammoth.', cleric: 'Sky angry when loud. Me shake bone at sky. Sky stop. Me very powerful. Probably.', shepherd: 'Me herd beast. Beast no listen. Me no listen either. We friends.', baker: 'Fire need wood. Wood need tree. Tree need... me forget. Fire good though.', fisher: 'Me stab water. Sometimes fish. Sometimes foot. Mostly foot.', kid: 'Me find shiny rock! Is MINE. ...you want see? NO. ...okay you see.' },
  bye: 'UGH. Go good. No touch fire.', chatter: ['UGH.', 'Oog oog.', 'Fire good.', 'Me hungry. Always.', 'Rock. Nice rock.', 'Grah!', 'Who you?', 'Me count to two. One... other one.'],
};
const ADV = {
  hi: ['Greetings, primitive. Kidding. Mostly. Welcome to the sector.', 'Biometric scan complete. You are... a person. Probably. Hi.', 'Oh, a visitor from the block ages. How quaint. Hello!', 'Welcome, traveler. Please do not touch anything that glows.'],
  story: 'Our ancestors punched trees for wood. Imagine. We just ask the fabricator nicely. Sometimes it says no. Sometimes it is right.',
  prof: { farmer: 'Hydroponic wheat, ninety-nine percent yield. The last one percent? The chickens. Always the chickens.', smith: 'I print tools now. Still smelt ore for the vibes though. Furnaces are cozy.', librarian: 'I archive everything. Every block, every footstep. Including the time you fell in that hole. Saved forever.', cleric: 'Shades are just badly compressed shadows. Light kills them. Science!', shepherd: 'Our sheep are genetically perfect. They still look at me like I owe them money.', baker: 'Synth-bread: all the nutrients, none of the taste. I miss real bread. Do you have real bread?', fisher: 'The water readings say there are fish down there. The fish say otherwise.', kid: 'I built a robot! It does nothing. But it does nothing FAST.' },
  bye: 'Logging off. Stay hydrated.', chatter: ['Scanning...', 'Recalibrating.', 'Fascinating.', 'Error 404: vibes not found.', 'Beep. That was me. I said beep.', 'Have you updated your firmware?', 'Mm, primitive footwear.'],
};
// ----- Roasts: they clown on you, playground-style, and they react to what they actually see -----
const ROAST = {
  look: ['Ugly ahh boi.', 'Bro lookin like a default skin ahh.', 'Nah cuz you built like a fridge with legs.', 'Who let blockhead in here?', 'Your hairline got a respawn timer fr.',
    'Bro walk like he got lag in real life.', 'You smell like a wet yak, no cap.', 'Lookin like the tutorial guy ahh.', 'That fit came out the starter chest huh.',
    'Bro face got corners. Like, more than usual.', 'You look like you lose arguments to chickens.', 'Square head ahh, square life ahh.', 'You got a face for the Nether, fam.',
    'Bro look like he trade sticks for a living.', 'Even the Shades be like "nah not him".', 'Nah you lookin crusty today. Like, crustier.', 'Is that your face or did a creeper sneeze?',
    'You look like your mom hit "random" on the character screen and just left it.', 'Your head so square you could tile a floor with it.', 'Bro face got low render distance.',
    'You got NPC energy and you ain\'t even an NPC. I would know.', 'That outfit look like it lost a fight with a sheep. And the sheep was sheared.', 'Lookin like the "before" picture.',
    'Your drip got a durability bar and it\'s in the red.', 'If ugly was ore you\'d be a diamond vein, fam.', 'Bro walk in here like he own the place. You don\'t even own a bed.',
    'You got that "fell in lava and came back anyway" face.', 'You built like a dirt house somebody forgot to finish.', 'Even your shadow walk a few steps behind you. Embarrassed.'],
  empty: ['Walkin round with no tools? Broke ahh.', 'Empty hands? Bro came to the village to window shop.', 'Bro really out here with no gear. Brave or broke?', 'Them hands empty like your bank account.', 'You punch trees for a livin? Respect. Kinda. Not really.'],
  wood: ['A WOODEN pickaxe? In this economy?', 'Wood tools? Lil bro still in the tutorial.', 'Wood gear in this day and age? Your grandpa\'s grandpa had stone, bro.', 'That tool gon break before your heart do.'],
  pick: ['Nice pickaxe. Mine your business with it.', 'That pick seen more dirt than your bathtub.', 'You found any diamonds yet or you just dig holes to feel somethin?'],
  axe: ['Don\'t even THINK about choppin my house.', 'Axe out in the village? You a lumberjack or a menace?', 'Put the axe away, you scarin the sheep.'],
  block: ['Why you carryin {item} round? You buildin a personality?', 'Put the {item} down, lil architect.', 'Bro holdin {item} like it\'s a trophy. It ain\'t.'],
  fly: ['Look at Mr. Creative Mode floatin round. Walk like the rest of us.', 'Bro flyin cuz the ground rejected him.', 'Get down from there, you ain\'t a bird, you a brick with ambition.'],
  swim: ['You swimmin or drownin? From here it look like both.', 'Bro gon smell like wet yak for a week.'],
  again: ['You AGAIN? Bro you live here now?', 'You keep comin back. You lonely or somethin?', 'Every day with you. Pay rent.'],
  dirt: ['Holdin dirt like it\'s a family heirloom.', 'Why you got dirt in your hand, you plantin yourself?'],
  sword: ['Put the sword down, Mr. Main Character.', 'Ooh scary sword. Anyway.'],
  food: ['You gon share that or nah?', 'You hungry or you just like holdin snacks?'],
  hurt: ['You lookin real crispy rn. Go eat somethin.', 'Bro got one heart and a dream.', 'Who beat you up? Spill.'],
  hungry: ['I can hear your stomach from here, fam.', 'You look hungry. Like, starving ahh.'],
  night: ['Out at night? Shades gon cook you, lil bro.', 'Go home. It\'s dark and you look snackable.'],
  grudge: ['Oh it\'s the guy who hit me. Weak ahh punch btw.', 'You hit me and didn\'t even say sorry. Disrespectful ahh.', 'My grandma hit harder and she\'s ninety.', 'Keep walkin, Mr. Punchy.'],
  liked: ['There go my favorite person. Still ugly tho.', 'Ayy it\'s the helper! Love you. Your face, no.', 'You a real one. Fit still mid though.'],
  high: ['Why your eyes so red, bro?', 'You been hangin with the green guy, huh? I can tell.', 'Bro is SO cooked right now.', 'You smell like the green guy\'s campfire.'],
  cave: ['YOU FACE FLAT. HA.', 'You ugly. Me uglier. We friend.', 'You smell like no-cave.', 'Ha! Tiny club. Is... no club. Ha!', 'UGH. You walk funny.',
    'You head shaped like rock. Not good rock. Bad rock.', 'Mammoth see you, mammoth laugh.', 'You hair look like fire went out on it.', 'Me draw you on wall. Wall cry.'],
  adv: ['Scanning... drip level: zero.', 'My toaster has more processing power than you.', 'Your fashion is four hundred years out of date.', 'Analysis complete: you are mid.', 'Did you dress in the dark? Our sensors say yes.',
    'Our AI tried to generate a worse outfit. It crashed.', 'You run at about two frames per second, socially.', 'Facial recognition failed. It refused to.', 'Bold of you to leave the house in version one-point-oh.'],
};
const ROASTY = { grumpy: 0.6, braggart: 0.55, gossip: 0.45, dramatic: 0.35, cheerful: 0.2, philosopher: 0.25, sleepy: 0.2, nervous: 0.1 };
const WORKING = {
  farmer: ['Can\'t talk, wheat ain\'t gonna grow itself. Actually it does. Still busy.'], smith: ['*CLANG* What? *CLANG*'], librarian: ['Shh! I\'m at the good part.'],
  cleric: ['...and protect this village from Shades, and from whoever that is. Amen.'], shepherd: ['Counting sheep. Not for sleep. For work.'], baker: ['Kneadin dough, mind your business.'],
  fisher: ['Shh, you\'ll scare the fish.'], kid: ['TAG! You\'re it!'],
};
const BANTER = [
  ['You see the new one walkin round?', 'Ugly ahh. Yeah I saw.'], ['Did you eat my bread?', 'Define "eat".'], ['The Shades were loud last night.', 'That was your snoring.'],
  ['I think the green guy\'s cool.', 'He called me "demon" for an hour.'], ['Nice hat.', 'It\'s my hair.'], ['I\'m gonna be a hero one day.', 'You tripped on a flower this morning.'],
  ['Your sheep got out again.', 'They\'re free spirits.'], ['Who keeps diggin holes by the well?', '...not me.'], ['I had a dream I could fly.', 'Bro you can\'t even jump right.'],
];
const CAVE_BANTER = [['Fire?', 'FIRE.'], ['Me hungry.', 'Me also hungry. We hunt?'], ['Ugh.', 'Ugh ugh.'], ['Rock?', 'NICE rock.']];
const ADV_BANTER = [['Did you push to main again?', 'Only on Fridays.'], ['My visor is lagging.', 'Have you tried turning your face off and on?'], ['The primitives are back.', 'Be nice, they invented the block.']];
// Reactions: greeting you, kids tagging along, presents, Shade warnings, and calling out what you're doing.
const REACT = {
  greet: ['Ayy look who it is!', 'Yo! You back? Thought the Shades ate you.', 'Heyyy, welcome back. Still ugly but welcome.', 'Oh it\'s you! Wipe your feet.', 'There they go! The legend! The myth! The mid!'],
  gift: ['Here, I made you somethin. Don\'t get weird about it.', 'For my favorite helper. Still ugly, but helpful.', 'Take this. You earned it. Don\'t tell the others.'],
  shade: ['SHADE! Get inside, everybody!', 'Yo there\'s a Shade by the trees, RUN!', 'Nope nope nope, I\'m goin home.', 'Lock your doors, the Shades out!'],
  grudge: ['Stay over there.', 'Back up, Mr. Punchy.', 'I\'m watchin you.', 'Don\'t come near me, I bruise easy.'],
  kid: ['Can I come with you?! I\'m coming with you.', 'Are you an adventurer? I\'m your sidekick now.', 'I\'m following you. You can\'t stop me.'],
  kidtag: ['Where we goin?', 'Are we there yet?', 'This is so cool. You\'re kinda slow though.', 'Can I hold your sword? ...no? Okay.', 'My mom says you look weird. I think you look AWESOME.'],
  kidbye: ['Mom\'s callin me. Bye!', 'Okay I\'m bored. Bye!', 'Gotta go, it\'s snack time!'],
  stare: ['Why you starin at me like that? I ain\'t a crafting table.', 'Take a picture, it last longer.', 'Bro lookin at me like I owe him iron.', 'Blink, weirdo.', 'You keep starin, I\'m chargin rent.'],
  sprint: ['Why you runnin? Ain\'t nobody chasin you. Nobody want you.', 'Slow down, Speedy, it\'s a village not a racetrack!', 'Bro sprintin like the Shades got his address.', 'Walk! You gon trample the flowers!'],
  fly: ['Look at Mr. Creative Mode up there!', 'Get down here and walk like a normal person!', 'Bro flyin cuz the ground rejected him.'],
  swim: ['You swimmin or drownin?', 'Don\'t pee in the well!', 'Bro out there doin laps like it\'s the olympics.'],
};
const REACT_CAVE = {
  greet: ['UGH! You back! Me happy. Face still flat.', 'FRIEND! Me wave! See? WAVE!'], gift: ['Me give you thing! Is good thing! Maybe.'],
  shade: ['DARK MAN! HIDE!', 'Shadow thing! Me go cave!'], grudge: ['YOU. STAY THERE.', 'Me remember hit. Me remember FOREVER.'],
  kid: ['Me come too! Me brave!'], kidtag: ['We hunt? We hunt mammoth?', 'You walk weird. Me copy.'], kidbye: ['Me go. Mom make fire.'],
  stare: ['WHY YOU LOOK?!', 'You look, me look. Who win?'], sprint: ['WHY RUN? Mammoth coming?!'], fly: ['YOU FLY?! YOU BIRD?!'], swim: ['You in water! Water cold! Why!'],
};
const REACT_ADV = {
  greet: ['Welcome back. Your visitor badge is... nonexistent.', 'Hello again. Our scanners missed you. They did not.'], gift: ['A token of appreciation. It is tracked. Do not sell it.'],
  shade: ['Hostile detected. Initiating panic protocol.', 'Shade proximity alert! Everyone indoors!'], grudge: ['Maintain a distance of four meters, please.', 'Your assault is on file. Permanently.'],
  kid: ['Requesting permission to follow. Permission granted. By me.'], kidtag: ['Logging your route. For science.', 'Your stride is inefficient. I love it.'], kidbye: ['Curfew alarm. Logging off!'],
  stare: ['Unauthorised staring detected.', 'Please stop scanning me with your eyes. That is my job.'], sprint: ['Speed limit in the sector is a brisk walk.'], fly: ['Unlicensed flight detected.'], swim: ['Water quality just dropped forty percent.'],
};
// Right after you hit someone they're frightened, then angry, then (after a while) just holding a grudge.
const SCARED = {
  0: { scared: ['Get AWAY from me!', 'Don\'t touch me! HELP!', 'Stay back! I\'m warnin you!', 'Somebody help! This one\'s crazy!'],
    angry: ['I ain\'t talkin to you right now.', 'Nah. Not after that. Go away.', 'Shop\'s closed. For YOU.', 'You got some nerve walkin up to me.'],
    sorry: ['...Fine. Just give me some space.', 'Sorry don\'t fix bruises. But okay.'], warn: ['Yo! They just hit {name}! Watch out!', 'Everybody back up, this one swingin!', 'Hey! Leave {name} alone!'] },
  1: { scared: ['AAAH! NO HIT! NO HIT!', 'BAD! RUN! RUN!'], angry: ['Me no talk. Me MAD.', 'Grr. Go.'], sorry: ['Hmph. Me think about it.'], warn: ['DANGER! It hit {name}!', 'Hide! It hitty!'] },
  2: { scared: ['Assault in progress! Keep away!', 'Personal space breach! Back off!'], angry: ['Communication suspended. Reason: you.', 'I have nothing to say to you. Logged.'],
    sorry: ['Apology... noted. Trust restoring at one percent per minute.'], warn: ['Alert: {name} was attacked! Keep your distance!', 'Hostile visitor! Everyone stay clear!'] },
};
// Parrots repeat what they've heard around the village.
const PARROT = ['SQUAWK! UGLY AHH BOI!', 'Pretty bird! PRETTY BIRD!', 'BRAWK! Who let blockhead in?', 'Hello! HELLO! ...goodbye.', 'SQUAWK! Broke ahh!', 'Cracker? CRACKER?!', 'BAWK! Weak ahh punch!', 'Ooh ooh AAH! ...wrong animal.', 'RAWK! Wipe your feet!'];
const GIFTS = { farmer: IT.BREAD, baker: IT.BREAD, fisher: IT.COOKED_FISH, smith: IT.IRON_INGOT, librarian: IT.APPLE, cleric: IT.GOLDEN_APPLE, shepherd: IT.COOKED_MUTTON, kid: IT.BERRIES };
const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const dirName = (dx, dz) => DIRS[((Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) % 8) + 8) % 8];

const QUESTS = {
  farmer: [{ title: 'Harvest Help', ask: 'My back is killing me. Could you bring me 6 Wheat? There\'s a field right here, or plant your own.', need: { item: IT.WHEAT, n: 6 }, reward: [[IT.BREAD, 4], [IT.IRON_INGOT, 3]], thanks: 'Bless you! Here, fresh bread and some iron I found in the dirt.' }],
  smith: [{ title: 'Fuel the Forge', ask: 'The forge is cold. Bring me 8 Coal and I\'ll make it worth your while.', need: { item: IT.COAL, n: 8 }, reward: [[toolId('pick', 2), 1]], thanks: 'Now THAT\'s a fire. Take this pickaxe, it\'ll eat through iron.' },
    { title: 'Iron Will', ask: 'I need 5 Iron Ingots for a commission. Smelt some ore and bring them over.', need: { item: IT.IRON_INGOT, n: 5 }, reward: [[toolId('sword', 2), 1], [IT.COOKED_MEAT, 4]], thanks: 'Perfect. Here, a proper sword. Point the sharp end away from you.' }],
  librarian: [{ title: 'A Glittering Footnote', ask: 'I\'m writing a book on gems. I need a real Diamond to describe. Just one!', need: { item: IT.DIAMOND, n: 1 }, reward: [[IT.STAR_CHART, 1], [IT.GOLDEN_APPLE, 1]], thanks: 'Exquisite! Take this old star chart. It shows a path to the moon. Ha! As if.' }],
  cleric: [{ title: 'Lights Out', ask: 'The Shades grow bold. Defeat 3 of them at night and I\'ll bless you properly.', need: { kill: 'shade', n: 3 }, reward: [[IT.GOLDEN_APPLE, 2], [B.LANTERN, 3]], thanks: 'The village sleeps easier tonight. Take these, you\'ve earned them.' }],
  shepherd: [{ title: 'Wool Gathering', ask: 'Winter\'s coming and the kids need blankets. Bring me 4 White Wool?', need: { item: B.WOOL_WHITE, n: 4 }, reward: [[IT.COOKED_MEAT, 6], [B.LANTERN, 2]], thanks: 'So soft! The little ones will be warm. Here, for your trouble.' }],
  baker: [{ title: 'Meat Pies', ask: 'I\'m inventing meat pies. Bring me 3 Raw Meat, from boars or yaks maybe?', need: { item: IT.RAW_MEAT, n: 3 }, reward: [[IT.BREAD, 6], [IT.BERRIES, 4]], thanks: 'The pies were a disaster but the bread is great. Take it!' }],
  fisher: [{ title: 'Spiky Problem', ask: 'Thornbacks keep wrecking my nets at night. Take care of 2 of them?', need: { kill: 'thornback', n: 2 }, reward: [[IT.DIAMOND, 2]], thanks: 'You did it! Found these in a fish once. Don\'t ask.' }],
  kid: [{ title: 'Flower for Mom', ask: 'It\'s my mom\'s birthday! Can you find me a Red Flower? Pleeease?', need: { item: B.FLOWER_RED, n: 1 }, reward: [[IT.BERRIES, 5], [IT.GLOOM_DUST, 2]], thanks: 'YAY! Here, my secret stash. Also... the green guy past the hills gave me this sparkly dust. Shh.' }],
};

// ----- Roast battles: three rounds, they roast you, you pick a comeback. Some land, some flop. -----
const COMEBACK = {
  fire: {
    farmer: ['You grow wheat all day and still can\'t raise your standards.', 'Your crops got more personality than you, {name}.', 'Even your scarecrow quit. Said the vibes were off.'],
    smith: ['You hammer iron all day and still came at me with a soft-ahh roast.', 'Only thing you ever forged was a personality. And it cracked.', 'Your anvil got more emotional range than you.'],
    librarian: ['You read every book in here and still ain\'t got one good line.', 'Your whole life is a footnote, {name}.', 'Even the books close when they see you comin.'],
    cleric: ['You pray every night and the sky still leaves you on read.', 'Bro blesses the whole village and it STILL didn\'t help your face.', 'Even the Shades skip your house. Not scary enough.'],
    shepherd: ['Your sheep got better hair AND better jokes.', 'Bro\'s only friends say "baa".', 'You count sheep for work AND to sleep. Get a hobby.'],
    baker: ['You bake all day and still can\'t get a rise outta me.', 'Your bread got more shape than your argument.', 'Bro is the only thing in that bakery that never got roasted right. Till now.'],
    fisher: ['Only thing you ever caught is feelings. Nobody returned em.', 'Fish see you and jump ON the hook to get away.', 'You smell like low tide and bad decisions.'],
    kid: ['Go to bed, it\'s past your bedtime.', 'Your mom still cuts the crust off your bread.', 'You lost a race to a chicken. I watched.'],
    any: ['{name}? Even your name sounds like a sneeze.', 'You talk big for someone who\'s lived in the same tiny house since birth.', 'You got a whole village and nobody laughs at your jokes. Including you.',
      'Your house got one window and it\'s STILL too much view of you.', 'Bro peaked at "villager". There\'s no level two for you.', 'I\'ve seen better comebacks from a respawn screen.'],
    cave: ['You think fire is magic, {name}.', 'You count to two and need a nap.', 'Your cave painting look like a sneeze.', 'Mammoth laugh at YOU. I hear it.'],
    adv: ['Your firmware\'s older than the moon, {name}.', 'You need an update just to blink.', 'Bold talk from someone running on a potato battery.', 'Even your AI assistant muted you.'],
  },
  mid: ['Nah, YOU ugly.', 'Okay and? Your mom.', 'Says the one with a unibrow.', 'At least I can leave this village.', 'You smell like a barn. Not even a nice barn.', 'Who asked though?', 'That\'s cap and you know it.'],
  weak: ['Um... no u.', 'That\'s... rude?', 'I\'m telling.', '...', 'Wow. Okay.', 'Your shoes are untied. Wait, you don\'t have shoes.', 'I know you are but what am I?', 'Uhh... cool shirt. Wait no.'],
};
const ROAST_REACT = {
  fire: ['OHHHHH-', '...nah that was personal.', '*stares at the ground for a sec*', 'Okay who TOLD you that?!', 'Bro... I gotta sit down.', 'You did NOT just say that. You did. Wow.'],
  mid: ['Mid. Next.', 'Eh. Seen better.', 'That\'s it? Okay.', 'Mmm. Lukewarm. Like your bath water.'],
  weak: ['HAHAHA. That\'s your comeback?', 'Lil bro said "no u".', 'Weak ahh comeback.', 'I\'m cryin. Not hurt. LAUGHIN.', 'Somebody write that down. Worst comeback ever.'],
};
const CROWD = {
  fire: ['OOOOOOH!', 'He got COOKED!', 'Somebody call a cleric!', 'NAH NAH NAH!', 'Ice cold!', 'That\'s gonna leave a mark!'],
  weak: ['Booo!', 'Ha! Weak!', 'Get off the stage!', 'Lil bro tried it.', 'Yikes.'],
  win: ['The NEW roast champ!', 'They ate. They left no crumbs.', 'Respect. Massive respect.'],
  lose: ['GET OUT!', 'Back to the tutorial!', 'They got washed!'],
  fight: ['FIGHT! FIGHT! FIGHT!', 'Get em!', 'Ooh it\'s goin DOWN!', 'My money\'s on the villager!'],
};
const CROWD_CAVE = { fire: ['OOOOG!', 'BURN! Like fire!', 'HA HA HA!'], weak: ['Boo. Boo boo.', 'Weak words.'], win: ['New big talker!'], lose: ['Ha! Lose!'] };
const CROWD_ADV = { fire: ['Critical hit!', 'Emotional damage registered.', 'That\'s a ratio.'], weak: ['Error: comeback not found.', 'Lag detected.'], win: ['New high score!'], lose: ['Game over, primitive.'] };
// ----- Jokes, by civilisation -----
const JOKES = [
  ['Why did the creeper cross the road?', 'To get to the other... SSSSSSIDE. *BOOM*'], ['What do you call a sheep with no legs?', 'A cloud. Fluffy and useless, like my cousin.'],
  ['Why don\'t Shades go to parties?', 'They always end up ghosting.'], ['What\'s a villager\'s favourite exercise?', 'Running away from you. Ha! ...okay that one\'s real.'],
  ['How do you make a tissue dance?', 'Put a little boogie in it. My kid told me that one. I hate it.'], ['Why did the pickaxe break up with the shovel?', 'It needed space. And diamonds.'],
  ['What do you call a cow at the edge of the world?', 'Udderly lost.'], ['Why was the chicken kicked out of the village?', 'Too many bad yolks.'],
];
const JOKES_CAVE = [['Why mammoth not hide in tree?', 'Because he VERY GOOD at it. HA. HA HA.'], ['What rock say to other rock?', 'Nothing. Rock no talk. HAAAA.'], ['Knock knock.', 'Who there? ...What is door? HAHA!']];
const JOKES_ADV = [['How many engineers does it take to change a lightbulb?', 'None. That\'s a hardware problem.'], ['Why did the robot go on holiday?', 'To recharge. *beep* That is my laugh.'], ['What do you call a primitive with a pickaxe?', 'A pioneer. Of disappointment. Hah.']];
// ----- What they think of a neighbour, by the neighbour's personality and their own -----
const GOSSIP = {
  grumpy: ['{who}? Grumpiest {title} alive. Yelled at a cloud yesterday. The cloud left.', '{who} hasn\'t smiled since the Great Thunderstorm.'],
  cheerful: ['{who}? Sweetest soul. TOO sweet. Nobody\'s that happy. What are they hiding?', '{who} said good morning to a rock. Twice.'],
  nervous: ['{who} sleeps with eleven lanterns. ELEVEN.', '{who} screamed at their own shadow last week. Lost, too.'],
  dramatic: ['{who} fainted at a sunset. On purpose.', '{who} calls every Tuesday "a day of destiny".'],
  philosopher: ['{who} stared at a block for three hours. Said it "stared back".', 'Ask {who} the time and you get a lecture about what time IS.'],
  gossip: ['{who}? Biggest mouth in town. Don\'t tell them anything. ...Unlike me.', '{who} knows everybody\'s business except their own.'],
  sleepy: ['{who} fell asleep mid-sentence. In MY house. Still there, I think.', '{who} once napped through a Shade attack. Woke up and asked for breakfast.'],
  braggart: ['{who} says they out-ran a Thornback. Backwards. I saw them trip over a carrot.', '{who} signs autographs nobody asked for.'],
};
const REL_HI = {
  love: ['There they are! My favourite person in the whole biome!', 'Ayyy, it\'s you! Come here, come here!', 'My day just got better.'],
  like: ['Oh hey, it\'s you. Good to see ya.', 'Back again? Can\'t stay away, huh?'],
  dislike: ['Oh. You.', 'Mm. What now.', 'Keep it short.'],
  hate: ['Don\'t even look at me.', 'I remember everything you did.'],
};
// ----- Fighting back: some folk throw hands when you hit them -----
const FIGHT = {
  0: { start: ['Oh you wanna FIGHT? Let\'s GO!', 'Bet. Square up!', 'That\'s it. Hands up, buddy!', 'You picked the WRONG {title}!'],
    hit: ['How\'d THAT feel?', 'POW! Weak ahh defence!', 'Sit DOWN!', 'Again? AGAIN?!', 'That\'s for the punch!'],
    quit: ['...Okay. Okay we even now.', 'Alright, I\'m tired. Don\'t try me again.', 'And STAY humble.'], sorry: ['...Fine. Truce. But I won.', 'Apology accepted. Barely.'] },
  1: { start: ['YOU HIT GROK? GROK HIT BACK!', 'FIGHT! FIGHT!', 'UGH! Me bonk you!'], hit: ['BONK!', 'HA! Me strong!', 'UGH UGH!'], quit: ['Me tired. Fight done.', 'Hmph. Me win.'], sorry: ['Ok. No more bonk.'] },
  2: { start: ['Self-defence protocol: ENGAGED.', 'Combat mode online. You asked for this.', 'Countermeasures deployed!'], hit: ['Direct hit!', 'Calculated.', 'Damage dealt: deserved.'], quit: ['Threat neutralised. Standing down.', 'Combat mode offline.'], sorry: ['Apology logged. Hostilities ceased.'] },
};
const FIGHTY = { braggart: 0.9, grumpy: 0.8, dramatic: 0.6, gossip: 0.3, cheerful: 0.2, philosopher: 0.2, sleepy: 0.15, nervous: 0 };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export class Talk {
  constructor(ctx) {
    this.ctx = ctx; this.state = { quests: {}, met: {}, flags: {} };
    this.el = document.getElementById('talk'); this.node = null; this.typing = 0; this.full = '';
    this.el.addEventListener('mousedown', e => {
      const b = e.target.closest('[data-opt]'); e.preventDefault();
      if (this.typing < this.full.length) { this.typing = this.full.length; this.render(); return; }
      if (b) this.choose(+b.dataset.opt);
    });
    document.addEventListener('keydown', e => {
      if (!this.open) return;
      if (e.key === 'Escape') { this.close(); e.preventDefault(); e.stopPropagation(); return; }
      if (e.key === ' ' || e.key === 'Enter') { if (this.typing < this.full.length) { this.typing = this.full.length; this.render(); } else if (this.node && this.node.opts.length === 1) this.choose(0); e.preventDefault(); return; }
      const n = +e.key; if (n >= 1 && n <= 9 && this.node && this.typing >= this.full.length && this.node.opts[n - 1]) { this.choose(n - 1); e.preventDefault(); }
    }, true);
  }
  toJSON() { return this.state; }
  load(o) { this.state = { quests: {}, met: {}, flags: {}, ...(o || {}) }; }

  // ----- who is this person -----
  profile(m) {
    if (m.type === 'alien') return this.ctx.alienProfile(m);
    const h = hashStr(m.vid || String(m.id)) >>> 0;
    const kid = m.prof === 'kid', civ = m.civ || 0;
    const names = civ === 1 ? (kid ? CAVE_KIDS : CAVE_NAMES) : civ === 2 ? (kid ? ADV_KIDS : ADV_NAMES) : kid ? KID_NAMES : NAMES;
    const name = names[h % names.length];
    const traitKeys = Object.keys(TRAITS), trait = kid ? (h % 2 ? 'cheerful' : 'gossip') : traitKeys[(h >>> 5) % traitKeys.length];
    const qs = QUESTS[m.prof] || QUESTS.farmer, quest = qs[(h >>> 9) % qs.length];
    return { name, trait, prof: m.prof, civ, title: CIV_PROF[civ][m.prof] || 'Villager', quest, h };
  }

  // ----- quest bookkeeping -----
  questOf(m) { return this.state.quests[m.vid]; }
  onKill(type) {
    for (const q of Object.values(this.state.quests)) if (q.state === 'active' && q.kill === type) { q.have = (q.have || 0) + 1; if (q.have === q.n) this.ctx.toast(`Quest: ${q.title} — done! Go back to ${q.giver}.`); }
    if (this.story) this.story.onKill(type); // side missions (story.js)
  }
  activeList() { return Object.values(this.state.quests).filter(q => q.state === 'active'); }

  // ----- conversation -----
  talk(m) {
    const pr = this.profile(m);
    this.mob = m; this.pr = pr; m.talkT = 1e9; m.state = 'talk';
    this.ctx.releasePointer(); this.open = true; this.el.classList.remove('hidden');
    if (m.type === 'alien') { const n = this.withBlunt(this.ctx.alienTree(m, pr, this)); m.react = { kind: 'wave', t: 0, dur: 2 }; this.go(n); return; } // he waves you over
    if (m.fightT > 0) { this.go(this.fightTalk(m, pr)); return; }
    if (m.scaredT > 0) { this.go(this.refuse(m, pr)); return; }
    const T = this.voice(pr), met = this.state.met[m.vid];
    this.state.met[m.vid] = (met || 0) + 1;
    let hi = met ? T.hi[(met + pr.h) % T.hi.length] : `${T.hi[pr.h % T.hi.length]} ${pr.civ === 1 ? `Me ${pr.name}. Me ${pr.title.toLowerCase()}.` : `I'm ${pr.name}, the ${pr.title.toLowerCase()} here.`}`;
    if (m.hits && performance.now() - (m.hitAt || 0) < 300000) hi = this.pick(ROAST.grudge) + ' ' + hi;
    else if (met && pr.civ === 0) { const r = this.rel(m); if (r >= 5) hi = this.pick(REL_HI.love); else if (r >= 2) hi = this.pick(REL_HI.like) + ' ' + hi; else if (r <= -5) hi = this.pick(REL_HI.hate); else if (r <= -2) hi = this.pick(REL_HI.dislike); }
    this.go(this.villagerHub(hi.replace('{prof}', pr.title.toLowerCase())));
  }
  // Too scared (or too angry) to talk or trade. Saying sorry calms them down a little faster.
  refuse(m, pr) {
    const L = SCARED[pr.civ] || SCARED[0], frightened = m.scaredT > 25;
    m.talkT = 0; m.state = 'cower';
    return { text: this.pick(frightened ? L.scared : L.angry), opts: [
      { label: 'I\'m sorry.', go: () => { m.scaredT = Math.max(0, m.scaredT - 15); return { text: this.pick(L.sorry), opts: [{ label: 'Okay.', go: () => null }] }; } },
      { label: '(Leave them alone)', go: () => null },
    ] };
  }
  // Mid-fight: you can say sorry and they lower their fists.
  fightTalk(m, pr) {
    const L = FIGHT[pr.civ] || FIGHT[0];
    return { text: this.pick(['You wanna talk NOW? Hands up!', 'Oh, NOW you wanna chat?', pr.civ === 2 ? 'Negotiation mid-combat? Unusual.' : 'Talk with your fists!']), opts: [
      { label: 'Okay okay, I\'m sorry!', go: () => { m.fightT = 0; m.scaredT = 0; m.state = 'idle'; this.bump(m, 1); this.crowd(m, 'weak'); return { text: this.pick(L.sorry), opts: [{ label: 'Truce.', go: () => null }] }; } },
      { label: '(Keep fighting)', go: () => null },
    ] };
  }
  // Cave folk and advanced folk have their own voices; village folk talk by personality.
  voice(pr) {
    if (pr.civ === 1) return { hi: CAVE.hi, story: CAVE.story, bye: CAVE.bye, prof: CAVE.prof[pr.prof] };
    if (pr.civ === 2) return { hi: ADV.hi, story: ADV.story, bye: ADV.bye, prof: ADV.prof[pr.prof] };
    const T = TRAITS[pr.trait]; return { ...T, prof: PROF_LINE[pr.prof] };
  }
  villagerHub(text) {
    const pr = this.pr, T = this.voice(pr);
    const q = this.questOf(this.mob);
    const opts = [
      { label: 'What\'s your story?', go: () => ({ text: T.story + ' ' + T.prof, opts: [{ label: 'Back', go: () => this.villagerHub(this.pick(['Anything else?', 'What else?', 'Hm?'])) }] }) },
      { label: q && q.state === 'active' ? `About "${q.title}"…` : q && q.state === 'done' ? 'Need anything else?' : 'Need any help?', go: () => this.questNode() },
      ...(this.story ? this.story.hubOpts(this) : []),
      { label: 'Heard any rumors?', go: () => ({ text: this.rumor(), opts: [{ label: 'Interesting…', go: () => this.villagerHub(this.pick(['Anything else?', 'So, yeah.', 'Mhm.'])) }] }) },
      { label: 'Roast battle!', go: () => this.roastBattle() },
      { label: 'Tell me a joke.', go: () => this.joke() },
      { label: 'What do you think of the neighbours?', go: () => this.neighbour() },
      { label: 'Roast me.', go: () => ({ text: this.roast(this.mob, true), opts: [{ label: 'Damn. Okay.', go: () => this.villagerHub(this.pick(['Hey, you asked.', 'Love you though.', 'Don\'t cry, it\'s a joke. Mostly.'])) }, { label: 'Your face though.', go: () => this.villagerHub(this.pick(['...okay that one hurt.', 'Oh you got jokes now?', 'Wow. In front of my whole village?'])) }] }) },
      { label: 'Bye.', go: () => { this.ctx.say(this.mob, T.bye); return null; } },
    ];
    return { text, opts };
  }
  questNode() {
    const pr = this.pr, m = this.mob, Q = pr.quest, q = this.questOf(m);
    const back = { label: 'Back', go: () => this.villagerHub('Anything else?') };
    if (q && q.state === 'done') return { text: this.pick(['You\'ve done plenty, friend. Go have an adventure!', 'All good here, thanks to you.', 'Nope! But I\'m telling everyone how helpful you are.']), opts: [back] };
    if (!q) {
      return { text: Q.ask, opts: [
        { label: 'I\'m on it!', go: () => {
          this.state.quests[m.vid] = { state: 'active', title: Q.title, giver: pr.name, item: Q.need.item || null, kill: Q.need.kill || null, n: Q.need.n, have: 0 };
          this.ctx.toast(`New quest: ${Q.title}`); this.ctx.questSound();
          return { text: this.pick(['Wonderful! I\'ll be right here.', 'You\'re a star. Don\'t take forever!', 'Really? Oh, thank you!']), opts: [back] };
        } },
        { label: 'Maybe later.', go: () => this.villagerHub(this.pick(['Suit yourself.', 'The offer stands!', 'Oh. Okay.'])) },
      ] };
    }
    const have = q.item ? this.ctx.count(q.item) : q.have || 0;
    const what = q.item ? `${q.n} ${this.ctx.nameOf(q.item)}` : `${q.n} ${q.kill === 'shade' ? 'Shades' : 'Thornbacks'}`;
    if (have >= q.n) {
      return { text: `${what}? You did it!`, opts: [{ label: q.item ? 'Here you go.' : 'Done and done.', go: () => {
        if (q.item) this.ctx.take(q.item, q.n);
        for (const [id, n] of Q.reward) this.ctx.give(id, n);
        q.state = 'done'; this.bump(m, 4); this.ctx.questSound(true); this.ctx.toast(`Quest complete: ${q.title}!`);
        return { text: Q.thanks, opts: [back] };
      } }] };
    }
    return { text: `Still need ${what}. You've got ${have} so far.`, opts: [{ label: 'Working on it!', go: () => this.villagerHub('Good luck!') }] };
  }
  rumor() {
    const pr = this.pr, a = this.ctx.alienPos(), me = this.mob.pos;
    const R = [
      `There's a green fella with huge eyes by a busted flying plate, out to the ${dirName(a.x - me.x, a.z - me.z)}, past the hills. Smokes something funny. Calls everybody "demon". Nice guy though.`,
      'Look up at night. Sometimes the stars... move. Old Petra swears one landed once.',
      'Follow the green beam of light in the sky and you\'ll find DOOM. My advice? Don\'t follow the green beam of light in the sky.',
      'Some walls aren\'t walls. My cousin walked through one and has never stopped bragging about it.',
      'A mossy pile of stones out in the open means someone buried something. Usually treasure. Once, a very angry chicken.',
      'Those tall shapes in the treeline at night? Don\'t stare. They don\'t like it. Or they like it too much.',
      'If you fly high enough, the sky goes black and the moon gets BIG. That\'s what the green fella says, anyway.',
      'Thornbacks paw the ground before they charge. Step aside and let them smack into a wall. Works every time. Mostly.',
      'Shades hate sunlight. Survive till morning and they puff away like smoke.',
      'They say there\'s a Golem King asleep under a ring of standing stones up in the mountains. Let him sleep, I say.',
    ];
    if (pr.prof === 'kid') return R[0].replace('There\'s a green fella', 'I SAW a green guy') + ' Don\'t tell my mom!';
    this.rumorI = ((this.rumorI ?? pr.h) + 1) % R.length;
    return R[this.rumorI];
  }
  pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  // What someone says as you walk past. Not random: it depends on who they are, what they're doing,
  // how they feel about you (did you help them? hit them?) and what they can see (your gear, your health,
  // the time of day). Lines rotate so the same person doesn't repeat themselves.
  chatter(m) {
    if (m.rm) return null; // Rick and Morty speak for themselves (js/agents.js)
    if (m.pinky) return this.pick(['mmm~ hi~', '*waves with the free hand*', 'shh, we\'re linking~', 'welcome to the island, sweetie~']);
    if (m.type === 'alien') return this.pick(['*vibing*', 'ayy, demon!', 'stay chill', '*exhales a tiny smoke ring*', 'welcome to the lounge', 'you want a hit? just ask, demon']);
    const pr = this.profile(m), q = this.questOf(m), P = this.ctx.playerInfo ? this.ctx.playerInfo() : {};
    const civ = pr.civ, now = performance.now();
    m.said = m.said || {};
    const once = (key, arr) => { const i = (m.said[key] = ((m.said[key] ?? pr.h) + 1)) % arr.length; return arr[i]; };
    if (m.state === 'sleep') return this.pick(['zzz...', '*snore*', 'mmh... five more minutes...']);
    if (m.scaredT > 0) { const L = SCARED[civ] || SCARED[0]; return this.pick(m.scaredT > 25 ? L.scared : L.angry); }
    if (m.hits && now - (m.hitAt || 0) < 300000) return once('grudge', civ === 1 ? ['YOU HIT ME. ME REMEMBER.', 'Bad face. Bad hand.'] : ROAST.grudge);
    if (P.high > 0.25 && Math.random() < 0.7) return once('high', civ === 1 ? ['Why you eyes red? You eat purple berry?', 'Hehe. You walk funny-er.'] : ROAST.high);
    if (m.state === 'work' && Math.random() < 0.5) return civ === 2 ? 'Busy. Running diagnostics.' : civ === 1 ? 'Me busy. Go.' : once('work', WORKING[pr.prof] || WORKING.farmer);
    if (q && q.state === 'active') { const have = q.item ? this.ctx.count(q.item) : q.have || 0; if (have >= q.n) return 'You got it! Bring it here, bring it here!'; if (Math.random() < 0.5) return this.pick(['How\'s that favor comin along?', 'Still waitin on you, no pressure. Some pressure.']); }
    if (q && q.state === 'done' && Math.random() < 0.5) return once('liked', ROAST.liked);
    if (!q && this.state.met[m.vid] && Math.random() < 0.25) return civ === 1 ? 'You! Help Grok? ...me mean, help ME.' : this.pick(['Psst! I could use a hand.', 'Got a minute? I need help!', 'Hey! You! You look helpful.']);
    const roasty = civ === 0 ? ROASTY[pr.trait] ?? 0.3 : 0.4;
    if (Math.random() < roasty) return this.roast(m);
    if (civ === 1) return once('cave', CAVE.chatter);
    if (civ === 2) return once('adv', ADV.chatter);
    if (P.night && Math.random() < 0.5) return once('night', ROAST.night);
    return once('trait', CHATTER[pr.trait] || CHATTER.cheerful);
  }
  // A roast aimed at whatever they can actually see about you.
  roast(m, asked) {
    const pr = this.profile(m), P = this.ctx.playerInfo ? this.ctx.playerInfo() : {}, n = (P.heldName || '').toLowerCase();
    if (pr.civ === 1) return this.pick(ROAST.cave);
    if (pr.civ === 2) return this.pick(ROAST.adv);
    const opts = [];
    if (!P.held) opts.push(...ROAST.empty); else if (n.includes('wooden')) opts.push(...ROAST.wood); else if (n === 'dirt' || n.includes('dirt')) opts.push(...ROAST.dirt);
    else if (n.includes('sword')) opts.push(...ROAST.sword); else if (n.includes('pickaxe')) opts.push(...ROAST.pick); else if (n.includes('axe')) opts.push(...ROAST.axe);
    else if (P.isFood) opts.push(...ROAST.food); else if (P.held < 100) opts.push(...ROAST.block.map(x => x.replace('{item}', n)));
    if (P.flying) opts.push(...ROAST.fly); if (P.wet) opts.push(...ROAST.swim);
    if ((this.state.met[m.vid] || 0) > 4) opts.push(...ROAST.again);
    if (P.hp != null && P.hp <= 6) opts.push(...ROAST.hurt);
    if (P.food != null && P.food <= 6) opts.push(...ROAST.hungry);
    if (P.high > 0.25) opts.push(...ROAST.high);
    if (P.night) opts.push(...ROAST.night);
    if (asked || !opts.length || Math.random() < 0.5) opts.push(...ROAST.look, ...ROAST.look);
    return this.pick(opts);
  }
  // A reaction to something you just did, in their own voice (see REACT). 'notice' works out what they see.
  line(m, kind) {
    if (m.type === 'parrot') return this.pick(PARROT);
    if (m.type !== 'villager') return null;
    const pr = this.profile(m), P = this.ctx.playerInfo ? this.ctx.playerInfo() : {}, civ = pr.civ;
    if (kind === 'warn') {
      const name = m.warnOf ? this.profile(m.warnOf).name : 'somebody';
      return this.pick((SCARED[civ] || SCARED[0]).warn).replace('{name}', name);
    }
    if (kind === 'notice') {
      if (P.flying) kind = 'fly'; else if (P.wet) kind = 'swim'; else if (P.speed > 5.5) kind = 'sprint';
      else return civ === 0 && Math.random() < (ROASTY[pr.trait] ?? 0.3) + 0.2 ? this.roast(m) : null;
    }
    const L = (civ === 1 ? REACT_CAVE : civ === 2 ? REACT_ADV : REACT)[kind] || REACT[kind];
    if (!L) return null;
    m.said = m.said || {};
    const i = (m.said['r' + kind] = (m.said['r' + kind] ?? pr.h) + 1) % L.length;
    return L[i];
  }
  // Someone you did a favour for brings you a little something now and then.
  gift(m) {
    const q = this.questOf(m);
    if (!q || q.state !== 'done') return null;
    const k = 'gift:' + m.vid, now = Date.now();
    if (now - (this.state.flags[k] || 0) < 600000) return null;
    this.state.flags[k] = now;
    return GIFTS[m.prof] || IT.APPLE;
  }
  // What they shout when you hit them.
  hurtLine(m) {
    const pr = this.profile(m);
    if (pr.civ === 1) return this.pick(['OW! ME HIT BACK! ...later.', 'UGH! Why you hit Grok?!', 'Ow. Rock hit softer.']);
    if (pr.civ === 2) return this.pick(['Assault detected. Filing a report.', 'Ow! My warranty!', 'Unacceptable. Also ow.']);
    if (m.kid) return this.pick(['WAAAH! MOM!', 'Ow! I\'m telling!', 'You hit a KID? Weird ahh.']);
    return this.pick(['Ow! Weak ahh punch though.', 'Hey! What was that for?!', 'Guards! ...we don\'t have guards.', 'You really just did that? Disrespectful ahh.', 'Rude!']);
  }
  // Two neighbours chatting in the square.
  banter(a, b) {
    const civ = a.civ || 0, L = civ === 1 ? CAVE_BANTER : civ === 2 ? ADV_BANTER : BANTER;
    return L[((hashStr(String(a.id + b.id)) >>> 0) + Math.floor(performance.now() / 30000)) % L.length];
  }
  // Zorp shares: an extra option on his menu, and you get high for a while.
  withBlunt(node) {
    if (!node || !this.ctx.getHigh || (this.mob && (this.mob.pinky || this.mob.op))) return node; // the Mwahri (and the Straw Hats) don't smoke
    const back = { label: 'Back', go: () => this.withBlunt(this.ctx.alienTree(this.mob, this.pr, this)) };
    node.opts = [{ label: 'Puff puff pass?', go: () => {
      const lvl = this.ctx.highLevel ? this.ctx.highLevel() : 0;
      if (lvl > 0.7) return { text: this.pick(['nah demon, you\'re cooked already. look at your eyes. LOOK at them. ...oh you can\'t. trust me.', 'whoa whoa. one at a time, demon. let it ride.']), opts: [back] };
      return { text: this.pick(['*takes a long drag, holds it, nods slowly, and passes it over* careful demon. this is moon-grown. hits different up here.', '*grins* finally, someone with taste. *passes it* small puffs, demon. small puffs.', 'ayyy, my demon. *passes it over* the cherry\'s fresh. don\'t hog it.']), opts: [
        { label: '*take a hit*', go: () => { this.ctx.getHigh(); return { text: this.pick(['*watches you cough* hahaha. yeah. yeah it does that. welcome to the lounge, demon.', 'there it is. now look at the sky for a sec. ...see? SEE?', 'pass it back, demon. ...demon. DEMON. you\'re still holding it.']), opts: [{ label: '*pass it back*', go: () => { this.ctx.say(this.mob, 'stay chill, demon'); return null; } }] }; } },
        { label: 'Nah, I\'m good.', go: () => ({ text: 'respect. more for me. *takes a huge hit*', opts: [back] }) },
      ] };
    } }, ...node.opts];
    return node;
  }

  // ----- how much they like you: quests, roast battles and kindness up, punches down -----
  rel(m) { return ((this.state.rel || {})[m.vid]) || 0; }
  bump(m, d) { if (!m || !m.vid) return; const R = this.state.rel = this.state.rel || {}; R[m.vid] = Math.max(-10, Math.min(10, (R[m.vid] || 0) + d)); }
  // Does this person throw hands when you hit them? Fixed per person, from who they are.
  fightsBack(m) {
    if (m.type !== 'villager' || m.prof === 'kid' || m.kid) return false;
    const pr = this.profile(m), p = pr.civ === 1 ? 0.8 : pr.civ === 2 ? 0.5 : FIGHTY[pr.trait] ?? 0.3;
    return ((pr.h >>> 13) % 100) / 100 < p;
  }
  fightLine(m, kind) { const pr = this.profile(m), L = FIGHT[pr.civ] || FIGHT[0]; return this.pick(L[kind] || L.hit).replace('{title}', pr.title.toLowerCase()); }
  // Nearby folk react out loud to what just happened (roast battle, a fight).
  crowd(m, kind) {
    if (!this.ctx.nearby) return;
    const civ = this.profile(m).civ, L = (civ === 1 ? CROWD_CAVE : civ === 2 ? CROWD_ADV : CROWD)[kind] || CROWD[kind];
    this.ctx.nearby(m, 14).slice(0, 3).forEach((n, i) => setTimeout(() => this.ctx.say(n, this.pick(L)), 250 + i * 350 + Math.random() * 200));
  }
  joke() {
    const pr = this.pr, L = pr.civ === 1 ? JOKES_CAVE : pr.civ === 2 ? JOKES_ADV : JOKES;
    this.jokeI = ((this.jokeI ?? pr.h) + 1) % L.length; const [a, b] = L[this.jokeI];
    return { text: a, opts: [{ label: pr.civ === 1 ? 'What?' : 'I dunno, what?', go: () => { setTimeout(() => this.ctx.blip(this.mob, true), 300); return { text: b, opts: [
      { label: 'HAHA!', go: () => { this.bump(this.mob, 1); return this.villagerHub(this.pick(['See? I\'m hilarious.', 'I got a million of em.', pr.civ === 1 ? 'HA! Grok funny!' : 'Finally, an audience.'])); } },
      { label: '*groan*', go: () => this.villagerHub(this.pick(['Tough crowd.', 'Your loss.', 'You\'ll laugh later. In bed. Alone.'])) },
    ] }; } }] };
  }
  // What they think of someone else in town.
  neighbour() {
    const m = this.mob, others = this.ctx.nearby ? this.ctx.nearby(m, 40).filter(n => n.type === 'villager') : [];
    if (!others.length) return { text: this.pick(['Who? Nobody lives near me. That\'s how I like it.', 'Everyone\'s out. Peace and quiet!']), opts: [{ label: 'Back', go: () => this.villagerHub('Anything else?') }] };
    const n = others[Math.floor(Math.random() * others.length)], o = this.profile(n), pr = this.pr;
    const t = this.pick(GOSSIP[o.trait] || GOSSIP.gossip).replace(/\{who\}/g, o.name).replace('{title}', o.title.toLowerCase());
    const pre = pr.civ === 1 ? 'Hrm. ' : pr.civ === 2 ? 'Accessing file... ' : pr.trait === 'gossip' ? 'Ooh, sit DOWN. ' : pr.trait === 'grumpy' ? 'Ugh. ' : '';
    return { text: pre + t, opts: [{ label: 'Ask about someone else', go: () => this.neighbour() }, { label: 'Back', go: () => this.villagerHub(this.pick(['You didn\'t hear it from me.', 'Anyway!', 'Don\'t repeat that.'])) }] };
  }
  // Roast battle: three rounds. Fire comebacks score 2, mid 1, weak 0. Four or more and you win.
  roastBattle(round = 1, score = 0, react = '') {
    const m = this.mob, pr = this.pr;
    if (round > 3) {
      const win = score >= 4, close = score === 3;
      this.bump(m, win ? 2 : close ? 1 : 0); this.crowd(m, win ? 'win' : 'lose');
      if (win) { const k = 'roastwin:' + m.vid; this.state.flags.roastWins = (this.state.flags.roastWins || 0) + 1;
        if (!this.state.flags[k]) { this.state.flags[k] = 1; const g = GIFTS[m.prof] || IT.APPLE; this.ctx.give(g, 1); this.ctx.toast(`${pr.name} gave you ${this.ctx.nameOf(g)} for winning the roast battle!`); }
        this.ctx.questSound(true); }
      const verdict = win ? this.pick(['...Okay. You won. I\'m goin home to rethink my whole life.', 'Respect. You cooked me. I\'m well done.', 'Alright alright! You win! Take this and leave my dignity alone.'])
        : close ? this.pick(['Draw. Barely. Don\'t get cocky.', 'Not bad. Not good. But not bad.']) : this.pick(['HA! Get outta here, lil bro. Practice on a chicken first.', 'Undefeated! Somebody bring me a crown!', 'That was too easy. Next!']);
      return { text: (react ? react + ' ' : '') + verdict + ` (Score: ${score}/6)`, opts: [{ label: 'Rematch!', go: () => this.roastBattle() }, { label: 'Back', go: () => this.villagerHub(win ? 'You still ugly though.' : 'Anything else, champ? Not you. Me. I\'m champ.') }] };
    }
    const intro = round === 1 ? (pr.civ === 1 ? 'ROAST BATTLE! Me go first! ' : pr.civ === 2 ? 'Initiating roast battle. Round one. ' : 'Oh you wanna battle? Bet. Round one. ') : `${react} Round ${round}. `;
    const C = COMEBACK, civ = pr.civ;
    const fire = this.pick(civ === 1 ? C.fire.cave : civ === 2 ? C.fire.adv : [...(C.fire[pr.prof] || []), ...C.fire.any]).replace(/\{name\}/g, pr.name);
    const opts = shuffle([[fire, 2], [this.pick(C.mid), 1], [this.pick(C.weak), 0]]).map(([label, pts]) => ({ label, go: () => {
      const kind = pts === 2 ? 'fire' : pts === 1 ? 'mid' : 'weak';
      if (kind !== 'mid') this.crowd(m, kind);
      if (kind === 'fire') m.react = { kind: 'facepalm', t: 0, dur: 1.6 };
      return this.roastBattle(round + 1, score + pts, this.pick(ROAST_REACT[kind]));
    } }));
    return { text: intro + this.roast(m, true), opts };
  }
  // ----- engine -----
  go(node) {
    if (!node) { this.close(); return; }
    this.node = node; this.full = node.text; this.typing = 0; this.render();
    this.ctx.blip(this.mob);
  }
  choose(i) {
    const o = this.node && this.node.opts[i]; if (!o) return; this.ctx.click();
    const m = this.mob, next = o.go ? o.go() : null;
    if (m && m.type === 'alien') this.zorpReact(m, o.label, next ? next.text : '');
    this.go(next);
  }
  // Zorp acts out what he says: a gesture picked from what you said and how he answers.
  zorpReact(m, label, text) {
    // What you asked decides first; if that says nothing, how he answers does.
    const pickKind = (t, q) => {
      const has = (...w) => w.some(x => t.includes(x));
      if (has('take a hit', 'cough')) return 'laugh';
      if (has('passes it', 'passes', 'puff puff')) return 'offer';
      if (has('cooked', 'one at a time', 'whoa whoa')) return 'headshake';
      if (has('later', 'bye', 'stay chill', 'pass it back')) return 'wave';
      if (!q && has('saucer', 'fix', 'ship', 'crash')) return 'facepalm';
      if (has('smoking', 'herb', 'what is that')) return 'show';
      if (!q && has('alien', 'who are you', 'demon', 'up where')) return 'shrug';
      if (q && has('*shrugs', 'who knows', 'i dunno')) return 'shrug';
      if (has('more for me', 'huge hit', '*takes a', 'puff*', 'drag', 'exhale')) return 'puff';
      if (has('haha', 'hehe', 'lol', 'giggle')) return 'laugh';
      if (has('moon', 'sky', 'star', 'planet', 'space', 'up there')) return 'point';
      if (q && has('busted', 'broke', 'crash')) return 'facepalm';
      if (has('word is', 'chill', 'vibe')) return 'nod';
      if (has('bring', 'need', 'quest', 'find me') || (q && t.includes('?'))) return 'think';
      return null;
    };
    const kind = pickKind(label.toLowerCase(), false) || pickKind(text.toLowerCase(), true) || 'nod';
    m.react = { kind, t: 0, dur: kind === 'laugh' ? 2.4 : kind === 'wave' ? 2.2 : 2 };
    if (kind === 'laugh') for (let i = 0; i < 6; i++) setTimeout(() => this.ctx.blip(m, true), 200 + i * 140);
  }
  update(dt) {
    if (!this.open) return;
    if (this.mob && (this.mob.deadT >= 0 || this.mob.pos.distanceTo(this.ctx.playerPos()) > 8)) { this.close(); return; }
    if (this.typing < this.full.length) {
      const before = Math.floor(this.typing); this.typing = Math.min(this.full.length, this.typing + dt * 55);
      if (Math.floor(this.typing) !== before) { this.render(); if (Math.floor(this.typing) % 3 === 0 && this.full[Math.floor(this.typing)] !== ' ') this.ctx.blip(this.mob, true); }
    }
  }
  render() {
    const pr = this.pr, n = this.node; if (!n) return;
    const done = this.typing >= this.full.length;
    const text = this.full.slice(0, Math.floor(this.typing)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*([^*]+)\*/g, '<i>*$1*</i>');
    this.el.innerHTML = `<div class="who"><b>${pr.name}</b> <span>${pr.title}${pr.trait && pr.trait !== 'alien' ? ' · ' + pr.trait : ''}</span></div>
      <div class="said">${text}${done ? '' : '<span class="caret">▌</span>'}</div>
      <div class="opts">${done ? n.opts.map((o, i) => `<button data-opt="${i}"><b>${i + 1}</b> ${o.label}</button>`).join('') : '<span class="muted">click or Space to skip</span>'}</div>`;
  }
  close() {
    if (!this.open) return;
    this.open = false; this.el.classList.add('hidden');
    if (this.mob) { this.mob.talkT = 1.2; this.mob.state = 'idle'; }
    this.mob = null; this.node = null;
    this.ctx.relock();
  }
}
