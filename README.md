# Gorilla Chaos VR

A Gorilla Tag style VR game that runs in the Quest browser. You move by pushing off the world with your hands, and the rules change every few seconds.

## Play it

1. Put on your Quest 3S and open the page in the **Meta Quest Browser**.
2. Tap **Enter VR** at the bottom of the page.
3. You start on a yellow pad. Reach down, touch the pad with your hands, and pull yourself along. Push down and let go in the middle of a swing to launch yourself.

On a computer you only get a flyover preview, since the game needs VR controllers.

## How it plays

- Grab the floating bananas for 10 points each.
- You also earn 2 points per second.
- You have 3 lives. You lose one when you touch lava. Squeeze a trigger after game over to go again.
- Your hands turn yellow while they are touching something.
- The panel at the bottom of your view shows the current rule, the time left, your score, and your lives.

## Chaos rules

| Rule | What happens |
| --- | --- |
| Low gravity | You float, and launches go very far |
| Heavy gravity | Everything is a short hop |
| Gravity flip | Gravity pulls up. Push off the ceiling |
| Super launch | Every push is twice as strong |
| Hurricane | Wind shoves you sideways |
| Floor is lava | After a 3 second warning, touching the floor costs a life |
| Giant mode | You grow to over twice your size |
| Tiny mode | You shrink to half size and the room feels huge |
| Lights out | Thick fog, you only see what is close |

## How the movement works

Each hand is a ball. When a hand touches a wall, floor or platform, it sticks to it, and your body moves the opposite way your hand moves. Drag a hand backward along the ground and you slide forward. Push down and you rise. Move a hand away from the surface to let go. When your last hand lets go, you keep the speed of your swing.

It works with the controllers and with bare-hand tracking. Hands never sink into a surface.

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
- `HAND_R` is how big your hands feel.
- `RULES` is the list of chaos rules. Add your own there.

## Credits

Built with [three.js](https://threejs.org) (MIT license, see `vendor/THREE-LICENSE.txt`).
