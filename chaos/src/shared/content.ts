export interface Card {
  id: string;
  title: string;
  how: string;
  /** What this might sound like in conversation. */
  example?: string;
}
export interface Prompt {
  id: string;
  prompt: string;
  twist: string;
  /** A sample answer, so nobody is stuck. */
  example?: string;
  /** What the twist actually changes, in plain words. */
  twistNote?: string;
  /** Easy mode: ready-made options, each "emoji|text". */
  ideas?: string[];
}
export interface World {
  title: string;
  blurb: string;
  hints: string[];
}
export interface Concept {
  id: string;
  emoji: string;
  name: string;
  tagline: string;
  world: World;
  secretTopics: Prompt[];
  secretCards: Card[]; // secret personalities (>= 10 so every player gets a different one)
  scenarios: Prompt[];
  hybrids: Prompt[];
}

// Shared across all concepts -------------------------------------------------

/** Public roles for the "What On Earth?!" round. Everyone knows these are being played. */
export const ROLES: Card[] = [
  { id: 'practical', title: 'The Practical One', how: 'Keep asking how this would actually work.' },
  { id: 'dreamer', title: 'The Big Thinker', how: 'Make every idea bigger and bolder.' },
  { id: 'doubter', title: 'The Gentle Doubter', how: 'Raise one friendly "but what if…" about each idea.' },
  { id: 'seller', title: 'The Salesperson', how: 'Pitch every idea like a shiny advert.' },
  { id: 'detail', title: 'The Detail Person', how: 'Obsess over one tiny detail nobody else noticed.' },
  { id: 'wildcard', title: 'The Wildcard', how: 'Throw in one wildly unexpected twist.' },
  { id: 'peace', title: 'The Peacemaker', how: 'Blend two clashing ideas into one.' },
  { id: 'story', title: 'The Storyteller', how: 'Describe what a typical day would feel like.' },
  { id: 'rules', title: 'The Rule Keeper', how: 'Suggest one clear rule for everything.' },
  { id: 'cheer', title: 'The Cheerleader', how: 'Hype up everyone else\'s ideas.' },
];

/** Secret agendas for the hybrid "Secret Situation" round. */
export const AGENDAS: Card[] = [
  { id: 'spa', title: 'Spa Dreamer', how: 'Quietly steer the group towards relaxing, napping or snacks.' },
  { id: 'suspicious', title: 'Suspicious Mind', how: 'Suspect that one particular detail is a trap.' },
  { id: 'penny', title: 'Penny Pincher', how: 'Keep asking if there is a cheaper way.' },
  { id: 'showrunner', title: 'Showrunner', how: 'Turn every solution into a performance or a show.' },
  { id: 'apologiser', title: 'Over-Apologiser', how: 'Say sorry before every idea you suggest.' },
  { id: 'rulemaker', title: 'Rule Maker', how: 'Insist on inventing a new rule for whatever happens next.' },
  { id: 'petlover', title: 'Pet Lover', how: 'Find a way to bring an animal into the solution.' },
  { id: 'drama', title: 'Drama Lover', how: 'React to every update as if it is breaking news.' },
  { id: 'optimist', title: 'Unshakeable Optimist', how: 'Insist everything is secretly going brilliantly.' },
  { id: 'merch', title: 'Merchandiser', how: 'Suggest selling something related to the problem.' },
  { id: 'timetraveller', title: 'Time Traveller', how: 'Refer to everything as if it already happened long ago.' },
  { id: 'quiet', title: 'Quiet Expert', how: 'Say very little, then deliver one confident verdict.' },
];

export const SECRET_CATEGORIES = [{ id: 'funny', label: 'Funniest moment' }];
export const SCENARIO_CATEGORIES = [
  { id: 'funny', label: 'Funniest idea' },
  { id: 'creative', label: 'Most creative idea' },
  { id: 'twist', label: 'Best answer to the twist' },
];
export const HYBRID_CATEGORIES = [
  { id: 'funny', label: 'Funniest moment' },
  { id: 'creative', label: 'Most creative idea' },
];

// The three concepts ---------------------------------------------------------

