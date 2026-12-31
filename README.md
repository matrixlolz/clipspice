<p align="center"><img src="docs/showreel.gif" alt="A short film made with ClipSpice: slamming titles, jumping captions, a comic burst and a neon sign, joined by transitions" width="270"></p>

# ClipSpice

**Motion graphics that anyone, and any AI agent, can drop into a video.** Animated titles, word-by-word captions, transitions, effects, overlays and moving backdrops. Each one is a single small JSON file.

**[See them all move](https://matrixlolz.github.io/clipspice/)** · **[Make one in your browser](https://matrixlolz.github.io/clipspice/studio.html)** · **[Good first issues](https://github.com/matrixlolz/clipspice/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)**

## Why another one?

There are great tools that let an AI write a video as code. Their effects are little programs, tied to one tool, and you have to trust the person who wrote them.

A ClipSpice effect (a "spice") is only data: shapes, words and formulas such as `"dy": "(1-outBack(enter(0.4)))*10*u"`. That gives it four things:

- **Safe to share.** It can't run code, open files or go online. You can use a stranger's effect without reading it first.
- **The same everywhere.** One small engine draws it in the browser and on the command line, with no browser needed to render.
- **Fits any picture.** Tall, wide or square, short words or long ones. Tests check that, and also that nothing flickers dangerously.
- **Easy to add to.** You write one in the browser and see it move while you type. One button opens GitHub with your file in it.

## Let your agent edit

In Claude Code:

```
/plugin marketplace add matrixlolz/clipspice
/plugin install clipspice@clipspice
```

Then ask: *"Take seconds 12 to 32 of talk.mp4, make it tall, add loud captions from talk.srt and a countdown at the start."* The agent picks from the shelf, writes a short edit file, looks at a sheet of still pictures and fixes what it doesn't like before it renders.

Any other agent that can run commands works too: point it at [skills/clipspice/SKILL.md](skills/clipspice/SKILL.md).

## Use it yourself

You need [Node](https://nodejs.org) 20 or newer, and [ffmpeg](https://ffmpeg.org/download.html) for videos.

```
npx github:matrixlolz/clipspice list
npx github:matrixlolz/clipspice make slam --with title="Hello" -o hello.mov
```

`.mov` and `.webm` keep the background see-through, so titles and overlays drop straight onto your timeline in Premiere, DaVinci Resolve, CapCut or anything else.

A whole video is one short file:

```json
{
  "size": "tall",
  "clips": [
    { "src": "talk.mp4", "from": 12, "to": 32, "fit": "blur", "words": "talk.srt" },
    { "src": "photo.jpg", "seconds": 2.5, "join": "whip-pan", "effects": ["handheld"] }
  ],
  "layers": [
    { "use": "loud-and-clear" },
    { "use": "countdown-ring", "at": 0 }
  ],
  "music": { "src": "beat.mp3", "volume": 0.3 }
}
```

```
npx github:matrixlolz/clipspice edit my-video.json -o out.mp4
```

Captions follow the words in an `.srt`, `.vtt` or word-by-word `.json` file, and stay in step when you cut the clip. Music gets quieter while somebody speaks. [The skill file](skills/clipspice/SKILL.md) lists everything an edit file can do.

## Put your own on the shelf

1. Open the [studio](https://matrixlolz.github.io/clipspice/studio.html) and change something you like.
2. Press **Put it on the shelf**.
3. When your pull request is merged, your spice is in the gallery with your name on it, and every agent that uses ClipSpice can use it.

[CONTRIBUTING.md](CONTRIBUTING.md) has the details, [docs/FORMAT.md](docs/FORMAT.md) explains the format.

## How it is made

`engine/` is the part that reads and draws spices, in plain JavaScript with no packages. `lib/` and `bin/` are the command line tool. `site/` is the gallery and the studio. `spices/` is the shelf. The only package is [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas), which draws outside a browser.

ClipSpice was built with [Claude Code](https://claude.com/claude-code) and is looked after by [matrixlolz](https://github.com/matrixlolz).

## Licence

[MIT](LICENSE), for the code and for every spice. The fonts belong to their makers and come under the SIL Open Font License or the Apache License; see [fonts/licences](fonts/licences). All pictures in the gallery are drawn by the spices themselves.
