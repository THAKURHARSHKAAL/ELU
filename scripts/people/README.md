# ELU's people

Makes `web/public/p` (3D) and `web/public/c` (pictures) from Microsoft's Rocketbox avatars (MIT, see `web/public/licenses.txt`).
You only need this to add or change a person.

1. From https://github.com/microsoft/Microsoft-Rocketbox put each avatar's `*_facial.fbx` and `*_color.tga` files in one folder, with `f_` and `m_` versions of `idle_breathe_01`, `wave_01` and `gestic_talk_relaxed_01` from `Assets/Animations/all_animations_max_motextr_static`.
2. `node scripts/people/serve.mjs <that folder>`, then open http://127.0.0.1:5188/index.html in a desktop browser.
3. In the browser's console: `await save('meera', 'Female_Adult_11', 'f011', 'f', .22)` downloads one person's files, and `await saveMoves()` the movements. `.bin` and `<id>-<part>.webp` go in `web/public/p`.
4. Put the numbered frames and `<id>.webp` in `frames/` and `out/`, then run `python scripts/people/anim.py <folder> web/public/c meera` (needs Pillow).
5. Add the person to `server/src/avatars.js`.