const holiday: Concept = {
  id: 'holiday',
  emoji: '🏖️',
  name: 'Holiday Havoc',
  tagline: 'Sun, sand and suspicious suitcases.',
  world: {
    title: 'Welcome to Holiday Havoc',
    blurb:
      'This is a made-up world of over-the-top holidays: wobbly cruise ships, moon resorts, airlines that lose everything and hotels for aliens. Forget real budgets, bookings and visas. Nothing has to be sensible.',
    hints: [
      'Funny beats realistic. Wild ideas are welcome.',
      'Give things names: "Sandy Bottoms Resort" is better than "a resort".',
      'Build on what others say instead of arguing.',
    ],
  },
  secretTopics: [
    { id: 'h-s1', prompt: 'Plan the perfect group holiday.', twist: 'The airline just lost everyone\'s luggage.' },
    { id: 'h-s2', prompt: 'Decide what to pack for a week away.', twist: 'The baggage limit just dropped to one tiny bag each.' },
    { id: 'h-s3', prompt: 'Choose where to eat tonight on holiday.', twist: 'Every restaurant nearby closes in ten minutes.' },
  ],
  secretCards: [
    { id: 'h-sun', title: 'Sun Worshipper', how: 'Steer every idea towards lying on a beach doing nothing.' },
    { id: 'h-itin', title: 'Itinerary Boss', how: 'Insist every plan needs a strict schedule, minute by minute.' },
    { id: 'h-budget', title: 'Budget Hawk', how: 'Keep asking what everything will cost.' },
    { id: 'h-foodie', title: 'Foodie', how: 'Bring every suggestion back to what you will eat.' },
    { id: 'h-adv', title: 'Adventure Seeker', how: 'Say the riskier option is always more fun.' },
    { id: 'h-nerv', title: 'Nervous Traveller', how: 'Politely worry about one small thing in every idea.' },
    { id: 'h-souv', title: 'Souvenir Hunter', how: 'Keep suggesting things to buy and bring home.' },
    { id: 'h-photo', title: 'Photo Fanatic', how: 'Ask everyone how it will look in the photos.' },
    { id: 'h-local', title: 'Local Know-It-All', how: 'Claim you have been before and know a secret better way.' },
    { id: 'h-opt', title: 'Eternal Optimist', how: 'Say it will all work out wonderfully, whatever happens.' },
  ],
  scenarios: [
    { id: 'h-w1', prompt: 'Design a hotel for aliens visiting Earth.', twist: 'A guest has just complained that the gravity is wrong.' },
    { id: 'h-w2', prompt: 'Plan a luxury holiday resort on the moon.', twist: 'The first shuttle of guests lands in one hour.' },
    { id: 'h-w3', prompt: 'Invent a new tourist attraction for a very boring town.', twist: 'Only one coach is coming, and its passengers hate queues.' },
  ],
  hybrids: [
    { id: 'h-h1', prompt: 'Your cruise ship has lost power. Keep the passengers happy until it is fixed.', twist: 'Someone has just spotted dolphins circling the ship.' },
    { id: 'h-h2', prompt: 'Your holiday villa has been double-booked by a family of strangers.', twist: 'They have brought an extremely loud parrot.' },
    { id: 'h-h3', prompt: 'Plan a surprise holiday for a friend who hates travelling.', twist: 'They have just turned up at the airport three hours early.' },
  ],
};

