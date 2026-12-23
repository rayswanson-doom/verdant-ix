/**
 * Controls Guide content, generated from the live binding map so it never drifts from the real keys.
 * Binding-map source pattern: https://github.com/marginsystems/the-lost-storm (src/settings/bindings.ts)
 * Used by both the in-game Guide overlay (? / H) and the Menu -> Controls Guide screen.
 */
import { keysLabel, type BindingMap } from '../settings/bindings';

export interface GuideSection {
  title: string;
  rows: [label: string, how: string][];
}

export function guideSections(b: BindingMap): GuideSection[] {
  const move = `${keysLabel({ ...b, moveUp: [b.moveUp[0]!] } as BindingMap, 'moveUp')} ${b.moveLeft[0]!.replace('Key', '')} ${b.moveDown[0]!.replace('Key', '')} ${b.moveRight[0]!.replace('Key', '')}`;
  return [
    {
      title: 'Windows PC · mouse + keyboard',
      rows: [
        ['Walk', `Click the floor · or ${move} / arrow keys`],
        ['Use / talk / stairs', `Click an object or stair marker · or ${keysLabel(b, 'interact')}`],
        ['Inspect (RAECHAL scan)', `Right-click · or ${keysLabel(b, 'inspect')}`],
        ['Run', `Hold ${keysLabel(b, 'run')} · or double-click a spot`],
        ['Rest', keysLabel(b, 'rest')],
        ['Bag / inventory', keysLabel(b, 'inventory')],
        ['RAECHAL panel', keysLabel(b, 'raechal')],
        ['This guide', keysLabel(b, 'guide')],
        ['Menu / pause', keysLabel(b, 'pause')],
        ['Advance dialogue', `Click · or ${keysLabel(b, 'interact')}`],
      ],
    },
    {
      title: 'Android · touch',
      rows: [
        ['Walk', 'Tap the floor'],
        ['Use / stairs', 'Tap an object or a stair marker'],
        ['Inspect (RAECHAL scan)', 'Long-press an object (or the Inspect button)'],
        ['Run', 'Double-tap a spot · or the Run button'],
        ['Take stairs', 'Stand on the marker and swipe up or down · or Interact'],
        ['Bag / RAECHAL', 'Swipe left for Bag · swipe right for RAECHAL'],
        ['Buttons', 'Interact, Inspect, Run, Rest, Bag along the bottom'],
        ['Advance dialogue', 'Tap anywhere'],
      ],
    },
    {
      title: 'Survival & pace',
      rows: [
        ['Energy', 'Walking and acting spend it. Running spends more.'],
        ['Tired', 'Below 25: slower. RAECHAL warns you.'],
        ['Rest', 'Restores energy up to 70 while standing still.'],
        ['Rations', 'Found in crates. Bag, select it, Use: +35 energy.'],
        ['Bag: equip & use', 'Tap an item, then Equip / Unequip / Use. Equipped gear shows in the four slots on top.'],
        ['Bag: combine', 'Tap Combine… then a second item, or drag one tile onto another. Duct Tape + Umbrella = Rain Shield. Costs a little energy; not with numb fingers.'],
        ['RAECHAL notes', 'Tap Analyze on an item. Notes persist through loop resets. Pin one gear item (☆ Carry) and RAECHAL hands it back after New Game.'],
        ['Warmth', 'Cold decks and rain drain warmth. Thermal wrap, rain shield, lantern and heat packs help. Low warmth makes walking cost more energy.'],
        ['Exit path', 'After the dish is repaired: cut the Moat Court vines (equip a blade), lower the bridge (rope), open the south gate (gate token).'],
      ],
    },
    {
      title: 'Exploring the ruins',
      rows: [
        ['Floors', 'Walk onto a stair marker to change floors.'],
        ['Blocked stairs', 'Each floor has one repair that opens the next.'],
        ['Objects', 'Glowing rings are things you can inspect or use.'],
        ['Objective', 'The line under the energy bar says what to do next.'],
      ],
    },
  ];
}
