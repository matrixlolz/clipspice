# Adding to ClipSpice

You are welcome here, also if this is your first pull request ever. Most spices are 20 to 60 lines of JSON, and you can make one without installing anything.

## Add a spice in your browser

1. Open the [studio](https://matrixlolz.github.io/clipspice/studio.html) and start from something new or from a spice you like.
2. Change it until it is yours. It moves while you type, and mistakes are explained under the text.
3. Look at it as tall, square and wide.
4. Press **Put it on the shelf**. GitHub opens with your file in it. Press **Commit changes**, **Propose changes**, **Create pull request**.

A test then looks at your file and says in plain words if something needs another look. After that a person looks at how it moves. When it is merged, it is in the gallery a few minutes later with your name on it, and every agent and editor that uses ClipSpice can use it.

[docs/FORMAT.md](docs/FORMAT.md) explains the format in ten minutes. Looking for an idea? Take an issue with the label [good first issue](https://github.com/matrixlolz/clipspice/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) and write a comment there, so nobody does the same one twice.

## Work on your own computer

You need [Node](https://nodejs.org) 20 or newer.

```
git clone https://github.com/YOUR-NAME/clipspice
cd clipspice
npm install                      # one small drawing library, nothing else
npx clipspice new title my-title # makes spices/title/my-title.json
npm start                        # the gallery and the studio, with your file in them
npx clipspice check spices/title/my-title.json
```

`npx clipspice look my-title` draws a sheet of still pictures. For videos you also need [ffmpeg](https://ffmpeg.org/download.html), but not for adding a spice.

If you change the engine or the tools, run `npm test` and `npm run check` as well. `npm run reference` updates the list of words after a change in `engine/spec.js`.

## What gets merged

- **It does something of its own.** A copy with other colours or words isn't a new spice; that is what controls are for. If you started from someone's spice, say so with `"after": "its-file-name"`, and your page links to theirs.
- **It is your work.** Don't rebuild the logo, character or signature look of a brand, film, game or person. Everything here is shared under the [MIT licence](LICENSE), and by opening a pull request you agree to share yours the same way.
- **It fits everybody.** It works in tall, wide and square pictures, with long and short words, and has no fast flicker.
- **Words in it are friendly.** The demo text is seen by everyone who visits.

One spice for each pull request, please, so each can be looked at properly. You may add as many as you like, one after the other. Improving someone else's spice is welcome too: say in the pull request what gets better.

Using an AI tool to help is fine. Look at the result yourself, in motion, before you send it, and say in the pull request that you used one.

## Things other than spices

The engine (`engine/`), the command line tool (`bin/`, `lib/`), the website (`site/`) and the guides all have room for you. For a bigger change, open an issue first, so that nobody works for nothing. Plain JavaScript, no build step, and please no new packages without talking about it.

## If you get stuck

Open the pull request anyway and say where you are stuck. A half-finished idea is easier to help with than a question.
