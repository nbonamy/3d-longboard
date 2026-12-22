# Local development

Use Node.js 22.12 or newer. From this folder, run `npm ci` and `npm run dev` to play against the pinned engine at http://127.0.0.1:5197/.

Keep `@nbonamy/3d` pinned to the same full GitHub commit in package.json and package-lock.json. To work alongside the sibling engine, install its dependencies in ../3d first, then run `npm run engine:local` in this folder. This changes only node_modules. Only the helper script should use `file:../3d`. Keep the dependency entries and lockfile on the Git pin.

Check the active copy with `node -p "require.resolve('@nbonamy/3d')"`. In local mode the path ends in /3d/engine/index.js outside this project. Run `npm ci` here to restore the pin. Restart Vite after switching.

Run `npm test` for physics and contact checks. Run `npm run build` then `npm run preview` to serve the relative production build at http://127.0.0.1:4197/. With that preview running, use `npm run smoke` for the Playwright ride. Install the matching Chromium shell with `npx playwright install chromium --only-shell` if needed.
