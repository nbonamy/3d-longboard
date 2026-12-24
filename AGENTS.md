# Local development

Use Node.js 22.12 or newer. From this folder, run `npm ci` and `npm run dev` to play against the pinned engine at http://127.0.0.1:5197/.

Keep `@nbonamy/3d` pinned to the same full GitHub commit in package.json and package-lock.json. To work alongside the sibling engine, install its dependencies in ../3d first, then run `npm run engine:local` in this folder. This changes only node_modules. Only the helper script should use `file:../3d`. Keep the dependency entries and lockfile on the Git pin.

Check the active copy with `node -p "require.resolve('@nbonamy/3d')"`. In local mode the path ends in /3d/engine/index.js outside this project. Run `npm ci` here to restore the pin. Restart Vite after switching.

Run `npm test` for physics and contact checks. Run `npm run build` then `npm run preview` to serve the relative production build at http://127.0.0.1:4197/. With that preview running, use `npm run smoke` for the Playwright ride. Install the matching Chromium shell with `npx playwright install chromium --only-shell` if needed.

For local multiplayer use Node.js 24+ and the sibling `../3d-games-server` checkout with its dependencies installed. Vite loads its browser client and room library in a private loopback preview. Each Vite process has its own rooms, so use the same URL for both players. Run `npm run multiplayer:test` against the production preview.

To use a separate local shared service instead, set `GAMES_API=http://127.0.0.1:8787` before starting Vite. The service must accept game ID `sundive`. The built game loads `/api/multiplayer.js` on demand and uses same-origin `/api/realtime`. See `../3d-games-server/INTEGRATION.md` for the room contract.

Vite proxies `/api/analytics.js` and `/api/analytics` to the same loopback service on port 8787 even when rooms run inside Vite. Both browser tests intercept these routes. For manual analytics checks, use a stub or a temporary local service. A ride uses mode `downhill` and the multiplayer flag.
