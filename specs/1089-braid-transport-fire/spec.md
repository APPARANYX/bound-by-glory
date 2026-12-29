# Transport fire and observed ranging

**Status**: Draft

Ivan approved the opening transport concept and requested hull cover, stance visibility, retained casualties and observed correction on ordinary shots. Scope is BRAID. Prototype coordinates use metres and seconds.

The closed ramp and sides stop incoming small arms, including against standing passengers. Opening the ramp permits a ray crossing the bow aperture only. Crouch and prone hide the outside view except through that opening. Dead passengers retain their seat transform until the end of the ride. Casualties on the beach remain in world space. Focus passes to the next living passenger.

Keep a distinct track per shooter. Respect flight and observation time. Reacquire after changing target or substantial displacement. Correct based on observed offsets, leaving independent dispersion. Aircraft and falling bodies have distinct heights. No new information goes to the general.

Test the geometry from front, side and oblique angles, stance masks, transform retention, delayed feedback, dispersion, elevation limits, reset and opt-out. Browser QA and live deployment remain separate.

## Playable opening

Build the standalone page with `node braid/transport/build.cjs transport-fire.html`. It opens on Airborne. Enable audio and replay to hear the full sequence. Jump on green with Space or the jump button, then steer by dragging or using the arrow keys. Omaha remains available from the same page. The preview uses the campaign Higgins sheet and the live soldier and aircraft atlases.

The standalone mixer owns stereo playback. Airborne and Omaha use the same audio switch and clear pending sounds on replay or scene changes. The campaign keeps its own roster and audio. No chapter or save changes. The Lab enables the independent experiment with `?observedAim=1`. Omitting the flag restores the original behavior.
