# Gorilla Chaos VR

A Gorilla Tag style VR game that runs in the Quest browser. You move by pulling yourself along with your hands, and the rules change every few seconds.

## Play it

1. Put on your Quest 3S and open the page in the **Meta Quest Browser**.
2. Tap **Enter VR** at the bottom of the page.
3. You start on a yellow pad. Reach down, touch the pad with your hands, and pull yourself along. Push down and let go in the middle of a swing to launch yourself.
4. Push a thumbstick left or right to turn smoothly. Small pushes turn slowly, a full push turns faster. The turn pivots around your head, so you never slide sideways.

On a computer you only get a flyover preview, since the game needs VR controllers.

## How it plays

- 45 bananas float just above the platforms, each within arm's reach of the platform below it. A banana is worth 10 points, and a new one appears when you take one.
- You also earn 2 points per second.
- You have 3 lives. You lose one when you touch lava. Squeeze a trigger after game over to go again.
- Your hands turn yellow while they are touching something.
- The panel at the bottom of your view shows the current rule, the time left, your score, and your lives.

## The arena

- A yellow start pad with a spiral staircase of colorful platforms climbing around it.
- At the top of the staircase is a green safe platform. During rising lava, a burn drops you there.
- Low steps, tall pillars, and floating platforms fill the rest. Each floating platform is placed within a jump of another one, so everything can be reached. You can also climb the sides of pillars and walls by pulling your hands down them.
- Platforms change color all the time.

## Chaos rules

Rules last 5 to 9 seconds. After about 8 seconds of play, there is a growing chance that two rules at once are active, up to about three in four rounds.

| Rule | What happens |
| --- | --- |
| Low gravity | You float, and launches go very far |
| Heavy gravity | Everything is a short hop |
| Gravity flip | Gravity pulls up. Push off the ceiling |
| Gravity roulette | Gravity points a new way every 2 seconds |
| Super launch | Every push is twice as strong |
| Hurricane | Wind shoves you sideways |
| Floor is lava | After a 3 second warning, touching the floor costs a life |
| Rising lava | After a warning, the lava climbs more than 5 meters. Get up high |
| Giant mode | You grow to over twice your size |
| Tiny mode | You shrink to half size and the room feels huge |
| Lights out | Thick fog, you only see what is close |
| Bouncy world | You bounce off every surface |
| Coconut storm | Coconuts rain down and knock you sideways and up |
| Banana frenzy | Bananas are worth 30 points each |

## How the movement works

Each hand is a ball. When a hand touches a wall, floor or platform, it sticks to it, and your body moves the opposite way your hand moves. Drag a hand backward along the ground and you slide forward. Push down and you rise. Pull down a wall and you climb it. Move a hand away from the surface to let go. When your last hand lets go, you keep the speed of your swing.

It works with the controllers and with bare-hand tracking. Hands never sink into a surface. Turning with a thumbstick needs controllers.

Your body is two small spheres, one at your head and one just under it. They sit close to your head so your hands can reach the ground without bending far.

## Files

- `index.html` is the page.
- `main.js` is the whole game.
- `vendor/` holds three.js and its VR button, so the game has no other downloads.

## Hosting

Quest Browser needs an HTTPS link to run VR. GitHub Pages gives you one: **Settings > Pages**, choose the `main` branch and the `/ (root)` folder, then open the link it shows.

## Tuning

At the top of `main.js`:

- `LAUNCH` is how strong launches are.
- `MAX_SPEED` is the top launch speed.
- `TURN_SPEED` is how fast a full stick push turns you.
- `HAND_R` and `SKIN` are how big your hands feel.
- `BANANAS` is how many bananas there are.
- `RULES` is the list of chaos rules. Add your own there.

## Credits

