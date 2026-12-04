import assert from 'node:assert/strict';
import test from 'node:test';
import { COURSES, getCourse, getCourseLine } from '../shared/courses.js';
import { createWorld, spawnCar, STEP, stepCar } from '../shared/physics.js';
import { makeCourseDriver } from './support/course-driver.js';
import { handDriver } from './support/hand-driver.js';

// Record intermittent fingertip, wrist and whole-hand occlusion at different
// input rates while the game keeps advancing at its usual 60 Hz. After the
// longer outage the driver keeps gas pinched, then opens both hands to rearm.
function runCourse(course, handHz) {
  const rig = handDriver();
  const world = createWorld(getCourse(course.id));
  const car = spawnCar(world);
  const drive = makeCourseDriver(getCourseLine(course.id));
  const frameMs = 1000 / handHz;
  let nextFrame = 0;
  let brakingTicks = 0, leftTurns = 0, rightTurns = 0, shortOutages = 0;
  let peakSpeed = 0, finishedTick = 0, inShortOutage = false;
  let cornerDropAt = null, continuedTurn = false, releasedMissingPedal = false, usedOppositePedal = false;
  let neutralDuringLoss = false, blockedHeldGas = false, resumedDriving = false;
  const gridMs = 600;
  while (nextFrame < gridMs) {
    rig.pose(nextFrame);
    nextFrame += frameMs;
  }
  for (let tick = 1; tick < 60 * 240 && !car.finished && !car.respawns; tick++) {
    const now = tick * STEP * 1000;
    while (nextFrame <= gridMs + now + .00001) {
      const racingMs = nextFrame - gridMs;
      let command = drive(car);
      let missing;
      if (racingMs >= 800 && racingMs < 1900) {
        // Lose the left hand for 520 ms at speed. The right hand keeps the
        // accelerator closed even on return, so a fresh open pose is required.
        command = racingMs < 1570 ? { gas: 1 } : {};
        if (racingMs < 1320) missing = side => side === 'left';
      }
      const cycle = racingMs % 13000;
      const short = racingMs > 3500 && cycle >= 5200 && cycle < 5280;
      if (short) {
        const loseWrist = Math.floor(racingMs / 13000) % 2 === 0;
        missing = (side, joint) => side === 'right' && joint === (loseWrist ? 'wrist' : 'index-finger-tip');
        if (!inShortOutage) shortOutages++;
      }
      inShortOutage = short;
      // While turning one index tip disappears for 420 ms. The two wrists and
      // opposite pedal are still visible. Open the gas fingers on recovery.
      if (cornerDropAt === null && racingMs > 7000 && (cycle < 4450 || cycle > 5400) && Math.abs(command.steer) > .20)
        cornerDropAt = racingMs;
      const cornerAge = cornerDropAt === null ? -1 : racingMs - cornerDropAt;
      if (cornerAge >= 0 && cornerAge < 420)
        missing = (side, joint) => side === 'right' && joint === 'index-finger-tip';
      if (cornerAge >= 210 && cornerAge < 355) command = { ...command, brake: Math.max(.4, command.brake) };
      if (cornerAge >= 420 && cornerAge < 720) command = { ...command, gas: 0 };
      // A hidden middle fingertip affects the auxiliary gesture only.
      if (racingMs >= 5800 && racingMs < 6200)
        missing = (_side, joint) => joint === 'middle-finger-tip';
      rig.pose(nextFrame, command, missing);
      nextFrame += frameMs;
    }
    const input = rig.controls.sample(true, STEP);
    if (now > 1150 && now < 1290) {
      assert.equal(input.gas, 0);
      assert.equal(input.brake, 0);
      assert.ok(Math.abs(input.steer) < .01);
      neutralDuringLoss = true;
    }
    if (now > 1400 && now < 1550) {
      assert.equal(input.gas, 0, 'a pinch held through reacquisition cannot restart the car');
      blockedHeldGas = true;
    }
    if (cornerDropAt !== null && now > cornerDropAt + 220 && now < cornerDropAt + 400) {
      assert.equal(input.gas, 0, 'a missing accelerator tip releases gas');
      releasedMissingPedal = true;
      if (input.brake > .18) usedOppositePedal = true;
      if (Math.abs(input.steer) > .16) continuedTurn = true;
    }
    if (now > 1950 && input.gas > .4) resumedDriving = true;
    if (input.brake > .2) brakingTicks++;
    if (input.steer < -.13) leftTurns++;
    if (input.steer > .13) rightTurns++;
    stepCar(world, car, input, tick);
    peakSpeed = Math.max(peakSpeed, car.speed);
    finishedTick = tick;
  }
  assert.equal(rig.controls.mode, 'hands');
  rig.controls.dispose();
  assert.ok(neutralDuringLoss && blockedHeldGas && resumedDriving);
  assert.ok(continuedTurn && releasedMissingPedal && usedOppositePedal, course.name + ' retained wrist steering with an obscured fingertip');
  assert.equal(car.respawns, 0, course.name + ' at ' + handHz + ' Hz');
  assert.ok(shortOutages >= 4, 'short occlusions occurred repeatedly');
  assert.ok(brakingTicks > 15 && leftTurns > 30 && rightTurns > 30, 'driver braked and steered both ways');
  assert.equal(car.finished, true, course.name + ' at ' + handHz + ' Hz');
  assert.equal(car.checkpoint, course.checkpoints);
  assert.ok(peakSpeed > 20, 'hand driver reached racing speed');
  return { handHz, seconds: +(finishedTick * STEP).toFixed(2), shortOutages };
}

test('bare-hand steering finishes all catalog courses with occlusion and independent pose/physics rates', t => {
  for (const course of COURSES) {
    const runs = [30, 72, 90].map(hz => runCourse(course, hz));
    t.diagnostic(course.name + ' · ' + runs.map(run => run.handHz + ' Hz: ' + run.seconds + ' s').join(', ')
      + ' · ' + runs[0].shortOutages + ' brief occlusions per run');
  }
});
