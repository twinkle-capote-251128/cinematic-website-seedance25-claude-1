# VESK 09

Single-page launch film. Vite, vanilla JavaScript, GSAP, Lenis.

    npm install
    npm run dev

## Footage

**The clips in this repo are stand-ins, not Seedance output.** They are procedural renders made to the same brief. `src/footage.json` records the current source.

To generate the real clips with Seedance 2.5 (needs the Higgsfield CLI signed in, ffmpeg, and credits):

    npm run footage:cost                          # prices only, spends nothing
    npm run footage -- --poster 0.99              # 1080p hero, spends credits
    npm run footage -- --resolution 720p --poster 0.99

This replaces `public/frames`, `public/loader.mp4`, `public/poster.webp` and `src/footage.json`. `--poster` picks the still for phones and reduced motion, from 0 (first frame) to 1 (last). Finished downloads are kept in `footage/` and reused, so a failed run does not pay twice for a clip already saved.

## Deploys

Pushing to `main` deploys to https://vesk-09.vercel.app through Vercel.
