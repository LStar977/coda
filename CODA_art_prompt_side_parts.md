# CODA: side-view parts sheet for the pianist (one image)

The first parts sheet drew every piece at a different scale, and the bodice faces the viewer while her head and legs are in profile. This sheet fixes both. Her complete standing figure goes on the left as a built-in scale reference, so every separate piece can be matched to it exactly.

## Instructions for the image generator

1. Attach `pianist_ref.png` from the round 1 pack as the character reference (and `key_art.png` for style, if possible).
2. Generate one image with GPT Image: **1536×1024, landscape, transparent background**.
3. Save it as `pianist_parts_v2.png`. It can be sent on its own; no zip needed.

**Check before saving:** everything faces right; no two pieces touch; no text, labels or guide lines; the bell is the only yellow; the background is transparent (or flat magenta #FF00FF if transparency failed).

## Prompt

```text
Hand-drawn charcoal and ink illustration for a melancholic storybook video game. Expressive black ink linework, soft smudged charcoal shading, fine cross-hatching, subtle paper-grain texture inside the shapes. Almost monochrome: ink black, charcoal greys and bone white. The only saturated colour allowed is moon yellow (#F2C14E), and only on the small bell. Flat, even lighting from the upper left, no cast shadows. Fully transparent background (PNG with alpha), with no paper texture outside the drawn shapes. If transparency is impossible, use one flat solid magenta (#FF00FF) background instead, and keep magenta out of the drawing. No text, letters, numbers, labels, arrows, guide lines or watermark.

Cut-out animation part sheet for the same young woman as the attached reference sheet: short wavy dark hair, a pale, gentle face, a long-sleeved black dress with a soft knitted texture, a white rounded collar, white cuffs, a narrow belt at the waist, a knee-length A-line skirt, dark patterned stockings and black Mary Jane shoes. A thin black ribbon with a small round brass bell is tied around her left wrist.

Everything on this sheet is seen from the side, facing right, exactly like the first standing pose on the reference sheet, and everything is drawn at ONE shared scale.

Left side of the sheet: her complete standing figure, side view facing right, arms relaxed at her sides, about 85% of the sheet's height. This figure is the scale reference: every separate part on the right must be exactly the size it is in this figure.

Right side of the sheet: separate parts, each with at least 40 px of empty space around it, none touching:
Row 1: three heads in profile facing right, each with hair, ear and a short neck that ends at the collar line: (a) calm, eyes open; (b) eyes closed, peaceful; (c) startled, eyes wide.
Row 2: (d) the bodice in profile, from the base of the neck to the bottom of the belt: the white collar, the gentle curve of the chest, the narrow waist and the belt, with no arms and no skirt; (e) the skirt in profile, hanging straight, from the waistband to the hem just below the knee; (f) the same skirt flaring out wide, as if caught mid-twirl.
Row 3: (g) two upper arms in black sleeves, slightly puffed at the shoulder, shoulder at the top, elbow at the bottom; (h) two forearms in black sleeves ending in a white cuff, one of them with the black ribbon and the small moon-yellow (#F2C14E) bell at the wrist; (i) four hands: two relaxed and hanging down, one reaching forward with fingers spread, one curved as if playing piano keys.
Row 4: (j) two thighs and (k) two shins in dark patterned stockings, slim and straight; (l) two black Mary Jane shoes in side view, toes pointing right.

Part-sheet rules: draw limbs straight and vertical, with the joint that attaches to the body at the top, and rounded, slightly overlong ends at each joint so the pieces can rotate without gaps. Keep the proportions of the reference figure: a slim young woman about seven heads tall, with long legs and small feet.
```