const office: Concept = {
  id: 'office',
  emoji: '🏢',
  name: 'Office Overload',
  tagline: 'Meetings that should have been a snack break.',
  world: {
    title: 'Welcome to Bumble & Pip Ltd',
    blurb:
      'This is a made-up company where every meeting is urgent, nobody is sure what the product is, and the coffee machine has opinions. It is nothing like your real workplace, so forget what is sensible. Silly office ideas win.',
    hints: [
      'Treat every silly idea as if it were serious company business.',
      'Give things names: "The Self-Pausing Stapler" beats "a gadget".',
      'Build on what others say instead of arguing.',
    ],
  },
  secretTopics: [
    { id: 'o-s1', prompt: 'Design the office of the future.', twist: 'The budget has just been cut to one pot plant.' },
    { id: 'o-s2', prompt: 'Plan the team away-day.', twist: 'The venue has just cancelled.' },
    { id: 'o-s3', prompt: 'Choose a brand-new name for the company.', twist: 'The logo is already printed, with the old name on it.' },
  ],
  secretCards: [
    { id: 'o-hog', title: 'Meeting Hog', how: 'Add "just one more thing" to every point.' },
    { id: 'o-jargon', title: 'Jargon Lover', how: 'Swap plain words for impressive-sounding buzzwords.' },
    { id: 'o-dead', title: 'Deadline Panicker', how: 'Keep reminding everyone how little time is left.' },
    { id: 'o-snack', title: 'Snack Seeker', how: 'Ask when the snacks arrive and steer the plan towards catering.' },
    { id: 'o-devil', title: 'Devil\'s Advocate', how: 'Politely find a problem with every idea.' },
    { id: 'o-yes', title: 'Yes-Person', how: 'Enthusiastically agree with everything, then add a tiny condition.' },
    { id: 'o-chart', title: 'Chart Lover', how: 'Suggest drawing a chart or a spreadsheet for everything.' },
    { id: 'o-tangent', title: 'Tangent Taker', how: 'Drift off into a story about last weekend.' },
    { id: 'o-strat', title: 'Silent Strategist', how: 'Say little, then deliver one dramatic summary.' },
    { id: 'o-circle', title: 'Circle-Backer', how: 'Keep saying "let\'s circle back to that later".' },
  ],
  scenarios: [
    { id: 'o-w1', prompt: 'Invent the least useful office gadget ever, and sell it.', twist: 'The CEO wants to order 500 of them tomorrow.' },
    { id: 'o-w2', prompt: 'Launch a product that makes one specific sound disappear.', twist: 'A rival has launched the same thing, but louder.' },
    { id: 'o-w3', prompt: 'Run a busy office from a tiny desert island.', twist: 'The Wi-Fi only works while you stand on one leg.' },
  ],
  hybrids: [
    { id: 'o-h1', prompt: 'Rescue the big presentation: the slides have vanished.', twist: 'The client has arrived early, and they are hungry.' },
    { id: 'o-h2', prompt: 'Design the world\'s most efficient lunch break.', twist: 'The microwave has just been declared haunted.' },
    { id: 'o-h3', prompt: 'Handle a customer complaint about a product that does not exist.', twist: 'The customer is holding a very convincing receipt.' },
  ],
};

const town: Concept = {
  id: 'town',
  emoji: '🏘️',
  name: 'Weird Town',
  tagline: 'Nothing ever happens here. Today, everything does.',
  world: {
    title: 'Welcome to Wobbleford',
    blurb:
      'Wobbleford is a tiny, made-up town. Its river has a mermaid, its clock strikes thirteen, and the biscuit tin decides who is in charge. It is nothing like the town you live in, so forget real councils and real rules. Anything is allowed here, however odd.',
    hints: [
      'Do not think practically. Think strange, charming and silly.',
      'Give things names: "Barry the Giant Hedgehog" beats "an animal".',
      'Build on what others say instead of arguing.',
    ],
  },
  secretTopics: [
    { id: 't-s1', prompt: 'Agree the new rules for the town.', twist: 'A mysterious fog has just rolled in.' },
    { id: 't-s2', prompt: 'Choose the headline event for the town festival.', twist: 'The festival is tomorrow.' },
    { id: 't-s3', prompt: 'Pick a mascot for the town.', twist: 'The mascot must also become the new mayor.' },
  ],
  secretCards: [
    { id: 't-rules', title: 'Rule Lover', how: 'Say there should be a rule about that.' },
    { id: 't-gossip', title: 'Town Gossip', how: 'Keep hinting that you have heard something juicy.' },
    { id: 't-nostalgic', title: 'Nostalgic Local', how: 'Begin sentences with "Back in my day…".' },
    { id: 't-theory', title: 'Theory Spinner', how: 'Suggest everything is secretly connected.' },
    { id: 't-host', title: 'Over-Welcomer', how: 'Offer everyone tea, cake or a warm welcome mid-sentence.' },
    { id: 't-compete', title: 'Fierce Competitor', how: 'Turn each idea into a contest with a winner.' },
    { id: 't-poet', title: 'Dramatic Poet', how: 'Describe things in grand, poetic language.' },
    { id: 't-skeptic', title: 'Born Sceptic', how: 'Ask for proof before agreeing to anything.' },
    { id: 't-show', title: 'Show-Off', how: 'Mention how you could do it better than anyone.' },
    { id: 't-calm', title: 'Calm Keeper', how: 'Say "let\'s all take a breath" at least twice.' },
  ],
  scenarios: [
    { id: 't-w1', prompt: 'Invent brand-new job titles for a town that has no jobs yet.', twist: 'Every job must involve a very large hat.' },
    { id: 't-w2', prompt: 'Design a restaurant that invented its own language.', twist: 'Customers are not allowed to point at anything.' },
    { id: 't-w3', prompt: 'Build a museum dedicated to ordinary, everyday things.', twist: 'A school trip of 300 children is arriving now.' },
  ],
  hybrids: [
    { id: 't-h1', prompt: 'Save the town fair: the prize vegetable has been nibbled by a goat.', twist: 'The goat is now the only witness.' },
    { id: 't-h2', prompt: 'Organise a town-wide treasure hunt with no clues and no treasure.', twist: 'The mayor has already announced it on the radio.' },
    { id: 't-h3', prompt: 'Welcome a visiting delegation from the town next door.', twist: 'They have brought an enormous gift that will not fit through any door.' },
  ],
};

