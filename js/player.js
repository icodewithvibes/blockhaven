// Local player: movement, collision, swimming, flying, sneaking, fall damage.
import * as THREE from '../vendor/three.module.min.js';
import { B, SOLID, IS_LADDER } from './blocks.js';
import { speedsterMove } from './speedforce.js';

const HALF = 0.3, EPS = 1e-4;

export class Player {
  constructor() {
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.onGround = false; this.flying = false; this.sneak = false; this.sprint = false;
    this.inWater = false; this.headInWater = false;
    this.health = 20; this.maxFallY = null; this.walkDist = 0; this.speed = 0; this.moveYaw = 0;
    this.lastStepDist = 0; this.onDamage = null; this.onStep = null;
    this.runSpeed = null; this.flySpeed = null; this.waterWalk = false; this.canFly = false; this.autoStep = false; this.noFall = false;
    // Hero physics: walk through walls, cling to walls, keep momentum in the air, glide, change size, swim fast.
    this.phase = false; this.climb = false; this.ballistic = false; this.glide = false; this.sizeMul = 1; this.swimBoost = false; this.onWall = false;
  }
  get height() { return (this.sneak && !this.flying ? 1.5 : 1.8) * this.sizeMul; }
  get eye() { return (this.sneak && !this.flying ? 1.27 : 1.62) * this.sizeMul; }
  get half() { return HALF * Math.min(1, Math.max(0.4, this.sizeMul)); }

  collides(world, x, y, z, h = this.height) {
    const hw = this.half;
    const x0 = Math.floor(x - hw), x1 = Math.floor(x + hw - EPS);
    const y0 = Math.floor(y), y1 = Math.floor(y + h - EPS);
    const z0 = Math.floor(z - hw), z1 = Math.floor(z + hw - EPS);
    for (let yy = y0; yy <= y1; yy++) for (let zz = z0; zz <= z1; zz++) for (let xx = x0; xx <= x1; xx++)
    { const id = world.getBlock(xx, yy, zz); if (SOLID[id] || (this.waterWalk && id === B.WATER && yy + 1 <= y + 0.05 && this.speed > 7 && world.getBlock(xx, yy + 1, zz) !== B.WATER)) return true; }
    return false;
  }
  // Inside a ladder's cell (feet or chest height)?
  onLadderAt(world) {
    const p = this.pos, hw = this.half * 0.8;
    for (const yy of [p.y + 0.15, p.y + 1.1]) for (const [dx, dz] of [[0, 0], [-hw, -hw], [hw, -hw], [-hw, hw], [hw, hw]])
      if (IS_LADDER(world.getBlock(Math.floor(p.x + dx), Math.floor(yy), Math.floor(p.z + dz)))) return true;
    return false;
  }
  supported(world, x, z) {
    const y = Math.floor(this.pos.y - 0.05);
    const x0 = Math.floor(x - HALF), x1 = Math.floor(x + HALF - EPS), z0 = Math.floor(z - HALF), z1 = Math.floor(z + HALF - EPS);
    for (let zz = z0; zz <= z1; zz++) for (let xx = x0; xx <= x1; xx++) if (world.isSolid(xx, y, zz)) return true;
    return false;
  }

  moveAxis(world, a, amt) {
    if (amt === 0) return false;
    const p = this.pos, old = p[a];
    p[a] += amt;
    if (this.phase && a !== 'y') return false; // vibrating through solid matter
    if (!this.collides(world, p.x, p.y, p.z)) return false;
    if (a !== 'y' && this.autoStep && this.onGround && !this.collides(world, p.x, p.y + 1.01, p.z)) { p.y += 1.01; return false; }
    const h = this.height;
    if (a === 'y') p.y = amt < 0 ? Math.floor(p.y) + 1 : Math.floor(p.y + h) - h - EPS;
    else if (amt > 0) p[a] = Math.floor(p[a] + this.half) - this.half - EPS;
    else p[a] = Math.floor(p[a] - this.half) + 1 + this.half + EPS;
    if (this.collides(world, p.x, p.y, p.z)) p[a] = old;
    return true;
  }

