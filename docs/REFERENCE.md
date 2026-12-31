# Everything you can write in a spice

This page is made from the engine by `npm run reference`, so it is always complete. If you are new, read [FORMAT.md](FORMAT.md) first.

## Names in formulas

| Name | What it is |
| --- | --- |
| `t` | seconds since this spice began |
| `d` | how long this spice lasts, in seconds |
| `p` | progress, from 0 at the start to 1 at the end |
| `w` | width of the picture |
| `h` | height of the picture |
| `u` | one percent of the shorter side, so sizes fit every shape |
| `pi` | 3.14159... |
| `i` | number of this copy or piece, from 0 |
| `n` | how many copies or pieces there are |

In a text that is split into pieces:

| Name | What it is |
| --- | --- |
| `line` | which line this piece is on, from 0 |
| `word` | which word this piece belongs to, from 0 |
| `pw` | width of this piece |
| `ph` | height of this piece |
| `px` | where this piece sits, from the left |
| `py` | where this piece sits, from the top |

In a caption, for each piece:

| Name | What it is |
| --- | --- |
| `on` | 1 while this word is spoken, else 0 |
| `since` | seconds since this word began (less than 0 before) |
| `now` | number of the word being spoken |

After a text layer with `"as": "title"`, every layer can use:

| Name | What it is |
| --- | --- |
| `title_x` | middle of the text, from the left |
| `title_y` | middle of the text, from the top |
| `title_w` | width of the text |
| `title_h` | height of the text |
| `title_on_x` | middle of the word being spoken, from the left (captions only) |
| `title_on_y` | middle of the word being spoken, from the top (captions only) |
| `title_on_w` | width of the word being spoken (captions only) |

## Things to draw

### text

Words. Split them to move each word or letter on its own.

For the whole text:

| Name | What it does | If you leave it out |
| --- | --- | --- |
| `text` | the words; {name} puts in a control | needed |
| `font` | one of the fonts, or a font control | `Poppins Black` |
| `size` | letter size | `10*u` |
| `width` | widest a line may get before it wraps | `0.86*w` |
| `height` | tallest the whole text may get before it shrinks | `0.8*h` |
| `lines` | most lines before the text shrinks to fit | `3` |
| `lineHeight` | distance between lines, 1 is tight | `1.1` |
| `spacing` | extra space between letters | `0` |
| `gap` | extra space between words, if the text is split by word or letter | `0` |
| `align` | which side x points at: `center`, `left`, `right` | `center` |
| `valign` | which side y points at: `middle`, `top`, `bottom` | `middle` |
| `case` | change to capitals or small letters: `as-is`, `upper`, `lower` | `as-is` |
| `split` | move each piece on its own: `none`, `line`, `word`, `letter` | `none` |
| `as` | gives this text a name, so other layers can use its size |  |

For each piece:

| Name | What it does | If you leave it out |
| --- | --- | --- |
| `fill` | colour or gradient inside |  |
| `stroke` | colour or gradient of the outline |  |
| `strokeWidth` | thickness of the outline | `0.5*u` |
| `plate` | a box behind each piece | object: `fill`, `padX`, `padY`, `radius`, `opacity`, `scaleX`, `scaleY` |

### box

A rectangle, with round corners if you like.

| Name | What it does | If you leave it out |
| --- | --- | --- |
| `width` | width | `20*u` |
| `height` | height | `20*u` |
| `radius` | round corners | `0` |
| `fill` | colour or gradient inside |  |
| `stroke` | colour or gradient of the outline |  |
| `strokeWidth` | thickness of the outline | `0.5*u` |
| `cap` | ends of a line: `round`, `flat` | `round` |
| `dash` | length of each dash, 0 for a solid line | `0` |
| `dashGap` | space between dashes (same as dash if left out) | `0` |
| `dashMove` | slides the dashes along the line | `0` |
| `trimStart` | draw the outline from here (0 to 1) | `0` |
| `trimEnd` | draw the outline up to here (0 to 1) | `1` |

### circle

A circle or an oval. Trim it for a ring, or for a pie slice if it has a fill.

