# Coda

A melancholic side-scrolling platformer about a young pianist grieving her cat, Neko. You walk through her rainy apartment, then run, jump, glide and dash through a dream of floating furniture and piano keys, timing your moves to the beat to win back the notes of Neko's song.

- Hand-drawn charcoal-and-ink art in sepia and grey (made with GPT Image)
- Music made live in the browser

## Play it

```
python3 tools/serve.py
```

Then open http://localhost:8643. Any static web server works; opening `index.html` straight from the disk may block the art and sound from loading.

## What's here

- `index.html`, `src/`: the game (plain JavaScript, no build step)
- `art/`: the images as delivered
- `audio/salamander/`: piano samples
- `tools/`: the local server and art-preparation scripts
- `CODA_art_prompts.md`, `CODA_art_prompt_side_parts.md`: the art prompts

## Credits

Piano: Salamander Grand Piano by Alexander Holm, CC BY 3.0 (see `audio/salamander/README.txt`).
