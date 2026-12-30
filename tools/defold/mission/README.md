# Defold scenario files

Use Mission Builder from the HTML5 title. Save a named local copy before clearing storage. Export a JSON file to transfer the mission to another browser. The builder can store incomplete work. Play validates again inside the field factory. Use ?missions=0 to remove the builder entry.

## Automatic crew replacement

Choose **Nest** to place one, or select an existing **N** marker. Set the side and switch **Auto-fill** on to send the nearest available AI teammate to an empty position anywhere on the map. The selected soldier walks there and can respond to nearby opponents along the way. If the soldier is lost, another can take the assignment. An assistant already there gets first choice. Auto-fill is off for new markers and older files unless explicitly enabled. Off still allows nearby volunteers.

Both mission formats store the optional boolean `autoFill` per nest. The Shingle enables it for its two opening posts. Use `?nestAutoFill=0` to turn off automatic assignments without editing a scenario.

## Data and execution

Version 1 remains the original mission contract. Opening Orders adds a version 2 plan and stable object IDs. Campaign chapter numbers in an imported file only select geography. A custom file cannot request campaign execution. The orders module accepts bounded declarative data. It never evaluates user strings.

- Vehicle slots use the current US and German armor rosters. Scenario groups contain same-side slots and squads. An individual sequence overrides its group sequence. A general-controlled member ignores scripted orders. Without an applicable sequence, normal control applies. A dynamic roster admits normal paid replacements when replacements are enabled. Fixed rosters cannot replace a loss.
- Orders execute in list order per member. Start conditions latch on the simulation clock. An AND needs all events to have happened. An OR needs one. Delay starts on readiness. Wait and hold have no destination. The final order holds until the mission ends. Loop repeats until the mission ends. Return goes to the authored start. The resume toggle keeps the current waypoint through interruptions. Turning it off restarts that order.
- Trigger references use IDs, including point IDs, so moving and reordering points preserves references. A previous-order event requires all assigned executors to finish. Group destination requires all members to finish. Objective changes use the issuing HQ's reports. Unit and group triggers are friendly only. Work uses the US field engineer interaction. A work site can be a removable obstruction or a marker. A cleared obstruction produces both events.
- A watched polygon only produces events. Inside and restricted areas constrain each assigned actor. A lock becomes permanent for that actor on entering the polygon. Bounds operate on actor centers, while the driver and World retain physical collision. Squad events use the centroid of active members. Squad directives use the normal radio path. Individual soldiers retain autonomy.
- Preflight checks terrain in the cleared state. Temporary obstacles, traffic, casualties, player possession and contact can still delay or prevent a route. General control and owner reports stay in the simulation. No script reads enemy locations.

## Regression

Run node mission/orders-test.cjs from tools/defold. Set BRAID_FULL_ORDERS=1 to use live World ticks throughout the 241-second exercise. The optional first argument is an exported data/battle.js. The fixture crossings.json contains the Mission 1 coast and works with four open gaps, four group locks, eight separate approaches on staggered timers and eight independent three-stop patrols. Its points victory and time releases allow a repeatable driving exercise independent of the campaign survival, supply and landing code. By default the test starts World, then isolates the real driver from changes to infantry and combat. It checks the eight crossings at the assigned lanes, all 48 stops and inland holds through 241 seconds. The live game runs the normal battle.

## Try the editor

1. From Mission Builder choose **Orders & triggers**. Pick **Load four crossings** at the bottom of the inspector and zoom in on the coastline. Each color identifies one group. A solid arrow shows travel. Dotted arrows show referenced points, sites, orders and flags for the selected order.
2. Pick a vehicle or squad on the map or choose a target in Routes. Choose a route in its queue or add an order. Click to append, drag a numbered stop, or select a stop in the list and use Insert after. The arrows in the list reorder stops. Use Space and drag to pan, or pinch and drag with two fingers.
3. Use Sectors to click out a closed polygon. Assign members, choose the boundary rule and change the name. Use Work to add a removable site or a marker. Select an order and add conditions using the source menus. The flow below the controls shows how those conditions start the order.
4. Open Rules to change either side's respawn settings, the roster, air, deadline and win condition. Check the scenario. Use Save to make a named copy and Export for a portable file. Play takes the current draft directly to deployment. On a small screen, tap the map to close the properties panel, then use the Orders chip to return.

The western second approach has one stop six metres west of the campaign coordinate. The adjusted point clears the edge of the gap in the authored launch without a driver exception.

## Music cues

Open **Orders & triggers → Music → + Music cue**. Choose who hears it, a playback action, and a track for **Play once** or **Loop**. Under **Start when**, set one or more conditions. Choose **ALL** or **ANY**, then add an optional delay in simulation seconds. Use **Check scenario** before playing.

For a three-cue example, choose US for all three cues.

| When | Playback | Track |
| --- | --- | --- |
| Mission starts | Play once | 01 · Over the Shingle |
| Work completed at a selected site | Loop | 02 · Iron Tide |
| A friendly group reaches its destination | Finish, then play once more | Current track |

**Finish current pass** stops at the natural ending. **Stop immediately** cuts the music. A new track replaces the current one. Each cue fires once per attempt. If several cues fire on the same tick, the last matching cue in the list wins. Use the arrows to change that order. Mission start means first playable deployment, after the briefing and roster.

Both sides can use mission start, timers and objective changes. Objective cues follow each side's own reports. Choose a specific friendly side for units, routes, groups and sectors. Work events are US only.

Saved and exported missions store up to 32 cues in `plan.music`. The available track IDs are `01`, `02` and `09` (When the Bells Return). Older missions without cues remain silent. Use `?music=0` to disable playback without changing the mission.
