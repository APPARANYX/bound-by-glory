/* Mirror cycle: a one-leg locomotion take made into a full, alternating-leg cycle (Ivan 2026-12-15, #980).

   The prone crawl takes in Assets/animations are each one leg's stroke: "Moving Forward While In Prone
   Position" drives the right leg (its right knee swings 94 degrees, the left 17), "Moving Backward In Prone
   Position With Rifle" the left (124 against 17). Played on their own loop the man pushes with one leg only.
   build() returns the take followed by its mirror, so the legs alternate:

   - his hips reflected through his body's centre plane (in the hips' parent frame: his right is world +x when
     he faces +z), position too;
   - each leg bone (upleg, leg, foot, toebase) taking its partner's motion, reflected through the hips' own
     centre plane (between the two thigh joints), with a rest-pose correction so a mirrored rest pose is the
     rest pose;
   - every other bone hanging from the hips (the spine) re-expressed under the mirrored hips, so the upper body,
     arms and rifle keep exactly the take's pose: the rifle stays in his right hand;
   - where take and mirror meet (the loop pose, legs at rest but each to its own side) the pose crossfades over
     SEAM of a half (smoothstep, normalised quaternion lerp); the strokes between are pure take and pure mirror.

   The result has 2F - 1 frames over twice the duration; with the ground speed unchanged its stride (speed x
   duration) doubles. Rotation matrices throughout, in Babylon's row-vector order (a child's frame in its
   parent's is local x parent).

   build(clip, fx, B):
     clip - a retargeted FBX clip of the battle backend ({ frames, duration, channels[bone] = { rot: Float32Array
            frames*4, pos: Float32Array frames*3 | null } }), e.g. BattleFbxSoldier.modelClip(scene, file, key);
     fx   - the soldier's FBX state (soldier._fbx: st.bones canonical names, nodes in the model's rest pose);
     B    - BABYLON.
   Returns { clip, legs, upper }. Call it on a freshly created soldier (nodes still in their rest pose), once per
   model and clip. Used by tools/sprite-baker (library.js mirrorCycle) for BRAID's sheets; the 3D battle can use
   it the same way on its proneForward / proneBackward clips (docs/agents/soldiers-weapons-animation.md). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BattleFbxMirrorCycle = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function build(clip, fx, B) {
    var FX = fx,
      BN = FX.st.bones,
      ND = FX.nodes,
      F = clip.frames,
      F2 = F * 2 - 1,
      MX = B.Matrix,
      QQ = B.Quaternion,
      V = B.Vector3;
    var idx = function (n) {
      return BN.indexOf(n);
    };
    var hipsI = idx('hips'),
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
    var refl = function (n) {
      n = n.normalizeToNew();
      var x = n.x,
        y = n.y,
        z = n.z;
      return MX.FromValues(
        1 - 2 * x * x,
        -2 * x * y,
        -2 * x * z,
        0,
        -2 * x * y,
        1 - 2 * y * y,
        -2 * y * z,
        0,
        -2 * x * z,
        -2 * y * z,
        1 - 2 * z * z,
        0,
        0,
        0,
        0,
        1
      );
    };
    var mirrorM = function (H, M) {
      return H.multiply(M).multiply(H);
    };
    var restQ = function (i) {
      return ND[i].rotationQuaternion.clone();
    };
    var frameQ = function (i, f) {
      var r = clip.channels[i] && clip.channels[i].rot;
      return r ? new QQ(r[f * 4], r[f * 4 + 1], r[f * 4 + 2], r[f * 4 + 3]) : restQ(i);
    };
    // The legs, root to tip, left and right.
    var CH = ['upleg', 'leg', 'foot', 'toebase'].filter(function (b) {
      return idx('left' + b) >= 0 && idx('right' + b) >= 0;
    });
    // The hips' own centre-plane normal: across from one thigh joint to the other (positions are hips-local).
    var Hh = refl(ND[idx('rightupleg')].position.subtract(ND[idx('leftupleg')].position));
    // The hips' parent's: world right (+x, he faces +z) in the parent's frame.
    var par = hipsN.parent,
      parW = par ? par.computeWorldMatrix(true).getRotationMatrix() : MX.Identity(),
      rightInPar = V.TransformNormal(new V(1, 0, 0), parW.clone().invert()),
      Hp = refl(rightInPar);
    // Rest frames in hips space, and the corrections that keep a mirrored rest pose the rest pose.
    var chainM = function (side, get) {
      var out = [],
        acc = null;
      CH.forEach(function (b) {
        var L = mat(get(idx(side + b)));
        acc = acc ? L.multiply(acc) : L;
        out.push(acc.clone());
      });
      return out;
    };
    var restL = chainM('left', restQ),
      restR = chainM('right', restQ);
    var corr = {
      left: CH.map(function (b, k) {
        return restL[k].multiply(mirrorM(Hh, restR[k]).invert());
      }),
      right: CH.map(function (b, k) {
        return restR[k].multiply(mirrorM(Hh, restL[k]).invert());
      })
    };
    var hipsRest = mat(restQ(hipsI)),
      hipsCorr = hipsRest.multiply(mirrorM(Hp, hipsRest).invert());
    // Bones hanging from the hips other than the legs: re-expressed under the mirrored hips.
    var upperKids = [];
    for (var bi = 0; bi < BN.length; bi++)
      if (
        ND[bi] &&
        ND[bi].parent === hipsN &&
        !/upleg$/.test(BN[bi]) &&
        clip.channels[bi] &&
        clip.channels[bi].rot
      )
        upperKids.push(bi);
    // mir: the whole take mirrored (frame for frame), for the bones the mirror changes.
    var mir = clip.channels.map(function (ch) {
      return ch
        ? { rot: ch.rot ? new Float32Array(ch.rot) : null, pos: ch.pos ? new Float32Array(ch.pos) : null }
        : ch;
    });
    var put = function (i, f, q) {
      var r = mir[i] && mir[i].rot;
      if (!r) return;
      var o = f * 4;
      r[o] = q.x;
      r[o + 1] = q.y;
      r[o + 2] = q.z;
      r[o + 3] = q.w;
    };
    for (var f = 0; f < F; f++) {
      var Lh = mat(frameQ(hipsI, f)),
        Lh2 = hipsCorr.multiply(mirrorM(Hp, Lh));
      put(hipsI, f, qOf(Lh2));
      // hips position: its lateral part (in the parent's frame) reflected
      var hp = mir[hipsI].pos,
        sp = clip.channels[hipsI].pos;
      if (hp && sp) {
        var pv = new V(sp[f * 3], sp[f * 3 + 1], sp[f * 3 + 2]),
          rv = V.TransformCoordinates(pv, Hp);
        hp[f * 3] = rv.x;
        hp[f * 3 + 1] = rv.y;
        hp[f * 3 + 2] = rv.z;
      }
      var keep = Lh.multiply(Lh2.clone().invert());
      upperKids.forEach(function (ui) {
        put(ui, f, qOf(mat(frameQ(ui, f)).multiply(keep)));
      });
      ['left', 'right'].forEach(function (side) {
        var other = side === 'left' ? 'right' : 'left',
          srcChain = chainM(other, function (i) {
            return frameQ(i, f);
          }),
          mirrored = CH.map(function (b, k) {
            return corr[side][k].multiply(mirrorM(Hh, srcChain[k]));
          });
        CH.forEach(function (b, k) {
          var local = k ? mirrored[k].multiply(mirrored[k - 1].clone().invert()) : mirrored[k];
          put(idx(side + b), f, qOf(local));
        });
      });
    }
    /* The cycle: the take, then its mirror. Where they meet (the take's loop pose, both legs at rest) each
               is a different pose, the take's legs to one side and the mirror's to the other, so over SEAM of a
               half on each side of a meeting the pose crossfades from one to the other (smoothstep, quaternion
               nlerp); the strokes between stay pure take and pure mirror. */
    var SEAM = 0.15,
      smooth = function (x) {
        x = Math.max(0, Math.min(1, x));
        return x * x * (3 - 2 * x);
      },
      mirW = function (u) {
        // the mirror's share at u in [0, 2] (0: the take starts, 1: the mirror starts, 2 = 0 again)
        if (u < SEAM) return 0.5 - 0.5 * smooth(u / SEAM);
        if (u <= 1 - SEAM) return 0;
        if (u < 1 + SEAM) return smooth((u - (1 - SEAM)) / (2 * SEAM));
        if (u <= 2 - SEAM) return 1;
        return 0.5 + 0.5 * smooth((2 - u) / SEAM);
      };
    var chans = clip.channels.map(function (ch, bi) {
      if (!ch) return ch;
      var out = { rot: null, pos: null },
        mc = mir[bi];
      ['rot', 'pos'].forEach(function (kind) {
        var A = ch[kind],
          B = mc && mc[kind];
        if (!A) return;
        var w = kind === 'rot' ? 4 : 3,
          a = new Float32Array(F2 * w);
        for (var g = 0; g < F2; g++) {
          var u = g / (F - 1),
            f = g % (F - 1),
            t = B ? mirW(u) : 0,
            o = f * w,
            sg = 1;
          if (
            kind === 'rot' &&
            t > 0 &&
            A[o] * B[o] + A[o + 1] * B[o + 1] + A[o + 2] * B[o + 2] + A[o + 3] * B[o + 3] < 0
          )
            sg = -1;
          var len = 0;
          for (var c = 0; c < w; c++) {
            var v = A[o + c] * (1 - t) + (t ? B[o + c] * sg * t : 0);
            a[g * w + c] = v;
            len += v * v;
          }
          if (kind === 'rot' && len > 0) for (c = 0; c < 4; c++) a[g * 4 + c] /= Math.sqrt(len);
        }
        out[kind] = a;
      });
      return out;
    });
    // Neighbouring samples in one hemisphere, as the converter keeps them (the mixer lerps between frames).
    chans.forEach(function (ch) {
      var r = ch && ch.rot;
      if (!r) return;
      for (var g = 1; g < F2; g++) {
        var o = g * 4;
        if (r[o] * r[o - 4] + r[o + 1] * r[o - 3] + r[o + 2] * r[o - 2] + r[o + 3] * r[o - 1] < 0)
          for (var c = 0; c < 4; c++) r[o + c] = -r[o + c];
      }
    });
    var c2 = {};
    for (var kk in clip) c2[kk] = clip[kk];
    c2.channels = chans;
    c2.frames = F2;
    c2.duration = (clip.duration * (F2 - 1)) / (F - 1);
    return {
      clip: c2,
      legs: CH,
      upper: upperKids.map(function (u) {
        return BN[u];
      })
    };
  }
  return { build: build };
});
