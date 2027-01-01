import test from 'node:test';
import assert from 'node:assert/strict';
import { REAL_VEHICLES } from './realCars.js';

// A body drawn inside out shows the far side through the near one: the triangles must enclose a positive volume.
test('every vehicle stands on the road and its skin faces outwards', () => {
  for (const [name, make] of Object.entries(REAL_VEHICLES)) {
    const { body } = make();
    const p = body.attributes.position.array;
    let volume = 0;
    for (let i = 0; i < p.length; i += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = p.subarray(i, i + 9);
      volume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
    }
    assert.ok(volume > 0.05, `${name}: ${volume}`);
    assert.ok(Math.abs(body.boundingBox.min.y) < 0.02, `${name} at ${body.boundingBox.min.y}`);
  }
});