| Name | What it does | If you leave it out |
| --- | --- | --- |
| `radius` | half the width | `10*u` |
| `radiusY` | half the height, for an oval |  |
| `fill` | colour or gradient inside |  |
| `stroke` | colour or gradient of the outline |  |
| `strokeWidth` | thickness of the outline | `0.5*u` |
| `cap` | ends of a line: `round`, `flat` | `round` |
| `dash` | length of each dash, 0 for a solid line | `0` |
| `dashGap` | space between dashes (same as dash if left out) | `0` |
| `dashMove` | slides the dashes along the line | `0` |
| `trimStart` | draw the outline from here (0 to 1) | `0` |
| `trimEnd` | draw the outline up to here (0 to 1) | `1` |

### star

A star, or a triangle, hexagon and so on if you leave out "inner".

| Name | What it does | If you leave it out |
| --- | --- | --- |
| `points` | how many points | `5` |
| `radius` | middle to point | `10*u` |
| `inner` | middle to the dent between two points |  |
| `fill` | colour or gradient inside |  |
| `stroke` | colour or gradient of the outline |  |
| `strokeWidth` | thickness of the outline | `0.5*u` |
| `cap` | ends of a line: `round`, `flat` | `round` |
| `dash` | length of each dash, 0 for a solid line | `0` |
| `dashGap` | space between dashes (same as dash if left out) | `0` |
| `dashMove` | slides the dashes along the line | `0` |
| `trimStart` | draw the outline from here (0 to 1) | `0` |
| `trimEnd` | draw the outline up to here (0 to 1) | `1` |

### line

A straight line from x, y to x2, y2.

| Name | What it does | If you leave it out |
| --- | --- | --- |
| `x2` | where it ends, from the left | `w/2` |
| `y2` | where it ends, from the top | `h/2` |
| `stroke` | colour | `#fff` |
| `strokeWidth` | thickness | `0.5*u` |
| `cap` | ends of a line: `round`, `flat` | `round` |
| `dash` | length of each dash, 0 for a solid line | `0` |
| `dashGap` | space between dashes (same as dash if left out) | `0` |
| `dashMove` | slides the dashes along the line | `0` |
| `trimStart` | draw the outline from here (0 to 1) | `0` |
| `trimEnd` | draw the outline up to here (0 to 1) | `1` |

### path

Any shape, as an SVG path drawn in a 100 by 100 square.

| Name | What it does | If you leave it out |
| --- | --- | --- |
| `path` | SVG path with M L H V C Q Z | needed |
| `size` | size of the 100 by 100 square | `20*u` |
| `fill` | colour or gradient inside |  |
| `stroke` | colour or gradient of the outline |  |
| `strokeWidth` | thickness of the outline | `0.5*u` |
| `cap` | ends of a line: `round`, `flat` | `round` |
| `dash` | length of each dash, 0 for a solid line | `0` |
| `dashGap` | space between dashes (same as dash if left out) | `0` |
| `dashMove` | slides the dashes along the line | `0` |
| `trimStart` | draw the outline from here (0 to 1) | `0` |
| `trimEnd` | draw the outline up to here (0 to 1) | `1` |

### frame

The video itself, or a piece of it.

| Name | What it does | If you leave it out |
| --- | --- | --- |
| `of` | "clip" in an effect; "from" or "to" in a transition: `clip`, `from`, `to` |  |
| `crop` | the piece to show: [left, top, width, height], each 0 to 1 |  |
| `width` | width on screen |  |
| `height` | height on screen |  |
| `radius` | round corners | `0` |
| `channel` | only one colour of light, for colour splits: `all`, `red`, `green`, `blue` | `all` |
| `pixels` | size of the blocks, for a pixel look | `0` |
| `edges` | "mirror" fills the gap when the picture moves off the edge: `none`, `mirror` | `none` |

### grain

Film grain over the whole picture.

| Name | What it does | If you leave it out |
| --- | --- | --- |
| `size` | size of the specks | `0.25*u` |
| `seed` | a new number gives new specks | `floor(t*24)` |

### group

Layers that move, fade or blur as one. x and y are the point it turns around.

## What every layer understands

`draw` says what it is. `note` is for people and does nothing. `when` draws the layer only while its formula is more than 0. `repeat` draws it many times, and `i` counts from 0. `let` gives names to formulas. `clip` is a shape (box, circle, star or path) to look through.

