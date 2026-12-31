# How a spice works

A spice is one JSON file. It says what to draw and how it moves, with small formulas. It can't run code, open files or load anything from the internet, and that is why a stranger's spice is safe to use.

The quickest way in is the [studio](https://matrixlolz.github.io/clipspice/studio.html): pick something, change a number, watch what happens. This page explains the ideas. [REFERENCE.md](REFERENCE.md) lists every word you can use.

## A small one, line by line

```json
{
  "name": "Hop In",
  "kind": "title",
  "by": "your-github-name",
  "about": "Words hop onto the screen one after the other.",
  "seconds": 3,
  "tags": ["playful", "simple"],
  "controls": {
    "title": { "type": "text", "default": "hello there", "label": "Words" },
    "color": { "type": "color", "default": "#ffd23f", "label": "Colour" }
  },
  "layers": [
    {
      "draw": "text",
      "text": "{title}",
      "font": "Poppins Black",
      "size": "16*u",
      "split": "word",
      "let": { "k": "outBack(enter(0.4, i*0.1))" },
      "dy": "(1-k)*10*u",
      "opacity": "enter(0.2, i*0.1) * (1-leave(0.3))",
      "fill": "color"
    }
  ]
}
```

- `kind` is `title`, `caption`, `transition`, `overlay`, `effect` or `backdrop`.
- `controls` are the things that somebody can change without opening the file. Use them by name: `"fill": "color"`, or inside text: `"{title}"`.
- `layers` are drawn in order, so later ones sit on top.
- `split: "word"` moves each word on its own. `i` is the number of the word, from 0.
- `enter(0.4, i*0.1)` goes from 0 to 1 within 0.4 seconds, and starts 0.1 seconds later for each word. `outBack` makes it overshoot a little.
- `dy` pushes each word down by 10 units at first, and by nothing once `k` has reached 1.
- `leave(0.3)` goes from 0 to 1 in the last 0.3 seconds, so `1-leave(0.3)` fades it out.

## Formulas

Every number can be a formula in quotes. The names you need most:

| Name | Meaning |
| --- | --- |
| `t` | seconds since the spice began |
| `p` | the same as progress, from 0 to 1 |
| `d` | how long it lasts. People change this, so count from the end with `leave()` or `d` |
| `w`, `h` | width and height of the picture |
| `u` | one percent of the shorter side. Use it for all sizes, so that your spice fits tall, wide and square videos |
| `i`, `n` | number of this copy or word, and how many there are |

You can calculate with `+ - * / % ^`, compare with `< > <= >= == !=`, combine with `&& || !`, and choose with `test ? this : that`.

Useful functions: `enter(seconds, delay)` and `leave(seconds, early)` for coming and going. `ramp(x, a, b)` turns any stretch into 0 to 1. `mix(a, b, k)` goes from a to b, also for colours. `wave(x)` swings up and down once for each 1. `rand(i)` gives each copy its own fixed random number, and `noise(t)` wanders smoothly. Easing curves such as `outCubic`, `inOutQuart`, `outBack` and `outBounce` take 0 to 1 and make it livelier.

Colours are `#rrggbb`, a colour control, `hsl(200, 90, 60)`, `fade(color, 0.5)` or `mix(color, #000, 0.3)`.

`let` gives a formula a name. Use it as soon as you need the same thing twice.

## Things to draw

`text`, `box`, `circle`, `star`, `line`, `path` (any SVG shape), `frame` (the video itself), `grain`, and `group`, which moves, fades or blurs several layers as one.

`x` and `y` say where something is, and the middle of the picture is the default. `dx` and `dy` push it away from there, which is what you usually animate. `rotate`, `scale`, `opacity`, `blur`, `glow`, `shadow` and `blend` work on everything.

`repeat` draws a layer many times. With `rand(i)` for the place and `i` in the timing, one layer becomes confetti, rain or stars. Look at `spices/overlay/confetti-pop.json`.

To put a box around words of any length, give the text a name with `"as": "title"`. Then `title_w`, `title_h`, `title_x` and `title_y` are its size and place, for every layer. For a simple box behind each word there is `plate`.

`clip` shows only what is inside a shape. In a group, `"blend": "erase"` cuts holes.

## The six kinds

**Title and overlay.** They leave the video visible and look good at half and at double their length.

**Caption.** Write `"text": "{caption}"`. ClipSpice shows a few words at a time, and `t` counts from the start of those few. `"page": {"words": 4, "letters": 30}` says how many. For each word you get `on` (1 while it is spoken) and `since` (seconds since it began). With `"as": "say"`, `say_on_x`, `say_on_y` and `say_on_w` follow the word being spoken, which is how Karaoke Slide moves its box.

**Transition.** Draw `{"draw": "frame", "of": "from"}` and `{"draw": "frame", "of": "to"}`. When `p` is 0 only the first clip may show, and when `p` is 1 only the second.

**Effect.** Draw `{"draw": "frame", "of": "clip"}` and change it. If you move it, leave no gap: make it a little larger or use `"edges": "mirror"`.

**Backdrop.** Fill the whole picture and loop, so the last moment looks like the first. `wave(p)`, `fract(p + i/n)` and whole turns of `p` loop by themselves.

Parts of the video: `"crop": [left, top, width, height]`, each from 0 to 1. Together with `repeat`, that gives strips and tiles. `channel` takes only the red, green or blue light, for colour splits.

## Is it good?

- Does the first half second already do something?
- Does it still work with a very long word, and in a tall picture?
- Does it end as well as it begins?
- Is there one clear idea in it?
- No fast flicker: more than three flashes in a second can cause seizures, and the test refuses it.
