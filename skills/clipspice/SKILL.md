---
name: clipspice
description: Edit videos and make motion graphics from the command line with ClipSpice. Use it when someone wants to cut or join clips, add animated titles, word-by-word captions, transitions, zooms, looks, counters, name tags or other overlays, turn a wide video into a tall one, or get a see-through title for another video editor.
---

# ClipSpice

ClipSpice puts ready-made motion graphics ("spices") on videos. Everything runs on this computer.

Run it as `npx -y github:matrixlolz/clipspice <command>`, or as `node bin/clipspice.js <command>` inside a copy of the repository. It needs Node 20 or newer. Videos also need `ffmpeg`; without it only `.png` pictures work.

## How to work

1. **Look at the shelf.** `clipspice list --json` gives every spice with its controls. `clipspice list podcast` searches. Pick by what the person wants to feel, not only by name.
2. **Write one edit file** for a whole video (below), or use `make` for a single title or overlay.
3. **Look before you finish.** `clipspice look my-video.json -o look.png` makes a sheet of still pictures with their times. Open it and check that words are readable, faces aren't covered and nothing is cut off. Fix the edit file and look again.
4. **Render.** `clipspice edit my-video.json -o out.mp4`. Tell the person where the file is.

If a command fails, it says what is wrong and often which name you meant. Read it before you try again.

## A single piece

```
clipspice make slam --with title="Hello" --size 1080x1920 --seconds 3 -o hello.mov
```

Titles, captions and overlays in `.mov` or `.webm` keep a see-through background, for use in Premiere, DaVinci Resolve or CapCut. `--over` shows them on a demo picture instead. `.gif` and `.png` work too.

## A whole video

```json
{
  "size": "tall",
  "fps": 30,
  "clips": [
    { "src": "talk.mp4", "from": 12, "to": 32, "fit": "blur", "words": "talk.srt",
      "effects": [{ "use": "punch-in", "at": 3.2, "seconds": 2 }] },
    { "src": "photo.jpg", "seconds": 2.5, "join": "whip-pan", "effects": ["handheld"] },
    { "use": "night-drive", "seconds": 3, "join": { "use": "crumble", "seconds": 1 } }
  ],
  "layers": [
    { "use": "loud-and-clear" },
    { "use": "slam", "at": 0.3, "with": { "title": "wait for it" } },
    { "use": "time-bar", "seconds": "end" }
  ],
  "music": { "src": "beat.mp3", "volume": 0.3 }
}
```

- `size`: `tall` (1080x1920), `wide`, `square`, or like `1280x720`.
- **Clips** play one after another. `src` is a video or photo; `use` is a backdrop from the shelf. `from` and `to` are seconds in the source file. `speed` goes from 0.5 to 4, `volume` from 0 to 4.
- `fit`: `cover` fills the picture and cuts the sides, `blur` shows all of it over a blurred copy, `contain` adds black bars. With `cover`, `focus` says what to keep: 0 is left, 0.5 the middle, 1 right.
- `join` names the transition from the clip before. The two clips overlap for that long, so the video gets shorter by it.
- `effects` change one clip. `at` counts from the start of that clip; without `seconds` they last until it ends.
- **Captions**: put `words` on the clip they belong to. They stay in step when you cut the clip. A caption layer then shows the words of all clips. Files: `.srt`, `.vtt`, or `.json` with `text`, `start` and `end` for each word (the output of Whisper with word times works). ClipSpice doesn't listen to speech itself, so if there is no such file, make one with a speech tool the person has, or ask for it.
- **Layers** sit on top. `at` counts from the start of the video. `"seconds": "end"` keeps one until the end.
- **Music** loops, fades out at the end and gets quieter while somebody speaks (`"duck": false` turns that off). Only use music that the person has the right to use.

Paths are relative to the edit file. Never write over the person's own files.

## Taste

- One idea at a time. A title, a caption and an effect at the same moment fight each other.
- Cut on the end of a sentence. Zoom in on the word that matters, not at random.
- The same transition two or three times looks intended. Seven different ones look like a test.
- Keep words out of the lowest fifth of a tall video, where apps put their buttons.

## When nothing on the shelf fits

Write a new spice. It is one JSON file of shapes, words and formulas. `clipspice new title my-title` starts one, `docs/FORMAT.md` explains the format, `clipspice check spices/title/my-title.json` tests it. You can use your own file right away: `"use": "./my-title.json"`. If the person likes it, offer to help them share it: `CONTRIBUTING.md` says how. Opening a pull request is public, so ask first.