export const CONCEPTS: Concept[] = [holiday, office, town];

export function getConcept(id: string | null): Concept | null {
  return CONCEPTS.find((c) => c.id === id) ?? null;
}


// Plain-language help: sample answers, twist explanations, and what each role sounds like -----------

const PROMPT_HELP: Record<string, [string, string]> = {
  'h-s1': ['Agree on a place, how you get there and one thing to do. E.g. "A week on a volcano island, arriving by pedalo, with a daily nap festival."', 'You still have to finish the plan, but now there is no luggage: no clothes, no toothbrush. Decide how the group copes (borrow, improvise, buy silly souvenirs).'],
  'h-s2': ['Agree on the few things everyone takes. E.g. "Sunscreen, an enormous hat, a kazoo, snacks and one lucky sock."', 'Your list now has to fit in one tiny bag each, so you must cut it down and fight over what survives.'],
  'h-s3': ['Agree on a place and what you will order. E.g. "The Soggy Prawn: everyone shares one giant paella."', 'You have ten minutes. Decide quickly, or settle for whatever snack is nearest.'],
  'h-w1': ['Think about what aliens might need. E.g. "Rooms on the ceiling, a lobby that smells of burnt toast and glowing jelly for breakfast."', 'A guest says the gravity is wrong, so your hotel must fix it somehow (floating beds? free magnetic boots?).'],
  'h-w2': ['Give the resort a name and a few attractions. E.g. "Crater Cove: bouncing on the beach, low-gravity limbo and a moon-cheese buffet."', 'Guests land in one hour, so decide what gets done first and what gets skipped.'],
  'h-w3': ['Invent one silly attraction. E.g. "The World\'s Slowest Race: snails against tortoises, with a gift shop."', 'Only one coach arrives and its passengers hate queues, so redesign your attraction so nobody ever has to wait.'],
  'h-h1': ['Think of ways to keep passengers happy in the dark. E.g. a deck-wide sing-along, a lifeboat fashion show or a quiz by torchlight.', 'Dolphins appear. The passengers will want to see them, so work them into your plan.'],
  'h-h2': ['Think of ways to share. E.g. a rota for the pool, a peace treaty over the sun loungers or a joint barbecue.', 'The strangers brought a very loud parrot. Decide where it sleeps and who keeps it calm.'],
  'h-h3': ['Think of a sneaky "holiday". E.g. a fake airport in the garden, a tent and a bucket of sand.', 'Your friend is already at the airport, three hours early. Stall them, hide the plan and improvise the surprise.'],
  'o-s1': ['Name a feature or two. E.g. "A slide instead of stairs, floating desks and a nap pod on every floor."', 'The budget is now one pot plant, so decide how that one plant does everything.'],
  'o-s2': ['Pick an activity and a place. E.g. "Go-karting, then a picnic in the car park."', 'The venue cancelled, so you must switch to a new plan right now.'],
  'o-s3': ['Suggest a name and a reason. E.g. "Pip & Bumble: because it sounds friendly and nobody can spell it."', 'The logo is already printed with the old name, so your new name has to work with it, or you must explain why the old logo stays.'],
  'o-w1': ['Invent a gadget and pitch it. E.g. "The Self-Pausing Stapler: it stops whenever you need it most."', 'The CEO wants 500 by tomorrow. Do you pitch harder, or panic politely?'],
  'o-w2': ['Describe the product and who buys it. E.g. "Silence-the-Sneeze headphones."', 'A rival launched the same thing but louder, so explain why yours is better.'],
  'o-w3': ['Describe how a normal working day would go there. E.g. "Desks on rafts, coconuts for coffee and a parrot receptionist."', 'The Wi-Fi works only if you stand on one leg, so work out how meetings and deadlines survive that.'],
  'o-h1': ['Think of a way to present without slides. E.g. puppets, charades or a flip chart drawn live.', 'The client turned up early and is hungry, so stall them (snacks!) while you fix it.'],
  'o-h2': ['Design the lunch break. E.g. "A 12-minute lunch with a conveyor belt of sandwiches."', 'The microwave is haunted and cannot be used, so find another way to heat the food (or calm the ghost).'],
  'o-h3': ['Decide how to handle a customer. E.g. apologise, ask what it looks like and offer a free replacement.', 'The customer has a very convincing receipt, so you cannot just say "that doesn\'t exist".'],
  't-s1': ['Make up rules. E.g. "Rule 1: wave at every goose. Rule 2: Tuesdays are for singing."', 'A mysterious fog arrives, so your rules must still work when nobody can see anything.'],
  't-s2': ['Pick the main event. E.g. "The Great Cheese Roll" or "The Hat Parade".', 'The festival is tomorrow, so decide what you can realistically prepare overnight.'],
  't-s3': ['Pick a mascot and say why. E.g. "The River Mermaid" or "Barry the Giant Hedgehog".', 'Your mascot also becomes the mayor, so it has to run the town. What would it decide on its first day? A mermaid mayor might turn every road into a canal.'],
  't-w1': ['Invent jobs. E.g. "Chief Puddle Inspector" or "Head of Waving".', 'Every job now needs an enormous hat, so decide what each hat does.'],
  't-w2': ['Make up a few words. E.g. "blip" means soup and "zonk" means "more bread, please". Design the menu and the welcome.', 'Customers may not point at anything, so decide how they order.'],
  't-w3': ['Choose ordinary objects to show off. E.g. "The Hall of Spoons" or "The Great Sock Gallery".', 'A school trip of 300 children arrives right now. Decide how you guide and control them.'],
  't-h1': ['Think of ways to save the day. E.g. paint a turnip to look like the prize, or put the goat on trial.', 'The goat is the only witness, so work out how to question it.'],
  't-h2': ['Make it work anyway. E.g. invent clues on the spot, or say the real treasure is the friends you made.', 'The mayor already announced it on the radio, so people are on their way right now.'],
  't-h3': ['Decide how to welcome them. E.g. take the roof off, or turn the gift into a tourist attraction.', 'The gift will not fit through any door, so decide where it goes.'],
};

