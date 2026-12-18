// The story that runs through every chapter. The Archive, Tock, the Keeper and the made-up helpers are fiction, and no
// line here states a historical fact: facts live in the level files, each with its source. A real person appears only as a
// `{ quote: '<id>' }` line, a card with the exact words from data/quotes.js (see LEVEL_FORMAT.md, "Real people's words").
// Every chapter follows that rule; the pattern is in .workspace/notes/real_guides_rewrite_pattern.md.
//
// chapters[level id]:
//   before    lines played before the level's own briefing
//   beats     {missions done: lines}, played when that many missions of the level are finished
//   outroPre  lines played before the level's closing briefing
//   after     lines played after it
//   recap     one paragraph for "The story so far" in the menu
(() => {
  const K = t => ({ who: 'The Keeper', text: t });   // the nameless Keeper of the Archive, in the codename rite only
  const D = t => ({ who: 'Drill Sergeant', text: t });
  const T = t => ({ who: 'Tock', text: t });
  const N = t => ({ who: '', text: t });
  // A line marked named is skipped until the player has a codename. {name} in any line becomes the short codename
  // (adjective and animal), {fullname} the whole codename; both read "Scout" when none is chosen yet.
  const named = l => ({ ...l, named: true });

  window.STORY = {
    opening: 'You are the newest recruit of the Archive, the hidden library that keeps the true record of history. Finish Training Camp and the Archive Trials, and the Chrono Compass will choose you.',

    // Codename ceremony at the end of Training Camp: one word from each list. The chosen codename is kept only in the
    // save in the browser, never in these files. Every pair on the first list of candidates can be made here:
    // Running Bear, Dark Horse, Lone Badger, Stalking Badger, Laughing Badger.
    codenames: {
      adjectives: ['Laughing', 'Running', 'Dark', 'Lone', 'Stalking', 'Brave', 'Quiet', 'Swift', 'Clever', 'Bold',
        'Lucky', 'Steady', 'Silent', 'Mighty', 'Gentle', 'Curious', 'Sneaky', 'Jolly', 'Wild', 'Proud',
        'Patient', 'Hidden', 'Bright', 'Golden', 'Silver', 'Midnight', 'Dusty', 'Fearless', 'Friendly', 'Speedy',
        'Sleepy', 'Hungry', 'Tiny', 'Giant', 'Wise', 'Rusty', 'Spotted', 'Striped', 'Dancing', 'Howling'],
      animals: ['Badger', 'Bear', 'Horse', 'Fox', 'Wolf', 'Owl', 'Hawk', 'Eagle', 'Falcon', 'Otter',
        'Beaver', 'Raccoon', 'Moose', 'Bison', 'Coyote', 'Lynx', 'Panther', 'Tiger', 'Lion', 'Cheetah',
        'Rhino', 'Gorilla', 'Elephant', 'Dolphin', 'Shark', 'Turtle', 'Frog', 'Gecko', 'Rabbit', 'Squirrel',
        'Raven', 'Heron', 'Penguin', 'Walrus', 'Goat', 'Ram', 'Mustang', 'Armadillo', 'Jaguar', 'Hedgehog'],
      actions: ['running for the woods', 'heading for the hills', 'crossing the river', 'climbing the tall pine',
        'racing the wind', 'watching from the ridge', 'dashing through the snow', 'hiding in the tall grass',
        'following the North Star', 'guarding the bridge', 'jumping over the fence', 'rolling down the hill',
        'listening at the door', 'reading the old map', 'marching at sunrise', 'riding the night train',
        'sailing past the lighthouse', 'walking the long road', 'digging for treasure', 'chasing the thunder',
        'flying over the valley', 'keeping the campfire bright', 'reading by lantern light', 'counting the stars',
        'sneaking past the guard', 'racing home for supper', 'dancing in the rain', 'laughing at the storm',
        'carrying the secret map', 'crossing the desert', 'paddling down the creek', 'following muddy footprints',
        'climbing out of the canyon', 'riding the big wave', 'singing in the canoe', 'napping in the sun',
        'howling at the moon', 'waiting by the gate', 'swimming across the lake', 'coming home at dawn'],
    },
    // Played as dialogue just before the rite (the Drill Sergeant hands the recruit over to the Keeper).
    codenameIntro: [
      D('That is the end of your training, recruit. One thing is left, and it is not mine to give.'),
      D('The Keeper of the Archive is waiting for you. Walk slowly, and stand tall.'),
    ],
    // The codename rite, run by the Keeper (no name, no past) in the dark Archive (engine.js namingCeremony). Lines without
    // {name} or {fullname} can have recorded voices; the few that name the scout are kept short. Order: opening, then for
    // each part its lines, the pick and the line after it, then beforeReveal, the whole name, afterReveal (the Keeper's
    // lead-in and Steuben's card, a `quote` beat), oathLead, the oath (held ✕ seals it and writes the codename to the
    // save), sealed, the Roll of Scouts with rollLine, and charge.
    rite: {
      opening: [
        N('The Archive is dark and still. One lamp burns over the Book of Record.'),
        N('A brass Compass rests on the open page. Its needle does not move.'),
        K('Come in, recruit. Stand here, beside the Book.'),
        K('Every scout of the Archive has stood in this spot, on a night like this one.'),
        K('Tonight you choose your codename.'),
        K('Your real name belongs to your home and your family. On a mission, you keep it safe and you do not say it.'),
        K('Your codename is the name you use out there. People in every time and place will know you by it.'),
        K('So we do not hurry. A codename has three parts, and each part says something true about you.'),
      ],
      picks: [
        { key: 'adjectives', cols: 8, ask: 'Choose your word', meaning: 'How you move through the world', lines: [
          K('The first part is a word. It tells how you move through the world.'),
          K('Some scouts are quiet. Some are bold. Some laugh, even on a hard day.'),
          K('Do not pick the word that sounds the coolest. Pick the word that is you.'),
        ], after: K('Good. That is how you move through the world.') },
        { key: 'animals', cols: 8, ask: 'Choose your animal', meaning: 'What you are', lines: [
          K('The second part is an animal. It tells what you are.'),
          K('An owl sees what others miss. A bear stands its ground. A fox finds another way.'),
          K('Think about the animal that is already inside you. When you know it, choose it.'),
        ], after: K('Yes. That is what you are.') },
        { key: 'actions', cols: 4, ask: 'Choose what you do', meaning: 'What you do', lines: [
          K('The last part tells what you do.'),
          K('One scout guards the bridge. One reads the old map. One comes home at dawn.'),
          K('Choose what you would be doing on the day someone needs you.'),
        ], after: K('Then that is what you do.') },
      ],
      beforeReveal: [
        K('Now you will see your whole name for the first time. Look at it, and take your time.'),
      ],
      afterReveal: [
        K('Before you, a teacher of soldiers wrote this about names.'),
        { quote: 'steuben_03' },
      ],
      oathLead: [
        K('A name in the Book is a promise. Before I write yours, you make the scout\'s oath.'),
        K('Read it slowly. Say it out loud if you want to. Then hold the X button to seal it.'),
      ],
      oathHeader: 'I, {fullname}, promise:',
      oath: K('I will tell what is true. I will be careful with the past. I will be kind to the people I meet there. I will help, and I will not try to change what happened. I will come home and remember.'),
      hold: 'Hold ✕ to seal your oath',
      sealed: [
        N('The Compass gives one bright tick. The Book turns back to its very first page, the Roll of Scouts.'),
      ],
      rollLine: K('Let it be written. {fullname}, Scout of the Archive.'),
      charge: [
        K('The ink is dry. Your name is on the Roll, with every scout who came before you.'),
        K('Wear it well, {name}.'),
        K('Out there you will meet people on the hardest days of their lives. Help them. Be kind to them.'),
        K('Tell the truth about what you see, even when it is hard to tell.'),
        K('When a day goes badly, remember this room, and remember what you promised.'),
        K('Now go. The Book is waiting for its pages.'),
      ],
    },
    codenameDone: [
      D('Welcome to the scouts, {name}.'),
    ],
    // Names shown on the Roll of Scouts screen above the player's own, each with the level that must be finished first
    // ({ name, after }). Empty: the Roll shows the codename alone.
    roll: [],

    // Letters from Dad. Shown at the start of a chapter, on coming back to the game, after a hard stage and when a
    // level is finished. Letters a parent types on the parent screen are used first; these are used when there are none.
    letters: {
      start: [
        'Dear {name}, a new page, a new adventure. Take your time and do your best. I am right here with you. Love, Dad',
        'Dear {name}, whatever happens on this page, I am on your side. Always. Love, Dad',
        'Dear {name}, you can do hard things. I have seen you do them. Love, Dad',
        'Dear {name}, I love going on these adventures with you. Off you go! Love, Dad',
        'Dear {name}, be brave, be kind, and have fun out there. I love you. Love, Dad',
      ],
      return: [
        'Dear {name}, welcome back! I missed you. Let\'s keep going together. Love, Dad',
        'Dear {name}, good to see you again. I love you no matter what. Love, Dad',
        'Dear {name}, back for more? That makes me happy. I am proud of you. Love, Dad',
        'Dear {name}, every time you come back, you get a little stronger. I love you. Love, Dad',
      ],
      hard: [
        'Dear {name}, that one was tough. Tough ones are how we get stronger. I love you just the same. Love, Dad',
        'Dear {name}, mistakes are how we learn. Take a deep breath and keep going. I am proud of you for trying. Love, Dad',
        'Dear {name}, working hard counts more than getting it right the first time. I am cheering for you. Love, Dad',
        'Dear {name}, even the best scouts miss sometimes. I love you and I believe in you. Love, Dad',
        'Dear {name}, it is fine to slow down. Read it one more time, and do your best. I am with you. Love, Dad',
      ],
      done: [
        'Dear {name}, you finished it! I am so proud of how hard you worked. Love, Dad',
        'Dear {name}, another page made bright. I love seeing you keep going. Love, Dad',
        'Dear {name}, you stuck with it all the way to the end. That is what scouts do. I love you. Love, Dad',
        'Dear {name}, I am proud of you today, and every day. Love, Dad',
      ],
    },

    chapters: {
      training_camp: {
        before: [
          'You are the newest recruit of the Archive, a hidden library that keeps the true record of history.',
          'A scout goes back to the time, helps the people who lived it, and brings home what is true: real words and true facts.',
          'A scout may help, but may not change what happened.',
        ],
        after: [
          'Next come the Archive Trials. They show the Compass what you already know and what you still need to practice.',
        ],
        recap: 'You learned to move, talk and carry at Training Camp, read Baron von Steuben\'s own words from his 1779 drill book, and chose your codename.',
      },

      assessment: {
        before: [
          'These are the Archive Trials. Every new scout takes them before the Compass will open a single page.',
          'Each Examiner in this hall tests one skill. There are no hints here, and no tricks. Read each question with care and choose your best answer.',
          'A wrong answer does not hurt you. It tells the Compass what to help you practice. Visit every Examiner, in any order. You can stop and come back, and your place will be kept.',
        ],
        beats: {
          4: [T('Psst. Down here. In the glass case by the door. I am Tock. I live inside a Chrono Compass. I am counting your Trials. You have a lot done. Keep going. I would like to be YOUR Compass.')],
        },
        after: [
          'The Trials are finished. The Compass has read your answers. In every era it will hand you the work you most need, and your ratings will rise as you improve.',
          T('Hello again! I am Tock, your Compass. I tick, I talk, and I count things. So far I count one scout. That is you.'),
          named(T('I know your codename now. {name}. I like it. I will say it very quietly.')),
          'Next comes your first page of the Book of Record: the American Revolution.',
        ],
        recap: 'You passed through the Archive Trials, answered the Examiners with no hints, read Susie King Taylor\'s own words about learning and teaching reading, and a Compass named Tock chose you.',
      },

      revolutionary_war: {
        before: [T('First trip! Hold on tight. If you forget what to do, look at the top of the screen. I write the next job there.')],
        after: [
          'The page for the American Revolution is bright again. Next the Compass opens the Civil War, 1861 to 1865.',
        ],
        recap: 'In the days of the American Revolution you carried news along the road to Concord, helped measure log huts at Valley Forge, scouted the camp at Kettle Creek in Georgia, measured a trench at Yorktown, and read George Washington\'s own words on cards.',
      },

      civil_war: {
        before: [
          'The Civil War chapter follows two Union generals, Ulysses S. Grant and William T. Sherman, in the order of what each of them did.',
          'There are 13 stops, from Fort Donelson in 1862 to Bennett Place in 1865. At each stop a helper asks for your work, and the cards tell what the real people wrote.',
        ],
        beats: {
          1: [N('Next stop: Tybee Island, Georgia, in April 1862.')],
          2: [N('Next stop: Vicksburg, Mississippi, in the summer of 1863.')],
          3: [N('Next stop: the Combahee River, South Carolina, in June 1863.')],
          4: [N('Next stop: Chattanooga, on the Tennessee and Georgia line, in the fall of 1863.')],
          5: [N('Next stop: Washington and Chattanooga, in the spring of 1864.')],
          6: [T('Six stops done, scout. The next two are in Georgia and Virginia in May and June 1864.')],
          7: [N('Next stop: Decatur, Georgia, in July 1864.')],
          8: [N('Next stop: Atlanta, Georgia, from August to November 1864.')],
          9: [N('Next stop: the road from Atlanta to Savannah, in November and December 1864.')],
          10: [N('Next stop: Savannah, Georgia, in December 1864 and January 1865.')],
          11: [N('Next stop: the Carolinas in 1865, then Appomattox Court House, Virginia, on April 9, 1865.')],
          12: [T('Twelve stops done, scout. One more to go.')],
        },
        after: [
          'The next chapter is World War II, 1939 to 1945.',
        ],
        recap: 'You followed Ulysses S. Grant from Fort Donelson to Appomattox and William T. Sherman from Chattanooga to Savannah, the Carolinas and Bennett Place. You read their own words and those of Garrison Frazier and Carrie Berry on cards, and you helped a telegraph clerk, a gun sergeant, a wagon master, a surveyor and a quartermaster with their work.',
      },

      world_war_2: {
        before: [
          'This page is World War II. It ends at D-Day, when General Dwight D. Eisenhower commanded the landing in Normandy, France.',
          'On the way you will see the Georgia home front, England in 1945 and the beaches in June 1944.',
        ],
        beats: {
          4: [T('Four missions done, four to go. I am still counting.')],
        },
        after: [
          'Next the Compass turns to the Korean War.',
        ],
        recap: 'You carried rivets in Marietta, fenced a Victory Garden, helped a blimp crew on the Georgia coast, found a missing mail sack in England, read the weather reports for the D-Day invasion and marked a route off Omaha Beach. You read General Eisenhower\'s own D-Day words from his 1944 order.',
      },

      korean_war: {
        before: [
          'This page is the Korean War, 1950 to 1953. The Compass starts at the port of Pusan in August 1950 and ends at Panmunjom in July 1953.',
          'President Harry S. Truman was the president when it began. His own words are on the cards in this chapter.',
        ],
        beats: {
          4: [T('Four missions done, four to go. I am still counting.')],
        },
        after: [
          'Next the Compass turns to the Cold War.',
        ],
        recap: 'You sorted letters at Pusan, read a tide chart at Inchon, measured an airstrip in the snow at Hagaru-ri, helped families board a ship at Hungnam, stocked a field hospital and read the armistice at Panmunjom. You read President Truman\'s own words from 1950 and 1953, and Ralph Puckett Jr.\'s words about training.',
      },

      cold_war: {
        before: [
          'The next page of the Book of Record is the Cold War. Its guide is General Lucius D. Clay, who organized the Berlin Airlift and was born in Marietta, Georgia.',
        ],
        after: [
          'You carried supplies, numbers and news, and you changed nothing. The next page of the Book is the Vietnam War.',
        ],
        recap: 'You loaded a plane at Tempelhof Airport in 1948, read the airlift orders, checked flight numbers at Cape Canaveral in 1962, read the Navy radio messages and carried the news at the Berlin Wall in 1989. You read General Lucius D. Clay\'s own words, and those of President Kennedy and President Reagan, on cards.',
      },

      vietnam_war: {
        before: [
          'The next page of the Book of Record is the Vietnam War. Its guide is Max Cleland, who was born in Atlanta and grew up in Lithonia, Georgia.',
        ],
        after: [
          'You carried mail, pipe, papers and a radio, and you changed nothing. The next page of the Book is the Gulf War.',
        ],
        recap: 'You carried mail at a base camp near Da Nang, counted rations, checked papers in the Mekong Delta and counted the last flights from Saigon in April 1975. You read Max Cleland\'s own words on cards.',
      },

      gulf_war_1991: {
        before: [
          'The Gulf War, 1990 and 1991. The Compass is set for the port of Savannah, Georgia, in August 1990.',
          'Your guide is President George H. W. Bush. You read his own words on cards.',
        ],
        after: [
          'The Compass turns toward Iraq, in the year 2003.',
        ],
        recap: 'You carried mail, fuel counts and directions from the docks at Savannah to Safwan Airfield, and read President George H. W. Bush\'s own words on cards.',
      },

      iraq_war_2003: {
        before: [
          'The Iraq War, 2003 to 2011. The Compass is set for the Kuwaiti desert, near the border with Iraq, in March 2003.',
          'Your guide is Major General Buford Blount III of the 3rd Infantry Division, based at Fort Stewart, Georgia. You read true facts about him.',
        ],
        after: [
          'Every page of the Book of Record is bright again.',
          named(N('Your name, {fullname}, stays on the Roll of Scouts.')),
        ],
        recap: 'You carried supplies and read orders in the Kuwaiti desert, at the port of Umm Qasr, on Highway 8, in Baghdad and in the Green Zone on election day. Major General Buford Blount III of the 3rd Infantry Division, based at Fort Stewart, Georgia, was your guide.',
      },
    },
  };
})();
