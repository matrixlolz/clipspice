# For AI agents working in this repository

- To **use** ClipSpice for a video, read `skills/clipspice/SKILL.md`.
- To **write a spice**, read `docs/FORMAT.md`, then `docs/REFERENCE.md` for every word you may use. Start with `node bin/clipspice.js new <kind> <name>`.
- Look at what you made: `node bin/clipspice.js look <name> -o look.png --size tall` (then `wide` and `square`), and open the picture. A file that passes the test can still look bad.
- `node bin/clipspice.js check spices/<kind>/<name>.json` runs the test. `npm test` covers the engine, the tool and the website.
- Don't copy an existing spice with other colours or words, don't rebuild the look of a brand, film, game or person, and don't add packages.
- Everything runs without a build step. `engine/` has to work in browsers and in Node, so it may not import anything from outside its folder.
- Opening issues, comments and pull requests is public. Ask the person you work for first, and say in the pull request that an AI helped.