  update(dt, world, input, survival) {
    const p = this.pos, v = this.vel;
    const feet = world.getBlock(Math.floor(p.x), Math.floor(p.y + 0.4), Math.floor(p.z));
    this.inWater = feet === B.WATER;
    this.headInWater = world.getBlock(Math.floor(p.x), Math.floor(p.y + this.eye), Math.floor(p.z)) === B.WATER;
    this.sneak = input.sneak && !this.flying;

    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let wx = fx * input.fwd + rx * input.strafe, wz = fz * input.fwd + rz * input.strafe;
    const wl = Math.hypot(wx, wz);
    // Keys give full speed; a joystick (controller or touch) gives a speed that follows how far it's pushed.
    if (wl > 1) { wx /= wl; wz /= wl; }
    if (input.fwd < 0.5 || this.sneak) this.sprint = false; else if (input.sprint) this.sprint = true; // easing off the stick drops back to a walk

    let speed;
    if (this.flying) speed = this.flySpeed ? this.flySpeed[this.sprint ? 1 : 0] : this.sprint ? 21 : 10.9;
    else if (this.inWater) speed = this.swimBoost ? 13 : 2.6;
    else if (this.sneak) speed = 1.3;
    else if (this.runSpeed) speed = this.runSpeed[this.sprint ? 1 : 0];
    else speed = this.sprint ? 5.6 : 4.3;
    if (this.sizeMul < 0.6 && !this.flying) speed *= 0.8; else if (this.sizeMul > 1.5) speed *= 1.6;
    const webbed = world.getBlock(Math.floor(p.x), Math.floor(p.y + 0.4), Math.floor(p.z)) === B.WEB || world.getBlock(Math.floor(p.x), Math.floor(p.y + 1.4), Math.floor(p.z)) === B.WEB;
    if (webbed) speed *= 0.2;
    // Touching a wall? (for wall-crawling)
    const hw2 = this.half + 0.12;
    this.onLadder = !this.flying && !this.inWater && this.onLadderAt(world);
    this.onWall = this.climb && !this.flying && (this.collides(world, p.x + hw2 - this.half, p.y + 0.1, p.z, 1) || this.collides(world, p.x - hw2 + this.half, p.y + 0.1, p.z, 1) || this.collides(world, p.x, p.y + 0.1, p.z + hw2 - this.half, 1) || this.collides(world, p.x, p.y + 0.1, p.z - hw2 + this.half, 1));

    if (this.flying) {
      // Flight with weight: you speed up and coast to a stop instead of snapping, the same at any frame rate.
      // Heroes fly where they look (pull up to climb, look down to dive) and climb as fast as their flight allows.
      const hero = !!this.flySpeed, up = (input.jump ? 1 : 0) - (input.sneak ? 1 : 0);
      let tx = wx * speed, tz = wz * speed, ty = up * (hero ? Math.max(10, speed * 0.75) : this.sprint ? 12 : 8.5);
      if (hero && input.fwd > 0.1) {
        const cp = Math.cos(this.pitch), f = Math.min(1, input.fwd);
        tx = (fx * cp * f + rx * input.strafe) * speed; tz = (fz * cp * f + rz * input.strafe) * speed;
        ty += Math.sin(this.pitch) * f * speed;
      }
      const going = tx * tx + tz * tz > 0.01, rate = hero ? (going ? 3.4 : 3.8) : (going ? 7.5 : 6);
      const k = 1 - Math.exp(-rate * dt), ky = 1 - Math.exp(-(up ? rate * 1.2 : rate) * dt);
      v.x += (tx - v.x) * k; v.z += (tz - v.z) * k; v.y += (ty - v.y) * ky;
    } else if (this.swimBoost && this.inWater) {
      // Swim like a fish: move along the look direction.
      const k = Math.min(1, dt * 4), cp = Math.cos(this.pitch);
      const lx = fx * cp, lz = fz * cp, ly = Math.sin(this.pitch);
      const f = Math.max(0, Math.min(1, input.fwd));
      v.x += ((lx * f + rx * input.strafe * 0.6) * speed - v.x) * k; v.z += ((lz * f + rz * input.strafe * 0.6) * speed - v.z) * k;
      v.y += ((ly * f * speed) + (input.jump ? 6 : 0) - (input.sneak ? 6 : 0) - v.y) * k;
    } else if (this.ballistic && !this.onGround) {
      // Swinging / leaping: keep momentum, light steering only.
      v.x += wx * 7 * dt; v.z += wz * 7 * dt;
      v.y -= 28 * (this.gravMul ?? 1) * dt; if (v.y < -60) v.y = -60;
    } else {
      const under = world.getBlock(Math.floor(p.x), Math.floor(p.y - 0.1), Math.floor(p.z));
      const acc = this.onGround ? (under === B.ICE ? 1.6 : this.runSpeed ? 9 : 14) : this.inWater ? 6 : this.runSpeed ? 5 : 2.5;
      const k = Math.min(1, acc * dt);
      if (this.speedster && !this.inWater && !this.onWall) speedsterMove(this, dt, wx, wz, speed); // momentum, grip-limited turns, braking slides
      else { v.x += (wx * speed - v.x) * k; v.z += (wz * speed - v.z) * k; this.skid = 0; }
      if (this.inWater) {
        // Nearly weightless under the surface; swim up/down the way you look (handy on a stick or touch), jump rises, sneak dives.
        v.y -= (this.headInWater && !input.sneak ? 2.5 : 9) * dt; v.y *= Math.max(0, 1 - dt * 2.5);
        const look = Math.sin(this.pitch) * Math.max(0, input.fwd);
        if (input.jump) v.y = Math.min(v.y + 26 * dt, 3.6);
        else if (Math.abs(look) > 0.15 && this.headInWater) v.y += (look * 3.2 - v.y) * Math.min(1, dt * 3);
        if (input.sneak) v.y = Math.max(v.y - 10 * dt, -3.5);
        if (v.y < -3.5) v.y = -3.5;
      } else {
        v.y -= 28 * (this.gravMul ?? 1) * dt; if (v.y < -55) v.y = -55;
        if (input.jump && this.onGround) { v.y = 8.6 * Math.sqrt(Math.max(0.5, this.sizeMul)); this.onGround = false; }
        if (this.onWall) { v.y = input.jump || input.fwd > 0 ? (this.climbV || 5) : input.sneak ? -3 : 0; }
        // Ladders: forward or jump climbs, sneak holds on, otherwise slide down slowly.
        else if (this.onLadder) { v.y = input.jump || input.fwd > 0 ? 3.4 : input.sneak ? 0 : Math.max(v.y, -2.4); }
        if (this.glide && !this.onGround && input.jump && v.y < 0) { v.y = Math.max(v.y, -2.2); v.x += fx * 9 * dt; v.z += fz * 9 * dt; const hs = Math.hypot(v.x, v.z); if (hs > 14) { v.x *= 14 / hs; v.z *= 14 / hs; } }
        if (webbed) v.y = Math.max(v.y, -2);
      }
    }

    // Dodging (js/combat.js): the dodge sets the horizontal speed outright for its fraction of a second.
    if (this.dodgeT > 0 && this.dodgeV) { v.x = this.dodgeV.x; v.z = this.dodgeV.z; }
    // Swimming into a ledge (or a wall underwater) hops you up and out instead of leaving you stuck against it.
    const wet = this.inWater || world.getBlock(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)) === B.WATER;
    if (wet && !this.flying && this.wallBump && (input.fwd > 0.3 || input.jump || Math.abs(input.strafe) > 0.3)) v.y = Math.max(v.y, this.inWater ? 5.5 : 7.8);
    this.wallBump = false;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) * dt / 0.25));
    const sdt = dt / steps;
    const wasGround = this.onGround;
    let landed = false;
    const sx = p.x, sz = p.z;
    for (let i = 0; i < steps; i++) {
      const edge = this.sneak && wasGround;
      const ox = p.x;
      if (this.moveAxis(world, 'x', v.x * sdt)) { if (Math.abs(v.x) > 0.3) this.wallBump = true; v.x = 0; }
      if (edge && !this.supported(world, p.x, p.z)) { p.x = ox; v.x = 0; }
      const oz = p.z;
      if (this.moveAxis(world, 'z', v.z * sdt)) { if (Math.abs(v.z) > 0.3) this.wallBump = true; v.z = 0; }
      if (edge && !this.supported(world, p.x, p.z)) { p.z = oz; v.z = 0; }
      const vy = v.y * sdt;
      if (this.moveAxis(world, 'y', vy)) { if (vy < 0) landed = true; v.y = 0; }
    }
    // Speedsters hug the ground at speed: down a one-block dip the feet follow the terrain instead of launching off it.
    if (this.speedster && wasGround && !landed && !input.jump && v.y <= 0 && !this.flying && !this.inWater && !this.collides(world, p.x, p.y - 0.02, p.z) && this.collides(world, p.x, p.y - 1.1, p.z)) {
      const oy = p.y; if (this.moveAxis(world, 'y', -1.1)) { landed = true; v.y = 0; } else p.y = oy;
    }
    this.onGround = landed || (v.y <= 0 && this.collides(world, p.x, p.y - 0.02, p.z));
    if (this.onGround && this.flying) this.flying = false;
    if (this.onGround && !this.keepBallistic) this.ballistic = false;

    // Fall damage.
    if (this.onGround || this.inWater || this.flying || this.onWall || this.onLadder || (this.glide && v.y > -3)) {
      if (this.maxFallY !== null && survival && !this.inWater && !this.flying && !this.noFall && !this.onWall && !this.onLadder) {
        const fall = (this.maxFallY - p.y) * (this.gravMul ?? 1);
        if (fall > 3.5 && this.onDamage) this.onDamage(Math.floor(fall - 3));
      }
      this.maxFallY = null;
    } else {
      this.maxFallY = this.maxFallY === null ? p.y : Math.max(this.maxFallY, p.y);
    }

    const moved = Math.hypot(p.x - sx, p.z - sz);
    this.speed = moved / Math.max(dt, 1e-4);
    if (moved > 0.001) this.moveYaw = Math.atan2(-(p.x - sx), -(p.z - sz));
    if (this.onGround) {
      this.walkDist += moved;
      if (this.walkDist - this.lastStepDist > 1.7 && this.onStep) { this.lastStepDist = this.walkDist; this.onStep(); }
    }
  }
}
