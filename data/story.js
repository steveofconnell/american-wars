// The story that runs through every chapter. Everything in this file is fiction: Keeper Vale, Tock, Ash and the
// Archive are made up, and no line here states a historical fact. Facts live in the level files, each with its source.
//
// chapters[level id]:
//   before    lines played before the level's own briefing
//   beats     {missions done: lines}, played when that many missions of the level are finished
//   outroPre  lines played before the level's closing briefing
//   after     lines played after it
//   recap     one paragraph for "The story so far" in the menu
(() => {
  const V = t => ({ who: 'Keeper Vale', text: t });
  const T = t => ({ who: 'Tock', text: t });
  const B = t => ({ who: 'The Blank', text: t });
  const A = t => ({ who: 'Ash', text: t });
  const N = t => ({ who: '', text: t });
  // A line marked named is skipped until the player has a codename. {name} in any line becomes the short codename
  // (adjective and animal), {fullname} the whole codename; both read "Scout" when none is chosen yet.
  const named = l => ({ ...l, named: true });

  window.STORY = {
    opening: 'You are the newest recruit of the Archive, the hidden library that keeps the true record of history. Finish Training Camp and the Archive Trials to earn your Chrono Compass.',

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
    // Played as dialogue just before the rite (Captain Reed hands the recruit over to Keeper Vale).
    codenameIntro: [
      { who: 'Captain Reed', text: 'That is the end of your training, recruit. One thing is left, and it is not mine to give.' },
      { who: 'Captain Reed', text: 'Keeper Vale is waiting for you in the Archive. Walk slowly, and stand tall.' },
    ],
    // The codename rite, run by Keeper Vale in the dark Archive (engine.js namingCeremony). Lines without {name} or
    // {fullname} can have recorded voices; the few that name the scout are kept short. Order: opening, then for each
    // part its lines, the pick and the line after it, then beforeReveal, the whole name, oathLead, the oath (held ✕
    // seals it and writes the codename to the save), sealed, the Roll of Scouts with rollLine, and charge.
    rite: {
      opening: [
        N('The Archive is dark and still. One lamp burns over the Book of Record.'),
        N('A brass Compass rests on the open page. Its needle does not move.'),
        V('Come in, recruit. Stand here, beside the Book.'),
        V('Every scout of the Archive has stood in this spot, on a night like this one.'),
        V('Tonight you choose your codename.'),
        V('Your real name belongs to your home and your family. On a mission, you keep it safe and you do not say it.'),
        V('Your codename is the name you use out there. People in every time and place will know you by it.'),
        V('And it goes into the Book. This name is how history will know you.'),
        V('So we do not hurry. A codename has three parts, and each part says something true about you.'),
      ],
      picks: [
        { key: 'adjectives', cols: 8, ask: 'Choose your word', meaning: 'How you move through the world', lines: [
          V('The first part is a word. It tells how you move through the world.'),
          V('Some scouts are quiet. Some are bold. Some laugh, even on a hard day.'),
          V('Do not pick the word that sounds the coolest. Pick the word that is you.'),
        ], after: V('Good. That is how you move through the world.') },
        { key: 'animals', cols: 8, ask: 'Choose your animal', meaning: 'What you are', lines: [
          V('The second part is an animal. It tells what you are.'),
          V('An owl sees what others miss. A bear stands its ground. A fox finds another way.'),
          V('Think about the animal that is already inside you. When you know it, choose it.'),
        ], after: V('Yes. That is what you are.') },
        { key: 'actions', cols: 4, ask: 'Choose what you do', meaning: 'What you do', lines: [
          V('The last part tells what you do.'),
          V('One scout guards the bridge. One reads the old map. One comes home at dawn.'),
          V('Choose what you would be doing on the day someone needs you.'),
        ], after: V('Then that is what you do.') },
      ],
      beforeReveal: [
        V('Now you will see your whole name for the first time. Look at it, and take your time.'),
      ],
      oathLead: [
        V('A name in the Book is a promise. Before I write yours, you make the scout\'s oath.'),
        V('Read it slowly. Say it out loud if you want to. Then hold the X button to seal it.'),
      ],
      oathHeader: 'I, {fullname}, promise:',
      oath: V('I will tell what is true. I will be careful with the past. I will be kind to the people I meet there. I will help, and I will not try to change what happened. I will come home and remember.'),
      hold: 'Hold ✕ to seal your oath',
      sealed: [
        N('The Compass gives one bright tick. The Book turns back to its very first page, the Roll of Scouts.'),
      ],
      rollLine: V('Let it be written. {fullname}, Scout of the Archive.'),
      charge: [
        V('The ink is dry. Your name is on the Roll, with every scout who came before you.'),
        V('Wear it well, {name}.'),
        V('Out there you will meet people on the hardest days of their lives. Help them. Be kind to them.'),
        V('Tell the truth about what you see, even when it is hard to tell.'),
        V('When a day goes badly, remember this room, and remember what you promised.'),
        V('Now go. The Book is waiting for its pages.'),
      ],
    },
    codenameDone: [
      { who: 'Captain Reed', text: 'Welcome to the scouts, {name}.' },
    ],
    // Names shown on the Roll of Scouts screen, with the level that must be finished before each one appears.
    roll: [{ name: 'Captain Reed' }, { name: 'Keeper Vale' }, { name: 'Ash', after: 'world_war_2' }],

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
          V('Welcome to the Archive, recruit. I am Keeper Vale. This library holds the Book of Record, the true story of everything that happened.'),
          V('A page of the Book stays bright as long as somebody remembers it. Scouts keep the pages bright. First, Captain Reed will teach you to move, talk and carry.'),
        ],
        after: [
          V('Good. You can find your way around. Next come the Archive Trials. They show us what you already know and what you still need to practice.'),
        ],
        recap: 'Keeper Vale welcomed you to the Archive, and Captain Reed taught you how a scout moves, talks and carries.',
      },

      assessment: {
        before: [
          V('These are the Archive Trials. Every new scout takes them before the Compass will open a single page.'),
          V('Each Examiner in this hall tests one skill. There are no hints here, and no tricks. Read each question with care and choose your best answer.'),
          V('A wrong answer does not hurt you. It tells the Compass what to help you practice. Visit every Examiner, in any order. You can stop and come back, and your place will be kept.'),
        ],
        beats: {
          4: [T('Psst. Down here. In the glass case by the door. I am Tock. I live inside a Chrono Compass. I am counting your Trials. You have a lot done. Keep going. I would like to be YOUR Compass.')],
        },
        after: [
          V('The Trials are finished. The Compass has read your answers. In every era it will hand you the work you most need, and your ratings will rise as you improve.'),
          T('Hello again! I am Tock, your Compass. I tick, I talk, and I count things. So far I count one scout. That is you.'),
          named(T('Captain Reed told me your codename. {name}. I like it. I will say it very quietly.')),
          V('I wish I could give you time to rest. I cannot. Last night three pages of the Book went grey at once. Pages do not fade that fast by themselves.'),
          V('And I found this in the Book. A page with its corner torn away. Somebody has been inside the Archive. Go to the first grey page, scout. Find out who.'),
        ],
        recap: 'You passed through the Archive Trials, and a Compass named Tock chose you. That night pages of the Book of Record went grey, and Keeper Vale found a page with its corner torn away.',
      },

      revolutionary_war: {
        before: [T('First trip! Hold on tight. If you forget what to do, look at the top of the screen. I write the next job there.')],
        beats: {
          3: [
            T('Scout, stop. Look at the ground. Those footprints start in the middle of the path, and then they just end.'),
            T('Nobody walks like that. Somebody came here the way we did. With a Compass.'),
          ],
          6: [
            T('Do not turn around fast. There is a person in a long grey coat by the trees. They are watching us.'),
            N('You turn to look. The trees are empty. On a stump, someone has scratched a small empty square.'),
            T('An empty square. Like a page with nothing on it. I do not like that. I am saving a picture of it for Keeper Vale.'),
          ],
        },
        after: [
          N('Under a flat stone by the road you find a scrap of old paper. It is the torn corner of a page.'),
          T('One corner! It fits the page we just made bright. I counted the torn pages in the Book before we left. There are eight.'),
          V('An empty square. I have seen that mark before, a long time ago. Do not ask me about it yet, scout. Bring me the next corner.'),
        ],
        recap: 'In the days of the American Revolution you found footprints that began and ended in the middle of a path, a watcher in a grey coat, and the mark of an empty square. You brought home the first torn corner. Keeper Vale knows the mark and will not say how.',
      },

      civil_war: {
        before: [
          V('I owe you part of the truth. The one who leaves that mark is called the Blank. The Blank tears a corner from a page, and then the page begins to fade.'),
          T('Seven corners to go. I am counting down, scout.'),
        ],
        beats: {
          3: [
            N('A folded note is pinned to a wagon wheel. The handwriting is small and very neat.'),
            N('"Scout. Why do you carry all this sadness home with you? Let it fade. B."'),
            T('I do not like notes that know who we are.'),
          ],
          6: [
            B('Can you hear me, scout? I am across the water. I will not hurt you. I was here before you, a long time ago.'),
            B('I helped here too. I carried and I counted, the same as you. Then I went home, and I could not stop remembering.'),
            T('Scout. That voice came through me. Through the Compass. And behind the voice I heard ticking. The Blank has a Compass too.'),
          ],
        },
        after: [
          N('The second corner is waiting on the fence by the road, held down with a smooth river stone.'),
          T('Two corners. Six to go.'),
          V('Only scouts of the Archive carry a Compass. So you have guessed it. The Blank was one of us. I will tell you the rest before your next journey. I promise.'),
        ],
        recap: 'A note asked why you carry sadness home. Then the Blank spoke to you through your own Compass, and Tock heard a second Compass ticking. The Blank was once a scout of the Archive. Two corners are home.',
      },

      world_war_2: {
        before: [
          V('Her name is Ash. We trained together under Captain Reed. She was my partner, and she was the best scout the Archive ever had.'),
          V('Ash made more pages bright than anyone. Then one morning she closed the Book, put on a grey coat, and walked out. I have not seen her since.'),
        ],
        beats: {
          3: [
            A('So Vale told you my name. Did Vale tell you why I left?'),
            A('To make a page bright, a scout has to stand inside it. I stood inside hundreds. I remember every goodbye. I remember all of them at once.'),
            T('...I did not count anything just now. I was listening.'),
          ],
          6: [
            A('This page is the heaviest one in the whole Book. Leave it grey, scout. Nobody would have to feel it ever again.'),
            A('Walk away now and I will give you back every corner I have taken. All of them. Today.'),
            N('You say nothing. You pick up the next thing that needs carrying, and you carry it.'),
            T('I think that was your answer. I think it was a good one.'),
          ],
        },
        after: [
          N('The third corner lies on the sand above the tide line. A note is wrapped around it.'),
          N('"You are stubborn. So was I."'),
          T('Three corners. Five to go.'),
          V('She offered you everything and you kept working. Ash is not only hiding from you, scout. She is testing you. I wonder what she hopes to find.'),
        ],
        recap: 'The Blank is Ash, once Keeper Vale\'s partner and the best scout the Archive had. She remembers every goodbye on every page. She offered you all the corners back if you would leave one page grey. You kept working.',
      },

      korean_war: {
        before: [
          V('This next page is strange, scout. Ash did not tear it. I checked. It was going grey with nobody touching it at all.'),
          T('A page can do that? By itself?'),
          V('It can, when people simply stop telling the story. That is the oldest danger there is, and it needs no Blank.'),
        ],
        beats: {
          3: [
            A('I did not touch this page. I want you to know that. It was fading before I ever came here.'),
            A('That is what frightened me first, years ago. Not the sad days. How easy it is for a whole page to slip away while nobody is looking.'),
          ],
          6: [
            T('Keeper Vale? Your voice has gone scratchy. Like a radio in the rain.'),
            V('I can hear ... most of you. Keep going, scout. Tock knows ... the way.'),
            T('I do. I do know the way. Mostly.'),
          ],
        },
        after: [
          N('The fourth corner is tucked inside your own coat pocket. You did not put it there.'),
          N('"This one fell out by itself. I only picked it up. A."'),
          T('Four corners. Four to go. Halfway! Also, somebody reached into our pocket and I did not notice. I am a little embarrassed.'),
        ],
        recap: 'One page was fading with nobody tearing it, only because people had stopped telling its story. Ash said that was what frightened her first. Keeper Vale\'s voice began to crackle. Four corners are home.',
      },

      cold_war: {
        before: [
          V('My voice is ... weaker today. I do not know why. If it drops away, do not stop. Tock has every briefing I ever recorded.'),
        ],
        beats: {
          3: [
            V('Scout, there is something I should have told you about the first page of the Book. It is called the'),
            N('The Compass hisses. Then it is quiet.'),
            T('Keeper? ... Keeper Vale? ... It is just us now, scout. I will count out loud for a while, so it is not so quiet. One. Two.'),
          ],
          6: [
            A('Vale has gone silent, I hear. That was not my doing. I thought you should know.'),
            A('So it is only you and me, with no Keeper and no rules in your ear. Give me one reason to remember a war. One.'),
            T('I have one. The people. The cook at the winter camp. The letter sorters. The pilot with the candy. If the page fades, they fade.'),
            A('...A Compass that argues. Vale never built one like you.'),
          ],
        },
        outroPre: [T('That is the Keeper\'s voice! ... Oh. No. It is a recording. Vale made one for the end of every page. I will play it.')],
        after: [
          N('The fifth corner is lying on the ground in the open. There is no note this time.'),
          T('Five corners. Three to go. And zero Keepers. I do not like that last number.'),
        ],
        recap: 'Keeper Vale\'s voice cut out in the middle of telling you about the first page of the Book. Ash asked for one reason to remember a war, and Tock answered: the people. The fifth corner was left with no note.',
      },

      vietnam_war: {
        before: [T('The Keeper is still silent. I have the recorded briefing for this page. Playing it now. I will stay close, scout.')],
        beats: {
          3: [
            N('Someone in a long grey coat is sitting by the path, not hiding. She looks tired. She looks a little like Keeper Vale.'),
            A('I made this page bright once. It was the hardest one I ever did. When I got home I could not open the Book again.'),
            A('How do you keep going, scout? I would like to know.'),
            T('One job at a time. That is how we do it. Then the next job. I keep the count.'),
          ],
          6: [
            A('I tore the corner from this page before you came. I have been holding it all day.'),
            A('I am not sure any more that I should have. Do not tell Vale I said so.'),
          ],
        },
        outroPre: [T('Recording again. Here is what Keeper Vale wanted you to hear when this page turned bright.')],
        after: [
          N('Ash does not hide the sixth corner. She walks up and puts it in your hand.'),
          A('You earned that one the hard way. So did the people on this page.'),
          T('Six corners. Two to go.'),
        ],
        recap: 'You met Ash face to face. This page was the one that made her close the Book for good. She asked how you keep going, and Tock said: one job at a time. She put the sixth corner in your hand herself.',
      },

      gulf_war_1991: {
        before: [
          T('Scout, I have bad news and I counted it twice. The Archive itself is going grey. The shelves. The lamps. The Keeper\'s chair.'),
          T('I am playing the recorded briefing. Then we need to find Ash. I think she knows something, or needs to.'),
        ],
        beats: {
          3: [
            A('I did not silence Vale. I thought the Compass signal had only broken. Then I looked at the corners I took. Look at the backs of them, scout.'),
            N('You turn a corner over. On the back, in faded ink, are parts of names.'),
            A('The first page of the Book is the Roll of Scouts. Every scout\'s name is on it. Each corner I tore from a page tore a piece from the Roll as well. I never knew.'),
            T('Keeper Vale\'s name is on the Roll. So is yours, Ash. So is my scout\'s. If the Roll goes blank...'),
            A('Then there are no scouts. No Keeper. No Archive. And nobody left to keep any page at all.'),
          ],
          6: [
            A('I have two corners left. One is with me. I hid the last one in the year 2003, where I thought nobody would follow.'),
            A('Meet me there. And scout. I am sorry. I wanted to stop the hurting. I did not mean to stop the remembering.'),
          ],
        },
        outroPre: [T('Recording. The Keeper\'s voice is fainter even on the recordings now. Listen closely.')],
        after: [
          N('Ash hands you the seventh corner. On its back is half of a name. It begins with a V.'),
          T('Seven corners. One to go. Keeper, if you can hear a small ticking sound, that is me. I am counting toward you.'),
        ],
        recap: 'The torn corners carry pieces of the Roll of Scouts, the first page of the Book. As the Roll fades, so does Keeper Vale. Ash never knew. She gave you the seventh corner and asked you to meet her in 2003 for the last one.',
      },

      iraq_war_2003: {
        before: [
          A('I am coming with you on this one. I will carry and count beside you. I still remember how.'),
          T('Two scouts! I have never counted two scouts before. Playing the Keeper\'s last recorded briefing now.'),
        ],
        beats: {
          4: [
            A('This is the newest page in the Book. Many of the people on it are still living. They can tell the story themselves.'),
            A('Maybe that is what a page is for. So that remembering does not have to sit on one person alone.'),
          ],
          6: [
            A('I thought forgetting would stop the hurt. It only stops the learning. And the thanking.'),
            A('The last corner is in my coat. I have had it all along. When this page is bright, we will put all eight back together.'),
          ],
        },
        outroPre: [
          N('Ash lays the eighth corner beside the other seven. The pieces slide together by themselves. The Roll of Scouts is whole.'),
          N('The Compass crackles. Then a voice comes through, clear and strong.'),
          V('Ash?'),
          A('Hello, Vale. I am home. I brought back what I took. Your new scout would not let me do anything else.'),
        ],
        after: [
          V('There is a new line at the bottom of the Roll of Scouts, and the ink is still wet. Reed. Vale. Ash. And one more name. Yours.'),
          named(N('The line reads: {fullname}. Keeper of the Archive.')),
          A('I am going to start again as a scout. From the beginning. Somebody showed me how to keep going. One job at a time.'),
          T('Final count. Eight pages. Eight corners. Three friends. One talking Compass. And one Keeper. That last one is you.'),
        ],
        recap: 'Ash worked beside you on the last page and gave back the eighth corner. The Roll of Scouts became whole, Keeper Vale\'s voice returned, and your name was written on the Roll. You are a Keeper of the Archive.',
      },
    },
  };
})();