const PROMPT_IDEAS: Record<string, string[]> = {
  'h-s1': ['🌋|A volcano island with a daily nap festival', '🚂|A sleeper train through ten tiny countries', '🏝️|A desert island with one very good hammock', '⛺|Camping with a fancy chef', '🚢|A cruise where the captain is a parrot', '🏔️|A mountain spa with llama butlers'],
  'h-s2': ['🎩|One enormous hat', '🪗|A kazoo for emergencies', '🧦|A lucky sock', '🧴|Suncream for everyone', '🦆|A rubber duck', '🍫|A suitcase full of snacks'],
  'h-s3': ['🦐|The Soggy Prawn', '🍕|A pizza van on the beach', '🍜|Noodle Hut on stilts', '🧁|A cake-only café', '🌮|The Taco Boat', '🥪|A picnic on a bus roof'],
  'h-w1': ['🛸|Rooftop parking for flying saucers', '🛏️|Beds on the ceiling', '🟢|Glowing jelly for breakfast', '🔊|A quiet floor for telepathy', '🧲|Magnetic boots at reception', '🪐|A gravity dial in every room'],
  'h-w2': ['🌙|Crater Cove beach', '🥏|Low-gravity limbo', '🧀|A moon-cheese buffet', '🚀|A shuttle-bus spa', '⭐|Stargazing hot tubs', '👩‍🚀|A spacesuit fashion show'],
  'h-w3': ['🐌|The Slowest Race in the World', '🪨|A museum of one rock', '🌳|A giant hedge maze', '🎈|A balloon tower', '🧀|A giant cheese statue', '🧦|A lost-sock hall of fame'],
  'h-h1': ['🎤|A deck-wide sing-along', '🕯️|A quiz by torchlight', '👗|A lifeboat fashion show', '🐬|A dolphin-spotting rota', '🍦|Free ice cream before it melts', '🎲|A board-game tournament'],
  'h-h2': ['📅|A pool rota', '🤝|A peace treaty', '🔥|A joint barbecue', '🛋️|A sun-lounger lottery', '🏆|A games night', '🛏️|Swap rooms on alternate days'],
  'h-h3': ['⛺|A fake airport in the garden', '🏖️|Sand in a paddling pool', '🎒|Pretend flight attendants', '🛋️|A holiday on the sofa', '🚌|A mystery bus ride to nowhere', '🎭|A travel-themed play'],
  'o-s1': ['🛝|A slide instead of stairs', '🪴|One very hardworking pot plant', '🛏️|Nap pods on every floor', '🪂|Floating desks', '🎡|A meeting Ferris wheel', '🍕|A pizza-powered printer'],
  'o-s2': ['🏎️|Go-karting', '🧺|A car-park picnic', '🧗|A climbing wall', '🎳|Bowling with spreadsheets', '🎤|Karaoke', '🎨|Pottery and fizzy pop'],
  'o-s3': ['🐝|Pip & Bumble', '🍪|Mega Snack Solutions', '🦄|Unicorn Paperwork Ltd', '🌈|Rainbow Synergy', '🧃|Juice & Deadlines', '🐙|Eight Arms Consulting'],
  'o-w1': ['📎|The Self-Pausing Stapler', '🖱️|A mouse that squeaks when you fib', '☕|A cup that cools on purpose', '🪑|A chair that applauds', '📞|A phone that only takes compliments', '🗂️|A folder that hides itself'],
  'o-w2': ['🤧|Silence-the-Sneeze headphones', '🔔|A doorbell-delete button', '🐕|A mute-the-barking collar', '🥤|A slurp eraser', '⌨️|A silent keyboard', '🎻|No-more-squeaky-violin spray'],
  'o-w3': ['🛶|Desks on rafts', '🥥|Coconut coffee', '🦜|A parrot receptionist', '🏝️|A hammock meeting room', '🐚|Seashell phones', '🌴|A palm-tree whiteboard'],
  'o-h1': ['🎭|A puppet presentation', '🤸|Charades', '🖍️|Live flip-chart drawing', '🍪|Stall with snacks', '🎤|Sing the slides', '📻|A radio play'],
  'o-h2': ['🥪|A sandwich conveyor belt', '⏱️|A twelve-minute lunch', '🍲|A cold-lunch picnic', '🧙|Call a ghost-buster', '🍜|A kettle-only menu', '🛋️|A nap-and-bite rota'],
  'o-h3': ['🧾|Ask to see the receipt', '🎁|Offer a free replacement', '🙏|Apologise sincerely', '🕵️|Investigate the receipt', '☎️|Pass it to a manager who does not exist', '🍰|Send a cake of apology'],
  't-s1': ['🦢|Wave at every goose', '🎶|Tuesdays are for singing', '🧢|Hats indoors only', '🚲|No cars on Wednesdays', '🍰|A cake break at 4pm', '🔦|Torches for foggy days'],
  't-s2': ['🧀|The Great Cheese Roll', '🎩|The Hat Parade', '🛶|A bathtub regatta', '🐐|A goat beauty contest', '🥕|A giant vegetable show', '🌙|A midnight lantern walk'],
  't-s3': ['🧜|The River Mermaid', '🦔|Barry the Giant Hedgehog', '🐐|Gerald the Goat', '🦉|The Thirteenth-Chime Owl', '🍪|The Biscuit Tin Knight', '🐸|Sir Hops-a-Lot'],
  't-w1': ['🌧️|Chief Puddle Inspector', '👋|Head of Waving', '🎩|Hat Polisher', '🔔|Town Bell Tuner', '🧦|Sock Matcher', '🪁|Wind Official'],
  't-w2': ['🍲|"Blip" means soup', '🍞|"Zonk" means more bread', '👋|Waving to order', '🔔|Ring a bell for the bill', '🎶|Order by humming', '🍽️|A menu written in riddles'],
  't-w3': ['🥄|The Hall of Spoons', '🧦|The Great Sock Gallery', '🪨|The Rock That Looks Like Toast', '🔑|The Hall of Lost Keys', '🥾|The Boot Collection', '🧽|The Sponge Wing'],
  't-h1': ['🥕|Paint a turnip to look like the prize', '⚖️|Put the goat on trial', '🕵️|Interview the goat', '🏆|Declare a draw', '📣|Blame the weather', '🎨|Hire an artist'],
  't-h2': ['📜|Invent clues on the spot', '🧭|Everyone follows the mayor', '🍬|Hide sweets quickly', '🗺️|Draw a fake map', '🎙️|Ask the radio to help', '👯|The treasure is friendship'],
  't-h3': ['🏠|Take the roof off', '🎡|Turn it into an attraction', '🧱|Remove a wall', '🌳|Keep it in the garden', '🎁|Give it away again', '🎂|Cut it up and eat it'],
};

