# TOPY.OS - Neon City

The portfolio of Tran Ngoc Hai (Topy), Senior Fullstack Developer in Ho Chi Minh City.
It is a ride: you take a neon bike down a 3D Sài Gòn avenue at night, and every gate on the way opens a part of the résumé.

**Live: [topy-tran.vercel.app](https://topy-tran.vercel.app)**

[![A neon bike rides down a Sài Gòn avenue at night, past the golden Dragon Bridge, towards a red dragon](public/og-dragon.jpg)](https://topy-tran.vercel.app)

## The pages

| Address | What it is |
| --- | --- |
| `/` | The 3D ride. |
| `/os` | The same résumé as a normal 2D page. `/` shows it too when the visitor asks for less motion or the device cannot draw the 3D city. |
| `/elegant` | An earlier version of the site. |

The five gates are real places in Vietnam:

| Gate | Opens |
| --- | --- |
| Ngọ Môn, Huế | About |
| Chùa Cầu, Hội An | Work |
| Khuê Văn Các, Hà Nội | Ledger: roles and years |
| Cầu Rồng, Đà Nẵng | Stack |
| Chợ Bến Thành, Sài Gòn | Contact |

The autopilot drives from gate to gate by itself.
You can also steer, fly, look for eight hidden data shards, or race the dragon to Chợ Bến Thành.

## How it is made

- Next.js 14 and React 18 with TypeScript, exported as a static site and hosted on Vercel.
- three.js draws the city, without a game engine.
- The street and the gates are built by code.
  The bike, the rider's gloves, the flying cars, the airships, the dragon's head and legs and the carved pillars of Khuê Văn Các are modelled in Blender, also by code.
  Only the people, the rider's jacket and the hand inside the gloves start from openly licensed models.
- The music and the engine sound are made in the browser while you ride.
  There are no sound files.
- The city lowers its own sharpness and leaves out reflections on slower devices.

## Run it

You need Node.js 22 or newer and [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev
```

Then open <http://localhost:3000>.
Add `?city=off` to see the 2D page, or `?city=force` to see the city on a computer without a graphics card.

The contact form works without any setup: it opens the visitor's mail app.
To let it send by itself, see `.env.example`.

## Check it

```bash
pnpm lint
pnpm test
pnpm exec playwright install chromium
pnpm exec playwright test
pnpm build
```

- `pnpm test` runs the unit tests.
- `playwright test` opens the site in a real browser, on a desktop and on a phone screen.
  It starts the site on port 3000 if it is not running yet.
- `pnpm build` writes the finished site to `out/`.

## Where things are

| Folder | What is in it |
| --- | --- |
| `app/` | The pages and what they show when a link is shared. |
| `components/city/` | The homepage: buttons and files in `CityHome.tsx`, the 3D city in `engine/`. |
| `components/cyber/` | The `/os` page, and `resume.ts` with the facts that both pages show. |
| `components/home/`, `components/sections/` | The `/elegant` page. |
| `public/models/` | The packed models. `pnpm build:people` makes the people and the rider's sleeves again from their sources. `pnpm build:bike` makes the bike and the gloves, `pnpm build:craft` the flying cars and airships, `pnpm build:pillar` the pillars and `pnpm build:dragon` the dragon's head and legs (these four need Blender 5). |
| `tests/` | The browser tests. Unit tests sit next to the code they check. |
| `patches/` | A small fix for Next.js 14, so that builds do not fail at random on Google Fonts. It can go with Next.js 16.4.3 or later. |

## Credits

The people come from the Microsoft Rocketbox avatar library (MIT) and the hand inside the rider's gloves from the Godot XR Tools (CC0).
The full notes are in [`public/models/LICENSES.md`](public/models/LICENSES.md).
