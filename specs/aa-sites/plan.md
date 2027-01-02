# Implementation and rollback

World has resolved grenade and satchel events and an Armor contact path, but none owns a passive AA site. Keep the hit count and briefing in World, use the nearest contact in Armor and reject new air missions after receipt lookup and before any reservation. No shared combat randomness, second arbiter or presentation writes. Use a spare region in the existing effects texture. Ordinary Defold battles enable sites by default. Set aaSites=0 for baseline. Isolated air and support demos still require aaSites=1 to include sites. Test actual inputs separately from the scripted art preview.

## Reporting extension

Meeting 4 returned 24 AA refusals with no memory of why. Keep the admission decision in World. Hand the existing HQ policy copies of reports from refusals and actual in-game sightings only. Use a broad warning around the refused map point and a narrower rounded fix after a sighting. Keep the circles as estimates. A witness can retire its matching warning without exposing another site. No new commands, timers for aircraft, or random draws. HQ memory defaults on with sites in Defold. Set aaMemory=0 to compare with sites alone. The observer map receives only confirmed AA icons in the owner’s colour, alongside live tank symbols.
