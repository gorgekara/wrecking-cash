# Wrecking Cash

[**Play in the browser**](https://karakabakov.com/wrecking-cash/) · [Watch the trailer](https://github.com/gorgekara/wrecking-cash/releases/download/v1.7.0/wrecking-cash.mp4) · [Download the offline game](https://github.com/gorgekara/wrecking-cash/releases/download/v1.7.0/Wrecking-Cash.html)

[![A red getaway car swings a bank vault into a police convoy](online/cover.jpg)](https://karakabakov.com/wrecking-cash/)

Drift through a destructible city with a steel vault on a chain. Catch a lamppost, swing into the police, then countersteer to release it. Knock out the supports of a storefront and the building can collapse into the next block.

**Lockdown** gives you five minutes to beat Iron Crown. Start light, grab XP and pick **Vault** at level 2. Add **Long Chain** and **Ballast** to unlock **Double Tow** from level 6. When the chains cross, drift the other way to unwind them. **Classic** starts with one vault attached and keeps going until you're wrecked.

Steer with A/D or the arrow keys, hold Space to drift, and pick mods with 1, 2 or 3. Press Esc to pause and R to restart. On a phone, use the on-screen arrows and Drift. The garage saves locally. No accounts or purchases required.

## Hosted game and private dashboard

The hosted game offers optional first-party play stats. **Share play stats?** explains the choice. Play immediately to leave sharing off, or select **Yes** to help tune the game. Change it on the title screen. A privacy signal or the test harness keeps reporting disabled. The standalone HTML contains no play tracking code and needs no network.

[**Pit wall**](https://karakabakov.com/wrecking-cash/dashboard/) requires a private owner key. The report updates every 30 seconds, with Today, 7-day and 30-day views in UTC.

- Players are distinct opted-in browsers that started a run. Driving counts browsers seen driving in the last minute. IDs rotate every 30 days. Different browsers, cleared storage or blocked requests can affect counts.
- A session begins after 30 minutes without play. Session size, total, mean and median use sessions started in the selected period. Time comes from the simulation clock, excluding menus, pauses and upgrades.
- A direct retry starts another run from a loss animation or its results. The retry rate divides these retries by wrecks. Next-day return requires a separate session on the next UTC date. Today shows yesterday's cohort so far. Longer windows use complete follow-up days.
- Launch traffic measures opted-in players and runs opened with the X link parameter `?src=x`. It does not measure impressions or clicks. Vault stats use all Lockdown starts as their denominator. The crash histogram groups losses by half-minute and filters by cause.
- The game sends cumulative snapshots on start, state changes and a 30-second pulse. A run ID and revision prevent duplicate counts. The Worker keeps a hash of a random browser ID in a separate SQLite Durable Object, with timestamps, mode, source category, vehicle, status and game totals. The game sends no controls, names, referrers, cookies or replays with those snapshots. Data older than the last 30 UTC dates is pruned daily. All stats are client-reported estimates.

### Run the hosted version locally

After `npm ci`, generate a development-only 32-byte owner key in the ignored local file.

```sh
umask 077
node -e 'console.log("DASHBOARD_KEY="+require("node:crypto").randomBytes(32).toString("base64url"))' > .dev.vars
npm run dev:web -- --port 8789
```

Open http://127.0.0.1:8789/wrecking-cash/ or append `dashboard/` for the owner view. In another shell, `npm run test:web` exercises the local build with Chrome, including sign-in, logout, consent, desktop and touch. It generates local sample plays.

The production Worker handles only the game path on the existing domain. The path without a slash redirects and preserves query strings. Unrelated paths remain with the site. To self-host, change the route and social URLs for your own domain. Keep the production `DASHBOARD_KEY` in Worker secrets and your password manager. Use a different 43-character base64url key from development. Deploy the first version with `npm run build:web` and `npx wrangler deploy --secrets-file /secure/path/owner.json` using a JSON object with just that secret. Subsequent builds use `npm run deploy`. Rotation invalidates old sessions. Sign-out revokes the current session and sessions expire after 12 hours.

## Game guide · 1.7

## Earn your next car

Start with the **Bandit 440**. Follow rows of spinning gold coins or pick them up from police wrecks and cascading collapses. Your car and either attached vault can pull coins in from 6 m away. Each Vacuum rank adds 1.5 m. Green diamonds level you up, while coins go straight into a permanent garage wallet shared by Lockdown and Classic.

The counter below Pause shows coins collected this run. Keep them even on a loss, early exit or restart. The garage displays your spendable balance. Coins save in this browser at pickup. Storage must be enabled. Keeping multiple copies of the game open on the same origin can cause one tab to overwrite another tab's save.

Open **Garage** from the results or title screen, or press G at the title. Tap any car, use the chevrons or press left and right to compare. Select **Unlock & equip** to spend coins once and drive the car in either mode. Choose **Equip** to swap between owned cars for free. Previewing and canceling cost nothing. You can save up for whichever car suits you.

| Car | Coins | Speed | Base hull | Mass | Steering | Grip | Thrust | Boost duration |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Bandit 440 | Free | 87 km/h | 100 | 1,850 kg | 100% | 100% | 100% | 100% |
| Switchback | 60 | 79 km/h | 90 | 1,600 kg | 123% | 122% | 118% | 100% |
| Hellion GT | 240 | 97 km/h | 110 | 2,200 kg | 94% | 90% | 94% | 94% |
| Slipstream | 480 | 90 km/h | 85 | 1,490 kg | 111% | 78% | 104% | 145% |
| Bulldog | 800 | 74 km/h | 140 | 2,640 kg | 86% | 113% | 132% | 82% |

Speed is the rounded straight-line target before boost or towing drag. Hull is the vehicle's starting durability before rig bonuses. Percentages compare the underlying steering, lateral tire force, positive engine acceleration and drift boost duration to the Bandit. Colored differences compare the preview to the currently equipped car. Each bar uses a common scale for its stat across the fleet.

Take the Switchback into tight intersections. Its grip catches a slide quickly. Give the Hellion room to get up to speed. For the Slipstream, countersteer early and boost out of long slides. The Bulldog's mass and engine pull make it a good pick for Double Tow, though tight turns need more lead time.

Coin trails belong to specific lanes for a single run. Loose wreck and collapse drops last up to 17 seconds. Distant pickups retire after 96 m and at most 96 pickups are live. Classic awards a five-coin drop per police wreck. In Lockdown every third patrol in the overall KO count starting with the first can drop two coins, heavy units drop four and captains drop 15. Secondary collapses drop two to six coins according to their depth.

## Lockdown

Choose **Play** or press Enter on the title screen. **Classic** or C opens the original endless chase. Every Lockdown start and retry begins without a vault, including all starter rigs. Classic always starts with your selected vault attached.

### Take the vault or stay light

Open **Garage → Vehicles → Vault upgrade** to choose which model is available. This selection persists. In Lockdown the vault is a temporary mod like any other.

1. Collect 15 XP to reach level 2. The blue **Vault** card always appears in the first slot alongside two other upgrades. Press 1, click or tap that card to take your selected model for this run. The card lists the actual chain length and mass.
2. For a lighter car, pick a different card. The offer returns at levels 4, 7, 10 and every three levels after that until accepted. You can beat Iron Crown without taking it.
3. When you take the vault, it connects behind the hitch with slack, moving at the car's velocity. If boxed in, keep driving. The hitch waits for clear space and connects automatically. The vault adds swinging damage, post wraps and a second XP collector. The tradeoff is towing drag and slower recovery from heavy swings.

### Build a double swing

For the fastest route, take the first choice at levels 2 through 6. On a clear road you will get Vault, Long Chain, Ballast, another Long Chain and **Double Tow**. Once a vault is attached, one slot offers tow gear and two slots still offer other equipment. Pick the gear you want. Only the garage model carries over between runs.

| In-run choice | Effect | Limit |
| --- | --- | --- |
| Long Chain | Adds 1.5 m of reach and three physical links to the main chain per pick | 3 ranks |
| Ballast | Adds 400 kg per pick. Greater inertia makes direction changes harder and reduces recoil. Each rank adds two extra points to a successful direct strike on captain or boss armor | 3 ranks |
| Double Tow | Adds a lighter vault on a shorter gold chain. Both vaults can ram police, wrap posts, demolish shops and recover XP. Every two direct police KOs with either vault repair one hull | 1 pick |

Double Tow appears at the first level-up from level 6 onward after you fit Long Chain 1 and Ballast 1. Skip it and it returns three levels later. Once equipped, additional Long Chain or Ballast choices can appear on odd levels until maxed. Upgrades apply to both loads. Pause to see the current lengths, masses and physical KO counts.

At full rank the Federal goes from 8 m and 1,760 kg to 12.5 m and 2,960 kg. Its partner spans 8.1 m and weighs 1,890 kg. Try drifting past a corner until the gold chain pulls tight, then release Drift and briefly steer the other way. The short chain brings the inner vault back early while the outer load carries through the far lane.

Live Wire alternates launch points when both vaults have targets. Gridlock electrifies both chains, Aftershock emits from both vaults on a shared cooldown, and Twin Vortex adds a close blade orbit to the second vault. The two pickup zones share the car's Vacuum rank. The nearest collector takes each drop once.

### Crossed chains

Build Double Tow, find an open intersection and keep drifting in one direction. When the gold chain sweeps across the silver one at a similar height, the links can catch. The two vaults then pull through a shared moving point. Staying in the turn tightens their arc.

Watch the **Tangled** arrow. Keep Drift held and steer in the indicated direction until **Chains free** flashes. The car has to rotate back to unwind the catch. A short tap may only loosen it. Release Drift for a boost as the vaults fan apart. Slowing down or snagging a street post can also separate them.

In both modes police and civilian traffic enter from beyond the camera edges. Camera shape, tilt and zoom now affect which lanes are available. The same steering route can encounter different traffic after a window resize.

### Controls and waves

- Steer with A and D or the left and right arrows. The car accelerates automatically. Hold Space or Shift in a turn to drift, then release to boost. On touchscreens, hold a steering arrow and use a second finger for Drift.
- Wreck police and bring down buildings to drop green XP diamonds. Police XP homes to the car at level 1. Ordinary pickup range is 8 m around your car and any attached vault. Fit Vacuum to extend it.
- Live Wire fires automatically from the car until a vault is attached. Then it fires from the vault. New attacks run on their own, on contact or during a maneuver. Steer to sweep them through the pursuit. Drifting across an intersection and releasing the boost past a crowd is a good way to trigger multiple attacks together.
- At each level the action stops. Choose one of three mods with **1, 2, 3**, a click or a tap. Picks unlock after 310 ms to protect against accidental input. The game clears held controls on the transition. Press steering and Drift again to take control. Each pick also repairs up to six hull points.
- The top bar counts down from 5:00. A new wave arrives each minute, repairs up to 22 hull and changes the pursuit. Watch for red dashed interceptor lines and heavy rams. Staying straight for several seconds draws targeted fire. Steer out of the red circles before the yellow rings shrink.
- Captains arrive at 0:42, 1:42, 2:42 and 3:42 elapsed. Take one out before it pulls away to earn a gold cache. Collecting it gives 32 XP, repairs up to 26 hull and pulls other nearby drops toward you.
- With 1:00 left, **Iron Crown** joins the chase. Its armor and bright pink markings distinguish it from patrol units. Strike with the swinging vault, collapsing buildings or upgraded attacks. Its three-shot barrage gets faster below half armor. Destroy it before the clock reaches zero for immediate extraction, $12,000 and 18 bonus bolts. Losing all hull or running out of time ends the run.
- Esc or P pauses and displays your gear. M toggles sound. R restarts. Enter or Space retries after the result. Tap Pause on a phone to resume, restart or reach the main menu.

### Evolutions

Each of the four weapon evolutions below activates automatically as soon as both parts reach the required ranks, in either order. The cards show rank markers and a live stat for the next pick. Cooldowns account for Dynamo and full boost duration includes your car’s tuning. The cards show evolution requirements, then mark the pick that completes the pair. Equipment with a gold edge has evolved.

| Weapon at rank 3 | Support at rank 1 | Evolution | Effect |
| --- | --- | --- | --- |
| Flywheel | Vacuum | Twin Vortex | A second orbit spins close around the car, then moves to the vault when attached. Swing the two orbits through separate lanes. |
| Burnout | Nitro Kit | Firestorm | The car lays hot tracks even on straights. A long charged boost restores two hull. |
| Live Wire | Dynamo | Gridlock | An electric field around the solo car becomes a live chain when towing. Every twelfth police KO repairs one hull. |
| Aftershock | Rivet Plate | Fault Line | Solo impacts and boosts release two waves around the car. With a vault, the main wave starts at the load and the second starts at the car. |

Pulse Guard blocks a hit and pushes attackers back while Pit Crew gradually restores hull. Dynamo speeds up lightning, rotating blades, guard recovery and shockwaves. If the ranked pool runs short, one-time repair, cash or bolt choices fill empty slots. The current level, XP, mods and evolutions reset on a new run.

### What carries over

A win or a loss banks career cash and Lockdown bolts once. Restarting or leaving before the result forfeits unfinished cash and bolts. Collected coins are already saved. Career cash unlocks vaults and districts automatically. The garage is shared with Classic. Records are tracked separately.

Use **Garage → Starter rigs** to spend bolts. Purchases equip immediately and can be switched for free. A new rig trades the stock hull bonus for a different starting build. All begin with at least rank 1 of Live Wire. Earn one bolt per 17 police KOs, three for each new wave, four per captain and 18 for extraction. The final boss uses the extraction reward in place of the periodic bolt bonus on that hit.

| Starter | Bolt price | Benefit in Lockdown |
| --- | ---: | --- |
| Stock | 0 | 12 extra starting hull |
| Torched | 12 | Burnout 1 |
| Scrapper | 35 | Flywheel 1 |
| Quake | 65 | Aftershock 1 |
| Blackout | 110 | Live Wire 2 and Dynamo 1 |

Lockdown uses smaller routine cash payouts to account for its larger crowds. The streak indicator counts consecutive scored events. The scoring multiplier caps at six. In Lockdown the three districts start in the same wave, with room for more pursuers in later districts.

## Classic and shared driving techniques

Steer with A/D or the left and right arrows. The car accelerates on its own. On a touchscreen, hold either steering arrow and use a second finger for Drift.

- Hold Space or Shift while turning to slide. Release after building a charge to boost. Tap the opposite steering direction to catch the slide. With the wheel centered, the handbrake slows you down.
- Let a patrol car pull up beside you. Turn away from it just before a crosswalk. A little over half a second of handbrake will turn the Bandit through about a right angle. Release and let the vault sweep across the pursuit lane.
- To hook multiple posts, equip the Bandit 440 and Federal in Palm Heights. Start Classic with C and immediately hold Right and Space together. After about 0.8 seconds, release Space and keep steering right. On a touchscreen, tap Classic and immediately hold Right and Drift, then release Drift. Aim to put the car on the road side of a cluster of striped posts and the vault on the storefront side.
- Watch the chain bend around each base. A reversing sweep can release the outer post while the other bends hold. Sustained overload can pull a post out of the sidewalk. Traffic and timing change the result. Press R to retry.
- A fast vault strike can knock out several storefront supports. The walls above buckle and the roof falls in stages. A panel that strikes another building can start a new collapse. The chain reaction badge shows the depth of the impact sequence. Two buildings hit by debris from the same shop are both at depth two. A strike from either one can carry the sequence to depth three.
- Aim the vault into the side of a shop as patrol cars approach. Flying panels can stun or wreck them. A debris takedown earns cash and keeps the combo going. Catch the rear of the car with countersteer as the chain goes taut. When the load falls away, the engine gives a short surge in addition to any boost you charged.
- Protect the green health bar. Hitting a building with the car costs health. Taking out a storefront with the vault earns a demolition bonus. Wrecked cars can trigger a second collapse.
- Hit consecutive targets within 2.25 seconds to keep the combo going. The multiplier caps at six even when the streak keeps growing. Three police takedowns within a second trigger a triple takedown. A bounty pays extra cash and restores up to 25 health. Later bounties take more takedowns. To balance the extra takedowns from collapsing buildings, repairs fall to 18 health at heat four and 12 at heat five.
- Finish the run to bank its score. Restarting or leaving an unfinished pursuit forfeits its cash. The daily job rotates on the local calendar and pays once per date. Open the pause screen to see the goal.
- Press Esc or P to pause, M to mute, R to restart, and Enter or Space to play or retry. Press G on the title screen for the garage.

In Classic, the starter Federal weighs 1,760 kg and has 8 m of chain. Lifetime cash unlocks vaults and districts. Switching unlocked vehicles, vaults and districts costs nothing. Palm Heights starts at heat one. Port Aurora has more traffic and starts at heat two. Neon Mile starts at heat three. At higher heat, expect more frequent intercepts and heavier police units.

| Career cash | Unlock | Effect |
| ---: | --- | --- |
| $6,000 | The Meteor | 2,260 kg vault with a short 6.8 m chain |
| $22,000 | Port Aurora | Sunset freight district |
| $54,000 | Gold Reserve | 1,320 kg vault with 10 m reach and stronger rebound |
| $180,000 | Neon Mile | Night pursuit with early heavy units |

When a save predates the coin wallet, legacy cash unlocks are honored once. The Switchback carries over at $12,500 and the Hellion GT at $98,000, even if they were never equipped. Later career cash increases never grant a car. A 1.2 through 1.6 save keeps its vehicle, vault, district, career total, Classic best, daily payout and mute preference. Existing rigs, bolts and Lockdown records persist. Fields missing in older saves receive defaults. Progress and sound preferences live in browser local storage under wrecking-cash-v1. File and localhost sessions can have separate saves. Private windows and browsers that block storage can lose progress.

## Rebuild and run

Use a recent Node.js release with npm. The original build used Node 26.7.0 and npm 11.19.0. The first dependency install needs npm registry access or a populated package cache.

```sh
npm ci
npm run build
npm start
```

Open http://127.0.0.1:41739/ or double-click the generated Wrecking Cash.html. The server binds only to loopback and serves just the HTML. You can set the PORT environment variable to select another port. Run the build again and refresh after source changes.

## Verification

Run the Node tests after installing dependencies. The browser tests need a local Google Chrome installation with WebGL 2 and a built copy of the game. They use temporary browser profiles.

```sh
npm test
npm run test:builds
npm run test:earnings
npm run test:fleet
npm run tow
npm run test:camera
npm run test:browser
npm run test:lockdown
npm run test:twin
npm run test:interaction
npm run test:realtime
```

The 77 simulation tests cover the original vehicle, chain and debris behavior plus Lockdown. The Lockdown checks cover the original 27 garage combinations, choice freezes and guard conditions, separate pickup endpoints, all four evolutions, repair triggers, weapon hits, police warning patterns, the deadline, idle losses, payout accounting, starter purchases and full pursuits on both paths. The optional-vault tests also compare all three garage models across all five starter rigs, an obstructed deployment, solo upgrades, a mid-slide acquisition, real post wraps and two solo boss runs.

Eight fleet tests cover legacy migration, purchases and repeat attempts, the three pickup points, item budgets, reach, real driving measurements, card calculations, all 45 combinations of cars, vaults and districts, and the first car purchase in both modes.

- **test:earnings** runs five accelerated seeds per car and mode using a fixed alternating slalom. The driver always takes the first card. In the five Bandit Lockdown runs the driver collected 63–81 coins at the one-minute mark and 497–653 at extraction. On seed 2 the Switchback became affordable at 54.29 s in Lockdown and 27.25 s in Classic. Actual earnings depend on route, skill and timing.
- **test:fleet** collects coins in a live opening, restarts, reloads and then advances a longer seeded run with fixed steps. It checks locked selection, the real result wallet, coin deductions, free re-equipping, both modes, eleven garage sizes and emulated phone touch in both orientations. In the desktop Lockdown test, 608 coins came from the seeded run and the Slipstream purchase deducted 480. The two touch runs earned 110 and 140 in Classic and purchased the Switchback. Set STILLS for screenshots.

The ten Double Tow tests include late offers, caps, reoffers, physical clearance, carried momentum, larger swings, two-way collisions, contact removal, XP and combat effects, nine maxed pairings and a complete seeded win. Across 27,000 fully loaded ticks on a clear slalom the two bodies were separated by more than 60 degrees at the car for 12,419 ticks. Peak straight-line extension beyond rated chain length was 0.061 m. A separate controlled 28 m/s side hit on a stationary patrol increased the Federal’s impact rating from 37.91 to 49.17 at Ballast 3. The maximum center-to-center swing distance on the same steering sequence rose from 11.76 m to 16.26 m with Long Chain 3.

Five tests in tangle.test.js check swept contact, vertical clearance, both turns across nine car and vault pairs, street posts, drafts, refits, open-road behavior and an ordinary pursuit. On the empty course a right drift caught at tick 202. Reversing at tick 360 freed the chains at tick 444 (0.70 s). Holding the same turn kept them together. Mean vault separation over the comparison window fell from 10.79 m to 8.64 m.

Four entry.test.js tests cover all seven vehicle roles, lane rejection, aspect changes, leader reentry and visible retirement. The long run enabled damage protection so the camera audit could continue through the boss wave. None of 4,987 creations across six aspect ratios intersected the projected screen. These counts describe the sampled runs.

- **test:interaction** checks rendered vehicle bounds with shake in both modes, then plays through to a tangle and uses keyboard and emulated multitouch to unwind it. In Chrome at 1440 × 900, 390 × 844 and 844 × 390, 95 vehicles started outside the frame. Of these, 84 entered during the observation windows. The partially wound tangles released in 0.20–0.25 s. Retry cleared the tow and the indicator.
- **test:builds** runs six traffic and draft seeds for each of six build priorities. It also drives straight, holds one turn, and holds a turn and handbrake on three seeds apiece. These are accelerated simulations with automatic choices. These results depend on the specific steering and selection script. They are not estimates of human win rates. In the release checks, the double vault, solo, towing blade, towing fire, towing shockwave and towing defensive plans won 6, 4, 4, 6, 6 and 6 of their six trials respectively. The nine fixed-input controls all lost.
- **test:camera** projects the eight bounding corners of the car and every attached vault across six desktop, phone and tablet aspect ratios. The release test checked 539,059 views across Classic, normal Lockdown and fully upgraded Double Tow with zero clipped target corners.
- **test:browser** covers Classic including the stock multiple wrap, collapse chain, existing save, pause, garage and touch.
- **test:lockdown** drives with keyboard and two-finger Chrome touch emulation, checks a plain launch with no test tools, verifies draw counts and the tow audio gain across a level 4 pickup and retry, validates old saves, purchases and retry, and completes a seeded pursuit. It advances through most of that run at accelerated speed. A 6.2-second wall-clock sample runs the production simulation and renderer during the boss fight with scripted steering and automatic picks. It reports frame intervals and peak objects. Mobile emulation uses the desktop GPU.
- **test:realtime** plays a whole game at normal speed with Playwright key presses, including each draft. It prioritizes the full Double Tow path from the first draft. Allow several minutes. Its random seed and input timing vary, so a loss can be a valid result. It checks the actual end-of-run bank. No simulation time is skipped.

- **test:twin** advances between level-ups with a repeatable input sequence. Actual keyboard, click and touch events pick the full upgrade path on five screen sizes. It checks continuity, link and vault instance counts, pause summaries and a clean restart. Set STILLS to a local folder to capture the screens.

In Node the standard seed 1 slalom acquired Double Tow in 48.95 simulated seconds, caught 17 outer and 18 inner wraps and spent 62 ticks touching supports with both chains at once. The run scored 128 outer and 66 inner vault KOs, 265 inner pickups and extracted at 252.85 s. In Chrome the accelerated seed 5 pursuit extracted at 262.58 s with 212 outer and 108 inner KOs and 114 hull. A 6.2 s sample during that fight on an Apple M5 Pro at 1440 × 900 averaged about 60 fps with 18.2 ms at the 95th percentile in the offline release test. The earlier 1.6 real-time keyboard run extracted at level 21 with 679 KOs. Physics trajectories can diverge across runtimes, aspect ratios and input timings.

The browser suites default to the standalone HTML with networking disabled. To check the loopback copy, start the server first and run the following commands.

```sh
GAME_URL=http://127.0.0.1:41739/ npm run test:fleet
GAME_URL=http://127.0.0.1:41739/ npm run test:browser
GAME_URL=http://127.0.0.1:41739/ npm run test:lockdown
GAME_URL=http://127.0.0.1:41739/ npm run test:twin
GAME_URL=http://127.0.0.1:41739/ npm run test:interaction
```

### Reproducing the media

```sh
npm run fleet:media
npm run tangle:media
npm run twin:media
npm run lockdown:media
npm run stills
npm run clip
```

The Fleet capture records the Bandit collecting coins, choosing Double Tow and extracting in three excerpts of a seed 1 Lockdown run. The driver uses the same steering policy as below. The game then previews the five models, buys the Slipstream with the saved coins, and drives it in Classic on seed 2. The script verifies the deduction and the selected car. It writes Fleet.mp4, Fleet.png, Mod stats.png, First gold.png and Slipstream.png. Menu frames are held for reading. ffmpeg encodes the renderer frames and Web Audio track.

The Crossed Chains capture uses the same automatic steering and first-card policy as the Double Tow capture below. It records three cuts in Chrome with the game audio. Seed 1 shows arrivals at the start, seed 14 shows the catch at 73.24 s and seed 5 shows a second catch at 110.14 s. Both latter clips include a reverse drift. The script checks for release events and writes Crossed Chains.mp4, Tangled.png, Unwound.png, Countersteer.png and Released.png.

The Double Tow capture writes Double Tow.mp4 and PNG stills. It records a seed 1 stock Lockdown pursuit, cuts across the gaps between level-ups and holds the real choices for reading. The car switches steering direction according to the sign of sin(1.7 × elapsed game seconds), holding Drift for the first 0.86 s of every 2.4 s. It takes the first choice at each level. The recording uses the game renderer and its Web Audio graph at 30 fps. No bodies, equipment, damage or score are injected.

The optional video tools require ffmpeg with libx264 and AAC. Allow around 1 GB of temporary space. The Lockdown capture uses stock gear and seed 1. It records a continuous opening pursuit at 30 fps with the game’s own audio. The first upgrade arrives around four simulation seconds into the run. The driver chooses the Federal and swings it through a corner, catching a post and taking out the shops. It writes Vault upgrade.mp4, Vault offer.png, Solo.png and additional unedited PNG frames. Temporary frames are stored in a separate capture directory. Cosmetic sparks, traffic and later trajectories may vary across browsers.

### Classic physics reference

The original 30 tests are retained. The following measurements refer to Classic.

| Scenario | Result in the delivery build |
| --- | --- |
| Three posts, 6.50 m between hitch points | Ordered tangent path of 8.023 m with a different load at the middle support |
| Opposite sides, unwinding and shearing | An S-shaped bend redirects both endpoints. Releasing an end or breaking the center preserves the remaining contacts |
| Palm Heights opening on the stock setup | Right steering with the first 104 ticks of Drift caught at least two loaded supports in 15 of 15 seeds and three in 11 of 15. Four buildings fell in all 15 |
| Isolated 6, 8 and 24 m/s strikes with the Federal | The first cracked one panel. The second removed three related sections in stages. The last brought down four shops, with collapse starting at ticks 0, 40, 55 and 81 |
| Same 24 m/s strike with projectiles removed | Only the original building failed. The three neighbors took no damage |
| 25 mixed pursuits | 3,741 wrapped ticks, 276 with opposite windings at the ends. The smallest link centerline distance to a hooked post center was 0.482 m. Maximum transient route extension was 0.398 m |
| Ordinary pursuit on seed 5 for 33 simulated seconds | Seven wrap events, two roof and two wall takedowns of police, and a secondary wreck collision |

The Classic stills and clip scripts use the same production physics and renderer with a seeded steering policy. Steering changes direction at the sign changes of sin(1.7 × time). Drift is held for the first 0.86 seconds of each 2.4-second interval. All times refer to simulation seconds. Cars and structures spawn normally. The clip includes the game's impact slowdowns.

Cosmetic particles, daily job notices and late pursuit trajectories can vary with browser math and local date. The optional tests/look.js writes layout screenshots. The #test fragment exposes the deterministic stepping API used by the tests. Normal play runs on the animation clock.

The optional clip command needs ffmpeg with libx264 and AAC. It captures the opening on seed 11 and two later excerpts on seed 1, renders the game’s Web Audio mix against the same clock and outputs Cascades.mp4. It leaves JPEGs and a raw sound file in a new capture directory for inspection. Allow about 500 MB of free space.

## Drift benchmark

Run the tow script on a clear course. It gives the Bandit 440 a 100-tick run-up, holds Right and Drift for 72 ticks (0.6 seconds), releases both and records 303 more ticks. To compare a separate checkout, pass the path to its sim.js as the first argument to node tests/tow.js, relative to tests/tow.js or absolute. The original and updated Classic runs used the same input sequence. A small change in engine tuning also affects the entry speed.

| Bandit 440 with Federal | 1.0 | 1.1 through 1.7 |
| --- | ---: | ---: |
| Vault mass (kg) | 1,040 | 1,760 |
| Entry speed (m/s) | 20.30 | 20.71 |
| Speed lost to the slowest point (m/s) | 6.56 | 8.52 |
| Time from release to slowest point (s) | 0.82 | 0.98 |
| Integrated impulse from the end-to-end length limit after release (kN·s) | 45.63 | 75.32 |
| Peak vault spin after release (rad/s) | 8.00 | 5.44 |
| Peak vault speed during the maneuver (m/s) | 31.08 | 30.37 |
| Change in heading 1.5 s after release (degrees) | 93.94 | 90.89 |

The impulse row integrates the solver’s tension reading. The per-link corrections apply additional impulses. In this maneuver The Meteor costs 8.99 m/s of car speed and Gold Reserve costs 7.06 m/s.

## Project map

- src/fleet.js stores vehicle physics, pricing, ownership migration and permanent coin transactions.
- src/coins.js manages lane trails, wreck and collapse drops, attraction and collection in both modes.
- src/showroom.js builds the vehicle comparisons, preview controls and coin results. src/view.js renders the thumbnails from actual car geometry.
- src/lockdown.js controls waves, attacks, targeting, XP, level drafts, evolution requirements, gear effects, the five-minute clock, rig purchases and reward banking.
- src/chase-art.js batches the new 3D attack effects, loot, boss armor, spinning blades and warnings.
- src/gear-ui.js supplies the original icons, mod descriptions, installed gear, result and workshop screens.

- src/sim.js holds the 120 Hz body and multi-tether solver, controls, AI, district layout, collisions, wrecks, bounties and scoring.
- src/camera.js shares chase framing, projection and viewport edge distances between the simulation and renderer.
- src/entry.js finds clear offscreen lanes and tests retirement visibility.
- src/tangle.js detects swept crossovers and solves the shared moving contact, twist, reverse release and link placement.
- src/wrap.js sweeps the chain against posts, orders contacts along the chain, routes the links around the supports, applies tension and tracks each load until release or failure.
- src/structure.js owns wall and roof geometry, impacts, load redistribution, gravity release and damage from fragments.
- src/panels.js builds the damaged facades, including parts of the original sign atlas, cornices, awnings and rooftop details.
- src/debris.js spawns fragments and resolves their flight, ground bounces, car impacts and cleanup.
- src/art.js generates mesh batches, street textures, bill artwork, storefronts and a sky reflection map.
- src/view.js draws instanced models, shadows, lights, hit effects, falling debris, skid marks and both cameras.
- src/audio.js synthesizes engine harmonics, sirens, impacts, scraping, skids and reward sounds with Web Audio.
- src/game.js handles timing, controls, the daily challenge, menus, persistence and the test API.
- src/index.html and src/style.css define the HUD, keyboard hints and touch layout.
- build.js bundles JavaScript with esbuild and embeds the styles, font subsets and notices. serve.js is the optional loopback server.

## Modeling choices

The car and vault use planar oriented boxes with angular inertia, contact impulses and lateral tire forces. An articulated tension solver with 14 links on the base vault attaches to rotating hitch points. The chain has gravity, floor friction and slack. An extra maximum-distance constraint limits stretch under impacts. The car uses yaw damping when steering is released and a low-speed recovery assist. Rollover, pitch and airborne motion are modeled separately for launched wrecks.

### Attaching the vault

The selected vault specification remains available to the garage and offer card. The solo physics world has no load body, chain particles, tether constraint, wrapping pass or second pickup sensor. Solo camera framing follows the car. Scrape audio is silent. An accepted offer checks room behind the rotating hitch with oriented footprints for the vault and the chain, including a short velocity prediction for the load. It tries different angles and amounts of slack. If no route is clear the sim tries again after 0.06 seconds. Neither existing cars nor obstacles are moved to create clearance. The camera eases outward in 0.42 seconds. As with other picks the driver receives a short damage grace period. Once attached, the load interacts with ordinary moving obstacles.

A 100-tick straight approach, 72 ticks of Right and Drift and 68 ticks of recovery on an empty course finished at 23.80 m/s solo and 16.17 m/s with the Federal fitted. The benchmark below is the separate original Classic test.

### How two vaults interact

The garage template is copied at the start of a run. Adding links pays out slack near the hitch, keeping the other links, velocities and contacts in place. Plates inherit body velocity and update inverse mass and rotational inertia. The second body uses 79% of the selected model’s radius and 64% of upgraded mass rounded to 10 kg. Its 10 to 16 links span 65% of the upgraded length rounded to 0.1 m. It attaches 0.82 m to one side of the rear hitch, subject to the same space checks. Positive engine force gains 35% while pulling both loads to help recovery. Target top speed and grip stay the same.

Each solver pulls at its own anchor on the shared rotating car. The combined velocity changes drive hitch load, roll and surge. Both vault boxes can collide. A shared street post computes stress per chain and releases both on failure. The camera backs up when a split swing would leave the frame. Dust, scenery and HUD elements can still obscure the action.

A moving crossover test checks the interior links at 120 Hz with up to six samples per step. A catch needs turning speed, at least 5 m/s of travel and at most 0.37 m of height difference. A mobile joint with 128 kg effective mass divides both chains into four tension-only spans. Twelve passes resolve the shared pull and torque at both hitches and vaults. A tightening twist takes up to 0.58 m of each front span and the link centers follow the twisted section. The change in car heading relative to the sweep of the contact drives winding. A reverse slide unwinds it faster. Separation retains momentum and gives the chains a brief cooldown.

The model supports one shared twist at a time. It approximates the contact without simulating every steel ring as a separate colliding solid. A strand can pass through the opposite vault. Prolonged slack, overload or a post wrap releases the twist so it cannot pull a chain through a street anchor.

### Earn your next car

Start with the **Bandit 440**. Follow rows of spinning gold coins or pick them up from police wrecks and cascading collapses. Your car and either attached vault can pull coins in from 6 m away. Each Vacuum rank adds 1.5 m. Green diamonds level you up, while coins go straight into a permanent garage wallet shared by Lockdown and Classic.

The counter below Pause shows coins collected this run. Keep them even on a loss, early exit or restart. The garage displays your spendable balance. Coins save in this browser at pickup. Storage must be enabled. Keeping multiple copies of the game open on the same origin can cause one tab to overwrite another tab's save.

Open **Garage** from the results or title screen, or press G at the title. Tap any car, use the chevrons or press left and right to compare. Select **Unlock & equip** to spend coins once and drive the car in either mode. Choose **Equip** to swap between owned cars for free. Previewing and canceling cost nothing. You can save up for whichever car suits you.

| Car | Coins | Speed | Base hull | Mass | Steering | Grip | Thrust | Boost duration |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Bandit 440 | Free | 87 km/h | 100 | 1,850 kg | 100% | 100% | 100% | 100% |
| Switchback | 60 | 79 km/h | 90 | 1,600 kg | 123% | 122% | 118% | 100% |
| Hellion GT | 240 | 97 km/h | 110 | 2,200 kg | 94% | 90% | 94% | 94% |
| Slipstream | 480 | 90 km/h | 85 | 1,490 kg | 111% | 78% | 104% | 145% |
| Bulldog | 800 | 74 km/h | 140 | 2,640 kg | 86% | 113% | 132% | 82% |

Speed is the rounded straight-line target before boost or towing drag. Hull is the vehicle's starting durability before rig bonuses. Percentages compare the underlying steering, lateral tire force, positive engine acceleration and drift boost duration to the Bandit. Colored differences compare the preview to the currently equipped car. Each bar uses a common scale for its stat across the fleet.

Take the Switchback into tight intersections. Its grip catches a slide quickly. Give the Hellion room to get up to speed. For the Slipstream, countersteer early and boost out of long slides. The Bulldog's mass and engine pull make it a good pick for Double Tow, though tight turns need more lead time.

Coin trails belong to specific lanes for a single run. Loose wreck and collapse drops last up to 17 seconds. Distant pickups retire after 96 m and at most 96 pickups are live. Classic awards a five-coin drop per police wreck. In Lockdown every third patrol in the overall KO count starting with the first can drop two coins, heavy units drop four and captains drop 15. Secondary collapses drop two to six coins according to their depth.

## Lockdown combat and performance

Combat, gear recovery, hazards and pickups use the same 120 Hz steps as the tow solver. Drafting stops time, physics, spawns, timers and contacts. Strong vault strikes can knock out police. Bosses and captains have additional armor with briefly debounced physical hits. Patrols use the original pursuit AI alongside dash and ram behaviors. Captains have a 29-second pursuit window. Iron Crown remains until destruction or timeout.

All traffic and police, including the initial patrol, captains and Iron Crown, use the chase camera projection. A lane search rejects occupied positions and requires the entire vehicle plus a lighting and camera motion margin to clear a screen edge. With no available lane the arrival is skipped or retried. A leader can move back toward the action only beyond 60 m, after two seconds, with both endpoints fully hidden. Expiring police steer away while visible and traffic continues offscreen. This makes the stream of vehicles depend on the viewport even with the same seed.

The population target rises from five police toward 22 with extra room for leaders. Pickups are limited to 180 and uncollected drops expire after 24 seconds or at distance. Weapon effects have a 100-entry budget. Blade, fire and live cable contacts sample every fourth physics tick with separate damage intervals. Their animated models use approximate contact radii. Lightning, orbiting blades, shockwaves and mortar targeting use planar range, so buildings do not block those arcade effects. Physical debris, cars and the chain still use their own collision systems.

### Multi-object wrapping

The solver supports up to four contacts per chain on street lamps, traffic signals and striped steel bollards. A sweep samples each moving link at intervals of at most 0.11 m. Contacts on the same tick are sorted along the chain. Signed common tangents and arcs define the routed length, including S bends. Link centers follow the bearing surfaces with a radius allowance for their thickness. Tight bends can add render subdivisions. The two end tangents apply forces and torques to the car and vault. Each base stores its own stress, determined by how far that bend redirects the tension.

The wrapped chain uses a frictionless tangent approximation. Slack bows and sags between supports. A reversed winding releases that individual contact. Overload, tight winding or a prolonged jam can shear a pole. An extreme catch that would require more than 0.45 m of immediate extra reach tears out the new support. Dead and streamed-out posts are removed. The camera moves slightly closer during a multiple wrap.

### Structural failure

Each shop has 12 ground bays, 12 upper sections and nine roof plates. Each has local damage, strength, mass, height and a footprint. A strike damages the contacted section. A large impulse can break adjacent bays in that same wall ring. Lost columns leave upper walls and their roof plates unsupported. When the remaining perimeter can no longer take the redistributed load, failure spreads outward from the breach. Sections sag, tip and detach at different times. Their physical transforms also move the attached windows, signs and trim.

The model is an arcade approximation with prescribed sections, simplified bearing capacity and release delays. Upper stories share a section above each bay. The intact and fractured art use different detail levels. Some decorative roof items and tiny chips are visual only. Structural debris uses a rotating footprint with a vertical interval, including downward and tipping impacts. Collisions use that envelope rather than each triangle of the decorative mesh.

A fragment must intersect a standing section of another building to transmit damage. Its relative speeds and mass control energy transfer. A projectile can damage each shop once. An impact history prevents circular cascades. Debris does not collide with its originating shell, other loose fragments or individual small props. Detached panels can overlap one another in a pile. Small dust and chips remain cosmetic.

Large fragments can hit the ground, other buildings and live vehicles, including the vault. A damaging vehicle contact is counted once per pair. Flat, slow sheets can be driven over. The player has a grace period, a limited shove and at most five health damage per eligible incoming hit. Debris launched by the player or the vault cannot deal direct health damage to the driver.

A 160-piece physics budget favors fresh nearby debris and caps the cost of a busy block. Fragments expire after a few seconds. The map streams in blocks, so distant destruction can reset after leaving an area. Intact obstacles near the camera lower, and incoming slabs fade in front of the driver, chain and vault.

## Credits and notices

The game models, textures, audio synthesis and scenarios are generated from project source. Three.js uses the MIT license. Anton and Barlow Condensed use the SIL Open Font License 1.1. The licenses directory includes their notices and those of the esbuild and Playwright development tools. The game bundles its runtime notices in the HTML. Wrangler is a development tool available under MIT or Apache-2.0. The package is marked private to prevent accidental npm publication.
