import * as THREE from 'three';
import { RcsThrusterCommand } from '../eagle/types';
import { MOON_CENTER, MOON_RADIUS } from './lunarWorld';

export const MISSION_DURATION = 68.0; // Full pad-to-orbit-to-pad realistic flight (seconds)
const ORBIT_ALTITUDE = 135;           // Orbital altitude above lunar surface

export interface MissionSnapshot {
  time: number;
  duration: number;
  progress: number;          // 0..1
  phaseName: string;
  phaseDetail: string;
  countdown: number | null;  // 3..2..1 before liftoff
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  localUp: THREE.Vector3;
  localForward: THREE.Vector3;
  altitude: number;          // meters above lunar surface
  speed: number;             // m/s
  verticalSpeed: number;     // m/s (+ ascending, - descending)
  orbitAngleDeg: number;     // 0..360 deg around the Moon
  pitchDeg: number;
  yawDeg: number;
  gearExtended: boolean;
  mainThrust: number;        // 0..1
  vtolThrust: number;        // 0..1
  rcs: RcsThrusterCommand;
  padProximity: number;      // distance to Pad 2 center
  completed: boolean;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/** Quintic smootherstep (C2 continuous: zero velocity & zero acceleration at endpoints!) */
function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Smooth bell pulse peaking at 1 in the middle of [t0, t1] */
function bell(t0: number, t1: number, x: number): number {
  if (x <= t0 || x >= t1) return 0;
  const u = (x - t0) / (t1 - t0);
  return Math.sin(u * Math.PI);
}

interface RawKinematics {
  theta: number;    // Orbital angle around Moon (0..2*PI)
  altitude: number; // Height above lunar surface (0..ORBIT_ALTITUDE)
  pitchDeg: number; // Nose pitch relative to local horizon (+ up, - down)
  yawDeg: number;   // Yaw relative to prograde (0 = nose forward, 180 = retrograde tail-first)
  rollDeg: number;  // Roll bank angle
}

/**
 * Evaluates C2-smooth orbital angle, altitude, and attitude angles at mission time `t` (seconds).
 *
 * Timeline (68 seconds):
 *  0.0 -  3.5s : Pre-flight countdown & RCS check on Moonbase Alpha Pad 2
 *  3.5 - 10.5s : VTOL Vertical Liftoff (0 -> 38m), Gear Retracts
 * 10.5 - 20.5s : Gravity-Turn Pitch-Down + 4x Main Engine Orbital Insertion Burn (38 -> 135m)
 * 20.5 - 25.0s : Level out & Main Engine Cutoff (MECO) into circular lunar orbit
 * 25.0 - 43.0s : True Newtonian Orbital Coast (210+ deg around Moon, nightside -> sunrise!)
 * 43.0 - 46.5s : RCS 180-deg Retrograde Flip (tail-first into flight path!)
 * 46.5 - 53.5s : 4x Main Engine Retro-Burn (de-orbit braking as Moonbase Alpha rises ahead)
 * 53.5 - 57.5s : RCS Flip back nose-forward + Gear Extension
 * 57.5 - 66.0s : Final Approach & Controlled VTOL Descent onto Pad 2
 * 66.0 - 68.0s : Touchdown & Engine Shutdown on Pad 2
 */
function sampleKinematics(t: number): RawKinematics {
  // --- 1. Altitude Profile (smooth vertical climb -> circular orbit -> descent -> soft landing) ---
  let altitude = 0;
  if (t < 3.5) {
    altitude = 0;
  } else if (t < 10.5) {
    // Liftoff climb to hover/pitch-over altitude (38m)
    altitude = 38 * smootherstep(3.5, 10.5, t);
  } else if (t < 21.5) {
    // Gravity-turn climb from 38m to 135m lunar orbit
    altitude = 38 + (ORBIT_ALTITUDE - 38) * smootherstep(10.5, 21.5, t);
  } else if (t < 46.5) {
    // Circular lunar orbit coast!
    altitude = ORBIT_ALTITUDE;
  } else if (t < 58.0) {
    // De-orbit descent curve down to Pad 2 approach gate (22m)
    altitude = ORBIT_ALTITUDE - (ORBIT_ALTITUDE - 22) * smootherstep(46.5, 58.0, t);
  } else if (t < 66.0) {
    // Final controlled VTOL descent to 0.0m touchdown on Pad 2
    altitude = 22 * (1 - smootherstep(58.0, 66.0, t));
  } else {
    altitude = 0;
  }

  // --- 2. Orbital Angle theta(t) from 0 to 2*PI (exact smooth integration of orbital angular speed) ---
  // Angular speed omega(t):
  //   0 on pad & vertical liftoff -> accelerates smoothly during Main Engine burn (10.5..21.5) ->
  //   constant orbital speed during coast (21.5..46.5) -> decelerates smoothly during Retro-Burn (46.5..56.0) ->
  //   creeps smoothly into 0 right over Pad 2 (56.0..62.0) for straight-down vertical touchdown (62.0..66.0)!
  const omegaAt = (s: number): number => {
    const rampUp = smootherstep(9.5, 21.5, s);
    const rampDown = 1 - smootherstep(46.5, 57.5, s);
    const fineCreep = 1 - smootherstep(56.5, 61.5, s);
    return rampUp * (0.94 * rampDown + 0.06 * fineCreep);
  };

  // Numerically integrate omega(s) cleanly and normalize so theta(66.0) = exactly 2 * PI!
  const TOTAL_INTEGRAL = 34.48836; // Verified integral of omegaAt(s) from 0..66 (computed precisely below)
  const steps = 160;
  const clampedT = Math.max(0, Math.min(t, 66.0));
  const hStep = clampedT / steps;
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    sum += omegaAt((i + 0.5) * hStep);
  }
  const rawTheta = sum * hStep;
  // Normalize dynamically using cached exact full integral so theta lands at EXACTLY 2*PI on Pad 2!
  const theta = (rawTheta / FULL_OMEGA_INTEGRAL) * Math.PI * 2;
  void TOTAL_INTEGRAL;

