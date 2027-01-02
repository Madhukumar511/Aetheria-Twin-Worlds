# AETHERIA — 20 NPC Pack for Antigravity

## Purpose

This pack gives Aetheria 20 named NPCs: 10 for the frontier half and 10 for Neon City.
Each NPC has one reference image, one GLB model and one fixed role. Do not swap roles
between models. Do not rename files. Use the exact model listed for each NPC.

## Important model truth

- Reference images are front-view A-pose images made for image-to-3D generation.
- GLB models are generated from those single front images, so backs are inferred.
- Models are single fused meshes unless the verification table at the end says otherwise.
- They still need rigging/skinning before walk, talk, work or fight animation.
- Do not claim animation is done from a static GLB. First rig, then test idle/walk/talk.
- Scale every NPC to the listed height in metres, feet on ground, facing the road/player path.
- Keep NPC draw calls low: share materials where possible, use LOD/HLOD at distance,
  and do not load all 20 full models at spawn if the player is far away.
- NPCs must not block roads, bridge, doors, car paths, horse paths or boss arena.
- Give every NPC collision capsule, name prompt, talk prompt and daily schedule.
- If a model fails visual check, report it. Do not silently replace it with a capsule,
  box person or another NPC model.

## Folder layout expected in repo

```text
resources/npcs/
  README-ANTIGRAVITY-NPCS.md
  images/
    npc-01-elias-thorn-blacksmith.png
    ...
    npc-20-marcus-kane-club-security.png
  models/
    npc-01-elias-thorn-blacksmith.glb
    ...
    npc-20-marcus-kane-club-security.glb
```

## Frontier NPCs

### NPC 01 — Elias Thorn — Blacksmith
- Image: `images/npc-01-elias-thorn-blacksmith.png`
- Model: `models/npc-01-elias-thorn-blacksmith.glb`
- Height: 1.86 m
- Place: Dustfall village forge, near anvil and weapon rack.
- Role: repairs sword, upgrades blade, sells metal parts.
- Schedule: forge 07:00–19:00, saloon evening, home night.
- Behaviour: hammering idle, stops and faces Wade/Nova when talked to.
- Dialogue hook: “Steel remembers every bad swing, Wade.”
- Quest: bring 5 iron scraps from ruined carts; reward sword repair discount.

### NPC 02 — Mara Quinn — Stable Master
- Image: `images/npc-02-mara-quinn-stable-master.png`
- Model: `models/npc-02-mara-quinn-stable-master.glb`
- Height: 1.72 m
- Place: frontier stable near horse spawn.
- Role: horse care, saddle upgrades, horse stamina food.
- Schedule: stable morning/evening, pasture midday.
- Behaviour: brushes horse, leads horse in small circle, calls horse when player whistles nearby.
- Dialogue hook: “Your horse trusts you. Don’t make him regret it.”
- Quest: recover a lost saddle near the river; reward horse stamina upgrade.

### NPC 03 — Rosa Delgado — Saloon Keeper
- Image: `images/npc-03-rosa-delgado-saloon-keeper.png`
- Model: `models/npc-03-rosa-delgado-saloon-keeper.glb`
- Height: 1.68 m
- Place: Dustfall saloon counter.
- Role: food, drink, rumours, bounty board unlock.
- Schedule: saloon 10:00–02:00, market morning.
- Behaviour: wipes counter, serves invisible customers, reacts to fights by ducking.
- Dialogue hook: “Every secret in Dustfall pays rent here.”
- Quest: stop a drunk troublemaker without killing him; reward rumour map.

### NPC 04 — Sheriff Caleb Hart — Sheriff
- Image: `images/npc-04-caleb-hart-sheriff.png`
- Model: `models/npc-04-caleb-hart-sheriff.glb`
- Height: 1.84 m
- Place: sheriff office and main frontier street patrol.
- Role: law, bounty missions, wanted warning in frontier.
- Schedule: patrol day, office evening, saloon check night.
- Behaviour: walks patrol route, warns player after crime, chases only after wanted level rises.
- Dialogue hook: “Aetheria is wild enough without you helping.”
- Quest: track cattle thieves near the old bridge; reward bounty cash.