const CARD_HELP: Record<string, string> = {
  'h-sun': '"Let\'s skip the plan and just lie on the beach."',
  'h-itin': '"Breakfast at 7:03, volcano at 7:45, nap at 8:10."',
  'h-budget': '"Hang on, how much is that per person?"',
  'h-foodie': '"Does the volcano have a snack bar?"',
  'h-adv': '"Zip-line to the hotel! It\'s scarier, so it\'s better."',
  'h-nerv': '"Sounds fun, but what if the pedalo sinks?"',
  'h-souv': '"We\'ll need a fridge magnet. Maybe six."',
  'h-photo': '"Let\'s stand in front of it for a group photo first."',
  'h-local': '"I know a better beach. Trust me, I\'ve been."',
  'h-opt': '"No luggage? Perfect, it\'ll all be wonderful!"',
  'o-hog': '"And just one more thing before we move on…"',
  'o-jargon': '"We need to leverage synergy on the snack deliverable."',
  'o-dead': '"We only have ten minutes! Tick tock!"',
  'o-snack': '"Is there food at this? What\'s for lunch?"',
  'o-devil': '"Lovely idea, but what if it goes wrong?"',
  'o-yes': '"Yes, brilliant! As long as it\'s on Fridays."',
  'o-chart': '"Let me draw a pie chart of that."',
  'o-tangent': '"That reminds me of my cousin\'s wedding last weekend…"',
  'o-strat': 'Stay quiet, then: "…So in short, we do it all at dawn."',
  'o-circle': '"Great point, let\'s circle back to that later."',
  't-rules': '"There should be a rule about that."',
  't-gossip': '"I heard something about that… but I\'m not saying."',
  't-nostalgic': '"Back in my day, we did it better."',
  't-theory': '"Funny, the clock and the goat are definitely connected."',
  't-host': '"Anyone for tea and cake while we decide?"',
  't-compete': '"Let\'s make it a contest. First to vote wins a biscuit."',
  't-poet': '"Behold, the glorious dawn of our new mascot!"',
  't-skeptic': '"Where\'s the proof that will work?"',
  't-show': '"I could do that much better than anyone."',
  't-calm': '"Let\'s all take a breath."',
  practical: '"But how would the plumbing actually work?"',
  dreamer: '"Make it ten times bigger, with fireworks!"',
  doubter: '"Lovely, but what if the aliens hate it?"',
  seller: '"Buy now! The only hotel with floating beds!"',
  detail: '"What colour should the doorknobs be, though?"',
  wildcard: '"And the whole thing runs on cheese."',
  peace: '"So we merge both: floating beds with free snacks."',
  story: '"Imagine waking up at seven, with the gravity wobbling a bit…"',
  rules: '"Rule one: nobody floats before breakfast."',
  cheer: '"Ooh yes! That\'s genius! Do that one!"',
  spa: '"Shall we have a little rest and a snack first?"',
  suspicious: '"Why is it so quiet? I don\'t trust it."',
  penny: '"Is there a cheaper way to do that?"',
  showrunner: '"Let\'s turn it into a talent show!"',
  apologiser: '"Sorry, this might sound silly, but…"',
  rulemaker: '"New rule: nobody speaks while the parrot sleeps."',
  petlover: '"A dog could handle this. Can we get a dog?"',
  drama: '"Breaking news! The microwave just flickered!"',
  optimist: '"Honestly, this is going brilliantly."',
  merch: '"We could sell T-shirts about this."',
  timetraveller: '"Remember when this happened, centuries ago?"',
  quiet: 'Say little, then: "The answer is obviously the pantry."',
};