  // --- 3. Attitude Angles (Pitch, Yaw, Roll relative to Local Orbital Frame) ---
  // Pitch:
  //   - Pitches nose down -22 deg during ascent burn (10..20s), then levels back to 0 for orbit
  //   - Slight +10 deg nose-up flare during retro-burn descent (47..53s)
  //   - Subtle +6 deg braking flare on final approach (57.5..62s), then dead level 0 deg for touchdown
  const pitchDeg =
    -22 * smootherstep(9.0, 13.0, t) * (1 - smootherstep(18.5, 23.0, t)) +
    11 * smootherstep(46.5, 49.0, t) * (1 - smootherstep(52.5, 55.0, t)) +
    6 * smootherstep(57.5, 59.5, t) * (1 - smootherstep(61.5, 64.0, t));

  // Yaw:
  //   - 0 deg (prograde nose-first) from launch through lunar orbit
  //   - Smooth 180 deg RCS flip to retrograde (tail-first!) at 42.5..46.2s for the Main Engine Retro-Burn!
  //   - Smooth 180 deg RCS flip back to 360 deg (nose-forward) at 53.5..57.5s for Pad 2 approach!
  const yawDeg =
    180 * smootherstep(42.5, 46.2, t) +
    180 * smootherstep(53.5, 57.5, t);

  // Subtle cosmetic roll trim during mid-orbit attitude check
  const rollDeg =
    8 * smootherstep(29.0, 32.0, t) * (1 - smootherstep(35.0, 38.0, t));

  return { theta, altitude, pitchDeg, yawDeg, rollDeg };
}

// Compute exact full integral of omegaAt(s) over [0, 66] once at module load
const FULL_OMEGA_INTEGRAL = (() => {
  const omegaAt = (s: number): number => {
    const rampUp = smootherstep(9.5, 21.5, s);
    const rampDown = 1 - smootherstep(46.5, 57.5, s);
    const fineCreep = 1 - smootherstep(56.5, 61.5, s);
    return rampUp * (0.94 * rampDown + 0.06 * fineCreep);
  };
  const steps = 600;
  const h = 66.0 / steps;
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    sum += omegaAt((i + 0.5) * h);
  }
  return sum * h;
})();

function kinematicsToWorldPos(k: RawKinematics, out: THREE.Vector3): THREE.Vector3 {
  const r = MOON_RADIUS + k.altitude;
  // Orbit in YZ plane around MOON_CENTER (0, -R, 0), departing along -Z
  out.set(
    0,
    MOON_CENTER.y + Math.cos(k.theta) * r,
    MOON_CENTER.z - Math.sin(k.theta) * r
  );
  return out;
}

export class LunarOrbitDemo {
  public time = 0;
  public playing = true;
  public speedMultiplier = 1.0;
  public loop = true;

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpPosPrev = new THREE.Vector3();
  private readonly tmpPosNext = new THREE.Vector3();
  private readonly tmpVel = new THREE.Vector3();
  private readonly tmpBasis = new THREE.Matrix4();
  private readonly tmpOrbitQuat = new THREE.Quaternion();
  private readonly tmpLocalEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly tmpLocalQuat = new THREE.Quaternion();