### NPC 05 — Dr June Park — Frontier Doctor
- Image: `images/npc-05-june-park-frontier-doctor.png`
- Model: `models/npc-05-june-park-frontier-doctor.glb`
- Height: 1.65 m
- Place: small frontier clinic.
- Role: heal player, sell medicine, cure poison/burn.
- Schedule: clinic day, herb garden morning, home night.
- Behaviour: checks patient bed, writes notes, rushes to injured NPC after explosions.
- Dialogue hook: “Sit. Bleeding heroes make poor decisions.”
- Quest: collect moonleaf herbs by the lake; reward medkit recipe.

### NPC 06 — Tomas Reed — Trader
- Image: `images/npc-06-tomas-reed-trader.png`
- Model: `models/npc-06-tomas-reed-trader.glb`
- Height: 1.76 m
- Place: frontier market stall and travelling cart route.
- Role: buy/sell general goods, rare maps, ammo and tools.
- Schedule: market day, road travel evening, camp night.
- Behaviour: arranges pouches, calls prices, packs stall when rain/storm starts.
- Dialogue hook: “For you, friend, only slightly unfair price.”
- Quest: escort his cart across the river bridge; reward rare weapon part.

### NPC 07 — Priya Nair — Farmer
- Image: `images/npc-07-priya-nair-farmer.png`
- Model: `models/npc-07-priya-nair-farmer.glb`
- Height: 1.62 m
- Place: farm fields near village.
- Role: food crops, cooking ingredients, farm side quests.
- Schedule: fields morning, market midday, home evening.
- Behaviour: waters crops, carries basket, shoos birds.
- Dialogue hook: “Rain is late, but hope is stubborn.”
- Quest: fix irrigation channel from river; reward cooked meal buff.

### NPC 08 — Jonah Pike — Hunter / Tracker
- Image: `images/npc-08-jonah-pike-hunter.png`
- Model: `models/npc-08-jonah-pike-hunter.glb`
- Height: 1.82 m
- Place: forest edge camp.
- Role: hunting lessons, animal tracking, boss weakness hints.
- Schedule: forest dawn, camp day, ridge sunset.
- Behaviour: crouches at tracks, scans trees, whistles softly.
- Dialogue hook: “Everything leaves a story in mud.”
- Quest: track a shadow wolf without killing it; reward tracking vision upgrade.

### NPC 09 — Lila Brooks — Fisher / Ferry Keeper
- Image: `images/npc-09-lila-brooks-ferry-keeper.png`
- Model: `models/npc-09-lila-brooks-ferry-keeper.glb`
- Height: 1.70 m
- Place: river bank and small ferry dock.
- Role: fishing, river crossing help, water safety hints.
- Schedule: dock morning, fishing midday, village evening.
- Behaviour: casts line, checks rope, warns when river current is strong.
- Dialogue hook: “River gives, river takes. Mind the current.”
- Quest: clear fallen branches blocking ferry; reward fishing rod.

### NPC 10 — Old Ben Carter — Prospector / Storyteller
- Image: `images/npc-10-ben-carter-prospector.png`
- Model: `models/npc-10-ben-carter-prospector.glb`
- Height: 1.74 m
- Place: saloon porch and old mine path.
- Role: lore, treasure maps, hidden cave hints.
- Schedule: porch day, mine path evening, saloon night.
- Behaviour: rocks in chair, points at mountains, tells stories with hand gestures.
- Dialogue hook: “I buried gold once. Forgot where. Or did I?”
- Quest: follow his three clues to a cave cache; reward old coin.

## Neon City NPCs

### NPC 11 — Kenji Sato — Mechanic
- Image: `images/npc-11-kenji-sato-mechanic.png`
- Model: `models/npc-11-kenji-sato-mechanic.glb`
- Height: 1.74 m
- Place: Neon City garage near main avenue.
- Role: car repair, tyres, engine upgrade, paint.
- Schedule: garage day, test drive evening, home night.
- Behaviour: checks engine, rolls tyre, waves car into bay.
- Dialogue hook: “Your supercar sounds angry. Good angry or bad angry?”
- Quest: bring a stolen turbo part back; reward repair discount.

