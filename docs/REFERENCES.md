# References and tooling

Repositories cited by this project (also cited in the code where each idea is used). They are inspiration/pattern sources;
the codebase does not depend on them unless noted.

## Core game / structure
- https://github.com/achimala/dream-loop — loop-reset framing (`src/inventory/logic.ts`, RAECHAL carrier memory)
- https://github.com/limbonaut/limboai — behaviour/state structure for the walker and story director
- https://github.com/carenalgas/popochiu — point-and-click inventory, hotspot use and item combining (`src/ui/bag.ts`, `src/explore/engine.ts`)
- https://github.com/jbunke/tdsm — sprite/animation structure
- https://github.com/jasonkneen/tiny-world-builder — tile/plate world authoring
- https://github.com/goblinhack/zorbash — roguelike item/gear model (`src/inventory/items.ts`)
- https://github.com/marginsystems/the-lost-storm — story beats, exploration pacing
- https://github.com/instax-dutta/FactorYG — build/test gating, Playwright setup, contract generation (`scripts/gen-contract.ts`)
- https://github.com/ThanhNguyxnOrg/AFTERFRAME-THE-LAST-LOOP — Three.js scene renderer wiring (`src/render/createRenderer.ts`)

## Sprite stacking / pixel art
- https://github.com/dmsimon1/AASpriteStacker
- https://github.com/danielwh2/sprite-stacking
- https://github.com/loktar00/sprite-stack-animation
- https://github.com/Gizmo199/fauxton3D
- https://github.com/StanislavPetrovV/SpriteStacking
- https://github.com/antopilo/SpriteStacker
- https://github.com/aldegad/sprite-gen
- https://github.com/nicklockwood/Shapescript
- https://github.com/JDhruv14/line-art-animation
- https://github.com/winkidney/pixelfx-godot
- https://github.com/amirmushichge/pixel-plays?ref=aiposthub.com

## RPG data, tools and world
- https://github.com/GDevelopApp/GDevelop-community-list
- https://github.com/newold3/Godot-RPG-Creator — item/equipment/recipe database layout
- https://github.com/djkotori/rpgcobo-tool
- https://github.com/tensor2023/OpenPixel-RPG
- https://github.com/OpenD2K/opend2k
- https://github.com/veloren/veloren
- https://github.com/craftmygame/little-city
- https://github.com/1homsi/thehumanbox
- https://github.com/timabell/gitopolis
- https://github.com/theduckcow/godot-road-generator — road/path to the forest threshold
- https://github.com/luzhenqian/overworld — modular TS RPG inventory/persistence layout

## UI, templates, packaging
- https://github.com/nextlevelbuilder/ui-ux-pro-max-skill — touch-first UI rules (>=48px targets, no hover-only)
- https://github.com/Maaack/Godot-Game-Template — menu/save/release checklist
- https://github.com/tettethu/VibeGame — release workflow shape
- https://github.com/gokayfem/reference-to-game
- https://github.com/studioigor/ref2game
- https://www.leonaderi.com

## Claude workflow commands, plugins, connectors (tooling only, no runtime dependency)
Commands: `/project /context /constraints /code /test /review /checklist /memory` (and `/tasklist`).
Plugins/skills: SpriteCook, Pixelwright, Glitchless, Mojulo, Flockbay, Gamealia, Mythstead, Game Trend Skills, plugin-pilot,
frontend-design, playground, playwright, 21st, expo, Plugin Management, JointJS Code Playground, Product Management, PDF Viewer,
Engineering, Design, claude-code-setup, Setup Audit, Product Tracking, Figma, Security Guidance, huggingface-skills, Superpowers,
Desktop Commander, Unity. Connectors: Expo, Mem, Mem0, MemoryPlugin.

## Art status
The castle ruins plates, Kaelen and RAECHAL art come from the supplied images (`scripts/prep_assets.py`).
The Forest Threshold plate (`public/assets/ruins/forest.jpg`) is a **generated placeholder** (`scripts/make_forest.py`):
the exit-gate / Overgrown Forest images named in the brief were not received. Replace the file with the final art at the same path.
