# Implementation plan

The title owns input, focus and the live pause state. Keep the campaign inside the existing menu and delegate its buttons, keyboard shortcuts and Back to one lazy instance. Generate a content-addressed script for the live HTML5 export. Put the six maps, twenty-four original illustrations, licensed fonts, citations and captions there. Request audio per clip.

Use a distinct top-level audio folder so the timed narration keeps its recorded pitch. The public manifest indexes the private masters. Pin the matching private commit, copy MP3s to both Defold web variants and keep all three formats in the deploy plan. Local exports can read the existing private overlay. If playback fails, the caption clock continues.

A single pure resolver owns the scenario turn, in-progress work, phase and reserve. Forecast and commit use the same function. No simulation state, enemy observations, live timers or command channels enter this code. Campaign saves contain six bounded best scores and a mute preference. The separate `bbg.briefing.voices.v1` key holds the narrator choice for each faction, the active preset and the last roster side. Each of the twelve briefing recordings has its own decoded duration, three map cues and sentence timings. Follow media time and hold the map during buffering. Only use elapsed time if playback fails or the media never starts. Neither the preset nor the narrator changes the company or the roster portrait.

Verify with the Node menu and rules tests, mastering hashes and staging checks, then use Kit for physical controls, playback and build verification. Roll back at the title with `?campaign=0`. Reverting the campaign changes removes the export and restores the previous private pin.

### Real-time field

**Play battlefield** reuses the title's map briefing, skippable opening and closing film. Deploying enqueues the selected chapter in the normal Defold menu. Lua starts the authored map on the existing battle and ground workers, with the same camera, player controls, soldier sheets, fog, tile cache and overlay stack. The deployment panel shows Company B and the chapter orders. Exiting or completing a mission hands the result back to the title. Starting Quick Play resets both workers to the stock factory. The field save key is `bbg.road.field.v1`. Turn scores remain separate. `?battlefields=0` hides real-time entry.

The exporter derives `road-battle.js` from the installed standard factory, including the web build's terrain passes. Six surveys provide the maps, formations and objectives. The existing tile painter draws authored crops, shoreline, defenses, transparent roofs and work progress. Impacts invalidate affected tiles. At player zoom the campaign uses the existing tiled ground, overlay and canopy layers. Quick Play keeps its world mesh default. An explicit `?worldMesh=1` or `?worldMesh=0` still applies to both. No cache, tile size or zoom limit changes.

The crew sheets keep boots planted across 25 traverse samples. Work uses treatment poses and demolition uses placement poses. The campaign keeps its 24 film stills and private audio URLs in the title. No recording belongs in the public tree.

Exercise the Lua menu, camera and tile requests, controller and touch holds, work interruptions, crew pose selection and actual tile pixels. Check the final installed factory after all terrain passes. Use the browser review to check appearance on a phone and desktop and to verify playback, results and control transitions.
