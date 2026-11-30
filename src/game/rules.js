// The game uses fixed lane rows, so player movement and hazard timing stay
// predictable even when the browser's rendered frame rate changes.
export const GAP = 1.2;
export const END = 32 * GAP;
export const AR_GAP = 1.6;
export const HALF_WIDTH = 2.4;
export const RADIUS = 0.16;
export const STEP = 1 / 72;

const PERIOD = 11;

// Keep a moving object within one repeating strip of road or river.
export function wrap(value) {
  return ((value + PERIOD / 2) % PERIOD + PERIOD) % PERIOD - PERIOD / 2;
}

// Test the player's vertical capsule against a box-shaped vehicle or hazard.
function capsuleBox(x, z, bottom, top, cx, cz, halfX, halfZ, low, high) {
  const dx = Math.max(0, Math.abs(x - cx) - halfX);
  const dz = Math.max(0, Math.abs(z - cz) - halfZ);
  const radius = Math.min(RADIUS, (top - bottom) * 0.5);
  const dy = Math.max(0, low - (top - radius), bottom + radius - high);
  return dx * dx + dy * dy + dz * dz < radius * radius;
}

export class Run {
  constructor(seed = Math.floor(Math.random() * 0x7fffffff)) {
    this.seed = seed;
    this.lanes = [];
    this.reset();
  }

  reset(gap = this.gap ?? GAP) {
    // Select the spacing for this mode and create enough rows to reach END.
    this.gap = gap;
    const rows = Math.round(END / gap) + 1;
    if (this.lanes.length !== rows) {
      this.lanes = Array.from({ length: rows }, () => ({}));
    }

    // Return all run state to its starting values before regenerating lanes.
    this.furthest = 0;
    this.coins = 0;
    this.t = 0;
    this.phase = 'start';
    this.message = '';
    this.air = 0;
    this.velocity = 0;
    this.event = '';
    this.contact = -1;
    this.x = 0;
    this.z = 0;
    this.height = 1.52;
    this.rest = 1.52;
    this.motion = 0;

    // Derive every lane's random choices from its index and the run seed.
    // Reusing the same seed therefore makes the course reproducible.
    for (let i = 0; i < this.lanes.length; i++) {
      const lane = this.lanes[i];
      const section = Math.floor(i / 4);
      const random = (salt) => {
        let value = (this.seed + i * 374761393 + salt * 668265263) | 0;
        value = Math.imul(value ^ (value >>> 13), 1274126177);
        return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
      };

      lane.z = i * this.gap;
      lane.kind = i % 4 === 0 ? 'safe' : i % 4 === 2 ? 'river' : random(1) < 0.24 ? 'river' : 'road';
      lane.speed = lane.kind === 'river'
        ? (random(2) < 0.5 ? -1 : 1) * (0.38 + random(3) * 0.20)
        : (random(2) < 0.5 ? -1 : 1) * (0.95 + random(3) * 0.65) * (1 + Math.min(section, 10) * 0.018);
      lane.count = lane.kind === 'road' ? (random(4) < 0.38 ? 3 : 2) : 3;
      lane.seed = random(5) * PERIOD;
      lane.coin = lane.kind === 'safe' && i > 0 && i < this.lanes.length - 1;
      lane.coinX = random(6) < 0.5 ? -0.85 : 0.85;

      // Spikes appear only on later rivers with four logs, leaving several
      // plain logs available as safer options.
      if (lane.kind === 'river') lane.count = random(8) < 0.5 ? 3 : 4;
      lane.spiked = lane.kind === 'river' && section >= 2 && lane.count === 4 && random(7) < 0.5
        ? Math.floor(random(9) * 4)
        : -1;
    }
  }

  get score() {
    return this.furthest + this.coins;
  }

  moverCount(lane) {
    return lane.count;
  }

  // Spread movers evenly around the repeating strip, then advance them by time.
  mover(lane, slot) {
    return wrap(lane.seed + slot * PERIOD / lane.count + this.t * lane.speed);
  }

  width(lane, slot) {
    return lane.kind === 'river' ? (lane.count === 4 ? 2.20 : 2.75) : slot === 1 ? 2.45 : 1.78;
  }

  hop() {
    if (this.phase === 'play' && this.air === 0) this.velocity = 3.2;
  }

  begin() {
    this.phase = 'play';
    this.rest = this.height;
  }

  die(reason) {
    this.phase = 'dead';
    this.message = reason;
    this.event = 'dead';
  }

  tick(x, z, height, dt, carry = false) {
    this.event = '';
    if (this.phase !== 'play') return;

    // In desktop practice, carry the player with the log they are standing on.
    if (carry && this.contact >= 0) x += this.lanes[this.contact].speed * dt;

    this.contact = -1;
    this.t += dt;
    this.motion += Math.hypot(x - this.x, z - this.z);
    this.x = x;
    this.z = z;
    this.height = height;

    // Integrate the hop before checking the player's current lane and height.
    this.velocity -= 9.8 * dt;
    this.air = Math.max(0, this.air + this.velocity * dt);
    if (this.air === 0) this.velocity = 0;
    const lift = Math.max(this.air, height - this.rest, 0);

    // Leaving the bounded course ends the run before lane collisions are tested.
    if (Math.abs(x) > HALF_WIDTH + 0.18 || z < -0.65 || z > END + 0.65) {
      this.die('Outside the crossing');
      return;
    }

    const row = Math.min(this.lanes.length - 1, Math.max(0, Math.round(z / this.gap)));
    const lane = this.lanes[row];
    const head = Math.max(lift + 0.32, height + this.air);

    // Vehicles collide with the head-and-body capsule while the player is in a road row.
    if (lane.kind === 'road' && Math.abs(z - lane.z) < 0.33 + RADIUS) {
      for (let slot = 0; slot < lane.count; slot++) {
        const collides = capsuleBox(
          x, z, lift, head, this.mover(lane, slot), lane.z,
          this.width(lane, slot) / 2, 0.33, 0, slot === 1 ? 1.31 : 0.86,
        );
        if (collides) {
          this.die('Traffic collision');
          return;
        }
      }
    }

    // On a river row, the player must land on a safe log or the run ends.
    if (lane.kind === 'river' && Math.abs(z - lane.z) < 0.48 && lift < 0.09) {
      for (let slot = 0; slot < lane.count; slot++) {
        if (Math.abs(x - this.mover(lane, slot)) < this.width(lane, slot) / 2) {
          if (lane.spiked === slot) {
            this.die('Spiked log');
            return;
          }
          this.contact = row;
          break;
        }
      }
      if (this.contact < 0) {
        this.die('Missed the log');
        return;
      }
    }

    // A collected coin is disabled immediately, preventing repeat collection.
    if (lane.coin && Math.hypot(x - lane.coinX, z - lane.z) < 0.38) {
      lane.coin = false;
      this.coins++;
      this.event = 'coin';
    }

    this.furthest = Math.max(this.furthest, row);
    if (row === this.lanes.length - 1 && Math.abs(z - END) < 0.22) {
      this.phase = 'won';
      this.event = 'win';
      this.message = 'Course complete';
    }
  }
}
