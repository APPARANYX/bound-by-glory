/* Strafe blend: one full-body clip from two FBX takes, the legs of one and the upper body of the other
   (Ivan 2026-12-18, #905: pistol strafes).

   The library's pistol strafes ("Strafe Right / Left With An Aimed Pistol") turn the whole man side-on to his
   travel, hips, chest and legs, so from above the pistol man strafes visibly angled. The rifle strafes ("Rifle
   Walk Right", "Rifle Run Right" ...) keep him square to the front and step sideways. build() poses the rifle
   strafe's legs with the pistol's upper body on the same skeleton, so the whole figure is one 3D pose (one sprite
   per frame, no 2D layering):

   - the legs clip gives his hips (rotation and position, so the stride, bob and ground travel are its own) and
     each leg bone (upleg, leg, foot, toebase and anything under them);
   - every bone hanging from the hips other than the legs (the spine chain: spine, chest, neck, head, shoulders,
     arms, hands, fingers) takes the upper clip's local rotation, sampled at the same phase of its own cycle;
   - the spine's root bone is re-expressed under the legs clip's hips so his chest keeps the upper clip's
     orientation in the hips' parent frame (local' = upperLocal x upperHips x legsHips^-1): the pistol take's
     chest square to the front, whatever the rifle take's hips do;
   - the clip's length, loop flag and ground speed are the legs clip's, so distance-driven playback is unchanged.

   Rotation matrices in Babylon's row-vector order (a child's frame in its parent's is local x parent), as
   battle/fbx-mirror-cycle.js.

   build(legs, upper, fx, B):
     legs, upper - retargeted FBX clips of the battle backend ({ frames, duration, channels[bone] = { rot:
                   Float32Array frames*4, pos: Float32Array frames*3 | null } }), e.g.
                   BattleFbxSoldier.modelClip(scene, file, key), both on the same model;
     fx          - the soldier's FBX state (soldier._fbx: st.bones canonical names, nodes in the rest pose);
     B           - BABYLON.
   Returns { clip, upper } (upper: the bones taken from the upper clip). Used by tools/sprite-baker (library.js
   blends) for BRAID's sheets; the 3D battle can use it the same way. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BattleFbxStrafeBlend = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function build(legs, upper, fx, B) {
    var BN = fx.st.bones,
      ND = fx.nodes,
      F = legs.frames,
      G = upper.frames,
      MX = B.Matrix,
      QQ = B.Quaternion,
      V = B.Vector3;
    var hipsI = BN.indexOf('hips'),
      hipsN = ND[hipsI];
    var mat = function (q) {
      var m = new MX();
      q.toRotationMatrix(m);
      return m;
    };
    var qOf = function (m) {
      var sc = new V(),
        q = new QQ(),
        tr = new V();
      m.decompose(sc, q, tr);
      return q;
    };
    var restQ = function (i) {
      return ND[i].rotationQuaternion ? ND[i].rotationQuaternion.clone() : QQ.Identity();
    };
    // A clip's rotation of bone i at fractional frame u (slerp between samples), or the rest pose.
    var rotAt = function (clip, i, u) {
      var r = clip.channels[i] && clip.channels[i].rot;
      if (!r) return restQ(i);
      var n = clip.frames,
        a = Math.max(0, Math.min(n - 1, Math.floor(u))),
        b = Math.min(n - 1, a + 1),
        t = Math.max(0, Math.min(1, u - a));
      var qa = new QQ(r[a * 4], r[a * 4 + 1], r[a * 4 + 2], r[a * 4 + 3]);
      if (b === a || t === 0) return qa;
      return QQ.Slerp(qa, new QQ(r[b * 4], r[b * 4 + 1], r[b * 4 + 2], r[b * 4 + 3]), t);
    };
    // The upper body: the bones hanging from the hips other than the legs, and everything under them.
    var roots = [];
    for (var i = 0; i < BN.length; i++)
      if (ND[i] && ND[i].parent === hipsN && !/upleg$/.test(BN[i])) roots.push(i);
    // by node identity (node names are not always the canonical bone names)
    var inUpper = BN.map(function (n, bi) {
      var nd = ND[bi];
      if (!nd) return false;
      for (var p = nd; p && p !== hipsN; p = p.parent)
        for (var k = 0; k < roots.length; k++) if (ND[roots[k]] === p) return true;
      return false;
    });
    var phase = function (f) {
      // the legs clip's frame f at the same share of the upper clip's own cycle
      return F > 1 ? (f / (F - 1)) * (G - 1) : 0;
    };
    var chans = legs.channels.map(function (ch, bi) {
      var up = upper.channels[bi];
      if (!inUpper[bi]) {
        return ch
          ? { rot: ch.rot ? new Float32Array(ch.rot) : null, pos: ch.pos ? new Float32Array(ch.pos) : null }
          : ch;
      }
      if (!ch && !up) return ch;
      var out = { rot: new Float32Array(F * 4), pos: null };
      var isRoot = roots.indexOf(bi) >= 0;
      for (var f = 0; f < F; f++) {
        var u = phase(f),
          q = rotAt(upper, bi, u);
        if (isRoot) {
          // keep the upper clip's chest in the hips' parent frame, under the legs clip's hips
          var keep = mat(rotAt(upper, hipsI, u)).multiply(mat(rotAt(legs, hipsI, f)).invert());
          q = qOf(mat(q).multiply(keep));
        }
        q.normalize();
        out.rot[f * 4] = q.x;
        out.rot[f * 4 + 1] = q.y;
        out.rot[f * 4 + 2] = q.z;
        out.rot[f * 4 + 3] = q.w;
      }
      // a bone's own offset (rarely animated below the hips): the upper clip's, else the legs clip's
      var src = (up && up.pos) || (ch && ch.pos);
      if (src) {
        out.pos = new Float32Array(F * 3);
        var n = up && up.pos ? G : F;
        for (var g = 0; g < F; g++) {
          var s = up && up.pos ? Math.round(phase(g)) : g;
          s = Math.min(n - 1, s);
          out.pos[g * 3] = src[s * 3];
          out.pos[g * 3 + 1] = src[s * 3 + 1];
          out.pos[g * 3 + 2] = src[s * 3 + 2];
        }
      }
      return out;
    });
    // Neighbouring samples in one hemisphere, as the converter keeps them (the mixer lerps between frames).
    chans.forEach(function (ch) {
      var r = ch && ch.rot;
      if (!r) return;
      for (var g = 1; g < F; g++) {
        var o = g * 4;
        if (r[o] * r[o - 4] + r[o + 1] * r[o - 3] + r[o + 2] * r[o - 2] + r[o + 3] * r[o - 1] < 0)
          for (var c = 0; c < 4; c++) r[o + c] = -r[o + c];
      }
    });
    var c2 = {};
    for (var kk in legs) c2[kk] = legs[kk];
    c2.channels = chans;
    return {
      clip: c2,
      upper: BN.filter(function (n, bi) {
        return inUpper[bi];
      })
    };
  }
  return { build: build };
});
