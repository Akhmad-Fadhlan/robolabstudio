import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultRobotHardwareConfig, createDefaultRobotPlans, advanceRobotDrive,
  getRobotActionSpeeds, robotDriveGeometry, getRobotOpticalLayout, getDefaultSensorPattern,
  evaluateSensorPatternMatch, normalizeSensorPattern, getSensorPresetOptions,
  generateRobotPlanArduinoCode, generateRobotPlanPythonCode, buildRobotPlanBlocklyXml,
  DEFAULT_ROBOT_TRACK, MOTOR_PRESETS,
} from '../src/types/robotSimulator.ts';

const hw = createDefaultRobotHardwareConfig();
const plan = createDefaultRobotPlans(hw.sensorCount)[0];

test('16-channel optical array, sensor patterns and block/code generation', () => {
  assert.equal(hw.sensorCount, 16);
  assert.equal(hw.sensorMode, 'mux_4067');
  assert.equal(hw.motorRpm, Math.max(...Object.values(MOTOR_PRESETS).map(p => p.rpm)));
  assert.equal(getRobotOpticalLayout(16).sensors.length, 16);
  assert.equal(getDefaultSensorPattern(16), 'xxxxxxx00xxxxxxx');
  assert.equal(normalizeSensorPattern('xx00xx', 16), 'xxxxxxx00xxxxxxx');
  assert.ok(getSensorPresetOptions(16).every(p => p.pattern.length === 16));
  assert.equal(getSensorPresetOptions(16).find(p => p.id === 'center_left_1').pattern, 'xxxxxx00xxxxxxxx');
  assert.equal(getSensorPresetOptions(16).find(p => p.id === 'center_right_1').pattern, 'xxxxxxxx00xxxxxx');
  const { xml } = buildRobotPlanBlocklyXml(hw, [plan]);
  assert.match(xml, /<field name="SENSOR_COUNT">16<\/field>/);
  assert.match(xml, /<field name="MOTOR_RPM">1000<\/field>/);
  assert.match(generateRobotPlanArduinoCode(hw, [plan]), /MUX_S3/);
  assert.match(generateRobotPlanPythonCode(hw, [plan]), /run_step\(/);
});

// Same black-line geometry as the built-in maze. The controller uses a 20 px stripe.
function sampleMaze(pose) {
  const { scale } = robotDriveGeometry(hw);
  return getRobotOpticalLayout(hw.sensorCount).sensors.map(({ x, z }) => {
    const px = pose.x + scale * ((x + 12)*Math.cos(pose.theta) - z*Math.sin(pose.theta));
    const py = pose.y + scale * ((x + 12)*Math.sin(pose.theta) + z*Math.cos(pose.theta));
    return [155, 420, 720, 1035].some(cx => Math.abs(px-cx)<=10 && py>=155 && py<=665) ||
      [340, 520].some(cy => Math.abs(py-cy)<=10 && px>=95 && px<=1095) ||
      (Math.abs(py-155)<=10 && px>=155 && px<=720) ||
      (Math.abs(py-665)<=10 && px>=420 && px<=1035);
  });
}

for (const dt of [4, 8, 16.7, 40, 100]) {
  test('default program reaches finish (frame interval '+dt+' ms)', () => {
    const { start, finish } = DEFAULT_ROBOT_TRACK;
    let pose = { x:start.x, y:start.y, theta:start.deg*Math.PI/180,
      motorSpeedL:0, motorSpeedR:0, encL:0, encR:0, wheelAngleL:0, wheelAngleR:0 };
    for (const step of plan.items) {
      assert.equal(step.type, 'step');
      if (step.triggerMode === 'SENSOR') {
        assert.ok(evaluateSensorPatternMatch(sampleMaze(pose), step.sensorPattern, step.logicOp),
          'sensor trigger for step '+step.index);
      }
      const enc = pose.encL;
      const speeds = getRobotActionSpeeds(step);
      let iterations = 0;
      while (pose.encL-enc < step.triggerValue-1e-6) {
        pose = advanceRobotDrive(pose, hw, speeds.left, speeds.right, dt,
          {unit:'enc_l', remaining:step.triggerValue-(pose.encL-enc)});
        assert.ok(++iterations < 20000, 'step stalls');
      }
      assert.ok(Math.abs(pose.encL-enc-step.triggerValue)<1e-5, 'encoder overshoot');
      pose = advanceRobotDrive(pose, hw, 0, 0, dt);
    }
    assert.ok(Math.hypot(pose.x-finish.x, pose.y-finish.y)<5, 'missed finish');
    assert.equal(pose.motorSpeedL, 0);
    assert.equal(pose.motorSpeedR, 0);
    assert.ok(Math.abs(pose.theta+Math.PI/2)<0.02);
  });
}
