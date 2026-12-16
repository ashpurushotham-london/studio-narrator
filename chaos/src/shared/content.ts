export interface Card {
  id: string;
  title: string;
  how: string;
}
export interface Prompt {
  id: string;
  prompt: string;
  twist: string;
}
export interface Concept {
  id: string;
  emoji: string;
  name: string;
  tagline: string;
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

export const SECRET_CATEGORIES = [{ id: 'fav', label: 'Best team player' }];
export const SCENARIO_CATEGORIES = [
  { id: 'funny', label: 'Funniest idea' },
  { id: 'creative', label: 'Most creative idea' },
  { id: 'twist', label: 'Best answer to the twist' },
];
export const HYBRID_CATEGORIES = [
  { id: 'solution', label: 'Best solution' },
  { id: 'funny', label: 'Funniest moment' },
];

// The three concepts ---------------------------------------------------------

const holiday: Concept = {
  id: 'holiday',
  emoji: '🏖️',
  name: 'Holiday Havoc',
  tagline: 'Sun, sand and suspicious suitcases.',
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