### NPC 12 — Aisha Khan — Cafe Owner
- Image: `images/npc-12-aisha-khan-cafe-owner.png`
- Model: `models/npc-12-aisha-khan-cafe-owner.glb`
- Height: 1.66 m
- Place: cafe on Neon City central avenue.
- Role: coffee/food buffs, city rumours, safe rest point.
- Schedule: cafe 06:00–22:00, market morning.
- Behaviour: serves cups, cleans tables, greets regulars.
- Dialogue hook: “Sit, Nova. City can wait five minutes.”
- Quest: deliver fresh beans from trader Tomas; reward stamina coffee.

### NPC 13 — Leo Martins — Street Musician
- Image: `images/npc-13-leo-martins-street-musician.png`
- Model: `models/npc-13-leo-martins-street-musician.glb`
- Height: 1.78 m
- Place: plaza corner near fountain.
- Role: music, crowd mood, hidden clue songs.
- Schedule: plaza day/evening, cafe night.
- Behaviour: plays air-guitar/guitar when prop added, taps foot, bows after song.
- Dialogue hook: “Every street has a chorus if you listen.”
- Quest: find his lost guitar pick near bridge; reward plaza concert event.

### NPC 14 — Officer Dana Cole — Police Officer
- Image: `images/npc-14-dana-cole-police-officer.png`
- Model: `models/npc-14-dana-cole-police-officer.glb`
- Height: 1.76 m
- Place: Neon City police post and central avenue patrol.
- Role: city law, traffic fines, wanted system in city.
- Schedule: patrol day, police post evening, night patrol.
- Behaviour: directs traffic after crashes, warns reckless driving, chases after serious crime.
- Dialogue hook: “Bridge is open. Try not to redecorate it with your car.”
- Quest: clear rubble blocking ambulance route; reward police respect.

### NPC 15 — Ravi Menon — Taxi Driver
- Image: `images/npc-15-ravi-menon-taxi-driver.png`
- Model: `models/npc-15-ravi-menon-taxi-driver.glb`
- Height: 1.72 m
- Place: taxi stand near bridge entrance.
- Role: fast travel in city, traffic gossip, shortcut hints.
- Schedule: taxi stand day, driving evening, cafe night.
- Behaviour: leans on taxi, waves at player, checks mirror.
- Dialogue hook: “Frontier or Neon? I know every bad road.”
- Quest: drive him to garage before rush hour; reward city shortcut map.

### NPC 16 — Sofia Rossi — Boutique Shopkeeper
- Image: `images/npc-16-sofia-rossi-shopkeeper.png`
- Model: `models/npc-16-sofia-rossi-shopkeeper.glb`
- Height: 1.70 m
- Place: boutique shop on commercial street.
- Role: outfits, coat colours, accessories.
- Schedule: shop day, plaza evening, home night.
- Behaviour: folds clothes, adjusts mannequin, compliments player outfit.
- Dialogue hook: “Wade, that coat deserves better lighting.”
- Quest: recover delivery box from Zara; reward new coat colour.

### NPC 17 — Arjun Mehta — City Engineer
- Image: `images/npc-17-arjun-mehta-city-engineer.png`
- Model: `models/npc-17-arjun-mehta-city-engineer.glb`
- Height: 1.75 m
- Place: bridge control point and construction sites.
- Role: bridge repair, building damage report, city upgrade quests.
- Schedule: bridge morning, construction day, office evening.
- Behaviour: checks tablet, marks cracks, directs workers.
- Dialogue hook: “If it falls, I need to know why before it falls.”
- Quest: inspect damaged columns after explosion; reward city repair fund.

### NPC 18 — Elena Petrova — City Medic
- Image: `images/npc-18-elena-petrova-medic.png`
- Model: `models/npc-18-elena-petrova-medic.glb`
- Height: 1.71 m
- Place: Neon City clinic / ambulance bay.
- Role: heal, revive, sell medkits.
- Schedule: clinic day, ambulance call events, home night.
- Behaviour: checks stretcher, runs to injured after crashes/explosions.
- Dialogue hook: “Stay with me. Heroics after breathing.”
- Quest: escort ambulance across bridge; reward revive token.

### NPC 19 — Zara Ahmed — Delivery Rider
- Image: `images/npc-19-zara-ahmed-delivery-rider.png`
- Model: `models/npc-19-zara-ahmed-delivery-rider.glb`
- Height: 1.67 m
- Place: delivery hub and city streets.
- Role: delivery missions, package race, city route hints.
- Schedule: hub morning, deliveries day, cafe evening.
- Behaviour: checks phone, mounts bike/scooter when vehicle added, waves in traffic.
- Dialogue hook: “Race you to the bridge. Loser buys coffee.”
- Quest: deliver medicine to Elena before timer ends; reward rider jacket colour.