for (const c of CONCEPTS) {
  for (const p of [...c.secretTopics, ...c.scenarios, ...c.hybrids]) {
    [p.example, p.twistNote] = PROMPT_HELP[p.id] ?? [];
    p.ideas = PROMPT_IDEAS[p.id];
  }
  for (const card of c.secretCards) card.example = CARD_HELP[card.id];
}
for (const card of [...ROLES, ...AGENDAS]) card.example = CARD_HELP[card.id];

export function ideasFor(conceptId: string | null, promptId: string): { emoji: string; text: string }[] {
  const c = getConcept(conceptId);
  const p = c && [...c.secretTopics, ...c.scenarios, ...c.hybrids].find((x) => x.id === promptId);
  return (p?.ideas ?? []).map((i) => {
    const [emoji, ...rest] = i.split('|');
    return { emoji, text: rest.join('|') };
  });
}

// Secret missions: a task aimed at another player, to be done without anyone noticing ----------------

export interface MissionCard {
  id: string;
  text: string; // {t} = target's name
  question: string; // asked to the target afterwards; {p} = performer's name
}

export const MISSIONS: MissionCard[] = [
  { id: 'shake', text: 'Shake hands with {t}.', question: 'Did {p} shake your hand?' },
  { id: 'smile', text: 'Make {t} smile or laugh, without telling a joke.', question: 'Did {p} make you smile or laugh?' },
  { id: 'highfive', text: 'Give {t} a high-five.', question: 'Did {p} give you a high-five?' },
  { id: 'fistbump', text: 'Fist-bump {t}.', question: 'Did {p} fist-bump you?' },
  { id: 'book', text: 'Find a book and hand it to {t}.', question: 'Did {p} hand you a book?' },
  { id: 'remote', text: 'Find the TV remote (or any remote) and give it to {t}.', question: 'Did {p} give you a remote control?' },
  { id: 'cushion', text: 'Fetch a cushion and give it to {t}.', question: 'Did {p} give you a cushion?' },
  { id: 'water', text: 'Bring {t} a glass of water.', question: 'Did {p} bring you a drink of water?' },
  { id: 'pen', text: 'Find a pen and hand it to {t}.', question: 'Did {p} hand you a pen?' },
  { id: 'snack', text: 'Hand {t} a snack.', question: 'Did {p} hand you a snack?' },
  { id: 'spoon', text: 'Give {t} a spoon, as if it is completely normal.', question: 'Did {p} give you a spoon?' },
  { id: 'round', text: 'Find something round and give it to {t}.', question: 'Did {p} give you something round?' },
  { id: 'blue', text: 'Find something blue and hand it to {t}.', question: 'Did {p} hand you something blue?' },
  { id: 'banana', text: 'Get {t} to say the word "banana" out loud.', question: 'Did {p} get you to say "banana"?' },
  { id: 'swap', text: 'Swap seats with {t}.', question: 'Did {p} swap seats with you?' },
  { id: 'compliment', text: 'Whisper a compliment to {t}.', question: 'Did {p} whisper a compliment to you?' },
  { id: 'wink', text: 'Wink at {t} three times.', question: 'Did {p} wink at you three times?' },
  { id: 'standup', text: 'Get {t} to stand up and sit back down.', question: 'Did {p} get you to stand up and sit down?' },
  { id: 'yawn', text: 'Get {t} to yawn.', question: 'Did {p} get you to yawn?' },
  { id: 'ceiling', text: 'Get {t} to look up at the ceiling.', question: 'Did {p} get you to look up at the ceiling?' },
  { id: 'cheers', text: 'Clink cups or glasses with {t}.', question: 'Did {p} clink cups with you?' },
  { id: 'bow', text: 'Do a tiny, serious bow to {t}.', question: 'Did {p} bow to you?' },
  { id: 'thumbs', text: 'Get {t} to give you a thumbs-up.', question: 'Did {p} get you to give a thumbs-up?' },
  { id: 'time', text: 'Ask {t} what time it is, then thank them very seriously.', question: 'Did {p} ask you the time?' },
];