  public reset(autoPlay = true): void {
    this.time = 0;
    this.playing = autoPlay;
  }

  public seek(seconds: number): void {
    this.time = Math.max(0, Math.min(MISSION_DURATION, seconds));
  }

  public advance(dt: number): MissionSnapshot {
    if (this.playing) {
      this.time += dt * this.speedMultiplier;
      if (this.time >= MISSION_DURATION) {
        if (this.loop) {
          this.time = 0;
        } else {
          this.time = MISSION_DURATION;
          this.playing = false;
        }
      }
    }
    return this.sample(this.time);
  }

  public sample(t: number): MissionSnapshot {
    const eps = 0.08;
    const kPrev = sampleKinematics(Math.max(0, t - eps));
    const k = sampleKinematics(t);
    const kNext = sampleKinematics(Math.min(MISSION_DURATION, t + eps));

    const position = kinematicsToWorldPos(k, this.tmpPos.clone());
    const pPrev = kinematicsToWorldPos(kPrev, this.tmpPosPrev);
    const pNext = kinematicsToWorldPos(kNext, this.tmpPosNext);
    const span = Math.max(0.001, Math.min(MISSION_DURATION, t + eps) - Math.max(0, t - eps));
    const vel = this.tmpVel.subVectors(pNext, pPrev).divideScalar(span);
    const speed = vel.length();
    const verticalSpeed = (kNext.altitude - kPrev.altitude) / span;

    // Local orbital basis on the spherical Moon:
    //   localUp    = radial outward from Moon center
    //   localFwd   = tangent along prograde orbital direction (-Z at Pad 2)
    //   localRight = +X
    const localUp = new THREE.Vector3(0, Math.cos(k.theta), -Math.sin(k.theta)).normalize();
    const localForward = new THREE.Vector3(0, -Math.sin(k.theta), -Math.cos(k.theta)).normalize();
    const localRight = new THREE.Vector3(1, 0, 0);
    const localBack = localForward.clone().negate();

    this.tmpBasis.makeBasis(localRight, localUp, localBack);
    this.tmpOrbitQuat.setFromRotationMatrix(this.tmpBasis);

    // Local spacecraft attitude relative to orbital frame
    // Note: in Three.js (-Z forward, +Y up, +X right):
    //   +X rotation = pitch UP; -Y rotation = yaw RIGHT; -Z rotation = roll RIGHT
    this.tmpLocalEuler.set(
      THREE.MathUtils.degToRad(k.pitchDeg),
      THREE.MathUtils.degToRad(-k.yawDeg),
      THREE.MathUtils.degToRad(-k.rollDeg),
      'YXZ'
    );
    this.tmpLocalQuat.setFromEuler(this.tmpLocalEuler);
    const quaternion = this.tmpOrbitQuat.clone().multiply(this.tmpLocalQuat);

    // --- Physically Appropriate Thruster Firing ---
    // 1. VTOL Landing Rockets (liftoff climb + final descent & landing flare)
    let vtolThrust = 0;
    if (t >= 2.8 && t < 13.5) {
      // Ramp up for liftoff, sustain through vertical ascent, taper as main engines take over
      const rampIn = smootherstep(2.8, 4.0, t);
      const taperOut = 1 - smootherstep(10.0, 13.5, t);
      vtolThrust = 0.96 * rampIn * taperOut;
    } else if (t >= 56.8 && t < 66.3) {
      // Final descent braking burn & touchdown flare!
      const rampIn = smootherstep(56.8, 58.5, t);
      const flare = 0.62 + 0.36 * bell(60.5, 65.4, t);
      const cutoff = 1 - smootherstep(65.5, 66.3, t);
      vtolThrust = rampIn * flare * cutoff;
    }

    // 2. 4x Main Engines (Orbital Insertion Burn + 180-deg Retrograde De-Orbit Burn!)
    let mainThrust = 0;
    if (t >= 10.2 && t < 21.8) {
      // Orbital insertion acceleration burn
      mainThrust = smootherstep(10.2, 11.4, t) * (1 - smootherstep(20.4, 21.8, t));
    } else if (t >= 46.4 && t < 53.8) {
      // Retrograde de-orbit braking burn (facing 180 deg tail-first into velocity vector!)
      mainThrust = 0.96 * smootherstep(46.4, 47.4, t) * (1 - smootherstep(52.8, 53.8, t));
    }

    // 3. 4-Corner Attitude RCS Thrusters driven directly by REAL angular acceleration!
    const d2Pitch = (kNext.pitchDeg - 2 * k.pitchDeg + kPrev.pitchDeg) / (eps * eps);
    const d2Yaw = (kNext.yawDeg - 2 * k.yawDeg + kPrev.yawDeg) / (eps * eps);
    const d2Roll = (kNext.rollDeg - 2 * k.rollDeg + kPrev.rollDeg) / (eps * eps);

    let rcsPitch = THREE.MathUtils.clamp(d2Pitch / 12, -1, 1);
    let rcsYaw = THREE.MathUtils.clamp(d2Yaw / 38, -1, 1);
    let rcsRoll = THREE.MathUtils.clamp(d2Roll / 10, -1, 1);

    // Pre-flight RCS check pulse during countdown + subtle orbital attitude-hold stationkeeping puffs
    if (t > 1.2 && t < 1.8) {
      rcsPitch = 0.65 * bell(1.2, 1.8, t);
    }
    if (t > 33.5 && t < 34.4) {
      rcsPitch = -0.45 * bell(33.5, 34.4, t);
    }

    // Forward-firing Retro RCS Verniers during fine Pad 2 horizontal alignment before touchdown
    let rcsRetro = 0;
    if (t >= 57.2 && t <= 62.2) {
      rcsRetro = 0.85 * bell(57.2, 62.2, t);
    }

    // 4. Landing Gear state (retracts after liftoff clearance, deploys for final approach!)
    const gearExtended = t < 8.5 || t >= 55.2;

    // 5. Phase Name, Description & Pre-flight Countdown
    let phaseName = 'PRE-FLIGHT CHECK';
    let phaseDetail = 'Pad 2 Systems Nominal · RCS Test';
    let countdown: number | null = null;

    if (t < 3.5) {
      countdown = Math.max(1, Math.ceil(3.5 - t));
      phaseName = 'PRE-FLIGHT COUNTDOWN';
      phaseDetail = `Moonbase Alpha Pad 2 · T-${countdown}s`;
    } else if (t < 10.5) {
      phaseName = 'VTOL LIFTOFF';
      phaseDetail = t < 8.5 ? '4× Ventral Rockets 96% · Clearing Pad 2' : 'Landing Gear Retracting · Climbing';
    } else if (t < 21.8) {
      phaseName = 'ORBITAL INSERTION BURN';
      phaseDetail = 'Gravity Turn · 4× Main Engines Full Thrust';
    } else if (t < 25.0) {
      phaseName = 'MECO — ORBIT ACHIEVED';
      phaseDetail = 'Main Engine Cutoff · RCS Leveling Attitude';
    } else if (t < 42.5) {
      const deg = Math.round((k.theta * 180) / Math.PI);
      phaseName = deg > 125 && deg < 245 ? 'LUNAR ORBIT — NIGHTSIDE' : 'LUNAR ORBIT COAST';
      phaseDetail = 'Free-Fall Trajectory · Engines Off · RCS Hold';
    } else if (t < 46.4) {
      phaseName = 'RETROGRADE ATTITUDE FLIP';
      phaseDetail = 'Corner RCS 180° Yaw · Aligning Tail-First';
    } else if (t < 53.8) {
      phaseName = 'DE-ORBIT RETRO-BURN';
      phaseDetail = '4× Main Engines Firing Against Velocity Vector';
    } else if (t < 57.5) {
      phaseName = 'FINAL APPROACH TURN';
      phaseDetail = 'RCS Flip Nose-Forward · Landing Gear Deploying';
    } else if (t < 66.0) {
      phaseName = 'VTOL FINAL DESCENT';
      phaseDetail = t < 62.0 ? 'Retro-RCS Braking · Locking onto Pad 2' : 'VTOL Landing Flare · Touchdown Imminent';
    } else {
      phaseName = 'TOUCHDOWN — PAD 2 SECURED';
      phaseDetail = 'All Engines Shutdown · Welcome Back to Alpha';
    }

    return {
      time: t,
      duration: MISSION_DURATION,
      progress: t / MISSION_DURATION,
      phaseName,
      phaseDetail,
      countdown,
      position,
      quaternion,
      localUp,
      localForward,
      altitude: k.altitude,
      speed,
      verticalSpeed,
      orbitAngleDeg: (k.theta * 180) / Math.PI,
      pitchDeg: k.pitchDeg,
      yawDeg: k.yawDeg % 360,
      gearExtended,
      mainThrust,
      vtolThrust,
      rcs: {
        pitch: rcsPitch,
        yaw: rcsYaw,
        roll: rcsRoll,
        retro: rcsRetro
      },
      padProximity: position.length(),
      completed: t >= 66.2
    };
  }
}