### NPC 20 — Marcus Kane — Neon Club Security
- Image: `images/npc-20-marcus-kane-club-security.png`
- Model: `models/npc-20-marcus-kane-club-security.glb`
- Height: 1.92 m
- Place: neon club entrance.
- Role: club entry guard, VIP quest gate, crowd control.
- Schedule: club evening/night, gym morning, cafe midday.
- Behaviour: stands arms crossed idle, checks list, blocks door until quest done.
- Dialogue hook: “Name on list, or story good enough?”
- Quest: stop a fake VIP from entering; reward club access.

## Integration order for Antigravity

1. Add files under `resources/npcs/` exactly as listed. Do not merge to main without Madhu approval.
2. Create NPC registry data with id, name, role, image, model, height, home place, schedule, dialogue hook and quest.
3. Load models with LOD/streaming. Report triangles, file size, draw calls and load time per NPC.
4. Rig one frontier NPC and one city NPC first. Prove idle/walk/talk on desktop and phone.
5. Only after rig proof, rig remaining 18 using same skeleton naming where body proportions allow.
6. Place frontier NPCs first, then city NPCs. Keep bridge and roads clear.
7. Add talk prompt, name label, schedule movement and simple work idle for each role.
8. Test: Wade frontier talk, Nova city talk, character switch, horse, car, bridge crossing,
   boss fight, destruction, FPS, draw calls, triangles, load time. Phone FPS UNVERIFIED until Madhu tests.

## Verification table

Models decimated before push to average 9,800 triangles per NPC (target about 10k). Front reference images verified: one NPC per frame, own hands complete, no neighbour hand. Backs are inferred from single front image and still need visual check in game/Blender before rigging.

| NPC | Model file | Size | Triangles | Front check | Back check | Status |
|---|---|---:|---:|---|---|---|
| 01 Elias Thorn | npc-01-elias-thorn-blacksmith.glb | 615 KB | 9,798 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 02 Mara Quinn | npc-02-mara-quinn-stable-master.glb | 588 KB | 9,800 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 03 Rosa Delgado | npc-03-rosa-delgado-saloon-keeper.glb | 599 KB | 9,800 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 04 Caleb Hart | npc-04-caleb-hart-sheriff.glb | 620 KB | 9,800 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 05 June Park | npc-05-june-park-frontier-doctor.glb | 583 KB | 9,800 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 06 Tomas Reed | npc-06-tomas-reed-trader.glb | 628 KB | 9,800 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 07 Priya Nair | npc-07-priya-nair-farmer.glb | 629 KB | 9,798 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 08 Jonah Pike | npc-08-jonah-pike-hunter.glb | 634 KB | 9,798 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 09 Lila Brooks | npc-09-lila-brooks-ferry-keeper.glb | 609 KB | 9,800 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 10 Ben Carter | npc-10-ben-carter-prospector.glb | 645 KB | 9,800 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 11 Kenji Sato | npc-11-kenji-sato-mechanic.glb | 622 KB | 9,800 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 12 Aisha Khan | npc-12-aisha-khan-cafe-owner.glb | 577 KB | 9,800 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 13 Leo Martins | npc-13-leo-martins-street-musician.glb | 600 KB | 9,798 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 14 Dana Cole | npc-14-dana-cole-police-officer.glb | 605 KB | 9,798 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 15 Ravi Menon | npc-15-ravi-menon-taxi-driver.glb | 587 KB | 9,800 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 16 Sofia Rossi | npc-16-sofia-rossi-shopkeeper.glb | 577 KB | 9,800 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 17 Arjun Mehta | npc-17-arjun-mehta-city-engineer.glb | 598 KB | 9,800 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 18 Elena Petrova | npc-18-elena-petrova-medic.glb | 587 KB | 9,800 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 19 Zara Ahmed | npc-19-zara-ahmed-delivery-rider.glb | 595 KB | 9,800 | Reference verified | Inferred, unverified | Decimated, needs rig |
| 20 Marcus Kane | npc-20-marcus-kane-club-security.glb | 570 KB | 9,800 | Reference verified | Inferred, unverified | Decimated, needs rig |
