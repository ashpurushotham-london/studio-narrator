/**
 * Act It Out card deck.
 *
 * Every card is one situation with two ways to act it out, both on the same theme:
 *  - easy: a familiar action anyone can mime (worth 2 points)
 *  - hard: the same situation with a twist that needs more acting skill (worth 5 points)
 */

export interface ActCardData {
  /** 1-based card number, shown as "01" in the footer. */
  id: number;
  easy: string;
  hard: string;
}

export const EASY_POINTS = 2;
export const HARD_POINTS = 5;

const RAW: [string, string][] = [
  ['Eating an ice cream', 'Catching a melting ice cream before it drips on your shoes'],
  ['Brushing your teeth', 'Brushing your teeth during an earthquake'],
  ['Walking a dog', 'Walking a dog that suddenly spots a squirrel'],
  ['Playing the drums', 'Playing the drums in oven gloves'],
  ['Pulling a suitcase', 'Dragging a suitcase with a broken wheel up a long staircase'],
  ['Opening an umbrella', 'Fighting an umbrella that is turning inside out in the wind'],
  ['Riding a bike', 'Riding a bike downhill with no brakes'],
  ['Making a cup of tea', 'Making tea and finding a spider in your cup'],
  ['Taking a selfie', 'Taking a selfie on a rollercoaster'],
  ['Driving a car', 'Parallel parking in a tiny space with people watching'],
  ['Fishing', 'Reeling in a fish that is far too big'],
  ['Painting a wall', 'Painting a ceiling from a wobbly ladder'],
  ['Cooking an egg', 'Flipping a pancake that sticks to the ceiling'],
  ['Playing the guitar', 'Playing the guitar as the strings keep snapping'],
  ['Washing a car', 'Washing a car while a dog keeps splashing you'],
  ['Dancing at a party', 'Dancing with a wasp stuck in your shirt'],
  ['Sneezing', 'Holding in a sneeze in a silent library'],
  ['Texting', 'Texting while walking and almost hitting a lamp post'],
  ['Eating spaghetti', 'Eating very long spaghetti without using your hands'],
  ['Swimming', 'Swimming in freezing cold water'],
  ['Climbing a hill', 'Climbing a hill in a gale with a heavy backpack'],
  ['Cutting hair', 'Cutting hair while the customer keeps turning round'],
  ['Mowing the lawn', 'Mowing the lawn around a sleeping dog'],
  ['Sleepwalking', 'Sleepwalking to the fridge and making a sandwich'],
  ['Having a shower', 'Showering when the water suddenly turns freezing'],
  ['Waiting for a bus', 'Chasing a bus that is pulling away'],
  ['Blowing up a balloon', 'Chasing a balloon that flies around as it deflates'],
  ['Serving at tennis', 'Serving at tennis and losing the ball in the sun'],
  ['Reading a map', 'Folding a big road map back up in the wind'],
  ['Carrying a cup of coffee', 'Carrying a too-full coffee across a crowded room'],
  ['Ironing a shirt', 'Ironing a shirt and smelling something burning'],
  ['Throwing a frisbee', 'Catching a frisbee in your teeth like a dog'],
  ['Skateboarding', 'Skateboarding down a hill and trying to stop'],
  ['Putting up a tent', 'Putting up a tent in a strong wind'],
  ['Rocking a baby', 'Rocking a baby while carrying heavy shopping'],
  ['Being a waiter', 'Carrying a tray of drinks across a packed dance floor'],
  ['Playing the trumpet', 'Playing the trumpet when a fly flies into it'],
  ['Peeling an orange', 'Peeling an orange that squirts you in the eye'],
  ['Hammering a nail', 'Hammering a nail and hitting your thumb'],
  ['Taking out the rubbish', 'Dragging a leaking bin bag to the bins'],
  ['Bouncing on a trampoline', 'Bouncing on a trampoline under a very low ceiling'],
  ['Watching a scary film', 'Watching a scary film and hearing a noise behind you'],
  ['Doing yoga', 'Holding a yoga tree pose in a strong wind'],
  ['Planting a flower', 'Planting a flower while a squirrel digs it up behind you'],
  ['Cleaning a window', 'Cleaning a window while a cat swipes at the cloth'],
  ['Conducting an orchestra', 'Conducting an orchestra that suddenly speeds up'],
  ['Walking on the moon', 'Fixing a spaceship panel while floating in space'],
  ['Pushing a shopping trolley', 'Pushing a shopping trolley with a wobbly wheel downhill'],
  ['Playing hide and seek', 'Hiding behind a tree that is far too thin'],
  ['Opening a present', 'Opening a present wrapped in far too much tape'],
  ['Using chopsticks', 'Picking up a slippery noodle with chopsticks'],
  ['Crossing a river', 'Crossing a river on slippery stepping stones'],
  ['Feeding ducks', 'Feeding ducks while a goose tries to steal the whole bag'],
  ['Blowing out candles', 'Blowing out birthday candles that keep relighting'],
  ['Taking a photo', 'Taking a group photo where everyone keeps blinking'],
  ['Carrying a pizza box', 'Carrying a pizza box up a steep hill in the wind'],
];

export const CARDS: readonly ActCardData[] = RAW.map(([easy, hard], i) => ({ id: i + 1, easy, hard }));
