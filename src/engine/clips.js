/* CatClips — the 16 keyframed animation clips.
 * Extracted from the public single-page bundle and kept readable for local maintenance.
 */
  (function (UA) {
    const Kq =
        UA.CatPose || (typeof require < "u" ? require("./pose.js") : null),
      { make: aV, DEG: B } = Kq,
      VA = Math.PI * 2,
      z = (q) => Math.sin(q * VA),
      rA = (q) => Math.cos(q * VA),
      aq = (q, V = 0, r = 1) => (q < V ? V : q > r ? r : q),
      qq = (q, V, r) => q + (V - q) * r,
      QA = (q, V, r) => ((r = aq((r - q) / (V - q))), r * r * (3 - 2 * r)),
      lA = (q) => q - Math.floor(q),
      $A = (q, V, r) => {
        const g = Math.abs(q - V) / r;
        return g >= 1 ? 0 : (1 + Math.cos(g * Math.PI)) / 2;
      },
      JA = (q, V, r, g) => QA(V, V + g, q) * (1 - QA(r - g, r, q)),
      OA = (q) => {
        const V = {};
        for (const r in q) V[r] = Object.assign({}, q[r]);
        return V;
      },
      jA = (q, V) => Kq.merge(OA(q), V),
      Gq = (q, V) => {
        for (const r in V) for (const g in V[r]) q[r][g] += V[r][g];
        return q;
      };
    function Iq(q, V = {}) {
      const r = q.length,
        g = q.map((P) => P[0]),
        C = Object.keys(q[0][1]),
        w = {};
      for (const P of C) {
        w[P] = {};
        for (const EA in q[0][1][P]) {
          const Z = q.map((nA) => nA[1][P][EA]),
            IA = [],
            zA = new Array(r).fill(0),
            rq = new Array(r).fill(0);
          for (let nA = 0; nA < r - 1; nA++)
            IA.push((Z[nA + 1] - Z[nA]) / (g[nA + 1] - g[nA]));
          for (let nA = 1; nA < r - 1; nA++) {
            if (q[nA][2] === "hit") {
              (zA[nA] = 2 * IA[nA - 1]), (rq[nA] = 0);
              continue;
            }
            if (IA[nA - 1] * IA[nA] > 0) {
              const vA = g[nA] - g[nA - 1],
                WA = g[nA + 1] - g[nA],
                jq = 2 * WA + vA,
                YA = WA + 2 * vA;
              zA[nA] = rq[nA] = (jq + YA) / (jq / IA[nA - 1] + YA / IA[nA]);
            }
          }
          w[P][EA] = { v: Z, mi: zA, mo: rq };
        }
      }
      const L = (P, EA) => {
        let Z = 0;
        for (; Z < r - 2 && EA >= g[Z + 1]; ) Z++;
        const IA = g[Z + 1] - g[Z],
          zA = aq((EA - g[Z]) / IA),
          rq = zA * zA,
          nA = rq * zA;
        return (
          (2 * nA - 3 * rq + 1) * P.v[Z] +
          (nA - 2 * rq + zA) * IA * P.mo[Z] +
          (3 * rq - 2 * nA) * P.v[Z + 1] +
          (nA - rq) * IA * P.mi[Z + 1]
        );
      };
      return (P) => {
        const EA = {};
        for (const Z of C) {
          const IA = V[Z] || 0,
            zA = IA
              ? aq(P - IA * QA(0, 3 * IA, P) * (1 - QA(1 - 3 * IA, 1, P)))
              : P;
          EA[Z] = {};
          for (const rq in w[Z]) EA[Z][rq] = L(w[Z][rq], zA);
        }
        return EA;
      };
    }
    const IV = (q) =>
        Kq.merge(
          aV({
            pelvis: { y: 28, z: -16.5 },
            chest: { y: 29.5, z: 14 },
            head: { y: 53, z: 23 },
          }),
          q || {},
        ),
      yq = IV({
        tail: { lift: 50 * B, curlUp: 55 * B, side: 0, curlSide: 0 },
      });
    function DV(q) {
      const V = OA(yq),
        r = 0.5 - 0.5 * rA(2 * q);
      (V.chest.y += 0.9 * r),
        (V.pelvis.y += 0.5 * r),
        (V.head.y += 1.4 * (0.5 - 0.5 * rA(2 * q - 0.08))),
        (V.head.x += 0.9 * z(q)),
        (V.head.yaw += 6 * B * $A(q, 0.62, 0.2)),
        (V.head.roll += 4 * B * $A(q, 0.62, 0.22)),
        (V.pelvis.x += 0.7 * z(q)),
        (V.chest.x += 0.7 * z(q)),
        (V.tail.side += 14 * B * z(q)),
        (V.tail.curlSide += 30 * B * z(q - 0.14)),
        (V.tail.curlUp += 8 * B * z(2 * q - 0.2)),
        (V.eyes.open = 1 - $A(q, 0.3, 0.035) - 0);
      const g = $A(q, 0.545, 0.022) + 0.7 * $A(q, 0.6, 0.022);
      return (V.earL.splay += 24 * B * g), (V.earL.pitch += 14 * B * g), V;
    }
    const Fq = DV(0),
      gq = { stride: 40, duty: 0.62 },
      Eq = { legBL: 0, legFL: 0.25, legBR: 0.5, legFR: 0.75 };
    function fA(q, V, r, g) {
      q = lA(q);
      const C = (V * r) / 2;
      if (q < r) return { z: C - V * q, y: 0, curl: 0, swing: 0 };
      const w = (q - r) / (1 - r),
        L = 1 - r,
        P = -V * L,
        EA = w * w,
        Z = EA * w,
        IA =
          (2 * Z - 3 * EA + 1) * -C +
          (Z - 2 * EA + w) * P +
          (3 * EA - 2 * Z) * C +
          (Z - EA) * P,
        zA = g * Math.pow(Math.sin(Math.PI * Math.pow(w, 0.85)), 1.25);
      return {
        z: IA,
        y: zA,
        curl: Math.pow(Math.sin(Math.PI * Math.pow(w, 0.7)), 2),
        swing: Math.sin(Math.PI * w),
      };
    }
    function eq(q) {
      const V = IV();
      for (const r in Eq) {
        const g = fA(q - Eq[r], gq.stride, gq.duty, r[3] === "F" ? 10.5 : 9),
          C = r[4] === "L" ? 1 : -1,
          w = V[r];
        (w.z += g.z),
          (w.y = g.y),
          (w.curl = 0.8 * g.curl),
          (w.x = C * (8.6 - 1.4 * g.swing));
      }
      return (
        (V.pelvis.y = 27.4 + 1.3 * rA(2 * q - 0.62)),
        (V.chest.y = 29 + 1.3 * rA(2 * q - 0.62 - 0.5)),
        (V.pelvis.x = 1.6 * rA(q - 0.31)),
        (V.chest.x = 1.4 * rA(q - 0.56)),
        (V.pelvis.roll = 6 * B * rA(q - 0.31)),
        (V.chest.roll = 5 * B * rA(q - 0.56)),
        (V.head.y = 52 + 1.2 * rA(2 * q - 1.28)),
        (V.head.z = 24.5 + 0.8 * rA(2 * q - 0.3)),
        (V.head.x = 1 * rA(q - 0.62)),
        (V.head.pitch = 3 * B + 2.2 * B * rA(2 * q - 0.2)),
        (V.head.roll = -2 * B * rA(q - 0.6)),
        (V.earL.pitch = V.earR.pitch = 5 * B + 3 * B * rA(2 * q - 0.45)),
        Object.assign(V.tail, {
          lift: 48 * B + 4 * B * rA(2 * q - 0.8),
          curlUp: 62 * B + 9 * B * rA(2 * q - 1.05),
          side: 12 * B * rA(q - 0.45),
          curlSide: 30 * B * rA(q - 0.68),
        }),
        V
      );
    }
    const iq = { stride: 100, duty: 0.27 },
      cq = { legBL: 0, legBR: 0.07, legFR: 0.43, legFL: 0.51 };
    function HA(q) {
      const V = IV(),
        r = rA(q - 0.36),
        g = 0.5 + 0.5 * rA(2 * q - 0.74);
      for (const C in cq) {
        const w = C[3] === "F",
          L = C[4] === "L" ? 1 : -1,
          P = fA(q - cq[C], iq.stride, iq.duty, w ? 13 : 12),
          EA = V[C];
        (EA.z = (w ? 22 : -16) + P.z),
          (EA.y = P.y),
          (EA.curl = 0.9 * P.curl),
          (EA.x = L * (w ? 7.5 : 9));
      }
      return (
        (V.pelvis.y = 26 + 4 * g + 4.5 * rA(q - 0.86)),
        (V.chest.y = 27 + 4 * g + 4 * rA(q - 0.3)),
        (V.pelvis.z = -16 - 4.5 * r),
        (V.chest.z = 14 + 5 * r),
        (V.head.y = 47 + 4 * g + 2.6 * rA(q - 0.36)),
        (V.head.z = 27 + 5 * r),
        (V.head.pitch = 7 * B - 6 * B * rA(q - 0.42)),
        (V.earL.pitch = V.earR.pitch = 18 * B + 7 * B * rA(q - 0.62)),
        (V.earL.splay = V.earR.splay = 6 * B),
        Object.assign(V.tail, {
          lift: 20 * B + 13 * B * rA(q - 0.16),
          curlUp: 12 * B + 28 * B * rA(q - 0.42),
          side: 5 * B * z(q),
          curlSide: 10 * B * z(q - 0.15),
          wave: 0.1,
          phase: -VA * q,
        }),
        (V.shadow.scale = 1 - 0.1 * g),
        (V.shadow.alpha = 1 - 0.15 * g),
        V
      );
    }
    const LA = aV({
      pelvis: { y: 14, z: -6 },
      chest: { y: 33, z: 3.5 },
      head: { y: 62.5, z: 12, yaw: 0.47, roll: 0.15, pitch: -0.04 },
      legFL: { x: 7.5, z: 18 },
      legFR: { x: -7.5, z: 18 },
      legBL: { x: 16, z: 8 },
      legBR: { x: -16, z: 8 },
      tail: { lift: 0, side: 2.35, curlUp: 0, curlSide: -2.1 },
    });
    function tA(q) {
      const V = OA(LA),
        r = 0.5 - 0.5 * rA(2 * q);
      (V.chest.y += 0.9 * r),
        (V.head.y += 1.3 * (0.5 - 0.5 * rA(2 * q - 0.08))),
        (V.head.x += 0.5 * z(q)),
        (V.head.roll += 3 * B * z(q)),
        (V.tail.curlSide += 16 * B * z(q - 0.1)),
        (V.tail.side += 4 * B * z(q)),
        (V.tail.curlUp += 14 * B * $A(q, 0.55, 0.13)),
        (V.eyes.open = 1 - $A(q, 0.4, 0.035));
      const g = $A(q, 0.7, 0.025);
      return (V.earR.splay += 22 * B * g), (V.earR.pitch += 12 * B * g), V;
    }
    function Qq(q) {
      const V = OA(LA),
        r = 0.5 - 0.5 * rA(2 * q);
      (V.chest.y += 0.8 * r),
        (V.head.y += 1.3 * (0.5 - 0.5 * rA(2 * q - 0.08)));
      const g = JA(q, 0.12, 0.46, 0.09),
        C = JA(q, 0.58, 0.92, 0.09);
      return (
        (V.head.roll += 9 * B * g - 8 * B * C),
        (V.head.x += 1.6 * g - 1.4 * C),
        (V.earL.splay += 5 * B * g),
        (V.earR.splay += 5 * B * C),
        (V.eyes.lookX = 0),
        (V.eyes.open = 1 - $A(q, 0.53, 0.03)),
        (V.tail.curlSide += 16 * B * z(q - 0.1)),
        (V.tail.side += 4 * B * z(q)),
        (V.spinner.alpha = 1),
        (V.spinner.phase = lA(0.75 + 4 * q)),
        V
      );
    }
    const wA = aV({
      pelvis: { x: 6, y: 12, z: -15 },
      chest: { x: -2, y: 12, z: 5 },
      head: { x: 4, y: 14, z: 22, yaw: 52 * B, pitch: 10 * B, roll: 14 * B },
      earL: { pitch: 8 * B, splay: 6 * B },
      earR: { pitch: 8 * B, splay: 4 * B },
      legFL: { x: 13, z: 9, curl: 1 },
      legFR: { x: -4, z: 16, curl: 1 },
      legBL: { x: 17, z: 1, curl: 0.6 },
      legBR: { x: -9, z: -10, curl: 0.6 },
      tail: { lift: -10 * B, side: 84 * B, curlUp: 0, curlSide: 140 * B },
      eyes: { open: 0 },
      shadow: { scale: 1.05 },
    });
    function Wq(q) {
      const V = OA(wA),
        r = 0.5 - 0.5 * rA(q);
      (V.root.squash = 1 + 0.035 * r),
        (V.chest.y += 1.3 * r),
        (V.pelvis.y += 1 * r),
        (V.head.y += 0.7 * (0.5 - 0.5 * rA(q - 0.08))),
        (V.tail.curlSide += 5 * B * r);
      const g = $A(q, 0.72, 0.03) + 0.6 * $A(q, 0.79, 0.03);
      return (
        (V.earL.splay += 14 * B * g), (V.fx.zzz = 1), (V.fx.phase = q), V
      );
    }
    const tV = Wq(0),
      fq = (() => {
        const q = jA(LA, { eyes: { open: 1 }, head: { pitch: 3 * B } }),
          V = jA(LA, {
            pelvis: { y: 11, z: -12 },
            chest: { y: 12, z: 6 },
            head: { y: 32, z: 16, pitch: 6 * B, yaw: 8 * B },
            legFL: { x: 8, z: 24 },
            legFR: { x: -8, z: 24 },
            legBL: { x: 13, z: -5 },
            legBR: { x: -12, z: -6 },
            tail: { side: 112 * B, curlSide: 0 },
            eyes: { open: 0.78 },
          }),
          r = jA(wA, {
            pelvis: { y: 13 },
            head: {
              y: 22,
              x: 5,
              z: 21,
              yaw: 36 * B,
              roll: 5 * B,
              pitch: 2 * B,
            },
            chest: { y: 13 },
            legFL: { z: 19, curl: 0.6 },
            legFR: { z: 19, curl: 0.6 },
            tail: { curlSide: 100 * B },
            eyes: { open: 0.08 },
          }),
          g = jA(tV, {
            root: { squash: 0.95 },
            head: { y: 13.2 },
            fx: { zzz: 0 },
          });
        return Iq(
          [
            [0, Fq],
            [0.26, q],
            [0.36, jA(q, { head: { y: 61 } })],
            [0.58, V],
            [0.78, r],
            [0.9, g],
            [1, tV],
          ],
          { tail: 0.05, earL: 0.03, earR: 0.03, head: 0.02 },
        );
      })();
    function Oq(q) {
      const V = fq(q);
      return (
        (V.eyes.open *= 1 - $A(q, 0.33, 0.045)),
        (V.legBL.y += 3.5 * $A(q, 0.12, 0.07)),
        (V.legBR.y += 3.5 * $A(q, 0.19, 0.07)),
        (V.legFL.y += 3 * $A(q, 0.43, 0.05)),
        (V.legFR.y += 3 * $A(q, 0.5, 0.05)),
        (V.fx.zzz = QA(0.92, 1, q)),
        (V.fx.phase = 0),
        V
      );
    }
    const wV = (() => {
      const q = jA(wA, {
          head: { y: 24, x: 8, yaw: 26 * B, roll: 4 * B, pitch: 0 },
          eyes: { open: 0.55 },
          fx: { zzz: 0 },
        }),
        V = jA(Fq, {
          pelvis: { y: 21, z: -14 },
          chest: { y: 19, z: 7 },
          head: { y: 40, z: 18, pitch: 4 * B },
          legFL: { z: 20 },
          legFR: { z: 20 },
          tail: { lift: 30 * B, side: 20 * B, curlSide: 30 * B },
          eyes: { open: 0.6 },
        }),
        r = jA(Fq, {
          pelvis: { y: 32, z: -18 },
          chest: { y: 13, z: 7 },
          head: { y: 27, z: 21, pitch: -8 * B },
          legFL: { x: 11, z: 38 },
          legFR: { x: -11, z: 38 },
          legBL: { x: 11, z: -18 },
          legBR: { x: -11, z: -18 },
          earL: { pitch: 13 * B, splay: 10 * B },
          earR: { pitch: 13 * B, splay: 10 * B },
          tail: { lift: 88 * B, curlUp: 55 * B },
          eyes: { open: 0 },
        }),
        g = jA(r, {
          pelvis: { y: 33.5, z: -19 },
          chest: { y: 11.5 },
          head: { y: 25, pitch: -14 * B },
          legFL: { z: 40 },
          legFR: { z: 40 },
          tail: { lift: 96 * B, curlUp: 40 * B },
        }),
        C = jA(Fq, {
          pelvis: { y: 27 },
          chest: { y: 31, z: 15 },
          head: { y: 55, z: 24, pitch: -3 * B },
          eyes: { open: 0.35 },
        });
      return Iq(
        [
          [0, tV],
          [0.13, q],
          [0.2, jA(q, { head: { y: 24.6 } })],
          [0.34, V],
          [0.46, r],
          [0.6, g],
          [0.74, C],
          [0.9, jA(Fq, {})],
          [1, Fq],
        ],
        { tail: 0.035, earL: 0.025, earR: 0.025 },
      );
    })();
    function _q(q) {
      const V = wV(q);
      (V.fx.zzz = 1 - QA(0, 0.09, q)),
        (V.fx.phase = 0),
        (V.legFL.y +=
          4 * $A(q, 0.27, 0.05) +
          3 * $A(q, 0.4, 0.05) +
          5 * $A(q, 0.66, 0.05)),
        (V.legFR.y +=
          4 * $A(q, 0.31, 0.05) +
          3 * $A(q, 0.43, 0.05) +
          5 * $A(q, 0.7, 0.05));
      const r = JA(q, 0.44, 0.62, 0.05) * Math.sin(q * 230);
      return (
        (V.tail.curlSide += 8 * B * r),
        iV(V, q, 0.76, 0.93, 3.5),
        (V.eyes.open *= 1 - $A(q, 0.17, 0.03)),
        V
      );
    }
    function iV(q, V, r, g, C) {
      if (V <= r || V >= g) return;
      const w = (V - r) / (g - r),
        L = Math.pow(Math.sin(Math.PI * w), 1.2),
        P = z(C * w),
        EA = z(C * w - 0.16);
      (q.head.roll += 15 * B * L * P),
        (q.head.yaw += 13 * B * L * P),
        (q.earL.splay += 20 * B * L * (0.6 - EA)),
        (q.earR.splay += 20 * B * L * (0.6 + EA)),
        (q.chest.roll += 4 * B * L * z(C * w - 0.1)),
        (q.tail.curlSide -= 14 * B * L * z(C * w - 0.3)),
        (q.eyes.open *= 1 - 0.95 * QA(0, 0.2, w) * (1 - QA(0.8, 1, w)));
    }
    const Tq = 0.4,
      gV = { x: 5, z: 40 };
    function uV(q) {
      const V = OA(q);
      for (const g of ["ear", "leg"])
        for (const C in q)
          if (C.startsWith(g) && C.endsWith("L")) {
            const w = C.slice(0, -1) + "R";
            (V[C] = Object.assign({}, q[w])),
              (V[w] = Object.assign({}, q[C]));
          }
      for (const g in V)
        for (const C of ["x", "yaw", "roll", "side", "curlSide", "lookX"])
          C in V[g] && (V[g][C] = -V[g][C] || 0);
      const r = V.fx.impactL;
      return (V.fx.impactL = V.fx.impactR), (V.fx.impactR = r), V;
    }
    const cA = (q, V) => {
        const r = V
          ? jA(q, {
              root: { yaw: 24 * B },
              pelvis: { x: 0, y: 21, z: -13 },
              chest: { x: -4, y: 36, z: 7, roll: 10 * B },
              head: {
                x: -9,
                y: 57,
                z: 14,
                yaw: 2 * B,
                pitch: 2 * B,
                roll: -16 * B,
              },
              legFL: { x: 38, y: 55, z: 10, curl: 0.1 },
            })
          : jA(q, {
              root: { yaw: 0 },
              pelvis: { x: 0, y: 21, z: -15 },
              chest: { x: -4, y: 36, z: 2, roll: 10 * B },
              head: {
                x: -9,
                y: 57,
                z: 6,
                yaw: 4 * B,
                pitch: 2 * B,
                roll: -14 * B,
              },
              legFL: { x: 27, y: 47, z: 26, curl: 0.15 },
            });
        Kq.merge(r, {
          legFR: { z: 16 },
          earL: { pitch: 10 * B },
          earR: { pitch: 10 * B },
          tail: { side: -10 * B, curlSide: -24 * B },
        });
        const g = jA(q, {
            pelvis: { x: 0, y: 26.5, z: -12 },
            chest: { x: 2, y: 20.5, z: 18, roll: 7 * B },
            head: {
              x: 0,
              y: 39,
              z: 25,
              yaw: 6 * B,
              pitch: 14 * B,
              roll: 5 * B,
            },
            legFL: { x: gV.x, y: 0, z: gV.z, curl: 0 },
            legFR: { z: 16 },
            earL: { pitch: 24 * B, splay: 6 * B },
            earR: { pitch: 24 * B, splay: 6 * B },
            tail: { lift: 60 * B, side: 4 * B, curlSide: 4 * B },
          }),
          C = jA(g, {
            chest: { y: 19.8 },
            head: { y: 38 },
            legFL: { z: gV.z + 0.6 },
          }),
          w = jA(q, {
            chest: { y: 28, z: 14.5 },
            head: { y: 50, z: 23.5, pitch: 4 * B },
            legFL: { x: 9, y: 7, z: 25, curl: 0.5 },
          });
        return Iq(
          [
            [0, q],
            [0.24, r],
            [Tq, g, "hit"],
            [0.55, C],
            [0.76, w],
            [1, q],
          ],
          { tail: 0.07, earL: 0.03, earR: 0.03 },
        );
      },
      lq = (q) => {
        const V = cA(q, !0),
          r = cA(q, !1);
        return (g, C) => Kq.lerp(r(g), V(g), C);
      },
      _A = lq(Fq),
      SA = lq(uV(Fq)),
      ZA = -45 * B;
    function oA(q, V, r) {
      let g = (r > 0 ? _A : SA)(q, V);
      const C = Math.cos(g.root.yaw),
        w = Math.sin(g.root.yaw);
      for (const L of ["legFR", "legBL", "legBR"]) {
        const P = g[L],
          EA = P.x,
          Z = P.z;
        (P.x = EA * C - Z * w), (P.z = Z * C + EA * w);
      }
      return (
        (g.fx.impactL = q < Tq ? 0 : Math.pow(aq(1 - (q - Tq) / 0.36), 1.4)),
        q >= Tq && (g.fx.phase = q < 1 ? aq((q - Tq) / 0.36) : 0),
        r > 0 ? g : uV(g)
      );
    }
    const GA = (q, V) =>
        Math.max(
          QA(-0.6, 0.6, -V * Math.sin(q)),
          QA(-0.1, 0.6, -Math.cos(q)),
        ),
      kA = (q, V = ZA) => oA(q, GA(V, 1), 1),
      PA = (q, V = ZA) => oA(q, GA(V, -1), -1),
      Uq = (() => {
        const q = (L, P) =>
            jA(
              Fq,
              Object.assign(L, {
                legFL: P,
                legFR: Object.assign({}, P, { x: -P.x }),
              }),
            ),
          V = q(
            {
              pelvis: { y: 22, z: -15 },
              chest: { y: 25, z: 9 },
              head: { x: 0, y: 46, z: 19, pitch: 6 * B },
              earL: { pitch: 8 * B },
              earR: { pitch: 8 * B },
            },
            { x: 11, y: 4, z: 19, curl: 0.5 },
          ),
          r = q(
            {
              pelvis: { x: 0, y: 21, z: -13 },
              chest: { x: 0, y: 43, z: 0 },
              head: { x: 0, y: 65, z: 6, yaw: 0, pitch: -4 * B, roll: 0 },
              earL: { pitch: 10 * B, splay: 8 * B },
              earR: { pitch: 10 * B, splay: 8 * B },
              tail: { lift: 25 * B, curlUp: 50 * B, side: 0, curlSide: 0 },
              eyes: { open: 1.12 },
            },
            { x: 39, y: 58, z: 9, curl: 0.1 },
          ),
          g = q(
            {
              pelvis: { x: 0, y: 28, z: -11 },
              chest: { x: 0, y: 19.5, z: 18 },
              head: { x: 0, y: 37, z: 26, yaw: 0, pitch: 16 * B, roll: 0 },
              earL: { pitch: 28 * B, splay: 10 * B },
              earR: { pitch: 28 * B, splay: 10 * B },
              tail: { lift: 72 * B, side: 0, curlSide: 0 },
            },
            { x: 7.5, y: 0, z: gV.z, curl: 0 },
          ),
          C = jA(g, { chest: { y: 18.6 }, head: { y: 35.5 } }),
          w = q(
            {
              chest: { y: 28, z: 14.5 },
              head: { x: 0, y: 50, z: 23.5, pitch: 4 * B },
            },
            { x: 9.5, y: 6, z: 25, curl: 0.5 },
          );
        return Iq(
          [
            [0, Fq],
            [0.07, V],
            [0.27, r],
            [Tq, g, "hit"],
            [0.56, C],
            [0.78, w],
            [1, Fq],
          ],
          { tail: 0.07, earL: 0.03, earR: 0.03 },
        );
      })();
    function pq(q, V = ZA) {
      const r = Uq(q),
        g = -38 * B * Math.sin(V) * QA(0.04, 0.24, q) * (1 - QA(0.28, Tq, q));
      r.root.yaw += g;
      for (const C of ["legBL", "legBR"]) {
        const w = r[C],
          L = w.x,
          P = w.z;
        (w.x = L * Math.cos(g) - P * Math.sin(g)),
          (w.z = P * Math.cos(g) + L * Math.sin(g));
      }
      return (
        (r.fx.impactL = r.fx.impactR =
          q < Tq ? 0 : Math.pow(aq(1 - (q - Tq) / 0.36), 1.4)),
        q >= Tq && (r.fx.phase = q < 1 ? aq((q - Tq) / 0.36) : 0),
        r
      );
    }
    function Pq(q, V, r, g, C, w, L) {
      for (const P in L) {
        const EA = lA(V / r - L[P]),
          Z = q[P];
        let IA,
          zA = 0,
          rq = 0;
        if (EA < g) IA = r * (g / 2 - EA);
        else {
          const WA = (EA - g) / (1 - g);
          (IA = r * g * (QA(0, 1, WA) - 0.5)),
            (zA = Math.sin(Math.PI * WA)),
            (rq = zA * zA);
        }
        IA *= w;
        const nA = Z.x,
          vA = Z.z;
        (Z.x = nA * Math.cos(IA) + vA * Math.sin(IA)),
          (Z.z = vA * Math.cos(IA) - nA * Math.sin(IA)),
          (Z.y += C * w * zA),
          (Z.curl = Math.max(Z.curl, 0.9 * w * rq));
      }
    }
    const wq = { legFL: 0, legBR: 0.04, legFR: 0.5, legBL: 0.54 },
      Bq = (() => {
        const q = jA(Fq, {
            chest: { y: 27 },
            head: { y: 49, pitch: 6 * B },
            pelvis: { y: 26 },
            tail: { lift: 60 * B },
          }),
          V = jA(Fq, {
            chest: { y: 32, z: 14 },
            pelvis: { y: 29.5 },
            head: { y: 57, z: 22, pitch: -7 * B },
            tail: { lift: 90 * B, curlUp: 6 * B },
          });
        return Iq(
          [
            [0, Fq],
            [0.07, q],
            [0.17, V],
            [0.84, V],
            [0.93, jA(Fq, { chest: { y: 28.5 }, head: { y: 51 } })],
            [1, Fq],
          ],
          { tail: 0.03, earL: 0.02, earR: 0.02 },
        );
      })();
    function $q(q) {
      const V = Bq(q),
        r = JA(q, 0.07, 0.95, 0.1),
        g = aq((q - 0.09) / 0.8),
        C = 0.16,
        w =
          (VA *
            (g < C
              ? (g * g) / (2 * C)
              : g > 1 - C
                ? 1 - C - ((1 - g) * (1 - g)) / (2 * C)
                : g - C / 2)) /
          (1 - C);
      V.root.yaw = q >= 0.89 ? VA : w;
      const L = 6,
        P = (V.root.yaw / VA) * L;
      Pq(V, V.root.yaw, VA / L, 0.56, 12, JA(q, 0.08, 0.92, 0.07), wq);
      const EA = 0.5 - 0.5 * rA(2 * P - 0.05);
      return (
        (V.chest.y += 1.9 * r * EA),
        (V.pelvis.y += 1.6 * r * (0.5 - 0.5 * rA(2 * P - 0.12))),
        (V.head.y += 2 * r * (0.5 - 0.5 * rA(2 * P - 0.16))),
        (V.head.roll += 7 * B * r * z(P - 0.1)),
        (V.head.yaw += 14 * B * r),
        (V.chest.roll += 4 * B * r * z(P)),
        (V.pelvis.roll -= 4 * B * r * z(P)),
        (V.tail.wave += 0.1 * r),
        (V.tail.phase = -VA * 9 * q),
        (V.tail.curlSide +=
          9 * B * r * Math.sin(VA * 17 * q) -
          10 * B * r * JA(q, 0.1, 0.9, 0.15)),
        (V.eyes.happy = QA(0.09, 0.14, q) * (1 - QA(0.9, 0.95, q))),
        (V.fx.purr = r),
        (V.fx.hearts = JA(q, 0.16, 0.97, 0.1)),
        (V.fx.phase = q < 1 ? lA(q * 2) : 0),
        V
      );
    }
    const xq = { a: 0.05, b: 0.4, turns: 3 },
      RA = (() => {
        const V = (g) => Math.min(1, g / 0.14) * Math.pow(1 - g, 0.75),
          r = [0];
        for (let g = 0; g < 200; g++) r.push(r[g] + V((g + 0.5) / 200));
        return (g) => {
          const C = aq((g - xq.a) / (xq.b - xq.a)) * 200,
            w = Math.min(199, Math.floor(C));
          return (xq.turns * VA * qq(r[w], r[w + 1], C - w)) / r[200];
        };
      })(),
      rV = (() => {
        const q = {
            legFL: { x: 14, z: 19 },
            legFR: { x: -14, z: 19 },
            legBL: { x: 14, z: -19 },
            legBR: { x: -14, z: -19 },
          },
          V = jA(Fq, {
            root: { yaw: -26 * B },
            chest: { y: 22 },
            pelvis: { y: 21 },
            head: { y: 42, yaw: -14 * B },
            tail: { side: 20 * B, curlSide: 40 * B },
            earL: { pitch: 8 * B },
            earR: { pitch: 8 * B },
          }),
          r = jA(jA(Fq, q), {
            chest: { y: 26 },
            pelvis: { y: 24 },
            head: { y: 48, pitch: -2 * B },
            earL: { pitch: 8 * B, splay: 14 * B },
            earR: { pitch: 8 * B, splay: 14 * B },
            tail: {
              lift: 30 * B,
              curlUp: 10 * B,
              side: -25 * B,
              curlSide: -95 * B,
            },
            eyes: { dizzy: 0.7 },
          }),
          g = jA(jA(Fq, q), {
            root: { roll: -10 * B },
            chest: { x: 6, y: 24 },
            pelvis: { x: 3, y: 22 },
            head: { x: 12, y: 44, roll: -18 * B, pitch: 4 * B },
            tail: { lift: 45 * B, side: 25 * B, curlSide: 60 * B },
            eyes: { dizzy: 1 },
            legFR: { y: 9, x: -14, z: 21, curl: 0.3 },
            legBR: { y: 4 },
          }),
          C = jA(jA(Fq, q), {
            root: { roll: 13 * B, yaw: -10 * B },
            chest: { x: -6, y: 25 },
            pelvis: { x: -4, y: 22 },
            head: { x: -14, y: 45, roll: 20 * B, pitch: -6 * B },
            tail: { lift: 60 * B, side: -20 * B, curlSide: -50 * B },
            eyes: { dizzy: 1 },
            legFL: { y: 17, x: 18, z: 22, curl: 0.2 },
            legBL: { y: 9, x: 17 },
          }),
          w = jA(Fq, {
            root: { roll: 90 * B, yaw: -30 * B, x: 24, z: 6, y: 7 },
            chest: { y: 25, z: 11 },
            pelvis: { y: 25 },
            head: { x: -2, y: 38, z: 27, yaw: 8 * B, pitch: 40 * B },
            legFL: { x: 12, y: -6, z: 18 },
            legFR: { x: -6, y: -8, z: 23 },
            legBL: { x: 12, y: -6, z: -18 },
            legBR: { x: -6, y: -8, z: -23 },
            tail: {
              lift: 25 * B,
              side: -10 * B,
              curlUp: 25 * B,
              curlSide: 0,
            },
            eyes: { dizzy: 1 },
          }),
          L = jA(w, {
            root: { roll: 150 * B, yaw: -35 * B, x: 12, z: 9, y: 9 },
            head: { y: 34, yaw: -25 * B, pitch: 62 * B },
            legFL: { x: 24, y: -13, z: 13 },
            legFR: { x: -24, y: -9, z: 12 },
            legBL: { x: 26, y: -8, z: -22 },
            legBR: { x: -18, y: -13, z: -22 },
            tail: { side: 0, curlUp: -20 * B, curlSide: -55 * B },
          }),
          P = jA(L, {
            root: { roll: 162 * B, y: 13 },
            head: { pitch: 50 * B },
            legFL: { x: 28, y: -14, z: 18 },
            legBL: { x: 30, y: -8, z: -28 },
            legFR: { x: -23, y: -10 },
            legBR: { x: -21, y: -14 },
            tail: { curlUp: 20 * B },
          }),
          EA = jA(Fq, {
            root: { roll: 34 * B, yaw: -14 * B, x: 8, y: 3 },
            chest: { y: 18 },
            pelvis: { y: 17 },
            head: { x: 5, y: 37, z: 21, pitch: 14 * B, roll: -16 * B },
            eyes: { dizzy: 0.5 },
            legFL: { x: 15, z: 20 },
            legFR: { x: -6, z: 17 },
            legBL: { x: 14 },
            legBR: { x: -7 },
          }),
          Z = jA(jA(Fq, q), {
            chest: { y: 25 },
            pelvis: { y: 23.5 },
            head: { y: 46, pitch: 5 * B },
          });
        return Iq(
          [
            [0, Fq],
            [0.05, V],
            [0.13, r],
            [0.34, r],
            [0.43, g],
            [0.51, C],
            [0.57, w, "hit"],
            [0.61, P],
            [0.65, L],
            [0.82, L],
            [0.885, EA],
            [0.925, Z],
            [1, Fq],
          ],
          { tail: 0.02, earL: 0.012, earR: 0.012 },
        );
      })();
    function lV(q) {
      const V = q.root.x,
        r = q.root.z,
        g = Math.cos(q.root.roll),
        C = Math.sin(q.root.roll);
      q.root.x = q.root.z = 0;
      for (const w of [
        "pelvis",
        "chest",
        "head",
        "legFL",
        "legFR",
        "legBL",
        "legBR",
      ])
        (q[w].x += V * g), (q[w].y -= V * C), (q[w].z += r);
      return q;
    }
    function RV(q) {
      const V = lV(rV(q)),
        r = aq((q - xq.a) / (xq.b - xq.a)),
        g = RA(q),
        C = JA(q, 0.07, 0.43, 0.05);
      (V.root.yaw += g),
        Pq(V, g, VA * 0.42, 0.5, 12, C, wq),
        (V.root.x += 3.5 * C * z(g / VA)),
        (V.root.z += 3.5 * C * rA(g / VA)),
        (V.root.roll += 6 * B * C * z(r * 3)),
        (V.head.roll += 9 * B * C * z(r * 3 - 0.12));
      const w = JA(q, 0.64, 0.85, 0.05),
        L = (q - 0.64) / 0.115;
      return (
        (V.legFL.z += 3.5 * w * z(L)),
        (V.legBL.z += 3 * w * z(L - 0.3)),
        (V.legFR.z += 2 * w * z(L - 0.5)),
        (V.legBR.y += 2 * w * z(L - 0.2)),
        (V.head.roll += 7 * B * w * z(L * 0.5)),
        (V.tail.curlUp += 40 * B * $A(q, 0.745, 0.05)),
        (V.eyes.dizzy = QA(0.12, 0.2, q) * (1 - QA(0.885, 0.9, q))),
        iV(V, q, 0.885, 0.985, 3),
        (V.eyes.phase = q < 0.92 ? 3 * q * VA : 0),
        (V.fx.stars = QA(0.52, 0.6, q) * (1 - QA(0.85, 0.9, q))),
        (V.fx.phase = q < 0.95 ? lA(q * 3) : 0),
        V
      );
    }
    function eV(q, V) {
      const r = aq(V / 34),
        g = 0.5 - 0.5 * rA(2 * q),
        C = 0.5 - 0.5 * rA(q),
        w = jA(Fq, {
          pelvis: { x: 0, y: 32 - 2 * r, z: -20 - 1.5 * C },
          chest: { x: 0, y: 15.5 + 8 * r + 0.6 * g, z: 11 - C },
          head: {
            x: 0,
            y: 32 + 27 * r + 0.8 * g,
            z: 21 - 9 * r - C,
            yaw: 0,
            roll: 3 * B * z(q),
            pitch: (4 - 2 * r) * B,
          },
          earL: { pitch: 14 * B, splay: 8 * B },
          earR: { pitch: 14 * B, splay: 8 * B },
          tail: {
            lift: 74 * B,
            curlUp: 34 * B,
            side: 12 * B * z(q),
            curlSide: 34 * B * z(q - 0.14),
          },
        });
      for (const L of [1, -1]) {
        const P = w[L > 0 ? "legFL" : "legFR"],
          EA = w[L > 0 ? "legBL" : "legBR"];
        (P.x = L * (6.5 - r)),
          (P.y = V),
          (P.z = gV.z),
          (P.curl = 0),
          (EA.z = -22);
      }
      return (w.eyes.open = 1 - $A(q, 0.5, 0.05)), w;
    }
    const MV = (q) => eV(q, 0),
      M = {
        pelvis: { y: -1.5 },
        chest: { y: 3, z: 1.5 },
        head: { y: 6, z: 3, pitch: -19 * B },
        earL: { pitch: 20 * B, splay: 16 * B },
        earR: { pitch: 20 * B, splay: 16 * B },
        tail: { lift: 16 * B, curlUp: -22 * B },
      },
      _ = { up: 0.17, down: 0.72, end: 0.95 },
      hA = (q) =>
        QA(0.03, _.up, q) * (1 - QA(_.down, _.end, q)) -
        0.16 * $A(q, 0.03, 0.05);
    function d(q, V, r, g) {
      const C = V * (0.6 + 0.4 * r),
        w = aq(V),
        L = Math.max(0, V) * r;
      for (const P in M) for (const EA in M[P]) q[P][EA] += M[P][EA] * C;
      return (
        (q.mouth.open = Math.max(
          q.mouth.open,
          w * (0.62 + 0.38 * r) * (1 + 0.07 * Math.sin(g * 41)),
        )),
        (q.head.x += 0.5 * L * Math.sin(g * 67)),
        (q.head.roll += 1.6 * B * L * Math.sin(g * 53)),
        (q.eyes.happy = Math.max(q.eyes.happy, QA(0.3, 0.7, V))),
        (q.fx.meow = Math.max(q.fx.meow, w)),
        (q.fx.loud = r),
        (q.fx.boil = Math.floor(g * 7) % 3),
        q
      );
    }
    function DA(q) {
      return d(OA(Fq), hA(q), 1, q * 1.1);
    }
    const n = aV({
      root: { pivotY: 22 },
      pelvis: { y: 18, z: -10 },
      chest: { y: 26, z: 0 },
      head: { y: 21, z: 14, pitch: 32 * B },
      legFL: { x: 7, y: 3, z: 6, curl: 1 },
      legFR: { x: -7, y: 3, z: 6, curl: 1 },
      legBL: { x: 9, y: 2, z: -2, curl: 1 },
      legBR: { x: -9, y: 2, z: -2, curl: 1 },
      tail: { lift: -115 * B, curlUp: -120 * B, ground: 0 },
    });
    function Y(q) {
      const V = OA(n),
        r = VA * q;
      V.root.pitch = r;
      const g = Math.pow(0.5 + 0.5 * Math.cos(r - 130 * B), 1.5);
      return (
        (V.earL.pitch = V.earR.pitch = (10 + 85 * g) * B),
        (V.root.y = 2 * g),
        (V.shadow.scale = 1 - 0.06 * g),
        V
      );
    }
    const s = {
        idle: { label: "Idle", duration: 4, loop: !0, frames: 32, pose: DV },
        walk: {
          label: "Walk",
          duration: 0.72,
          loop: !0,
          frames: 16,
          pose: eq,
          strideLength: gq.stride,
        },
        run: {
          label: "Run",
          duration: 0.44,
          loop: !0,
          frames: 12,
          pose: HA,
          strideLength: iq.stride,
        },
        sit: { label: "Sit", duration: 4, loop: !0, frames: 32, pose: tA },
        loading: {
          label: "Loading",
          duration: 3.2,
          loop: !0,
          frames: 32,
          pose: Qq,
        },
        lieDown: {
          label: "Lie down",
          duration: 2.1,
          loop: !1,
          frames: 32,
          pose: Oq,
          next: "sleep",
        },
        sleep: {
          label: "Sleep",
          duration: 3.6,
          loop: !0,
          frames: 32,
          pose: Wq,
        },
        wake: {
          label: "Wake up",
          duration: 2.8,
          loop: !1,
          frames: 42,
          pose: _q,
          next: "idle",
        },
        pawLeft: {
          label: "Left paw",
          duration: 0.42,
          loop: !1,
          frames: 16,
          pose: kA,
          next: "idle",
          hit: Tq,
          reach: { x: gV.x, z: gV.z },
        },
        pawRight: {
          label: "Right paw",
          duration: 0.42,
          loop: !1,
          frames: 16,
          pose: PA,
          next: "idle",
          hit: Tq,
          reach: { x: -gV.x, z: gV.z },
        },
        pawBoth: {
          label: "Both paws",
          duration: 0.52,
          loop: !1,
          frames: 20,
          pose: pq,
          next: "idle",
          hit: Tq,
          reach: { x: 0, z: gV.z },
        },
        spinFall: {
          label: "Spin and fall",
          duration: 3.6,
          loop: !1,
          frames: 48,
          pose: RV,
          next: "idle",
        },
        purr360: {
          label: "Purr and turn",
          duration: 2.6,
          loop: !1,
          frames: 40,
          pose: $q,
          next: "idle",
        },
        stretch: {
          label: "Stretch",
          duration: 2.8,
          loop: !0,
          frames: 24,
          pose: MV,
        },
        meow: {
          label: "Meow",
          duration: 1.1,
          loop: !1,
          frames: 28,
          pose: DA,
          next: "idle",
        },
        roll: {
          label: "Roll",
          duration: 0.64,
          loop: !0,
          frames: 24,
          pose: Y,
        },
      },
      t = {};
    let l = "cat";
    for (const q in s) {
      const V = s[q].pose;
      s[q].pose = (r, g) => {
        const C = t[l] && t[l][q];
        return C ? C(r, g, V) : V(r, g);
      };
    }
    (UA.CatClips = {
      own: t,
      get animal() {
        return l;
      },
      set animal(q) {
        l = q;
      },
      tools: {
        sin: z,
        cos: rA,
        clamp: aq,
        mix: qq,
        ss: QA,
        frac: lA,
        bump: $A,
        win: JA,
        clone: OA,
        over: jA,
        add: Gq,
        seq: Iq,
        DEG: B,
        TAU: VA,
      },
      clips: s,
      scream: d,
      meowAt: hA,
      MEOW: _,
      stretchAt: eV,
      names: Object.keys(s),
      strideLength: { walk: gq.stride, run: iq.stride },
    }),
      typeof module < "u" && (module.exports = UA.CatClips);
  })(typeof globalThis < "u" ? globalThis : window);