| Name | What it does | If you leave it out |
| --- | --- | --- |
| `x` | where it is, from the left edge | `w/2` |
| `y` | where it is, from the top edge | `h/2` |
| `dx` | push it right by this much | `0` |
| `dy` | push it down by this much | `0` |
| `rotate` | turn, in degrees | `0` |
| `scale` | size, 1 is normal | `1` |
| `scaleX` | width only | `1` |
| `scaleY` | height only | `1` |
| `skew` | lean, in degrees | `0` |
| `opacity` | 0 is invisible, 1 is solid | `1` |
| `blend` | how it mixes with what is below | `normal` |
| `blur` | softness, in pixels, so use u | `0` |
| `bright` | brightness, 1 is normal | `1` |
| `contrast` | contrast, 1 is normal | `1` |
| `saturate` | colour strength, 0 is black and white | `1` |
| `hue` | shift all colours, in degrees | `0` |
| `glow` | light around it | object: `color`, `size`, `strength` |
| `shadow` | shadow under it | object: `color`, `x`, `y`, `blur` |

Ways to `blend`: `normal`, `add`, `screen`, `multiply`, `overlay`, `lighten`, `darken`, `difference`, `soft-light`, `hard-light`, `dodge`, `erase`. `erase` cuts a hole and only works inside a group.

## Functions

| Function | What it gives |
| --- | --- |
| `enter(a, b?)` | enter(seconds, delay): goes from 0 to 1 at the start |
| `leave(a, b?)` | leave(seconds, early): goes from 0 to 1 at the end |
| `sin(a)` | sine, in radians |
| `cos(a)` | cosine, in radians |
| `tan(a)` | tangent, in radians |
| `atan2(a, b)` | angle of (y, x), in radians |
| `abs(a)` | distance from zero |
| `sign(a)` | -1, 0 or 1 |
| `floor(a)` | round down |
| `ceil(a)` | round up |
| `round(a)` | round to the nearest whole number |
| `fract(a)` | the part after the decimal point |
| `sqrt(a)` | square root |
| `pow(a, b)` | a to the power b |
| `exp(a)` | e to the power x |
| `log(a)` | natural logarithm |
| `mod(a, b)` | remainder, never negative |
| `min(a, b, c?, d?)` | smallest value |
| `max(a, b, c?, d?)` | largest value |
| `hypot(a, b)` | length of (x, y) |
| `clamp(a, b?, c?)` | keep x between a and b (0 and 1 if you leave them out) |
| `ramp(a, b, c)` | goes from 0 to 1 while x goes from a to b |
| `step(a, b)` | 0 before the edge, 1 after it |
| `smooth(a, b, c)` | like ramp, with a soft start and end |
| `wave(a)` | one full up and down for each 1 that x moves |
| `tri(a)` | like wave, with straight lines |
| `rand(a, b?, c?)` | repeatable random number from 0 to 1 for this seed |
| `noise(a, b?)` | smooth random curve from -1 to 1 |
| `spring(a, b?)` | arrives and wobbles, like a spring |
| `mix(a, b, c)` | a when k is 0, b when k is 1; works on numbers and colours |
| `rgb(a, b, c)` | colour from red, green, blue (0 to 255) |
| `hsl(a, b, c)` | colour from hue (0 to 360), saturation and lightness (0 to 100) |
| `fade(a, b)` | the same colour, more see-through |
| `fixed(a, b)` | number as text with n decimals |
| `comma(a)` | whole number as text, like 12,500 |
| `clock(a)` | seconds as text, like 01:30 |

Easing curves turn a steady 0 to 1 into something livelier. Put `in` (slow start), `out` (slow end) or `inOut` in front of Sine, Quad, Cubic, Quart, Expo, Circ, Back, Elastic or Bounce: `outBack(enter(0.4))`.

## Fonts

| Font | Feel |
| --- | --- |
| Anton | tall, heavy, loud |
| Archivo Black | wide, heavy, modern |
| Bangers | comic book |
| Bebas Neue | tall, clean, poster |
| Bungee | chunky signboard |
| DM Serif | elegant, magazine |
| Monoton | neon tubes |
| Pacifico | brush script |
| Permanent Marker | felt pen |
| Poppins | friendly, clear, also Hindi |
| Poppins Bold | friendly, strong, also Hindi |
| Poppins Black | friendly, very heavy, also Hindi |
| Press Start 2P | old video game |
| Space Mono | typewriter, code |

## Limits

| What | At most |
| --- | --- |
| Layers in a file | 40 |
| Groups inside groups | 4 |
| Copies of one layer | 300 |
| Things drawn in one picture | 2500 |
| Names in one "let" | 24 |
| Controls | 10 |
| Letters in one text | 280 |
| Size of the file | 12 KB |
| Length of the demo | 12 seconds |