Built with [three.js](https://threejs.org) (MIT license, see `vendor/THREE-LICENSE.txt`).

## Christmas lodge, Russian roulette and gore

You now start in a Christmas lodge (tree, fireplace, garland, snow). It has two ways to play:

- **Chaos arena**: walk or swing into the rainbow portal on the east wall. Grip button on the game-over screen returns to the lodge.
- **Russian roulette**: touch START ROULETTE on the west-wall panel. Use the BOTS - and + buttons for 1 to 20 gorilla bots in Santa hats seated around the table. GORE: ON/OFF toggles blood and gibs.

Roulette rules: the revolver goes around the table. Each pull is a 50/50 coin flip. Whoever holds it aims at a random living bot or player. On your turn, reach for the glowing revolver with a controller, squeeze the grip to pick it up, aim at anyone (or your own head) and pull the trigger. Last one alive wins. Trigger after the end returns to the lodge.

The revolver is a procedural, realistic double-action model (no external assets). Tested headless only (20 bots play to a winner); I could not test on a real headset.

**Christmas music**: Jingle Bells, We Wish You a Merry Christmas and Deck the Halls (all public domain) play on a synthesized music box in the lodge, quieter during roulette, and off in the chaos arena. Touch MUSIC on the panel to turn it off or on.

## Snow yard

Touch **SNOW YARD** on the lodge panel. Controllers are needed.

- Swing your arms to walk the way you face. There is no stick walking; the right stick only turns. Arms holding a snowball do not count.
- Squeeze a grip (or the trigger) with your hand near the ground to scoop a snowball. Swing your arm and let go to throw it.
- Push a snowball along the ground with your hands or body and it picks up snow and grows. Balls up to a medium size can be picked up.
- Stack a big ball, a medium ball and a small ball to make a snowman with a hat, nose, eyes and scarf. A fast snowball knocks a snowman apart.
- Eight legless gorilla bots in Santa hats knuckle-walk around the yard on swinging arms. They leave you alone until you hit one, then that bot throws snowballs back. Three hits knock a bot out for a few seconds. The HUD counts your KOs, the hits you took and your snowmen.
- Walk into the green LODGE door to go back.

## Visual upgrade

- **Snow yard**: now a night scene with a moving aurora, stars and a moon, a crackling bonfire with embers, an igloo, giant candy canes, floating magic lights and glowing lamps.
- **Chaos arena**: an aurora sky that changes color with each rule, floating confetti and huge spinning neon rings.
- **Lodge**: a toy train circles the room, and the roulette table gets a dramatic spotlight while the rest of the room dims.

## Multiplayer server foundation

The repository now includes a Node.js WebSocket room server.

- `server.js` serves the game and hosts real-time rooms.
- `package.json` installs the WebSocket dependency and starts the server.
- `render.yaml` describes a Render Node web service.
- Rooms support public browsing, private six-character room codes, host ownership, up to 12 players, and joining an active room when a seat is open.
- Multiplayer room mode selection is limited to the shared game modes. Bot selection is a solo-only feature and is not part of the room protocol.

### Deploying the server on Render

The multiplayer backend must run as a **Node Web Service**, not as a Static Site. In Render, create a Web Service from this repository and use:

- Build command: `npm install`
- Start command: `npm start`
- Health check path: `/health`

The included `render.yaml` can also be used as a Blueprint. The room list and room state currently live in server memory, so rooms reset when the service restarts or redeploys.

**Implementation status (December 2026):** the game now has a physical lodge computer for public/private room creation and joining, a room browser and code keyboard, a WebSocket client, remote player avatars with hand-position updates, host-controlled Chaos/Snow mode switching, automatic reconnect attempts, and solo/multiplayer selection. Multiplayer Snow Yard disables bots; solo Snow Yard keeps the selected bot count. The Render server still keeps rooms in memory, so a restart clears them. Gameplay-object synchronization (including shared snowballs, snowmen, scores, and round state) and multi-client/Quest testing are still outstanding. A safe non-weapon chance minigame would need to replace the old table mode before that can be included in multiplayer.

## Wrist menu

Press **X or Y on the left controller** to open a small menu next to your left hand, from any map. Poke its buttons with your right hand: start or stop roulette, bots - and +, gore, music, snow yard, chaos, back to the lodge, or close. Press X or Y again to close it.


## Sled Hill

Touch **SLED HILL** on the lodge menu or select it from the wrist menu. This is a separate first-person sled ride, so the Snow Yard and Chaos arena remain unchanged.

- Five downhill sections get progressively longer and steeper. The fifth hill is the tallest and steepest.
- Move either controller's thumbstick left or right to steer. The sled banks gently into turns.
- Push a thumbstick forward to accelerate; pull it backward to brake.
- Hold the trigger or grip for TURBO. The blue flames show when boost is active.
- Collect the floating star rings for points, combo bonuses, and more turbo. Dodge the blue snow bumpers.
- The final section is a taller launch ramp. Steer in the air and try to land cleanly.
- After landing, press the trigger to ride again or squeeze grip to return to the lodge.
- The sled is a solo ride at present; multiplayer shares player positions and the selected room mode, but does not yet synchronize sled physics.
