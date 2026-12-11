import test from 'node:test';
import assert from 'node:assert/strict';
import { getBoardGeometry, getBoardPinCenters, getBoardPinRadii } from '../src/components/simulator/boardGeometry.ts';

const boardCounts = {
  "Arduino Uno": 31,
  "BBC micro:bit": 68,
  "ESP8266 NodeMCU": 30,
  "ESP32 DevKit V1": 38,
  "Arduino Nano": 30,
  "Arduino Mega": 85,
  "ESP32-CAM": 16,
  "Raspberry Pi Pico": 40,
  "STM32 BluePill": 40
};

for (const [board, count] of Object.entries(boardCounts)) {
  test(board + ': all pin targets fit the displayed image and remain distinct', () => {
    const geometry = getBoardGeometry(board);
    const pins = getBoardPinCenters(board, 0, 0);
    const moved = getBoardPinCenters(board, 123, 456);
    const [width, height] = geometry.rotated
      ? [geometry.height, geometry.width] : [geometry.width, geometry.height];
    assert.equal(pins.length, count);
    assert.equal(new Set(pins.map(pin => pin.id)).size, count);
    for (let i = 0; i < pins.length; i++) {
      const pin = pins[i];
      const radius = getBoardPinRadii(board, pin.id.startsWith('PAD')).hit;
      assert.ok(pin.cx >= 0 && pin.cx <= width && pin.cy >= 0 && pin.cy <= height);
      assert.ok(Math.abs(moved[i].cx - pin.cx - 123) < 1e-8);
      assert.ok(Math.abs(moved[i].cy - pin.cy - 456) < 1e-8);
      for (let j = i + 1; j < pins.length; j++) {
        const other = pins[j];
        const otherRadius = getBoardPinRadii(board, other.id.startsWith('PAD')).hit;
        assert.ok(Math.hypot(pin.cx - other.cx, pin.cy - other.cy) >= radius + otherRadius,
          board + ': overlapping hit targets ' + pin.id + ' and ' + other.id);
      }
    }
  });
}
test('micro:bit breakout skips unexposed signal P17 and P18', () => {
  const pins = getBoardPinCenters('BBC micro:bit', 0, 0);
  assert.ok(!pins.some(pin => ['P17','P18'].includes(pin.id)));
  assert.ok(pins.find(pin => pin.id === 'P20').cx > pins.find(pin => pin.id === 'P19').cx);
});
test('ESP32 rotation puts 3V3 on the left, GND on the right', () => {
  const pins = getBoardPinCenters('ESP32 DevKit V1', 0, 0);
  assert.ok(pins.find(pin => pin.id === '3V3').cx < 10);
  assert.ok(pins.find(pin => pin.id === 'GND_R').cx > 160);
});
