import { getMicrobitDriverNames } from '../services/microbitModules';
import { kitronikServo16Python } from '../services/microbitPxtNative';
import { MicrobitExtensions, readMicrobitExtensions, type MicrobitExtensionId } from './MicrobitExtensions';
import { BlocklyPreview } from './learning/BlocklyPreview';
import { LiveModeBar } from './LiveModeBar';
import { extractLiveCommandFromBlock, sharedLiveController } from '../services/liveModeService';
import React, { useEffect, useRef, useCallback } from 'react';
import * as Blockly from 'blockly';
import 'blockly/blocks';
import { Play, Square, RotateCcw, Trash2 } from 'lucide-react';
import { SERIAL_BAUD_RATES } from '../data/serialBaudRates';
import { findKnownLibrary } from '../data/knownLibrarySignatures';
import {
  type RobotHardwareConfig,
  type RobotPlan,
  type RobotPlanItem,
  type ActiveExecutionHighlight,
  type SensorCount,
  type PlanActionType,
  type PlanTriggerMode,
  type PlanLogicOp,
  type PlanDurationUnit,
  type PlanLineColor,
  type StopHereStage,
  createDefaultRobotHardwareConfig,
  normalizeSensorPattern,
  getDefaultSensorPattern,
  getSensorPresetOptions,
  getBoardPinOptions,
  generateRobotPlanArduinoCode,
  generateRobotPlanPythonCode,
} from '../types/robotSimulator';

// Live hardware config reference used by dynamic Blockly dropdowns & pattern validators
let activeRobotHwConfig: RobotHardwareConfig = createDefaultRobotHardwareConfig();

const MICROBIT_CATEGORY_COLOURS: Record<string, string> = {
  'cat-mb-basic': '#1E90FF',
  'cat-mb-input': '#D400D4',
  'cat-mb-music': '#E63022',
  'cat-mb-led': '#5C2D91',
  'cat-mb-radio': '#E3008C',
  'cat-mb-pins': '#B22222',
  'cat-mb-functions': '#3455DB',
  'cat-mb-arrays': '#E65722',
  'cat-mb-images': '#7600A8',
  'cat-mb-control': '#333333',
  'cat-mb-neopixel': '#845CB5',
  'cat-mb-servo': '#35639D',
  'cat-mb-datalogger': '#357D67',
  'cat-mb-i2c': '#316A86',
  'cat-mb-compass': '#396F58',
  'cat-mb-speech': '#6D5294',
  'cat-mb-sonar': '#26716F',
  'cat-mb-microphone': '#A34E63',
  'cat-mb-loop': '#00AA00',
  'cat-mb-logic': '#00A4A6',
  'cat-mb-variables': '#DC143C',
  'cat-mb-math': '#9400D3',
  'cat-mb-text': '#B8860B',
  'cat-mb-stopbit': '#AF3035',
  'cat-mb-lampbit': '#007841',
  'cat-mb-servo16': '#35639D',
  'cat-mb-python-lib': '#286F64',
  'cat-mb-extensions': '#475569',
};

const pythonIdentifiers = /^[A-Za-z_][A-Za-z0-9_]*$/;
const pythonKeywords = new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '));
function validPythonIdentifier(value: string) {
  return pythonIdentifiers.test(value) && !pythonKeywords.has(value);
}

function makeDriverCall(target: string, name: string, args: string | null) {
  if (!target || !validPythonIdentifier(name)) return null;
  return `(${target}).${name}(${args ? `*${args}` : ''})`;
}

// Older projects stored a frequency on the Arduino block. Retain it only
// for MicroPython export and give legacy empty sockets an editable default.
function workspaceDom(xml: string) {
  const dom = Blockly.utils.xml.textToDom(xml);
  // Migrate the old Home examples before Blockly tries to instantiate them.
  for (const block of Array.from(dom.querySelectorAll('block'))) {
    const type = block.getAttribute('type');
    if (type === 'custom_dht_begin' || type === 'custom_dht_sensor_library_begin') block.setAttribute('type','dht_init');
    if (type === 'custom_dht_readtemperature' || type === 'custom_dht_sensor_library_readtemperature') block.setAttribute('type','dht_read_temp');
    if (type === 'custom_dht_readhumidity' || type === 'custom_dht_sensor_library_readhumidity') block.setAttribute('type','dht_read_humi');
    if (type === 'custom_dht_read_func') {
      const field=block.querySelector('field[name="FUNC"]');
      block.setAttribute('type',field?.textContent==='readHumidity'?'dht_read_humi':'dht_read_temp');
      field?.remove();
    }
    if (type === 'custom_liquidcrystal_i2c_begin') block.setAttribute('type','lib_display_begin');
    if (type === 'custom_liquidcrystal_i2c_print' && block.querySelector('value[name="TEXT"]')) block.setAttribute('type','lib_display_print');
    if (type === 'serial_print') {
      block.setAttribute('type','arduino_serial_print');
      block.querySelector('value[name="CONTENT"]')?.setAttribute('name','TEXT');
    }
  }
  for (const block of Array.from(dom.querySelectorAll('block[type="pin_analog_write"]'))) {
    const children = Array.from(block.children);
    const freq = children.find(child => child.getAttribute('name') === 'FREQ');
    if (freq) {
      if (/^\d+$/.test(freq.textContent || '') && !children.some(child=>child.localName==='data')) {
        const data = Blockly.utils.xml.createElement('data');
        data.textContent = 'pwm-hz:' + freq.textContent;
        block.appendChild(data);
      }
      freq.remove();
    }
    const value = children.find(child => child.getAttribute('name') === 'VALUE');
    if (!value) {
      block.appendChild(Blockly.utils.xml.textToDom('<value xmlns="https://developers.google.com/blockly/xml" name="VALUE"><shadow type="math_number"><field name="NUM">128</field></shadow></value>'));
    }
  }
  return dom;
}

const registerRobotPlanBlocks = () => {
  const getDurationUnitOptions = (): [string, string][] => {
    return [
      ['ms', 'ms'],
      ['left encoder ticks', 'enc_l'],
      ['right encoder ticks', 'enc_r'],
    ];
  };

  // 1. Block Setup Hardware & Pin Robot (PWM, Multiplexer 4067/4051, Encoder, RPM)
  Blockly.Blocks['robot_hw_setup'] = {
    init: function (this: Blockly.Block) {
      const pins = getBoardPinOptions(activeRobotHwConfig.mcu);
      const pwmOpts: [string, string][] = pins.pwmPins.map(p => [p, p]);
      const adcOpts: [string, string][] = pins.analogPins.map(p => [p, p]);
      const intOpts: [string, string][] = pins.interruptPins.map(p => [p, p]);
      const sensorOpts: [string, string][] = [2, 4, 5, 6, 8, 12, 14, 16].map(n => [String(n) + ' sensors', String(n)]);

      this.appendDummyInput().appendField('Robot setup');
      this.appendDummyInput().appendField('Motor')
        .appendField(new Blockly.FieldNumber(activeRobotHwConfig.motorRpm, 50, 3000, 10), 'MOTOR_RPM')
        .appendField('RPM · Left PWM').appendField(new Blockly.FieldDropdown(pwmOpts), 'PWM_L')
        .appendField('right').appendField(new Blockly.FieldDropdown(pwmOpts), 'PWM_R');
      this.appendDummyInput().appendField('Line sensors')
        .appendField(new Blockly.FieldDropdown(sensorOpts), 'SENSOR_COUNT');
      this.appendDummyInput().appendField('Input mode')
        .appendField(new Blockly.FieldDropdown([
          ['Direct pins', 'direct'], ['Multiplexer 4067', 'mux_4067'], ['Multiplexer 4051', 'mux_4051'],
        ]), 'SENSOR_MODE')
        .appendField('Signal pin').appendField(new Blockly.FieldDropdown(adcOpts), 'MUX_SIG');
      this.appendDummyInput().appendField('Encoder')
        .appendField(new Blockly.FieldDropdown([['On', 'YES'], ['Off', 'NO']]), 'HAS_ENCODER')
        .appendField('left').appendField(new Blockly.FieldDropdown(intOpts), 'ENC_L')
        .appendField('right').appendField(new Blockly.FieldDropdown(intOpts), 'ENC_R');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#1d4ed8');
      this.setTooltip('Set the motor speed, sensor count, multiplexer and encoder pins. Use a 4067 multiplexer for 12, 14 or 16 sensors.');
      this.setOnChange(function (this: Blockly.Block, event: any) {
        if (!event || event.blockId !== this.id || event.type !== Blockly.Events.BLOCK_CHANGE) return;
        if (event.name !== 'SENSOR_COUNT' && event.name !== 'SENSOR_MODE') return;
        const count = Number(this.getFieldValue('SENSOR_COUNT'));
        const currentMode = this.getFieldValue('SENSOR_MODE');
        const newMode = count === 2 || count === 4 ? 'direct' : count > 8 ? 'mux_4067' : currentMode;
        if (newMode !== currentMode) this.setFieldValue(newMode, 'SENSOR_MODE');
      });
    },
  };

  Blockly.Blocks['robot_plan_container'] = {
    init: function (this: Blockly.Block) {
      const planOpts: [string, string][] = Array.from({ length: 10 }, (_, i) => ['Program ' + (i + 1), String(i + 1)]);
      this.appendDummyInput().appendField('Start').appendField(new Blockly.FieldDropdown(planOpts), 'PLAN_ID');
      this.appendStatementInput('STEPS').setCheck(null);
      this.setColour('#334155');
      this.setTooltip('The robot runs these blocks from top to bottom.');
    },
  };

  Blockly.Blocks['robot_run_plan'] = {
    init: function (this: Blockly.Block) {
      const planOpts: [string, string][] = Array.from({ length: 10 }, (_, i) => ['Program ' + (i + 1), String(i + 1)]);
      this.appendDummyInput().appendField('When Start is pressed, run').appendField(new Blockly.FieldDropdown(planOpts), 'PLAN_ID');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0f766e');
      this.setTooltip('Choose the program to run when you press Start.');
    },
  };

  const sensorMenu = () => {
      // Include saved custom masks in the dropdown before Blockly validates XML.
      let incomingMask = '';
      class SensorMenu extends Blockly.FieldDropdown {
        override doClassValidation_(value: string) {
          if (/^[0x]{2,16}$/.test(value) && incomingMask !== value) {
            incomingMask = value;
            this.getOptions(false);
          }
          return super.doClassValidation_(value);
        }
      }
      return new SensorMenu(function (this: Blockly.FieldDropdown) {
        const count = activeRobotHwConfig?.sensorCount || 6;
        const opts = getSensorPresetOptions(count);
        const labels: Record<string, string> = {
          center: 'Center', center_left: 'Center left', center_right: 'Center right',
          left: 'Left', right: 'Right', wings: 'Both sides', all: 'All sensors',
          none: 'No condition', custom: 'Custom',
        };
        const list: [string, string][] = opts.map(opt => {
          const indices = [...opt.pattern].flatMap((ch, index) => ch === '0' ? [index] : []);
          const sensors = indices.length === 0 ? '' : indices.length === 1 ? ' · S' + indices[0] :
            indices.every((n, i) => n === indices[0] + i)
              ? ' · S' + indices[0] + '–S' + indices[indices.length - 1]
              : ' · ' + indices.length + ' sensors';
          return [(labels[opt.category] || 'Custom') + sensors, opt.pattern];
        });
        const curVal = incomingMask || this?.getValue?.();
        if (curVal && !opts.some(o => o.pattern === curVal)) list.push(['Sensor ' + [...curVal].flatMap((ch, i) => ch === '0' ? [i] : []).join(', '), curVal]);
        return list;
      });

  };

  for (const kind of ['robot_drive','robot_drive_sensor','robot_rest','robot_follow_time','robot_follow_sensor']) {
    Blockly.Blocks[kind] = {
      init: function (this: Blockly.Block) {
        const line = this.appendDummyInput();
        const duration = () => new Blockly.FieldNumber(500, 0, 20000, 1);
        const speed = () => new Blockly.FieldNumber(150, 0, 255, 1);
        if (kind === 'robot_rest') {
          line.appendField('Wait for').appendField(duration(), 'TRIG_VAL').appendField('ms');
          this.setColour('#9d3265');
        } else if (kind.startsWith('robot_drive')) {
          if (kind === 'robot_drive_sensor') {
            line.appendField('When black is detected by').appendField(sensorMenu(), 'SENSOR_PRESET');
          }
          const move = kind === 'robot_drive_sensor' ? this.appendDummyInput() : line;
          move.appendField(new Blockly.FieldDropdown([['Move forward','MAJU'],['Move backward','MUNDUR'],['Turn left','LEFT'],['Turn right','RIGHT']]), 'ACTION')
            .appendField('at speed').appendField(speed(), 'POWER')
            .appendField('for').appendField(duration(), 'TRIG_VAL')
            .appendField(new Blockly.FieldDropdown(getDurationUnitOptions), 'TRIG_UNIT');
          this.setColour('#087260');
        } else {
          line.appendField('Follow the').appendField(new Blockly.FieldDropdown([['black','HITAM'],['white','PUTIH']]), 'LINE_COLOR')
            .appendField('line at speed').appendField(new Blockly.FieldNumber(150, 1, 255, 1), 'SPEED_A');
          if (kind === 'robot_follow_time') {
            line.appendField('for').appendField(new Blockly.FieldNumber(1000, 1, 10000, 1), 'TIMER_VAL')
              .appendField(new Blockly.FieldDropdown(getDurationUnitOptions), 'TIMER_UNIT');
          } else {
            this.appendDummyInput().appendField('until the line is detected by').appendField(sensorMenu(), 'SENSOR_PRESET');
          }
          this.setColour('#175997');
        }
        this.setPreviousStatement(true);
        this.setNextStatement(true);
        this.setTooltip(kind === 'robot_rest' ? 'Pause the robot. 1,000 ms equals 1 second.' :
          'Set speed from 0 to 255. Use milliseconds for time or encoder ticks for distance. Any selected sensor can trigger the action.');
        queueMicrotask(() => {
          if (this instanceof Blockly.BlockSvg && this.workspace) this.getSvgRoot()?.classList.add('route-' + kind);
        });
      },
    };
  }

  Blockly.Blocks['robot_plan_step'] = {
    init: function (this: Blockly.Block) {
      const presetDropdown = sensorMenu();
      this.appendDummyInput().appendField('Step')
        .appendField(new Blockly.FieldNumber(0, 0, 99, 1), 'INDEX')
        .appendField(new Blockly.FieldDropdown([
          ['When a sensor detects the line', 'SENSOR'], ['Immediately', 'MOTION'],
        ]), 'TRIG_MODE')
        .appendField(new Blockly.FieldDropdown([['Basic', 'BASIC'], ['Advanced', 'FULL']]), 'DETAIL');
      this.appendDummyInput('CONDITION').appendField('Sensor')
        .appendField(presetDropdown, 'SENSOR_PRESET')
        .appendField(new Blockly.FieldDropdown([
          ['All selected', 'EQUAL'], ['All (AND)', 'AND'],
          ['Any (OR)', 'OR'], ['Odd count (XOR)', 'XOR'],
        ]), 'LOGIC_OP');
      this.appendDummyInput().appendField('Action')
        .appendField(new Blockly.FieldDropdown([
          ['Move forward', 'MAJU'], ['Move backward', 'MUNDUR'], ['Turn left', 'LEFT'],
          ['Turn right', 'RIGHT'], ['Pause', 'PAUSE'],
        ]), 'ACTION')
        .appendField('for')
        .appendField(new Blockly.FieldNumber(100, 0, 20000, 1), 'TRIG_VAL')
        .appendField(new Blockly.FieldDropdown(getDurationUnitOptions), 'TRIG_UNIT');
      this.appendDummyInput('MOTORS').appendField('Left PWM')
        .appendField(new Blockly.FieldNumber(160, -255, 255, 1), 'SPEED_L')
        .appendField('right').appendField(new Blockly.FieldNumber(160, -255, 255, 1), 'SPEED_R')
        .appendField('Brake (ms)').appendField(new Blockly.FieldNumber(0, 0, 1000, 1), 'BRAKE');
      this.appendDummyInput('FOLLOW').appendField('Follow the')
        .appendField(new Blockly.FieldDropdown([['black', 'HITAM'], ['white', 'PUTIH']]), 'LINE_COLOR')
        .appendField('line using')
        .appendField(new Blockly.FieldDropdown([
          ['No PID', '0'], ['PID 1 · Smooth', '1'], ['PID 2 · Standard', '2'],
          ['PID 3 · Turns', '3'], ['PID 4 · Fast', '4'], ['PID 5 · Precision', '5'],
        ]), 'PID_ID');
      this.appendDummyInput('CRUISE').appendField('Line speed (PWM)')
        .appendField(new Blockly.FieldNumber(120, -255, 255, 1), 'SPEED_A')
        .appendField('for').appendField(new Blockly.FieldNumber(120, 0, 10000, 1), 'TIMER_VAL')
        .appendField(new Blockly.FieldDropdown(getDurationUnitOptions), 'TIMER_UNIT');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563eb');
      let lastView = '';
      const refresh = () => {
        if (!(this instanceof Blockly.BlockSvg) || !this.workspace) return;
        const full = this.getFieldValue('DETAIL') === 'FULL';
        const sensor = this.getFieldValue('TRIG_MODE') === 'SENSOR';
        const summary = [
          this.getFieldValue('ACTION') === 'PAUSE' ? '' : 'Motor ' + this.getFieldValue('SPEED_L') + ' / ' + this.getFieldValue('SPEED_R'),
          Number(this.getFieldValue('BRAKE')) ? 'Brake ' + this.getFieldValue('BRAKE') + ' ms' : '',
          sensor || Number(this.getFieldValue('TIMER_VAL')) ? (this.getFieldValue('LINE_COLOR') === 'PUTIH' ? 'White line' : 'Black line') + ' · PWM ' + this.getFieldValue('SPEED_A') : '',
          Number(this.getFieldValue('TIMER_VAL')) ? 'Continue for ' + this.getFieldValue('TIMER_VAL') + ' ' + this.getField('TIMER_UNIT')?.getText() : '',
        ].filter(Boolean).join('  ·  ');
        const key = [full, sensor, summary].join('|');
        if (this.isCollapsed()) { lastView = ''; return; }
        if (lastView === key) return;
        lastView = key;
        this.getSvgRoot()?.classList.add('robot-route-block');
        this.getField('RECAP')?.setValue(summary);
        for (const name of ['CONDITION', 'MOTORS', 'FOLLOW', 'CRUISE', 'SUMMARY']) {
          const visible = name === 'CONDITION' ? sensor : name === 'SUMMARY' ? !full && !!summary : full;
          const input = this.getInput(name);
          if (input && input.isVisible() !== visible) input.setVisible(visible);
        }
        if (this.rendered) this.render();
      };
      this.appendDummyInput('SUMMARY').appendField(new Blockly.FieldLabel(' '), 'RECAP');
      this.setOnChange((event) => {
        if (event.type === Blockly.Events.BLOCK_CHANGE && 'blockId' in event && event.blockId !== this.id) return;
        if (event.type === Blockly.Events.BLOCK_CHANGE || event.type === Blockly.Events.BLOCK_CREATE ||
            event.type === Blockly.Events.FINISHED_LOADING) refresh();
      });
      queueMicrotask(refresh);
      this.setTooltip('Choose when to start the action. After braking, the robot follows the line for the selected duration. Set the duration to 0 to skip line following. Maximum PWM is 255.');
    },
  };

  Blockly.Blocks['robot_plan_stop'] = {
    init: function (this: Blockly.Block) {
      this.appendDummyInput().appendField('Stop')
        .appendField(new Blockly.FieldDropdown([
          ['after moving and braking', 'ACTION'], ['after following the line', 'SPEED_A'],
        ]), 'STOP_STAGE');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#be123c');
      this.setTooltip('End the program after the selected phase of the previous step.');
    },
  };
};

registerRobotPlanBlocks();

const PLUS_ELSEIF_SVG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='65' height='20' viewBox='0 0 65 20'><rect x='0' y='0' width='65' height='20' rx='10' fill='%2322c55e'/><path d='M7 10h6M10 7v6' stroke='%23ffffff' stroke-width='2' stroke-linecap='round'/><text x='18' y='14' fill='%23ffffff' font-size='11' font-family='sans-serif' font-weight='bold'>+ else if</text></svg>";

const PLUS_ELSE_SVG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='55' height='20' viewBox='0 0 55 20'><rect x='0' y='0' width='55' height='20' rx='10' fill='%233b82f6'/><path d='M7 10h6M10 7v6' stroke='%23ffffff' stroke-width='2' stroke-linecap='round'/><text x='18' y='14' fill='%23ffffff' font-size='11' font-family='sans-serif' font-weight='bold'>+ else</text></svg>";

const MINUS_SVG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='55' height='20' viewBox='0 0 55 20'><rect x='0' y='0' width='55' height='20' rx='10' fill='%23ef4444'/><path d='M7 10h6' stroke='%23ffffff' stroke-width='2' stroke-linecap='round'/><text x='17' y='14' fill='%23ffffff' font-size='11' font-family='sans-serif' font-weight='bold'>remove</text></svg>";


// Custom controls_if block with direct + else if, + else, and hapus buttons
Blockly.Blocks['controls_if'] = {
  init: function (this: any) {
    this.elseifCount_ = 0;
    this.elseCount_ = 0;
    this.setHelpUrl(Blockly.Msg['CONTROLS_IF_HELPURL'] || '');
    this.setStyle('logic_blocks');

    this.appendValueInput('IF0')
      .setCheck('Boolean')
      .appendField(Blockly.Msg['CONTROLS_IF_MSG_IF'] || 'if');
    this.appendStatementInput('DO0')
      .appendField(Blockly.Msg['CONTROLS_IF_MSG_THEN'] || 'do');

    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);

    try {
      this.setMutator(new (Blockly as any).Mutator(['controls_if_elseif', 'controls_if_else']));
    } catch (_) {}

    this.updateShape_();
  },

  mutationToDom: function (this: any) {
    if (!this.elseifCount_ && !this.elseCount_) {
      return null;
    }
    const container = Blockly.utils.xml.createElement('mutation');
    if (this.elseifCount_) {
      container.setAttribute('elseif', String(this.elseifCount_));
    }
    if (this.elseCount_) {
      container.setAttribute('else', '1');
    }
    return container;
  },

  domToMutation: function (this: any, xmlElement: Element) {
    this.elseifCount_ = parseInt(xmlElement.getAttribute('elseif') || '0', 10) || 0;
    this.elseCount_ = parseInt(xmlElement.getAttribute('else') || '0', 10) || 0;
    this.updateShape_();
  },

  saveExtraState: function (this: any) {
    if (!this.elseifCount_ && !this.elseCount_) {
      return null;
    }
    return {
      'elseifCount': this.elseifCount_ || undefined,
      'hasElse': this.elseCount_ ? true : undefined,
    };
  },

  loadExtraState: function (this: any, state: any) {
    this.elseifCount_ = state?.['elseifCount'] || 0;
    this.elseCount_ = state?.['hasElse'] ? 1 : 0;
    this.updateShape_();
  },

  updateShape_: function (this: any) {
    let elseConnection: any = null;
    if (this.getInput('ELSE')) {
      elseConnection = this.getInput('ELSE').connection?.targetConnection || null;
      this.removeInput('ELSE');
    }

    if (this.getInput('MUTATOR_BUTTONS')) {
      this.removeInput('MUTATOR_BUTTONS');
    }

    for (let i = 1; i <= this.elseifCount_; i++) {
      if (!this.getInput(`IF${i}`)) {
        this.appendValueInput(`IF${i}`)
          .setCheck('Boolean')
          .appendField(Blockly.Msg['CONTROLS_IF_MSG_ELSEIF'] || 'else if');
        this.appendStatementInput(`DO${i}`)
          .appendField(Blockly.Msg['CONTROLS_IF_MSG_THEN'] || 'do');
      }
    }
    let i = this.elseifCount_ + 1;
    while (this.getInput(`IF${i}`)) {
      this.removeInput(`IF${i}`);
      this.removeInput(`DO${i}`);
      i++;
    }

    if (this.elseCount_) {
      const elseInput = this.appendStatementInput('ELSE')
        .appendField(Blockly.Msg['CONTROLS_IF_MSG_ELSE'] || 'else');
      if (elseConnection && elseInput.connection) {
        elseConnection.reconnect(this, 'ELSE');
      }
    }

    const buttonInput = this.appendDummyInput('MUTATOR_BUTTONS');

    const btnPlusElseIf = new Blockly.FieldImage(
      PLUS_ELSEIF_SVG,
      65,
      20,
      '+ else if',
      () => {
        this.elseifCount_++;
        this.updateShape_();
        if (this.render) this.render();
        if (this.workspace) {
          Blockly.Events.fire(new Blockly.Events.BlockChange(this, 'mutation', null, null, null));
        }
      }
    );
    buttonInput.appendField(btnPlusElseIf);

    if (!this.elseCount_) {
      const btnPlusElse = new Blockly.FieldImage(
        PLUS_ELSE_SVG,
        55,
        20,
        '+ else',
        () => {
          this.elseCount_ = 1;
          this.updateShape_();
          if (this.render) this.render();
          if (this.workspace) {
            Blockly.Events.fire(new Blockly.Events.BlockChange(this, 'mutation', null, null, null));
          }
        }
      );
      buttonInput.appendField(btnPlusElse);
    }

    if (this.elseifCount_ > 0 || this.elseCount_ > 0) {
      const btnMinus = new Blockly.FieldImage(
        MINUS_SVG,
        55,
        20,
        'hapus',
        () => {
          if (this.elseCount_ > 0) {
            this.elseCount_ = 0;
          } else if (this.elseifCount_ > 0) {
            this.elseifCount_--;
          }
          this.updateShape_();
          if (this.render) this.render();
          if (this.workspace) {
            Blockly.Events.fire(new Blockly.Events.BlockChange(this, 'mutation', null, null, null));
          }
        }
      );
      buttonInput.appendField(btnMinus);
    }
  }
};


// Define custom blocks if they aren't defined yet
try {
  Blockly.defineBlocksWithJsonArray([
    // 1. Structure blocks
    {
      "type": "arduino_setup",
      "message0": "void setup() {\n %1 }",
      "args0": [
        {
          "type": "input_statement",
          "name": "STACK"
        }
      ],
      "colour": "#FF6680",
      "tooltip": "Function that runs once at microcontroller startup",
      "helpUrl": ""
    },
    {
      "type": "arduino_loop",
      "message0": "void loop() {\n %1 }",
      "args0": [
        {
          "type": "input_statement",
          "name": "STACK"
        }
      ],
      "colour": "#FFAB19",
      "tooltip": "Main function that loops continuously",
      "helpUrl": ""
    },
    {
      "type": "raw_code",
      "message0": "Raw Code %1",
      "args0": [
        {
          "type": "field_input",
          "name": "CODE",
          "text": "code here"
        }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#64748B",
      "tooltip": "Raw source code block",
      "helpUrl": ""
    },
    {
      "type": "raw_statement",
      "message0": "Code Block %1 \n %2",
      "args0": [
        {
          "type": "field_input",
          "name": "CODE",
          "text": "statement:"
        },
        {
          "type": "input_statement",
          "name": "STACK"
        }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#64748B",
      "tooltip": "Raw python block with inner statements",
      "helpUrl": ""
    },
    {
      type: 'imported_source_preview',
      message0: 'Kode sumber %1',
      args0: [{ type: 'field_label_serializable', name: 'FILE', text: 'source' }],
      message1: '%1',
      args1: [{ type: 'field_label_serializable', name: 'LINE', text: '' }],
      colour: '#64748B',
      tooltip: 'Klik ikon komentar untuk membaca cuplikan. Kode lengkap ada di editor.',
    },
    // 2. Pin blocks
    {
      "type": "arduino_define_pin",
      "message0": "#define Pin %1 = %2",
      "args0": [
        {
          "type": "field_input",
          "name": "PIN_NAME",
          "text": "PIN_LED"
        },
        {
          "type": "field_input",
          "name": "PIN_NUM",
          "text": "2"
        }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#8B5CF6",
      "tooltip": "Definisikan konstanta pin Arduino (#define PIN_NAME PIN_NUM)",
      "helpUrl": ""
    },
    {
      "type": "arduino_define_const",
      "message0": "#define %1 %2",
      "args0": [
        {
          "type": "field_input",
          "name": "NAME",
          "text": "MY_CONST"
        },
        {
          "type": "field_input",
          "name": "VALUE",
          "text": "100"
        }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#8B5CF6",
      "tooltip": "Definisikan konstanta atau macro Arduino (#define NAME VALUE)",
      "helpUrl": ""
    },
    {
      "type": "arduino_pin_mode",
      "message0": "pinMode Pin %1 Mode %2",
      "args0": [
        {
          "type": "field_input",
          "name": "PIN",
          "text": "2"
        },
        {
          "type": "field_dropdown",
          "name": "MODE",
          "options": [
            ["OUTPUT", "OUTPUT"],
            ["INPUT", "INPUT"],
            ["INPUT_PULLUP", "INPUT_PULLUP"]
          ]
        }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#9966FF",
      "tooltip": "Atur mode pin GPIO (OUTPUT, INPUT, atau INPUT_PULLUP)",
      "helpUrl": ""
    },
    {
      "type": "pin_digital_write",
      "message0": "digitalWrite Pin %1 to %2",
      "args0": [
        {
          "type": "field_input",
          "name": "PIN",
          "text": "2"
        },
        {
          "type": "field_dropdown",
          "name": "STATE",
          "options": [
            ["HIGH", "HIGH"],
            ["LOW", "LOW"]
          ]
        }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#9966FF",
      "tooltip": "Write HIGH or LOW state to a digital GPIO pin",
      "helpUrl": ""
    },
    {
      "type": "pin_digital_read",
      "message0": "digitalRead Pin %1",
      "args0": [
        {
          "type": "field_input",
          "name": "PIN",
          "text": "4"
        }
      ],
      "output": "Boolean",
      "colour": "#9966FF",
      "tooltip": "Read binary state (HIGH/LOW) from a GPIO pin",
      "helpUrl": ""
    },
    {
      type: 'pin_digital_read_value',
      message0: 'digitalRead pin %1 (0 or 1)',
      args0: [{ type: 'field_input', name: 'PIN', text: '4' }],
      output: 'Number',
      colour: '#9966FF',
      tooltip: 'Returns 1 for HIGH or 0 for LOW. Use it as a number in a variable, comparison, or serial output.',
    },
    {
      type: 'pin_digital_write_value',
      message0: 'digitalWrite pin %1 value %2',
      args0: [
        { type: 'field_input', name: 'PIN', text: '9' },
        { type: 'input_value', name: 'VALUE', check: 'Number' },
      ],
      previousStatement: null,
      nextStatement: null,
      colour: '#9966FF',
      tooltip: 'Write a numeric value to the pin: 0 for LOW or 1 for HIGH.',
    },
    // 4. Sensors
    {
      "type": "sensor_ultrasonic",
      "message0": "Read Ultrasonic HC-SR04 Trigger %1 Echo %2 (cm)",
      "args0": [
        {
          "type": "field_number",
          "name": "TRIGGER",
          "value": 12,
          "min": 0
        },
        {
          "type": "field_number",
          "name": "ECHO",
          "value": 13,
          "min": 0
        }
      ],
      "output": "Number",
      "colour": "#A855F7",
      "tooltip": "Membaca jarak dari sensor ultrasonik HC-SR04 dalam satuan centimeter (cm)",
      "helpUrl": ""
    },
    // 5. AI Vision
    {
      "type": "ai_detect",
      "message0": "AI Detect Object %1",
      "args0": [
        {
          "type": "field_dropdown",
          "name": "OBJECT",
          "options": [
            ["Ball", "ball"],
            ["Hand Gesture", "hand_gesture"],
            ["Face", "face"],
            ["Line", "line"]
          ]
        }
      ],
      "output": "Boolean",
      "colour": "#D946EF",
      "tooltip": "Returns true if specified object/gesture is detected",
      "helpUrl": ""
    },
    // 6. Logic Compare
    {
      "type": "robolab_logic_compare",
      "message0": "%1 %2 %3",
      "args0": [
        {
          "type": "input_value",
          "name": "A"
        },
        {
          "type": "field_dropdown",
          "name": "OP",
          "options": [
            ["<", "LT"],
            [">", "GT"],
            ["=", "EQ"],
            ["!=", "NEQ"],
            ["<=", "LTE"],
            [">=", "GTE"]
          ]
        },
        {
          "type": "input_value",
          "name": "B"
        }
      ],
      "output": "Boolean",
      "colour": "#4C97FF",
      "tooltip": "Compares two numbers or values",
      "helpUrl": ""
    },
    // 7. General Delay
    {
      "type": "arduino_delay",
      "message0": "delay %1 ms",
      "args0": [
        {
          "type": "field_number",
          "name": "MS",
          "value": 1000,
          "min": 0
        }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#FF4081",
      "tooltip": "Delay execution for milliseconds",
      "helpUrl": ""
    },
    // 8. Pin analog blocks
    {
      "type": "pin_analog_write",
      "message0": "analogWrite( %1 , %2 );",
      "args0": [
        {
          "type": "field_input",
          "name": "PIN",
          "text": "5"
        },
        {
          "type": "input_value",
          "name": "VALUE"
        }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#9966FF",
      "tooltip": "Choose a PWM pin and a value from 0 to 255. For an LED, 0 is off, 128 is half power and 255 is full power.",
      "helpUrl": ""
    },
    {
      "type": "pin_analog_read",
      "message0": "analogRead Pin %1",
      "args0": [
        {
          "type": "field_input",
          "name": "PIN",
          "text": "A0"
        }
      ],
      "output": "Number",
      "colour": "#9966FF",
      "tooltip": "Read analog value (0-1023 / 0-4095) from an analog pin",
      "helpUrl": ""
    },
    {
      type: 'arduino_millis',
      message0: 'millis()',
      output: 'Number',
      colour: '#FF4081',
      tooltip: 'Returns the milliseconds since the program started.',
    },
    {
      type: 'arduino_micros',
      message0: 'micros()',
      output: 'Number',
      colour: '#FF4081',
      tooltip: 'Returns the microseconds since the program started.',
    },
    {
      type: 'arduino_delay_microseconds',
      message0: 'delayMicroseconds %1 µs',
      args0: [{ type: 'field_number', name: 'US', value: 10, min: 0, max: 16383, precision: 1 }],
      previousStatement: null,
      nextStatement: null,
      colour: '#FF4081',
      tooltip: 'Pauses in microseconds. Use delay() for longer waits.',
    },
    {
      type: 'serial_begin',
      message0: 'Serial.begin baud rate %1',
      args0: [{
        type: 'field_dropdown',
        name: 'BAUD',
        options: SERIAL_BAUD_RATES.map(baud => [String(baud), String(baud)]),
      }],
      previousStatement: null,
      nextStatement: null,
      colour: '#4CBFE6',
      tooltip: 'Place in setup() and choose the same baud rate in the Serial Monitor.',
    },
    // 9. Serial Print
    {
      "type": "arduino_serial_print",
      "message0": "Serial.println %1",
      "args0": [
        {
          "type": "input_value",
          "name": "TEXT"
        }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#4CBFE6",
      "tooltip": "Print value to serial logging feed with newline",
      "helpUrl": ""
    },
    // 10. Serial Available
    {
      "type": "arduino_serial_available",
      "message0": "Serial.available()",
      "output": "Number",
      "colour": "#4CBFE6",
      "tooltip": "Get the number of bytes available for reading from the serial port",
      "helpUrl": ""
    },
    // 11. Serial Read
    {
      "type": "arduino_serial_read",
      "message0": "Serial.read()",
      "output": "Number",
      "colour": "#4CBFE6",
      "tooltip": "Read incoming serial data",
      "helpUrl": ""
    },
    // 12. Servo Write
    {
      "type": "arduino_servo_write",
      "message0": "Servo on Pin %1 write angle %2",
      "args0": [
        {
          "type": "field_number",
          "name": "PIN",
          "value": 9,
          "min": 0
        },
        {
          "type": "input_value",
          "name": "ANGLE"
        }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#FF6D00",
      "tooltip": "Write an angle (0-180) to a servo motor",
      "helpUrl": ""
    },
    // 13. Serial Print Inline (New)
    {
      "type": "arduino_serial_print_inline",
      "message0": "Serial.print %1",
      "args0": [
        {
          "type": "input_value",
          "name": "TEXT"
        }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#4CBFE6",
      "tooltip": "Print value to serial without newline",
      "helpUrl": ""
    },
    // 13b. Serial Write
    {
      "type": "arduino_serial_write",
      "message0": "Serial.write %1",
      "args0": [
        {
          "type": "input_value",
          "name": "TEXT"
        }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#4CBFE6",
      "tooltip": "Kirim byte / karakter biner ke Serial Monitor (Serial.write)",
      "helpUrl": ""
    },
    // 14. Arduino Map (New)
    {
      "type": "arduino_map",
      "message0": "map %1 from [%2, %3] to [%4, %5]",
      "args0": [
        { "type": "input_value", "name": "VAL" },
        { "type": "input_value", "name": "FL" },
        { "type": "input_value", "name": "FH" },
        { "type": "input_value", "name": "TL" },
        { "type": "input_value", "name": "TH" }
      ],
      "output": "Number",
      "colour": "#40BF4A",
      "tooltip": "Re-maps a number from one range to another",
      "helpUrl": ""
    },
    // 15. Arduino Constrain (New)
    {
      "type": "arduino_constrain",
      "message0": "constrain %1 between %2 and %3",
      "args0": [
        { "type": "input_value", "name": "VAL" },
        { "type": "input_value", "name": "LOW" },
        { "type": "input_value", "name": "HIGH" }
      ],
      "output": "Number",
      "colour": "#40BF4A",
      "tooltip": "Constrains a number to be within a range",
      "helpUrl": ""
    },
    // 16. Arduino Random (New)
    {
      "type": "arduino_random",
      "message0": "random between %1 and %2",
      "args0": [
        { "type": "input_value", "name": "MIN" },
        { "type": "input_value", "name": "MAX" }
      ],
      "output": "Number",
      "colour": "#40BF4A",
      "tooltip": "Generate a random number in range",
      "helpUrl": ""
    },
    // 16b. Number to String
    {
      "type": "text_number_to_string",
      "message0": "number to string %1",
      "args0": [
        { "type": "input_value", "name": "VALUE" }
      ],
      "output": "String",
      "colour": "#4CBFE6",
      "tooltip": "Convert a number or sensor value to text (Arduino: String(value))",
      "helpUrl": ""
    },
    // 16c. Number to String with Fixed Decimals
    {
      "type": "text_number_to_string_fixed",
      "message0": "number %1 to string (%2 decimals)",
      "args0": [
        { "type": "input_value", "name": "VALUE" },
        { "type": "field_number", "name": "DECIMALS", "value": 1, "min": 0, "max": 6, "precision": 1 }
      ],
      "output": "String",
      "colour": "#4CBFE6",
      "tooltip": "Convert a number to text with fixed decimal places (Arduino: String((double)(value), decimals))",
      "helpUrl": ""
    },
    // 17. Arduino Tone (New)
    {
      "type": "arduino_tone",
      "message0": "Tone on Pin %1 freq %2 Hz duration %3 ms",
      "args0": [
        { "type": "field_number", "name": "PIN", "value": 8 },
        { "type": "input_value", "name": "FREQ" },
        { "type": "input_value", "name": "DURATION" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#E040FB",
      "tooltip": "Generate a square wave of specified frequency on a pin",
      "helpUrl": ""
    },
    // 18. Arduino noTone (New)
    {
      "type": "arduino_notone",
      "message0": "noTone on Pin %1",
      "args0": [
        { "type": "field_number", "name": "PIN", "value": 8 }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#E040FB",
      "tooltip": "Stop generating square wave on pin",
      "helpUrl": ""
    },
    // 19. Arduino pulseIn (New)
    {
      "type": "arduino_pulsein",
      "message0": "pulseIn Pin %1 State %2",
      "args0": [
        { "type": "field_number", "name": "PIN", "value": 7 },
        {
          "type": "field_dropdown",
          "name": "STATE",
          "options": [
            ["HIGH", "HIGH"],
            ["LOW", "LOW"]
          ]
        }
      ],
      "output": "Number",
      "colour": "#9966FF",
      "tooltip": "Reads a pulse (either HIGH or LOW) on a pin",
      "helpUrl": ""
    },
    // 20. ESP32 WiFi Connect
    {
      "type": "esp32_wifi_connect",
      "message0": "WiFi Connect SSID %1 Pass %2",
      "args0": [
        { "type": "input_value", "name": "SSID" },
        { "type": "input_value", "name": "PASS" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#0EA5E9",
      "tooltip": "Connect ESP32 to a WiFi Access Point",
      "helpUrl": ""
    },
    // 21. ESP32 WiFi Status
    {
      "type": "esp32_wifi_status",
      "message0": "WiFi Is Connected?",
      "output": "Boolean",
      "colour": "#0EA5E9",
      "tooltip": "Check if connected to WiFi network",
      "helpUrl": ""
    },
    // 22. ESP32 WiFi IP
    {
      "type": "esp32_wifi_ip",
      "message0": "WiFi Local IP",
      "output": "String",
      "colour": "#0EA5E9",
      "tooltip": "Get local IP address of ESP32",
      "helpUrl": ""
    },
    // HTTP GET
    {
      "type": "esp32_http_get",
      "message0": "HTTP GET URL %1",
      "args0": [
        { "type": "input_value", "name": "URL" }
      ],
      "output": "String",
      "colour": "#0EA5E9",
      "tooltip": "Perform HTTP GET request and return payload",
      "helpUrl": ""
    },
    // HTTP POST
    {
      "type": "esp32_http_post",
      "message0": "HTTP POST URL %1 ContentType %2 Data %3",
      "args0": [
        { "type": "input_value", "name": "URL" },
        { "type": "input_value", "name": "CONTENT_TYPE" },
        { "type": "input_value", "name": "DATA" }
      ],
      "output": "String",
      "colour": "#0EA5E9",
      "tooltip": "Perform HTTP POST request and return payload",
      "helpUrl": ""
    },
    // WebSocket Connect
    {
      "type": "esp32_websocket_connect",
      "message0": "WebSocket Connect Host %1 Port %2 Path %3",
      "args0": [
        { "type": "input_value", "name": "HOST" },
        { "type": "input_value", "name": "PORT" },
        { "type": "input_value", "name": "PATH" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#06B6D4",
      "tooltip": "Connect to WebSocket server",
      "helpUrl": ""
    },
    // WebSocket Loop
    {
      "type": "esp32_websocket_loop",
      "message0": "WebSocket Keep Alive (Loop)",
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#06B6D4",
      "tooltip": "Keep WebSocket connection alive (place inside Loop)",
      "helpUrl": ""
    },
    // WebSocket Send
    {
      "type": "esp32_websocket_send",
      "message0": "WebSocket Send Text %1",
      "args0": [
        { "type": "input_value", "name": "TEXT" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#06B6D4",
      "tooltip": "Send text message over WebSocket",
      "helpUrl": ""
    },
    // WebSocket Has Message
    {
      "type": "esp32_websocket_has_message",
      "message0": "WebSocket Has Message?",
      "output": "Boolean",
      "colour": "#06B6D4",
      "tooltip": "Check if a new WebSocket message has arrived",
      "helpUrl": ""
    },
    // WebSocket Get Message
    {
      "type": "esp32_websocket_get_message",
      "message0": "WebSocket Read Message",
      "output": "String",
      "colour": "#06B6D4",
      "tooltip": "Read the latest WebSocket message",
      "helpUrl": ""
    },
    // Blynk Config
    {
      "type": "blynk_config",
      "message0": "Blynk Config Template ID %1 Name %2 Auth %3",
      "args0": [
        { "type": "input_value", "name": "TEMPLATE_ID" },
        { "type": "input_value", "name": "TEMPLATE_NAME" },
        { "type": "input_value", "name": "AUTH_TOKEN" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#22C55E",
      "tooltip": "Configure Blynk Template ID, Name, and Auth Token",
      "helpUrl": ""
    },
    // Blynk Begin
    {
      "type": "blynk_begin",
      "message0": "Blynk Begin Auth %1 SSID %2 Pass %3",
      "args0": [
        { "type": "input_value", "name": "AUTH" },
        { "type": "input_value", "name": "SSID" },
        { "type": "input_value", "name": "PASS" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#22C55E",
      "tooltip": "Connect to WiFi and Blynk IoT Server",
      "helpUrl": ""
    },
    // Blynk Run
    {
      "type": "blynk_run",
      "message0": "Blynk Run",
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#22C55E",
      "tooltip": "Process Blynk communications (place inside Loop)",
      "helpUrl": ""
    },
    // Blynk On Write Callback
    {
      "type": "blynk_on_write",
      "message0": "Blynk On Write %1 %2 %3",
      "args0": [
        { "type": "field_input", "name": "VPIN", "text": "V0" },
        { "type": "input_dummy" },
        { "type": "input_statement", "name": "STACK" }
      ],
      "colour": "#22C55E",
      "tooltip": "Executed when widget value changes on Virtual Pin",
      "helpUrl": ""
    },
    // Blynk Param As Int
    {
      "type": "blynk_param_as_int",
      "message0": "Blynk Parameter Value (Integer)",
      "output": "Number",
      "colour": "#22C55E",
      "tooltip": "Get integer value sent from Blynk widget in BLYNK_WRITE",
      "helpUrl": ""
    },
    // Blynk Virtual Write
    {
      "type": "blynk_virtual_write",
      "message0": "Blynk Virtual Write Pin %1 Value %2",
      "args0": [
        { "type": "field_input", "name": "VPIN", "text": "V0" },
        { "type": "input_value", "name": "VALUE" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#22C55E",
      "tooltip": "Send data to a Virtual Pin in Blynk App",
      "helpUrl": ""
    },
    // 23. ESP32 BT Begin
    {
      "type": "esp32_bluetooth_begin",
      "message0": "Bluetooth Begin Name %1",
      "args0": [
        { "type": "input_value", "name": "NAME" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#00B0FF",
      "tooltip": "Initialize Bluetooth Serial with device name",
      "helpUrl": ""
    },
    // 24. ESP32 BT Available
    {
      "type": "esp32_bluetooth_available",
      "message0": "Bluetooth Available?",
      "output": "Boolean",
      "colour": "#00B0FF",
      "tooltip": "Check if Bluetooth data is available to read",
      "helpUrl": ""
    },
    // 25. ESP32 BT Read
    {
      "type": "esp32_bluetooth_read",
      "message0": "Bluetooth Read Byte",
      "output": "Number",
      "colour": "#00B0FF",
      "tooltip": "Read byte from Bluetooth Serial connection",
      "helpUrl": ""
    },
    // 26. ESP32 BT Write
    {
      "type": "esp32_bluetooth_write",
      "message0": "Bluetooth Write %1",
      "args0": [
        { "type": "input_value", "name": "DATA" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#00B0FF",
      "tooltip": "Write value or character to Bluetooth Serial link",
      "helpUrl": ""
    },
    // 27. ESP32 Touch Read
    {
      "type": "esp32_touch_read",
      "message0": "Read Touch on Pin %1",
      "args0": [
        { "type": "field_number", "name": "PIN", "value": 4 }
      ],
      "output": "Number",
      "colour": "#00E676",
      "tooltip": "Read capacitive touch value from ESP32 touch pin",
      "helpUrl": ""
    },
    // 28. ESP32 Hall Read
    {
      "type": "esp32_hall_read",
      "message0": "Read Hall Magnetic Sensor",
      "output": "Number",
      "colour": "#00E676",
      "tooltip": "Read the ESP32 internal magnetic Hall effect sensor",
      "helpUrl": ""
    },
    // 29. DHT Init
    {
      "type": "dht_init",
      "message0": "Initialize DHT Pin %1 Type %2",
      "args0": [
        { "type": "field_input", "name": "PIN", "text": "4" },
        {
          "type": "field_dropdown",
          "name": "TYPE",
          "options": [
            ["DHT11", "DHT11"],
            ["DHT22", "DHT22"]
          ]
        }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#06B6D4",
      "tooltip": "Initialize DHT11 or DHT22 sensor on a digital pin",
      "helpUrl": ""
    },
    // 30. DHT Read Temp
    {
      "type": "dht_read_temp",
      "message0": "DHT Read Temperature (°C)",
      "output": "Number",
      "colour": "#06B6D4",
      "tooltip": "Read temperature value in Celsius from DHT sensor",
      "helpUrl": ""
    },
    // 31. DHT Read Humi
    {
      "type": "dht_read_humi",
      "message0": "DHT Read Humidity (%)",
      "output": "Number",
      "colour": "#06B6D4",
      "tooltip": "Read humidity percentage from DHT sensor",
      "helpUrl": ""
    },
    // 32. MPU6050 Init
    {
      "type": "mpu6050_init",
      "message0": "Initialize MPU6050 IMU",
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#8B5CF6",
      "tooltip": "Initialize MPU6050 Accelerometer & Gyroscope",
      "helpUrl": ""
    },
    // 33. MPU6050 Read
    {
      "type": "mpu6050_read",
      "message0": "MPU6050 Read %1",
      "args0": [
        {
          "type": "field_dropdown",
          "name": "VAL",
          "options": [
            ["Accel X", "ACCEL_X"],
            ["Accel Y", "ACCEL_Y"],
            ["Accel Z", "ACCEL_Z"],
            ["Gyro X", "GYRO_X"],
            ["Gyro Y", "GYRO_Y"],
            ["Gyro Z", "GYRO_Z"]
          ]
        }
      ],
      "output": "Number",
      "colour": "#8B5CF6",
      "tooltip": "Read Accelerometer or Gyroscope axis value from MPU6050",
      "helpUrl": ""
    },
    // 34. NeoPixel Init
    {
      "type": "neopixel_init",
      "message0": "Initialize NeoPixel Pin %1 NumPixels %2",
      "args0": [
        { "type": "field_number", "name": "PIN", "value": 5 },
        { "type": "field_number", "name": "NUM", "value": 8 }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#EC4899",
      "tooltip": "Initialize Adafruit NeoPixel strip",
      "helpUrl": ""
    },
    // 35. NeoPixel Set Color
    {
      "type": "neopixel_set_color",
      "message0": "NeoPixel Set Pixel %1 Color R %2 G %3 B %4",
      "args0": [
        { "type": "input_value", "name": "INDEX" },
        { "type": "input_value", "name": "R" },
        { "type": "input_value", "name": "G" },
        { "type": "input_value", "name": "B" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#EC4899",
      "tooltip": "Set single pixel color",
      "helpUrl": ""
    },
    // 36. NeoPixel Show
    {
      "type": "neopixel_show",
      "message0": "NeoPixel Show / Update",
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#EC4899",
      "tooltip": "Push color changes to the NeoPixel strip",
      "helpUrl": ""
    },
    // 37. MQTT Init
    {
      "type": "mqtt_init",
      "message0": "Initialize MQTT Client",
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#10B981",
      "tooltip": "Initialize WiFiClient and PubSubClient client wrappers",
      "helpUrl": ""
    },
    // 38. MQTT Connect
    {
      "type": "mqtt_connect",
      "message0": "MQTT Connect Server %1 Port %2 ClientID %3",
      "args0": [
        { "type": "input_value", "name": "SERVER" },
        { "type": "input_value", "name": "PORT" },
        { "type": "input_value", "name": "CLIENT_ID" }
      ],
      "output": "Boolean",
      "colour": "#10B981",
      "tooltip": "Connect MQTT Client to server broker",
      "helpUrl": ""
    },
    // 39. MQTT Publish
    {
      "type": "mqtt_publish",
      "message0": "MQTT Publish Topic %1 Msg %2",
      "args0": [
        { "type": "input_value", "name": "TOPIC" },
        { "type": "input_value", "name": "MSG" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#10B981",
      "tooltip": "Publish message to an MQTT topic",
      "helpUrl": ""
    },
    // 40. MQTT Subscribe
    {
      "type": "mqtt_subscribe",
      "message0": "MQTT Subscribe Topic %1",
      "args0": [
        { "type": "input_value", "name": "TOPIC" }
      ],
      "previousStatement": null,
      "tooltip": "Subscribe to an MQTT topic",
      "helpUrl": ""
    }
  ]);
} catch (e) {
  // Blocks already defined or error
}

// Define custom micro:bit blocks
try {
  Blockly.defineBlocksWithJsonArray([
    {
      "type": "basic_on_start",
      "message0": "on start",
      "message1": "%1",
      "args1": [
        { "type": "input_statement", "name": "HANDLER" }
      ],
      "colour": "#2AC1BC",
      "tooltip": "Runs once at program start"
    },
    {
      "type": "basic_forever",
      "message0": "forever",
      "message1": "%1",
      "args1": [
        { "type": "input_statement", "name": "HANDLER" }
      ],
      "colour": "#2AC1BC",
      "tooltip": "Runs continuously in a loop"
    },
    {
      "type": "basic_show_string",
      "message0": "show string %1",
      "args0": [
        { "type": "input_value", "name": "TEXT", "check": "String" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#2AC1BC",
      "tooltip": "Show text on the LED display"
    },
    {
      "type": "basic_show_number",
      "message0": "show number %1",
      "args0": [
        { "type": "input_value", "name": "NUMBER", "check": "Number" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#2AC1BC",
      "tooltip": "Show a number on the LED display"
    },
    {
      "type": "basic_show_icon",
      "message0": "show icon %1",
      "args0": [
        {
          "type": "field_dropdown",
          "name": "ICON",
          "options": [
            ["Heart", "Heart"],
            ["Smile", "Smile"],
            ["Sad", "Sad"],
            ["Confused", "Confused"],
            ["Yes", "Yes"],
            ["No", "No"]
          ]
        }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#2AC1BC",
      "tooltip": "Show an icon on the LED display"
    },
    {
      "type": "basic_clear_screen",
      "message0": "clear screen",
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#2AC1BC",
      "tooltip": "Clear the LED display"
    },
    {
      "type": "basic_pause",
      "message0": "pause (ms) %1",
      "args0": [
        { "type": "input_value", "name": "MS", "check": "Number" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#2AC1BC",
      "tooltip": "Pause for a number of milliseconds"
    },
    {
      "type": "input_on_button_pressed",
      "message0": "on button %1 pressed",
      "args0": [
        {
          "type": "field_dropdown",
          "name": "BUTTON",
          "options": [["A", "A"], ["B", "B"]]
        }
      ],
      "message1": "%1",
      "args1": [
        { "type": "input_statement", "name": "HANDLER" }
      ],
      "colour": "#12B886",
      "tooltip": "Run code when a button is pressed"
    },
    {
      "type": "input_button_is_pressed",
      "message0": "button %1 is pressed",
      "args0": [
        {
          "type": "field_dropdown",
          "name": "BUTTON",
          "options": [["A", "A"], ["B", "B"]]
        }
      ],
      "output": "Boolean",
      "colour": "#12B886",
      "tooltip": "Check if a button is currently pressed"
    },
    {
      "type": "input_temperature",
      "message0": "temperature (°C)",
      "output": "Number",
      "colour": "#12B886",
      "tooltip": "Read the internal temperature sensor"
    },
    {
      "type": "input_light_level",
      "message0": "light level",
      "output": "Number",
      "colour": "#12B886",
      "tooltip": "Read the light intensity level"
    },
    {
      "type": "input_compass_heading",
      "message0": "compass heading (°)",
      "output": "Number",
      "colour": "#12B886",
      "tooltip": "Read the compass heading direction"
    },
    {
      "type": "input_on_gesture",
      "message0": "on %1",
      "args0": [
        {
          "type": "field_dropdown",
          "name": "GESTURE",
          "options": [["shake", "shake"]]
        }
      ],
      "message1": "%1",
      "args1": [
        { "type": "input_statement", "name": "HANDLER" }
      ],
      "colour": "#12B886",
      "tooltip": "Run code when a gesture is detected"
    },
    { type: 'mb_serial_line', message0: 'Serial: tulis baris %1', args0: [{ type: 'input_value', name: 'VALUE' }], previousStatement: null, nextStatement: null, colour: '#357D91' },
    { type: 'mb_serial_write', message0: 'Serial: tulis %1', args0: [{ type: 'input_value', name: 'VALUE' }], previousStatement: null, nextStatement: null, colour: '#357D91' },
    { type: 'mb_serial_value', message0: 'Serial: tulis nama %1 dan nilai %2', args0: [{ type: 'input_value', name: 'LABEL', check: 'String' }, { type: 'input_value', name: 'VALUE' }], previousStatement: null, nextStatement: null, colour: '#357D91' },
    { type: 'mb_serial_baud', message0: 'Serial: atur baud %1', args0: [{ type: 'field_dropdown', name: 'BAUD', options: [['115200','115200'], ['9600','9600'], ['57600','57600'], ['38400','38400']] }], previousStatement: null, nextStatement: null, colour: '#357D91' },
    { type: 'mb_serial_ready', message0: 'Serial: ada data?', output: 'Boolean', colour: '#357D91' },
    { type: 'mb_serial_read', message0: 'Serial: baca teks', output: 'String', colour: '#357D91' },
    { type: 'mb_pin_touched', message0: 'pin %1 disentuh?', args0: [{ type: 'field_dropdown', name: 'PIN', options: [['P0','0'], ['P1','1'], ['P2','2']] }], output: 'Boolean', colour: '#4a90e2' },
    { type: 'mb_pin_pull', message0: 'pin %1 mode pull %2', args0: [{ type: 'field_dropdown', name: 'PIN', options: [['P0','0'], ['P1','1'], ['P2','2'], ['P8','8'], ['P12','12'], ['P16','16']] }, { type: 'field_dropdown', name: 'MODE', options: [['naik','PULL_UP'], ['turun','PULL_DOWN'], ['tanpa pull','NO_PULL']] }], previousStatement: null, nextStatement: null, colour: '#4a90e2' },
    { type: 'mb_pin_period', message0: 'pin %1 periode PWM %2 µs', args0: [{ type: 'field_dropdown', name: 'PIN', options: [['P0','0'], ['P1','1'], ['P2','2'], ['P8','8'], ['P12','12'], ['P16','16']] }, { type: 'input_value', name: 'VALUE', check: 'Number' }], previousStatement: null, nextStatement: null, colour: '#4a90e2' },
    { type: 'mb_servo_pulse', message0: 'servo pin %1 pulsa %2 µs', args0: [{ type: 'field_dropdown', name: 'PIN', options: [['P0','0'], ['P1','1'], ['P2','2'], ['P8','8'], ['P12','12'], ['P16','16']] }, { type: 'input_value', name: 'VALUE', check: 'Number' }], previousStatement: null, nextStatement: null, colour: '#4a90e2' },
    { type: 'mb_running_time', message0: 'waktu sejak dinyalakan (ms)', output: 'Number', colour: '#12B886' },
    {"type": "mb_led_toggle", "message0": "balik LED x %1 y %2", "colour": "#B33C6D", "args0": [{"type": "field_number", "name": "X", "value": 2, "min": 0, "max": 4, "precision": 1}, {"type": "field_number", "name": "Y", "value": 2, "min": 0, "max": 4, "precision": 1}], "previousStatement": null, "nextStatement": null},
    {"type": "mb_led_point", "message0": "LED x %1 y %2 menyala?", "colour": "#B33C6D", "args0": [{"type": "field_number", "name": "X", "value": 2, "min": 0, "max": 4, "precision": 1}, {"type": "field_number", "name": "Y", "value": 2, "min": 0, "max": 4, "precision": 1}], "output": "Boolean"},
    {"type": "mb_led_brightness", "message0": "atur LED x %1 y %2 kecerahan %3", "colour": "#B33C6D", "args0": [{"type": "field_number", "name": "X", "value": 2, "min": 0, "max": 4, "precision": 1}, {"type": "field_number", "name": "Y", "value": 2, "min": 0, "max": 4, "precision": 1}, {"type": "field_number", "name": "LEVEL", "value": 9, "min": 0, "max": 9, "precision": 1}], "previousStatement": null, "nextStatement": null},
    {"type": "mb_control_reset", "message0": "mulai ulang micro:bit", "colour": "#5D537B", "previousStatement": null, "nextStatement": null},
    { type: 'mb_ext_lampbit_set', message0: 'LAMP:bit %1', args0: [
      { type: 'field_dropdown', name: 'STATE', options: [['nyala','1'], ['mati','0']] },
    ], previousStatement: null, nextStatement: null, colour: '#007841' },
    { type: 'mb_ext_lampbit_light', message0: 'tingkat cahaya LAMP:bit', output: 'Number', colour: '#007841' },
    { type: 'mb_ext_lampbit_set_deadband', message0: 'atur deadband LAMP:bit %1 persen', args0: [
      { type: 'field_number', name: 'PERCENT', value: 10, min: 0, max: 50 },
    ], previousStatement: null, nextStatement: null, colour: '#007841' },
    { type: 'mb_ext_lampbit_deadband', message0: 'nilai deadband LAMP:bit', output: 'Number', colour: '#007841' },
    { type: 'mb_ext_servo16_write', message0: 'I²C 16-Servo kanal %1 sudut %2 derajat', args0: [
      { type: 'field_number', name: 'CHANNEL', value: 1, min: 1, max: 16, precision: 1 },
      { type: 'input_value', name: 'ANGLE', check: 'Number' },
    ], previousStatement: null, nextStatement: null, colour: '#35639D' },
    { type: 'mb_ext_servo16_off', message0: 'matikan sinyal I²C 16-Servo kanal %1', args0: [
      { type: 'field_number', name: 'CHANNEL', value: 1, min: 1, max: 16, precision: 1 },
    ], previousStatement: null, nextStatement: null, colour: '#35639D' },
    { type: 'mb_ext_stopbit_set', message0: 'STOP:bit %1 %2', args0: [
      { type: 'field_dropdown', name: 'PIN', options: [['merah','0'], ['kuning','1'], ['hijau','2']] },
      { type: 'field_dropdown', name: 'STATE', options: [['nyala','1'], ['mati','0']] },
    ], previousStatement: null, nextStatement: null, colour: '#AF3035' },
    { type: 'mb_ext_stopbit_off', message0: 'matikan semua lampu STOP:bit', previousStatement: null, nextStatement: null, colour: '#AF3035' },
    ...['statement', 'value'].map(mode => ({
      type: `mb_ext_python_${mode}`, message0: 'modul %1 fungsi %2 argumen %3',
      args0: [{ type: 'field_input', name: 'MODULE', text: 'driver' }, { type: 'field_input', name: 'FUNC', text: 'read' },
        { type: 'input_value', name: 'ARGS', check: 'Array' }],
      ...(mode === 'value' ? { output: null } : { previousStatement: null, nextStatement: null }),
      colour: '#286F64', inputsInline: false,
    })),
    ...['statement', 'value'].map(mode => ({
      type: `mb_ext_driver_method_${mode}`, message0: 'objek %1 metode %2 argumen %3',
      args0: [{ type: 'input_value', name: 'OBJECT' }, { type: 'field_input', name: 'FUNC', text: 'read' },
        { type: 'input_value', name: 'ARGS', check: 'Array' }],
      ...(mode === 'value' ? { output: null } : { previousStatement: null, nextStatement: null }),
      colour: '#286F64', inputsInline: false,
    })),
    { type: 'mb_ext_sonar_distance', message0: 'jarak sonar (cm) Trig %1 Echo %2',
      args0: [
        { type: 'field_dropdown', name: 'TRIG', options: [['P1','1'], ['P0','0'], ['P2','2'], ['P8','8'], ['P12','12'], ['P16','16']] },
        { type: 'field_dropdown', name: 'ECHO', options: [['P2','2'], ['P0','0'], ['P1','1'], ['P8','8'], ['P12','12'], ['P16','16']] },
      ], output: 'Number', colour: '#26716F', tooltip: 'Gunakan pin Trig dan Echo yang berbeda. Gunakan sensor 3,3 V atau penyesuai level pada Echo. Hasil -1 jika tidak ada gema.' },
    { type: 'mb_ext_i2c_scan', message0: 'pindai alamat I²C', output: 'Array', colour: '#316A86' },
    { type: 'mb_ext_compass_calibrate', message0: 'kalibrasi kompas', previousStatement: null, nextStatement: null, colour: '#396F58' },
    { type: 'mb_ext_compass_strength', message0: 'kuat medan magnet', output: 'Number', colour: '#396F58' },
    { type: 'mb_ext_speech_say', message0: 'ucapkan %1', args0: [{ type: 'input_value', name: 'TEXT' }], previousStatement: null, nextStatement: null, colour: '#6D5294' },
    { type: 'mb_ext_mic_level', message0: 'tingkat suara mikrofon V2', output: 'Number', colour: '#A34E63' },
    {"type": "mb_ext_servo_stop", "message0": "hentikan servo pada pin %1", "colour": "#35639D", "args0": [{"type": "field_dropdown", "name": "PIN", "options": [["P0", "0"], ["P1", "1"], ["P2", "2"]]}], "previousStatement": null, "nextStatement": null},
    {"type": "mb_ext_neo_init", "message0": "buat NeoPixel pin %1 jumlah %2", "colour": "#845CB5", "args0": [{"type": "field_dropdown", "name": "PIN", "options": [["P0", "0"], ["P1", "1"], ["P2", "2"]]}, {"type": "field_number", "name": "COUNT", "value": 8, "min": 1, "max": 256, "precision": 1}], "previousStatement": null, "nextStatement": null},
    {"type": "mb_ext_neo_set", "message0": "NeoPixel pin %1 piksel %2 merah %3 hijau %4 biru %5", "colour": "#845CB5", "args0": [{"type": "field_dropdown", "name": "PIN", "options": [["P0", "0"], ["P1", "1"], ["P2", "2"]]}, {"type": "field_number", "name": "INDEX", "value": 0, "min": 0, "max": 255, "precision": 1}, {"type": "field_number", "name": "RED", "value": 32, "min": 0, "max": 255, "precision": 1}, {"type": "field_number", "name": "GREEN", "value": 16, "min": 0, "max": 255, "precision": 1}, {"type": "field_number", "name": "BLUE", "value": 0, "min": 0, "max": 255, "precision": 1}], "previousStatement": null, "nextStatement": null},
    {"type": "mb_ext_neo_show", "message0": "tampilkan warna NeoPixel pin %1", "colour": "#845CB5", "args0": [{"type": "field_dropdown", "name": "PIN", "options": [["P0", "0"], ["P1", "1"], ["P2", "2"]]}], "previousStatement": null, "nextStatement": null},
    {"type": "mb_ext_neo_clear", "message0": "matikan NeoPixel pin %1", "colour": "#845CB5", "args0": [{"type": "field_dropdown", "name": "PIN", "options": [["P0", "0"], ["P1", "1"], ["P2", "2"]]}], "previousStatement": null, "nextStatement": null},
    {"type": "mb_ext_log_label", "message0": "atur kolom log %1", "colour": "#357D67", "args0": [{"type": "field_input", "name": "LABEL", "text": "temperature"}], "previousStatement": null, "nextStatement": null},
    {"type": "mb_ext_log_add", "message0": "catat %1 nilai %2", "colour": "#357D67", "args0": [{"type": "field_input", "name": "LABEL", "text": "temperature"}, {"type": "input_value", "name": "VALUE"}], "previousStatement": null, "nextStatement": null},
    { type: 'mb_image_create', message0: 'gambar LED %1', args0: [{ type: 'field_input', name: 'IMAGE', text: '09090:99999:99999:09990:00900' }], output: 'MicrobitImage', colour: '#247C8B', tooltip: 'Isi lima baris dengan lima angka (0–9), dipisahkan oleh titik dua.' },
    { type: 'mb_image_show', message0: 'tampilkan gambar %1', args0: [{ type: 'input_value', name: 'IMAGE', check: 'MicrobitImage' }], previousStatement: null, nextStatement: null, colour: '#247C8B' },
    { type: 'mb_led_plot', message0: 'nyalakan LED x %1 y %2', args0: [{ type: 'field_number', name: 'X', value: 2, min: 0, max: 4, precision: 1 }, { type: 'field_number', name: 'Y', value: 2, min: 0, max: 4, precision: 1 }], previousStatement: null, nextStatement: null, colour: '#B33C6D' },
    { type: 'mb_led_unplot', message0: 'matikan LED x %1 y %2', args0: [{ type: 'field_number', name: 'X', value: 2, min: 0, max: 4, precision: 1 }, { type: 'field_number', name: 'Y', value: 2, min: 0, max: 4, precision: 1 }], previousStatement: null, nextStatement: null, colour: '#B33C6D' },
    { type: 'mb_acceleration', message0: 'percepatan %1 (mg)', args0: [{ type: 'field_dropdown', name: 'AXIS', options: [['X', 'x'], ['Y', 'y'], ['Z', 'z'], ['besar', 'strength']] }], output: 'Number', colour: '#12B886' },
    { type: 'music_ring_tone', message0: 'bunyikan nada %1 Hz', args0: [{ type: 'input_value', name: 'NOTE', check: 'Number' }], previousStatement: null, nextStatement: null, colour: '#E286F2' },
    { type: 'music_rest', message0: 'jeda musik %1 ms', args0: [{ type: 'input_value', name: 'DURATION', check: 'Number' }], previousStatement: null, nextStatement: null, colour: '#E286F2' },
    { type: 'music_stop', message0: 'hentikan musik', previousStatement: null, nextStatement: null, colour: '#E286F2' },
    { type: 'music_set_tempo', message0: 'atur tempo %1 BPM', args0: [{ type: 'input_value', name: 'BPM', check: 'Number' }], previousStatement: null, nextStatement: null, colour: '#E286F2' },
    { type: 'music_tempo', message0: 'tempo (BPM)', output: 'Number', colour: '#E286F2' },
    { type: 'music_beat', message0: 'durasi %1 ketuk (ms)', args0: [{ type: 'field_dropdown', name: 'BEAT', options: [['1', '1'], ['½', '0.5'], ['¼', '0.25'], ['2', '2'], ['4', '4']] }], output: 'Number', colour: '#E286F2' },
    { type: 'music_note_frequency', message0: 'frekuensi nada %1 (Hz)', args0: [{ type: 'field_dropdown', name: 'NOTE', options: [['C4', '262'], ['D4', '294'], ['E4', '330'], ['F4', '349'], ['G4', '392'], ['A4', '440'], ['B4', '494'], ['C5', '523']] }], output: 'Number', colour: '#E286F2' },
    { type: 'radio_set_group', message0: 'atur grup radio %1', args0: [{ type: 'input_value', name: 'GROUP', check: 'Number' }], previousStatement: null, nextStatement: null, colour: '#74C0FC' },
    { type: 'radio_send_string', message0: 'kirim teks radio %1', args0: [{ type: 'input_value', name: 'TEXT', check: 'String' }], previousStatement: null, nextStatement: null, colour: '#74C0FC' },
    { type: 'radio_receive_string', message0: 'terima teks radio', output: 'String', colour: '#74C0FC' },
    {
      "type": "music_play_tone",
      "message0": "play tone %1 for (ms) %2",
      "args0": [
        { "type": "input_value", "name": "NOTE", "check": "Number" },
        { "type": "input_value", "name": "DURATION", "check": "Number" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#E286F2",
      "tooltip": "Play a tone at a given frequency"
    },
    {
      "type": "radio_send_number",
      "message0": "radio send number %1",
      "args0": [
        { "type": "input_value", "name": "NUM", "check": "Number" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#74C0FC",
      "tooltip": "Send a number via radio signal"
    },
    {
      "type": "pins_digital_write",
      "message0": "digital write pin %1 to %2",
      "args0": [
        {
          "type": "field_dropdown",
          "name": "PIN",
          "options": [["P0", "P0"], ["P1", "P1"], ["P2", "P2"]]
        },
        { "type": "input_value", "name": "VALUE", "check": "Number" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#4a90e2",
      "tooltip": "Write HIGH or LOW to a pin"
    },
    {
      "type": "pins_analog_write",
      "message0": "analog write pin %1 to %2",
      "args0": [
        {
          "type": "field_dropdown",
          "name": "PIN",
          "options": [["P0", "P0"], ["P1", "P1"], ["P2", "P2"]]
        },
        { "type": "input_value", "name": "VALUE", "check": "Number" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#4a90e2",
      "tooltip": "Write an analog (PWM) value to a pin"
    },
    {
      "type": "pins_digital_read",
      "message0": "digital read pin %1",
      "args0": [
        {
          "type": "field_dropdown",
          "name": "PIN",
          "options": [["P0", "P0"], ["P1", "P1"], ["P2", "P2"]]
        }
      ],
      "output": "Number",
      "colour": "#4a90e2",
      "tooltip": "Read the digital state of a pin"
    },
    {
      "type": "pins_analog_read",
      "message0": "analog read pin %1",
      "args0": [
        {
          "type": "field_dropdown",
          "name": "PIN",
          "options": [["P0", "P0"], ["P1", "P1"], ["P2", "P2"]]
        }
      ],
      "output": "Number",
      "colour": "#4a90e2",
      "tooltip": "Read the analog value of a pin"
    },
    {
      "type": "pins_servo_write",
      "message0": "servo write pin %1 to %2",
      "args0": [
        {
          "type": "field_dropdown",
          "name": "PIN",
          "options": [["P0", "P0"], ["P1", "P1"], ["P2", "P2"]]
        },
        { "type": "input_value", "name": "VALUE", "check": "Number" }
      ],
      "previousStatement": null,
      "nextStatement": null,
      "colour": "#4a90e2",
      "tooltip": "Set the servo motor angle on a pin"
    }
  ]);

  // Programmatically register basic_show_leds with its 5x5 checkbox fields
  if (!Blockly.Blocks['basic_show_leds']) {
    Blockly.Blocks['basic_show_leds'] = {
      init: function () {
        this.appendDummyInput().appendField("show LED");
        for (let r = 0; r < 5; r++) {
          const input = this.appendDummyInput();
          for (let c = 0; c < 5; c++) {
            input.appendField(new Blockly.FieldCheckbox("FALSE"), `LED${c}${r}`);
          }
        }
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#2AC1BC');
        this.setTooltip("Show a pattern on the LED grid");
      }
    };
  }
} catch (e) {
  console.warn("Microbit custom blocks register error:", e);
}

// ─── Library Signature Database ────────────────────────────────────────────
// Maps library name patterns to block definitions + toolbox XML.
// Used to auto-generate Blockly blocks when a library is installed from GitHub.
const LIBRARY_SIGNATURES: Array<{
  patterns: string[];
  categoryName: string;
  colour: string;
  blocks: Array<{ type: string; message: string; inputs?: any[]; isStatement?: boolean; isValue?: boolean }>;
}> = [
  {
    patterns: ['liquidcrystal', 'lcd', 'display', 'screen', 'oled', 'tft', 'ili9', 'st7', 'ssd1'],
    categoryName: 'Display (LCD I2C)',
    colour: '#f2c94c',
    blocks: [
      { type: 'lib_display_begin',   message: 'LCD I2C 16x2 · begin (0x27)',              isStatement: true },
      { type: 'lib_display_clear',   message: 'LCD I2C clear',    isStatement: true },
      { type: 'lib_display_print',   message: 'LCD I2C print %1',                   inputs: [{ name: 'TEXT', type: 'input_value' }], isStatement: true },
      { type: 'lib_display_setcursor', message: 'LCD I2C set cursor · column %1 row %2', inputs: [{ name: 'X', type: 'field_number', value: 0 }, { name: 'Y', type: 'field_number', value: 0 }], isStatement: true },
    ],
  },
  {
    patterns: ['fastled', 'crgb', 'ledstrip', 'ws2812', 'sk6812'],
    categoryName: 'FastLED',
    colour: '#eb5757',
    blocks: [
      { type: 'lib_fastled_begin',   message: 'FastLED AddLeds Pin %1 Count %2', inputs: [{ name: 'PIN', type: 'field_number', value: 5 }, { name: 'NUM', type: 'field_number', value: 60 }], isStatement: true },
      { type: 'lib_fastled_show',    message: 'FastLED Show',               isStatement: true },
      { type: 'lib_fastled_setrgb',  message: 'FastLED Set LED %1 R %2 G %3 B %4', inputs: [{ name: 'IDX', type: 'field_number', value: 0 }, { name: 'R', type: 'field_number', value: 255 }, { name: 'G', type: 'field_number', value: 0 }, { name: 'B', type: 'field_number', value: 0 }], isStatement: true },
      { type: 'lib_fastled_brightness', message: 'FastLED Brightness %1', inputs: [{ name: 'VAL', type: 'field_number', value: 128 }], isStatement: true },
    ],
  },
  {
    patterns: ['stepper', 'motor', 'l298', 'l293', 'drv8825', 'a4988', 'accelstepper'],
    categoryName: 'Stepper Motor',
    colour: '#27ae60',
    blocks: [
      { type: 'lib_stepper_begin',  message: 'Stepper Setup Steps %1 Pin1 %2 Pin2 %3', inputs: [{ name: 'STEPS', type: 'field_number', value: 200 }, { name: 'P1', type: 'field_number', value: 8 }, { name: 'P2', type: 'field_number', value: 9 }], isStatement: true },
      { type: 'lib_stepper_setspeed', message: 'Stepper SetSpeed %1 RPM', inputs: [{ name: 'SPD', type: 'field_number', value: 100 }], isStatement: true },
      { type: 'lib_stepper_step',   message: 'Stepper Move %1 steps',      inputs: [{ name: 'N', type: 'field_number', value: 100 }], isStatement: true },
    ],
  },
  {
    patterns: ['sd', 'sdcard', 'sd_fat', 'fatfs'],
    categoryName: 'SD Card',
    colour: '#219653',
    blocks: [
      { type: 'lib_sd_begin',  message: 'SD Begin CS Pin %1', inputs: [{ name: 'PIN', type: 'field_number', value: 5 }], isStatement: true },
      { type: 'lib_sd_open',   message: 'SD Open File %1',    inputs: [{ name: 'NAME', type: 'input_value' }], isStatement: true },
      { type: 'lib_sd_write',  message: 'SD Write %1',        inputs: [{ name: 'DATA', type: 'input_value' }], isStatement: true },
      { type: 'lib_sd_close',  message: 'SD Close File',      isStatement: true },
    ],
  },
  {
    patterns: ['bmp', 'bme280', 'bme680', 'lps', 'pressure', 'barometer'],
    categoryName: 'Pressure Sensor',
    colour: '#9b51e0',
    blocks: [
      { type: 'lib_bme_begin',    message: 'Pressure Sensor Begin',           isStatement: true },
      { type: 'lib_bme_temp',     message: 'Read Temperature (°C)',            isValue: true },
      { type: 'lib_bme_pressure', message: 'Read Pressure (hPa)',              isValue: true },
      { type: 'lib_bme_humidity', message: 'Read Humidity (%)',                isValue: true },
    ],
  },
  {
    patterns: ['gps', 'nmea', 'tinygps', 'neo6', 'neo7', 'neo8'],
    categoryName: 'GPS',
    colour: '#2f80ed',
    blocks: [
      { type: 'lib_gps_begin',   message: 'GPS Begin Baud %1', inputs: [{ name: 'BAUD', type: 'field_number', value: 9600 }], isStatement: true },
      { type: 'lib_gps_lat',     message: 'GPS Latitude',      isValue: true },
      { type: 'lib_gps_lng',     message: 'GPS Longitude',     isValue: true },
      { type: 'lib_gps_speed',   message: 'GPS Speed (km/h)',  isValue: true },
    ],
  },
  {
    patterns: ['pn532', 'adafruit_pn532', 'adafruit pn532', 'rfid', 'nfc'],
    categoryName: 'PN532 RFID / NFC',
    colour: '#06b6d4',
    blocks: [
      { type: 'lib_rfid_i2c_begin',  message: 'PN532 RFID Begin (I2C) SDA Pin %1 SCL Pin %2', inputs: [{ name: 'SDA', type: 'field_input', text: '21' }, { name: 'SCL', type: 'field_input', text: '22' }], isStatement: true },
      { type: 'lib_rfid_begin',      message: 'PN532 RFID Begin IRQ Pin %1 Reset Pin %2', inputs: [{ name: 'IRQ', type: 'field_input', text: '2' }, { name: 'RESET', type: 'field_input', text: '3' }], isStatement: true },
      { type: 'lib_rfid_print_uid',  message: 'PN532 Print Card UID to Serial', isStatement: true },
      { type: 'lib_rfid_iscard',     message: 'PN532 Card Detected? (Boolean)', isValue: true },
      { type: 'lib_rfid_read',       message: 'PN532 Read Card UID (Hex)', isValue: true },
    ],
  },
  {
    patterns: ['keypad', 'keyboard', 'matrix4x4', '4x4', '3x4'],
    categoryName: 'Keypad',
    colour: '#f2994a',
    blocks: [
      { type: 'lib_keypad_begin', message: 'Keypad Begin',         isStatement: true },
      { type: 'lib_keypad_read',  message: 'Keypad Read Key',      isValue: true },
    ],
  },
];

// Register Blockly block definitions for a given library signature on demand.
// Safe to call multiple times — duplicate types are skipped or updated.
function registerLibraryBlocks(sig: typeof LIBRARY_SIGNATURES[0]) {
  const newDefs: any[] = [];
  sig.blocks.forEach(bd => {
    // If already registered with fixed universal output, skip
    if (Blockly.Blocks[bd.type] && (Blockly.Blocks[bd.type] as any)._robolabRegistered) return;
    delete Blockly.Blocks[bd.type];
    const def: any = {
      type: bd.type,
      message0: bd.message,
      colour: sig.colour,
      tooltip: bd.message,
      helpUrl: '',
    };
    if (bd.inputs && bd.inputs.length > 0) {
      def.args0 = bd.inputs.map(inp => {
        if (inp.type === 'input_value') {
          return { type: 'input_value', name: inp.name };
        }
        if (inp.type === 'field_input') {
          return { type: 'field_input', name: inp.name, text: inp.text ?? 'D2' };
        }
        return { type: 'field_number', name: inp.name, value: inp.value ?? 0 };
      });
    }
    if (bd.isStatement) {
      def.previousStatement = null;
      def.nextStatement = null;
    } else if (bd.isValue) {
      // output: null allows connection to ANY input type (Boolean, Number, String, etc.)
      def.output = null;
    }
    newDefs.push(def);
  });
  if (newDefs.length > 0) {
    try { 
      Blockly.defineBlocksWithJsonArray(newDefs); 
      sig.blocks.forEach(bd => {
        if (Blockly.Blocks[bd.type]) {
          (Blockly.Blocks[bd.type] as any)._robolabRegistered = true;
        }
      });
    } catch (_) {}
  }
}

// Explicit definition for PN532 RFID/NFC core blocks ensuring perfect shapes and universal connections
Blockly.Blocks['lib_rfid_i2c_begin'] = {
  init: function (this: any) {
    this.appendDummyInput()
      .appendField("PN532 RFID Begin (I2C) SDA Pin")
      .appendField(new Blockly.FieldTextInput("21"), "SDA")
      .appendField("SCL Pin")
      .appendField(new Blockly.FieldTextInput("22"), "SCL");
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour("#06b6d4");
    this.setTooltip("Inisialisasi modul RFID PN532 via I2C (ESP32: SDA 21, SCL 22; Uno: SDA A4, SCL A5). Pastikan DIP switch pada modul: SEL0=ON(1), SEL1=OFF(0).");
    (this as any)._robolabRegistered = true;
  }
};

Blockly.Blocks['lib_rfid_begin'] = {
  init: function (this: any) {
    this.appendDummyInput()
      .appendField("PN532 RFID Begin IRQ Pin")
      .appendField(new Blockly.FieldTextInput("2"), "IRQ")
      .appendField("Reset Pin")
      .appendField(new Blockly.FieldTextInput("3"), "RESET");
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour("#06b6d4");
    this.setTooltip("Inisialisasi modul RFID PN532 via SPI");
    (this as any)._robolabRegistered = true;
  }
};

Blockly.Blocks['lib_rfid_print_uid'] = {
  init: function (this: any) {
    this.appendDummyInput()
      .appendField("PN532 Print Card UID to Serial");
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour("#06b6d4");
    this.setTooltip("Mencetak UID kartu RFID / NFC yang terdeteksi ke Serial Monitor secara otomatis");
    (this as any)._robolabRegistered = true;
  }
};

Blockly.Blocks['lib_rfid_iscard'] = {
  init: function (this: any) {
    this.appendDummyInput()
      .appendField("PN532 Card Detected? (Boolean)");
    this.setOutput(true, null);
    this.setColour("#06b6d4");
    this.setTooltip("Mengembalikan true jika kartu atau tag RFID / NFC terdeteksi di dekat reader PN532");
    (this as any)._robolabRegistered = true;
  }
};

Blockly.Blocks['lib_rfid_read'] = {
  init: function (this: any) {
    this.appendDummyInput()
      .appendField("PN532 Read Card UID (Hex)");
    this.setOutput(true, null);
    this.setColour("#06b6d4");
    this.setTooltip("Mengembalikan nomor UID kartu RFID / NFC dalam format teks heksadesimal (contoh: 53 7A 92 1F)");
    (this as any)._robolabRegistered = true;
  }
};

// Backward-compatibility fallbacks for workspaces with old MFRC522 blocks
Blockly.Blocks['mfrc522_begin'] = {
  init: function (this: any) {
    this.appendDummyInput()
      .appendField("RFID Begin SS/SDA Pin")
      .appendField(new Blockly.FieldTextInput("10"), "SS_PIN");
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour("#06b6d4");
    (this as any)._robolabRegistered = true;
  }
};
Blockly.Blocks['mfrc522_is_card'] = {
  init: function (this: any) {
    this.appendDummyInput().appendField("RFID Card Detected?");
    this.setOutput(true, null);
    this.setColour("#06b6d4");
    (this as any)._robolabRegistered = true;
  }
};
Blockly.Blocks['mfrc522_read_serial'] = {
  init: function (this: any) {
    this.appendDummyInput().appendField("RFID Read Card Serial");
    this.setOutput(true, null);
    this.setColour("#06b6d4");
    (this as any)._robolabRegistered = true;
  }
};
Blockly.Blocks['mfrc522_get_uid'] = {
  init: function (this: any) {
    this.appendDummyInput().appendField("RFID Read Card UID");
    this.setOutput(true, null);
    this.setColour("#06b6d4");
    (this as any)._robolabRegistered = true;
  }
};
Blockly.Blocks['mfrc522_print_uid'] = {
  init: function (this: any) {
    this.appendDummyInput().appendField("RFID Print UID to Serial");
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour("#06b6d4");
    (this as any)._robolabRegistered = true;
  }
};
Blockly.Blocks['mfrc522_halt'] = {
  init: function (this: any) {
    this.appendDummyInput().appendField("RFID Halt Card");
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour("#06b6d4");
    (this as any)._robolabRegistered = true;
  }
};

// Pre-register all built-in signature blocks at load time & disable native Blockly 8px left border bar
try {
  if ((Blockly as any).ToolboxCategory) {
    (Blockly as any).ToolboxCategory.borderWidth = 0;
  }
  LIBRARY_SIGNATURES.forEach(sig => registerLibraryBlocks(sig));
} catch (e) {
  console.warn("Library signatures pre-registration warning:", e);
}

interface BlocklyEditorProps {
  libraryFocus?: string;
  codeType: 'arduino' | 'python';
  board?: string;
  port?: string;
  isLocalBridgeOnline?: boolean;
  onPortSelected?: (port: string) => void;
  onCodeChange: (code: string, otherCode?: string) => void;
  onCollapse?: () => void;
  installedLibraries?: (string | { name: string; parsedApi?: any; headers?: string[]; isCustom?: boolean; mainHeader?: string; className?: string })[];
  isSyncWithBlocks?: boolean;
  workspaceXml?: string | null;
  onWorkspaceChange?: (xmlText: string) => void;
  activeFile?: string;
  isRunning?: boolean;
  onRunSimulator?: (code: string) => void;
  onStopSimulator?: () => void;
  onSyncToCode?: (arduinoCode: string, pythonCode: string) => void;
  themeMode?: 'dark' | 'light';
  onMicrobitPreview?: (frames: string[]) => void;
  compact?: boolean;
  microbitExtensionScope?: string;
  onOpenPxt?: (dependency: string | null) => void;
  microbitModules?: Record<string, string>;
  onUpdateMicrobitModule?: (path: string, source: string | null) => void;
  showRobotPlan?: boolean;
  robotHardwareConfig?: RobotHardwareConfig;
  activeRobotHighlight?: ActiveExecutionHighlight;
  onRobotPlansExtracted?: (
    plans: RobotPlan[],
    activePlanId: number,
    hwPatch?: Partial<RobotHardwareConfig>
  ) => void;
}

const getBlockTypesForLibrary = (libName: string): string[] => {
  const lower = libName.toLowerCase();
  
  // 1. Hardcoded libraries
  if (lower.includes('mfrc522')) return ['mfrc522_begin', 'mfrc522_is_card', 'mfrc522_read_serial', 'mfrc522_get_uid', 'mfrc522_print_uid', 'mfrc522_halt'];
  if (lower.includes('rfid') || lower.includes('pn532') || lower.includes('nfc')) {
    return ['lib_rfid_i2c_begin', 'lib_rfid_begin', 'lib_rfid_print_uid', 'lib_rfid_iscard', 'lib_rfid_read'];
  }
  if (lower.includes('dht')) {
    return ['dht_init', 'dht_read_temp', 'dht_read_humi'];
  }
  if (lower.includes('mpu6050') || lower.includes('mpu_6050')) {
    return ['mpu6050_init', 'mpu6050_read'];
  }
  if (lower.includes('neopixel') || lower.includes('neo_pixel')) {
    return ['neopixel_init', 'neopixel_set_color', 'neopixel_show'];
  }
  if (lower.includes('mqtt') || lower.includes('pubsub')) {
    return ['mqtt_init', 'mqtt_connect', 'mqtt_publish', 'mqtt_subscribe'];
  }
  if (lower.includes('servo')) {
    return ['arduino_servo_write'];
  }
  if (lower.includes('ultrasonic') || lower.includes('hcsr04') || lower.includes('hc_sr04')) {
    return ['sensor_ultrasonic'];
  }
  if (lower.includes('irremote') || lower.includes('ir_remote') || lower.includes('infrared')) {
    return ['arduino_serial_available', 'arduino_serial_read'];
  }
  
  // 2. Dynamic LIBRARY_SIGNATURES scan
  const sig = LIBRARY_SIGNATURES.find(s => s.patterns.some(pat => lower.includes(pat)));
  if (sig) {
    return sig.blocks.map(b => b.type);
  }
  
  // 3. Custom / GitHub / Verified libraries
  return [];
};

export function getLibraryIcon(libName: string, category: string = ''): string {
  const str = (libName + ' ' + category).toLowerCase();
  if (/tds|ph|ec|turbidity|water|liquid|flow|moisture|soil/.test(str)) return '💧';
  if (/distance|ultrasonic|sonar|laser|tof|vl53|hcsr|range/.test(str)) return '📏';
  if (/temp|humi|dht|bme|bmp|therm|ds18b20/.test(str)) return '🌡️';
  if (/oled|lcd|display|screen|tft|ssd1306|gfx|ili9|st7/.test(str)) return '🖥️';
  if (/servo|motor|stepper|accelstep|l298|l293|drv/.test(str)) return '⚙️';
  if (/mpu|gyro|accel|motion|imu|compass|bno/.test(str)) return '🧭';
  if (/rfid|nfc|pn532|mfrc|card/.test(str)) return '💳';
  if (/mp3|sound|audio|dfplayer|voice|speaker|buzzer/.test(str)) return '🎵';
  if (/rtc|clock|ds3231|ds1307|time/.test(str)) return '⏰';
  if (/mqtt|wifi|ble|bluetooth|esp|lora|radio|wireless|sub/.test(str)) return '📡';
  if (/scale|loadcell|hx711|weigh/.test(str)) return '⚖️';
  return '📦';
}

export const registerCustomLibBlocks = (
  prefix: string,
  libName: string,
  parsedApi?: any,
  known?: any,
  colour?: string
) => {
  const safeName = libName.replace(/[^a-zA-Z0-9_]/g, '_');
  const typeDefPin    = `${prefix}_define_pin`;
  const typeSetPin    = `${prefix}_set_pin`;
  const typeAttachPin = `${prefix}_attach_pin`;
  const typeBegin     = `${prefix}_begin`;
  const typeBeginPin  = `${prefix}_begin_pin`;
  const typeInitPin   = `${prefix}_init_pin`;
  const typeRead      = `${prefix}_read`;
  const typeReadFunc  = `${prefix}_read_func`;
  const typeCallVal   = `${prefix}_call_val`;
  const typeStatus    = `${prefix}_status`;
  const typeWrite     = `${prefix}_write`;
  const typePrint     = `${prefix}_print`;
  const typeCall      = `${prefix}_call`;
  const typeUpdate    = `${prefix}_update`;
  const typeReset     = `${prefix}_reset`;
  const typeInitObj   = `${prefix}_init`;

  const categoryTitle = known?.categoryName || libName;
  const col = colour || known?.colour || '#0284c7';
  const icon = getLibraryIcon(libName, categoryTitle);
  const className = parsedApi?.className || known?.className || safeName;
  let instName = known?.instanceName || parsedApi?.instanceName;
  if (!instName) {
    const stripped = className.replace(/^(?:Adafruit_|DFRobot_|SparkFun_)/i, '');
    instName = (stripped.charAt(0).toLowerCase() + stripped.slice(1)).replace(/[^a-zA-Z0-9_]/g, '_');
  }

  // 1. Dedicated Init Block: e.g. custom_gravitytds_init
  if (!Blockly.Blocks[typeInitObj]) {
    Blockly.Blocks[typeInitObj] = {
      init: function () {
        this.appendDummyInput().appendField(`${icon} Create Sensor Object ${categoryTitle}`);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(col);
        this.setTooltip(`Menyiapkan objek ${className} (${instName}) di program Arduino`);
      }
    };
    (Blockly.Blocks[typeInitObj] as any)._libMeta = { libName, instName, className, isInit: true };
  }

  // 2. Specific Methods registration
  const rawMethods: any[] = (Array.isArray(parsedApi?.methods) && parsedApi.methods.length > 0)
    ? parsedApi.methods
    : (known?.methods || []);

  const methods: any[] = rawMethods.filter((m: any) =>
    m.name &&
    !m.name.startsWith('_') &&
    !m.name.startsWith('operator')
  );

  methods.forEach((m: any) => {
    const safeM = m.name.toLowerCase().replace(/[^a-zA-Z0-9_]/g, '_');
    const blockType = `${prefix}_${safeM}`;
    if (!Blockly.Blocks[blockType]) {
      const isVoid = m.returnType === 'void';
      const paramCount = Array.isArray(m.params) ? m.params.length : 0;

      Blockly.Blocks[blockType] = {
        init: function () {
          const title = `${icon} ${categoryTitle}: ${m.name}`;
          if (isVoid) {
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(col);

            if (paramCount === 0) {
              this.appendDummyInput().appendField(title);
            } else if (paramCount === 1) {
              const pName = (m.params[0] || 'nilai').replace(/=[^,]+$/, '').trim();
              const isPin = /(?:pin|rx|tx|sda|scl|cs)/i.test(pName) || /^[AD]?\d+$/i.test(pName);
              if (isPin) {
                this.appendDummyInput()
                  .appendField(title)
                  .appendField(new Blockly.FieldTextInput(pName || 'A1'), 'PIN');
              } else {
                this.appendDummyInput().appendField(title);
                this.appendValueInput('PARAM').appendField(pName);
              }
            } else {
              this.appendDummyInput().appendField(title);
              m.params.forEach((p: string, idx: number) => {
                const cleanP = p.replace(/=[^,]+$/, '').trim();
                this.appendValueInput(`PARAM${idx}`).appendField(cleanP || `Param ${idx + 1}`);
              });
            }
          } else {
            this.setOutput(true, m.returnType === 'Boolean' ? 'Boolean' : (m.returnType === 'Number' ? 'Number' : null));
            this.setColour(col);

            if (paramCount === 0) {
              this.appendDummyInput().appendField(title);
            } else {
              this.appendDummyInput().appendField(title);
              m.params.forEach((p: string, idx: number) => {
                const cleanP = p.replace(/=[^,]+$/, '').trim();
                this.appendValueInput(`PARAM${idx}`).appendField(cleanP || `Param ${idx + 1}`);
              });
            }
          }
          this.setTooltip(m.doc || `${libName}.${m.name}()`);
        }
      };
      (Blockly.Blocks[blockType] as any)._libMeta = {
        libName,
        instName,
        className,
        methodName: m.name,
        returnType: m.returnType,
        params: m.params
      };
    }
  });

  if (!Blockly.Blocks[typeDefPin]) {
    Blockly.Blocks[typeDefPin] = {
      init: function () {
        this.appendDummyInput()
          .appendField(`${libName} #define Pin`)
          .appendField(new Blockly.FieldTextInput(`${safeName.toUpperCase()}_PIN`), 'PIN_NAME')
          .appendField('=')
          .appendField(new Blockly.FieldTextInput('2'), 'PIN_NUM');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#8B5CF6');
        this.setTooltip(`Definisikan pin untuk ${libName}`);
      }
    };
  }

  if (!Blockly.Blocks[typeSetPin]) {
    Blockly.Blocks[typeSetPin] = {
      init: function () {
        this.appendDummyInput()
          .appendField(`${libName} Setup Pin`)
          .appendField(new Blockly.FieldTextInput('2'), 'PIN')
          .appendField('Mode')
          .appendField(new Blockly.FieldDropdown([['OUTPUT', 'OUTPUT'], ['INPUT', 'INPUT'], ['INPUT_PULLUP', 'INPUT_PULLUP']]), 'MODE');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#8B5CF6');
        this.setTooltip(`Konfigurasi pin untuk ${libName}`);
      }
    };
  }

  if (!Blockly.Blocks[typeAttachPin]) {
    Blockly.Blocks[typeAttachPin] = {
      init: function () {
        this.appendDummyInput()
          .appendField(`${libName} Attach Pin`)
          .appendField(new Blockly.FieldTextInput('2'), 'PIN');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#8B5CF6');
        this.setTooltip(`Hubungkan pin ke ${libName}`);
      }
    };
  }

  if (!Blockly.Blocks[typeBegin]) {
    Blockly.Blocks[typeBegin] = {
      init: function () {
        this.appendDummyInput().appendField(`${libName} Begin`);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#6366f1');
        this.setTooltip(`Inisialisasi library ${libName}`);
      }
    };
  }

  if (!Blockly.Blocks[typeBeginPin]) {
    Blockly.Blocks[typeBeginPin] = {
      init: function () {
        this.appendDummyInput()
          .appendField(`${libName} Begin on Pin`)
          .appendField(new Blockly.FieldTextInput('2'), 'PIN');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#6366f1');
        this.setTooltip(`Inisialisasi library ${libName} dengan pin`);
      }
    };
  }

  if (!Blockly.Blocks[typeInitPin]) {
    Blockly.Blocks[typeInitPin] = {
      init: function () {
        this.appendDummyInput()
          .appendField(`${libName} Attach Pin`)
          .appendField(new Blockly.FieldTextInput('2'), 'PIN');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#8B5CF6');
        this.setTooltip(`Inisialisasi objek ${libName} ke pin`);
      }
    };
  }

  if (!Blockly.Blocks[typeRead]) {
    Blockly.Blocks[typeRead] = {
      init: function () {
        this.appendDummyInput().appendField(`${libName} Read Value`);
        this.setOutput(true, 'Number');
        this.setColour('#6366f1');
        this.setTooltip(`Baca nilai dari ${libName}`);
      }
    };
  }

  if (!Blockly.Blocks[typeReadFunc]) {
    Blockly.Blocks[typeReadFunc] = {
      init: function () {
        this.appendDummyInput()
          .appendField(`${libName} Read`)
          .appendField(new Blockly.FieldTextInput('read'), 'FUNC');
        this.appendValueInput('PARAM').appendField('Param');
        this.setOutput(true, 'Number');
        this.setColour('#6366f1');
        this.setTooltip(`Panggil fungsi baca dari ${libName}`);
      }
    };
  }

  if (!Blockly.Blocks[typeCallVal]) {
    Blockly.Blocks[typeCallVal] = {
      init: function () {
        this.appendDummyInput()
          .appendField(`${libName} .`)
          .appendField(new Blockly.FieldTextInput('getValue'), 'METHOD')
          .appendField('(')
          .appendField(new Blockly.FieldTextInput(''), 'PARAM')
          .appendField(')');
        this.setOutput(true, null);
        this.setColour('#6366f1');
        this.setTooltip(`Panggil method mengembalikan nilai dari ${libName}`);
      }
    };
  }

  if (!Blockly.Blocks[typeStatus]) {
    Blockly.Blocks[typeStatus] = {
      init: function () {
        this.appendDummyInput()
          .appendField(`${libName} Status`)
          .appendField(new Blockly.FieldTextInput('available()'), 'CHECK');
        this.setOutput(true, 'Boolean');
        this.setColour('#6366f1');
        this.setTooltip(`Cek status dari ${libName}`);
      }
    };
  }

  if (!Blockly.Blocks[typeWrite]) {
    Blockly.Blocks[typeWrite] = {
      init: function () {
        this.appendDummyInput().appendField(`${libName} Write`);
        this.appendValueInput('VAL').appendField('Value');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#6366f1');
        this.setTooltip(`Tulis data ke ${libName}`);
      }
    };
  }

  if (!Blockly.Blocks[typePrint]) {
    Blockly.Blocks[typePrint] = {
      init: function () {
        this.appendDummyInput().appendField(`${libName} Print`);
        this.appendValueInput('DATA').appendField('Data');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#6366f1');
        this.setTooltip(`Kirim data via ${libName}`);
      }
    };
  }

  if (!Blockly.Blocks[typeCall]) {
    Blockly.Blocks[typeCall] = {
      init: function () {
        this.appendDummyInput()
          .appendField(`${libName} .`)
          .appendField(new Blockly.FieldTextInput('update'), 'METHOD')
          .appendField('(')
          .appendField(new Blockly.FieldTextInput(''), 'PARAM')
          .appendField(')');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#6366f1');
        this.setTooltip(`Panggil method dari ${libName}`);
      }
    };
  }

  if (!Blockly.Blocks[typeUpdate]) {
    Blockly.Blocks[typeUpdate] = {
      init: function () {
        this.appendDummyInput().appendField(`${libName} Update / Loop`);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#6366f1');
        this.setTooltip(`Update loop ${libName}`);
      }
    };
  }

  if (!Blockly.Blocks[typeReset]) {
    Blockly.Blocks[typeReset] = {
      init: function () {
        this.appendDummyInput()
          .appendField(`${libName} Action`)
          .appendField(new Blockly.FieldTextInput('reset'), 'ACTION');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#6366f1');
        this.setTooltip(`Reset atau hentikan ${libName}`);
      }
    };
  }
};

export const ensureCustomBlocks = (xmlText?: string | null) => {
  // Ensure library signatures are registered
  try {
    LIBRARY_SIGNATURES.forEach(sig => registerLibraryBlocks(sig));
  } catch (_) {}

  // Register universal blocks
  if (!Blockly.Blocks['custom_library_init']) {
    Blockly.Blocks['custom_library_init'] = {
      init: function () {
        this.appendDummyInput()
          .appendField('Library Object')
          .appendField(new Blockly.FieldTextInput('NewPing'), 'CLASS')
          .appendField(new Blockly.FieldTextInput('sonar'), 'INSTANCE')
          .appendField('(')
          .appendField(new Blockly.FieldTextInput('12, 11, 200'), 'ARGS')
          .appendField(')');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#8B5CF6');
        this.setTooltip('Inisialisasi objek library (contoh: NewPing sonar(12, 11, 200);)');
      }
    };
  }
  if (!Blockly.Blocks['custom_library_call']) {
    Blockly.Blocks['custom_library_call'] = {
      init: function () {
        this.appendDummyInput()
          .appendField('Call')
          .appendField(new Blockly.FieldTextInput('sonar'), 'INSTANCE')
          .appendField('.')
          .appendField(new Blockly.FieldTextInput('ping_cm'), 'METHOD')
          .appendField('(')
          .appendField(new Blockly.FieldTextInput(''), 'PARAM')
          .appendField(')');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#6366f1');
        this.setTooltip('Panggil fungsi/method objek library');
      }
    };
  }
  if (!Blockly.Blocks['custom_library_call_val']) {
    Blockly.Blocks['custom_library_call_val'] = {
      init: function () {
        this.appendDummyInput()
          .appendField('Return Value')
          .appendField(new Blockly.FieldTextInput('sonar'), 'INSTANCE')
          .appendField('.')
          .appendField(new Blockly.FieldTextInput('ping_cm'), 'METHOD')
          .appendField('(')
          .appendField(new Blockly.FieldTextInput(''), 'PARAM')
          .appendField(')');
        this.setOutput(true, null);
        this.setColour('#6366f1');
        this.setTooltip('Ambil nilai kembalian dari method objek library');
      }
    };
  }

  if (!xmlText) return;

  // Scan any custom_${prefix}_* blocks in XML
  const regex = /<block\s+[^>]*type="custom_([a-zA-Z0-9_]+)_([a-zA-Z0-9_]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(xmlText)) !== null) {
    const rawSafe = m[1];
    registerCustomLibBlocks(`custom_${rawSafe}`.toLowerCase(), rawSafe);
  }
};

// Immediately initialize universal custom library blocks into Blockly factory
ensureCustomBlocks();

/**
 * Checks whether a block is active (not disabled) and connected to a valid
 * root execution structure (setup, loop, function, event handler, container).
 * Disconnected / floating / orphaned blocks return false so they are ignored.
 */
export const isBlockActive = (block: any): boolean => {
  if (!block) return false;

  // 1. Check if this block itself is disabled
  if (block.disabled || (typeof block.isEnabled === 'function' && !block.isEnabled())) {
    return false;
  }

  // 2. Check if this block is inside a flyout
  if (block.workspace?.isFlyout) {
    return false;
  }

  // 3. Walk up the parent chain to verify that every ancestor is enabled
  let cur: any = block;
  while (cur) {
    if (cur.disabled || (typeof cur.isEnabled === 'function' && !cur.isEnabled())) {
      return false;
    }
    const parent = cur.getParent();
    if (!parent) break;
    cur = parent;
  }

  // 4. `cur` is now the root block (top-level block) of the chain.
  if (!cur) return false;

  // 5. Recognized executable root blocks:
  const validRootTypes = new Set([
    'arduino_setup',
    'arduino_loop',
    'arduino_define_pin',
    'arduino_define_const',
    'procedures_defnoreturn',
    'procedures_defreturn',
    'blynk_on_write',
    'basic_on_start',
    'basic_forever',
    'input_on_button_pressed',
    'input_on_gesture',
    'robot_plan_container',
    'robot_run_plan',
  ]);

  if (validRootTypes.has(cur.type)) {
    return true;
  }

  // robot_hw_setup is valid at top level if there is a robot_plan_container or robot_run_plan
  if (cur.type === 'robot_hw_setup') {
    const ws = cur.workspace;
    return !!ws && ws.getAllBlocks(false).some((b: any) => 
      (b.type === 'robot_plan_container' || b.type === 'robot_run_plan') &&
      !b.disabled &&
      (typeof b.isEnabled !== 'function' || b.isEnabled())
    );
  }

  // If the workspace does NOT have any explicit setup or loop wrapper blocks
  // (e.g. blank workspace where user drops loose blocks), treat top-level statement blocks as active
  const ws = cur.workspace;
  if (ws) {
    const hasExplicitRoots = ws.getAllBlocks(false).some((b: any) => 
      (b.type === 'arduino_setup' || b.type === 'arduino_loop' || b.type === 'basic_on_start' || b.type === 'basic_forever') &&
      !b.disabled &&
      (typeof b.isEnabled !== 'function' || b.isEnabled())
    );
    if (!hasExplicitRoots) {
      return true;
    }
  }

  return false;
};

const isStringOutputBlock = (b: any): boolean => {
  if (!b) return false;
  const t = b.type || '';
  if (
    t === 'text' ||
    t === 'text_join' ||
    t === 'text_number_to_string' ||
    t === 'text_number_to_string_fixed' ||
    t === 'esp32_wifi_ip' ||
    t === 'esp32_http_get' ||
    t === 'esp32_http_post' ||
    t === 'esp32_websocket_get_message' ||
    t === 'lib_rfid_read'
  ) {
    return true;
  }
  const check = b.outputConnection?.getCheck?.();
  return Array.isArray(check) && check.includes('String');
};

const getStringVariableNames = (ws: any): Set<string> => {
  const stringVars = new Set<string>();
  if (!ws) return stringVars;
  const forLoopVars = new Set<string>();
  ws.getBlocksByType('controls_for', false).forEach((b: any) => {
    if (!isBlockActive(b)) return;
    const name = b.getField('VAR')?.getText();
    if (name) forLoopVars.add(name);
  });
  ws.getBlocksByType('variables_set', false).forEach((b: any) => {
    if (!isBlockActive(b)) return;
    const name = b.getField('VAR')?.getText();
    if (!name || forLoopVars.has(name)) return;
    const valBlock = b.getInputTargetBlock('VALUE');
    if (isStringOutputBlock(valBlock)) {
      stringVars.add(name);
    }
  });
  return stringVars;
};

const isLibraryNeeded = (lib: any, workspace: any): boolean => {
  const libName = (typeof lib === 'string' ? lib : lib?.name) || '';
  const lower = libName.toLowerCase();
  
  if (lower === 'wire') {
    const hasMPU = workspace.getBlocksByType('mpu6050_init').some((b: any) => isBlockActive(b)) ||
                   workspace.getBlocksByType('mpu6050_read').some((b: any) => isBlockActive(b));
    const hasDisplay = workspace.getBlocksByType('lib_display_begin').some((b: any) => isBlockActive(b)) ||
                       workspace.getBlocksByType('lib_display_clear').some((b: any) => isBlockActive(b)) ||
                       workspace.getBlocksByType('lib_display_print').some((b: any) => isBlockActive(b)) ||
                       workspace.getBlocksByType('lib_display_setcursor').some((b: any) => isBlockActive(b));
    const hasRFID = workspace.getAllBlocks(false).some((b: any) => isBlockActive(b) && ((b.type || '').toLowerCase().includes('rfid') || (b.type || '').toLowerCase().includes('pn532')));
    return hasMPU || hasDisplay || hasRFID;
  }
  
  if (lower === 'spi') {
    const hasSPI_RFID = workspace.getBlocksByType('lib_rfid_begin').some((b: any) => isBlockActive(b));
    return hasSPI_RFID;
  }

  if (lower === 'robolab_core' || lower === 'robolab') {
    return false;
  }

  const parsedCls = (typeof lib === 'object' && lib?.parsedApi?.className) ? String(lib.parsedApi.className).toLowerCase() : '';
  const safeName = libName.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
  const hasCustomBlock = workspace.getAllBlocks(false).some((b: any) => {
    if (!isBlockActive(b)) return false;
    const bType = (b.type || '').toLowerCase();
    if (bType.startsWith(`custom_${safeName}_`)) return true;
    if (parsedCls && bType.startsWith(`custom_${parsedCls}_`)) return true;

    if (b.type === 'custom_library_init') {
      const cls = (b.getFieldValue('CLASS') || '').toLowerCase();
      if (cls === safeName || cls === parsedCls) return true;
      if (cls.includes(safeName) || safeName.includes(cls)) return true;
    }
    if (b.type === 'custom_library_call' || b.type === 'custom_library_call_val') {
      const inst = (b.getFieldValue('INSTANCE') || '').toLowerCase();
      if (inst === safeName || inst === parsedCls) return true;
      const initBlock = workspace.getAllBlocks(false).find((ib: any) =>
        ib.type === 'custom_library_init' && (ib.getFieldValue('INSTANCE') || '').toLowerCase() === inst
      );
      if (initBlock) {
        const cls = (initBlock.getFieldValue('CLASS') || '').toLowerCase();
        if (cls === safeName || cls === parsedCls || cls.includes(safeName) || safeName.includes(cls)) return true;
      }
    }
    return false;
  });
  if (hasCustomBlock) return true;

  const blockTypes = getBlockTypesForLibrary(libName);
  if (blockTypes.length === 0) return false;
  
  return blockTypes.some(type => workspace.getBlocksByType(type).some((b: any) => isBlockActive(b)));
};

export const BlocklyEditor: React.FC<BlocklyEditorProps> = ({
  codeType,
  libraryFocus,
  board = '',
  port = 'none',
  isLocalBridgeOnline = false,
  onPortSelected,
  onCodeChange,

  installedLibraries = [],
  isSyncWithBlocks = true,
  workspaceXml = null,
  onWorkspaceChange,
  isRunning = false,
  onRunSimulator,
  onStopSimulator,
  onSyncToCode,
  themeMode = 'dark',
  onMicrobitPreview,
  compact = false,
  microbitExtensionScope = 'global',
  onOpenPxt,
  microbitModules,
  onUpdateMicrobitModule,
  showRobotPlan = false,
  robotHardwareConfig,
  activeRobotHighlight,
  onRobotPlansExtracted,
}) => {
  const onWorkspaceChangeRef = useRef(onWorkspaceChange);
  onWorkspaceChangeRef.current = onWorkspaceChange;

  const onCodeChangeRef = useRef(onCodeChange);
  onCodeChangeRef.current = onCodeChange;

  const onMicrobitPreviewRef = useRef(onMicrobitPreview);
  onMicrobitPreviewRef.current = onMicrobitPreview;

  const onRobotPlansExtractedRef = useRef(onRobotPlansExtracted);
  onRobotPlansExtractedRef.current = onRobotPlansExtracted;

  const [liveAutoTrigger, setLiveAutoTrigger] = React.useState(true);
  const liveActiveRef = useRef(false);
  const liveAutoTriggerRef = useRef(true);
  liveAutoTriggerRef.current = liveAutoTrigger;
  const handleLiveActiveChange = useCallback((active: boolean) => {
    liveActiveRef.current = active;
  }, []);

  const robotHwRef = useRef<RobotHardwareConfig>(
    robotHardwareConfig || createDefaultRobotHardwareConfig()
  );
  if (robotHardwareConfig) {
    robotHwRef.current = robotHardwareConfig;
    activeRobotHwConfig = robotHardwareConfig;
  }

  const isSyncWithBlocksRef = useRef(isSyncWithBlocks);
  isSyncWithBlocksRef.current = isSyncWithBlocks;
  const blocklyDivRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);
  const installedLibrariesRef = useRef(installedLibraries);
  installedLibrariesRef.current = installedLibraries;

  const updateCodeRef = useRef<(() => void) | null>(null);
  const lastLoadedXmlRef = useRef<string | null>(null);
  const isLoadingXmlRef = useRef(false);
  const latestCodeRef = useRef<string>('');
  const generatedXmlsRef = useRef<Set<string>>(new Set());
  // boardRef & codeTypeRef: selalu sinkron dengan prop terbaru untuk menghindari stale closure & re-mount saat pindah tab C++/Python
  const boardRef = useRef<string>(board);
  boardRef.current = board;
  const codeTypeRef = useRef<'arduino' | 'python'>(codeType);
  codeTypeRef.current = codeType;

  const extensionKey = `robolab_microbit_extensions_${microbitExtensionScope}`;
  const [microbitExtensions, setMicrobitExtensions] = React.useState(() => readMicrobitExtensions(extensionKey));
  const [extensionsOpen, setExtensionsOpen] = React.useState(false);
  const microbitDriverBlocks = Object.entries(microbitModules ?? {}).sort(([left], [right]) => left.localeCompare(right))
    .flatMap(([filename, source]) => {
      const module = filename.slice(0, -3);
      if (!validPythonIdentifier(module)) return [];
      const functions = getMicrobitDriverNames(source).filter(validPythonIdentifier);
      return ['', ...functions].flatMap(fn => ['statement', 'value'].map(mode =>
        `<block type="mb_ext_python_${mode}"><field name="MODULE">${module}</field>${fn ? `<field name="FUNC">${fn}</field>` : ''}</block>`));
    }).join('');
  useEffect(() => {
    setMicrobitExtensions(readMicrobitExtensions(extensionKey));
    setExtensionsOpen(false);
  }, [extensionKey]);
  const updateMicrobitExtensions = (next: MicrobitExtensionId[]) => {
    setMicrobitExtensions(next);
    try { localStorage.setItem(extensionKey, JSON.stringify(next)); } catch { /* The session still retains the selection. */ }
  };
  const toggleMicrobitExtension = (id: MicrobitExtensionId) => {
    updateMicrobitExtensions(microbitExtensions.includes(id) ? microbitExtensions.filter(item => item !== id) : [...microbitExtensions, id]);
  };

  const [guideOpen,setGuideOpen] = React.useState(false);
  const [guideFilter,setGuideFilter] = React.useState('');
  const [guideEntries,setGuideEntries] = React.useState<{type:string;xml:string;label:string;category:string;help:string}[]>([]);
  const [blockHelp,setBlockHelp] = React.useState('');
  const [guideLimit,setGuideLimit] = React.useState(10);
  const guideTrigger = useRef<HTMLElement | null>(null);
  const showGuide = useRef(() => {});
  showGuide.current = openBlockGuide;

  // Inject CSS for Live Glowing Block Animation when Robot Simulator runs
  useEffect(() => {
    if (!document.getElementById('robolab-running-block-glow-css')) {
      const style = document.createElement('style');
      style.id = 'robolab-running-block-glow-css';
      style.textContent = `
        /* Subtle, calm IDE debugger indicator (no flashing/pulsing glare distracting from the 3D robot) */
        :is(.route-robot_drive,.route-robot_drive_sensor,.route-robot_follow_time,.route-robot_follow_sensor,.route-robot_rest):not(.robolab-block-running-active):not(.robolab-block-stopped-active) > .blocklyPath {
          fill: color-mix(in srgb, var(--accent-primary,#2563eb) 34%, var(--route-hue,#064438));
        }
        .route-robot_follow_time,.route-robot_follow_sensor { --route-hue: #102f67; }
        .route-robot_rest { --route-hue: #69143d; }
        .robot-route-block:not(.robolab-block-running-active):not(.robolab-block-stopped-active) > .blocklyPath {
          fill: color-mix(in srgb, var(--accent-primary, #2563eb) 55%, #101827);
        }
        .robolab-block-running-active > .blocklyPath {
          stroke: #38bdf8 !important;
          stroke-width: 2.25px !important;
        }
        .robolab-block-running-active {
          opacity: 1 !important;
        }
        .robolab-block-stopped-active > .blocklyPath {
          stroke: #f87171 !important;
          stroke-width: 2.25px !important;
        }
        .robolab-block-stopped-active {
          opacity: 1 !important;
        }
      `;
      document.head.appendChild(style);
    }
  }, []);

  // Apply / update live glowing highlight on the currently executing Robot Plan Step block
  useEffect(() => {
    const ws = workspaceRef.current;
    if (!ws) return;
    const allBlocks = ws.getAllBlocks(false);
    allBlocks.forEach((b) => {
      const svg = b.getSvgRoot();
      if (svg) {
        svg.classList.remove('robolab-block-running-active', 'robolab-block-stopped-active');
      }
    });

    if (!activeRobotHighlight || !activeRobotHighlight.running) return;

    let targetBlock: Blockly.Block | null = null;
    if (activeRobotHighlight.blockId) {
      targetBlock = ws.getBlockById(activeRobotHighlight.blockId);
    }
    if (!targetBlock && activeRobotHighlight.stepIndex !== null) {
      targetBlock =
        allBlocks.find(
          (b) =>
            (b.type === 'robot_plan_step' && Number(b.getFieldValue('INDEX')) === activeRobotHighlight.stepIndex) ||
            (/^robot_(drive|rest|follow_)/.test(b.type) && b.data != null && Number(b.data) === activeRobotHighlight.stepIndex)
        ) || null;
    }

    if (targetBlock instanceof Blockly.BlockSvg) {
      const svg = targetBlock.getSvgRoot();
      if (svg) {
        svg.classList.add(
          activeRobotHighlight.stoppedByInterrupt
            ? 'robolab-block-stopped-active'
            : 'robolab-block-running-active'
        );
      }
    }
  }, [activeRobotHighlight]);

  // Normalize sensor pattern length on existing robot_plan_step blocks when sensorCount changes
  useEffect(() => {
    if (!robotHardwareConfig) return;
    activeRobotHwConfig = robotHardwareConfig;
    const ws = workspaceRef.current;
    if (!ws) return;
    const stepBlocks = ['robot_plan_step','robot_follow_sensor','robot_drive_sensor'].flatMap(type => ws.getBlocksByType(type, false));
    stepBlocks.forEach((b) => {
      const curPat = b.getFieldValue('SENSOR_PRESET') || b.getFieldValue('PATTERN') || '';
      const norm = normalizeSensorPattern(curPat, robotHardwareConfig.sensorCount);
      const target = norm;
      b.setFieldValue(target, 'SENSOR_PRESET');
      if (!robotHardwareConfig.hasEncoder) {
        if (b.getField('TRIG_UNIT') && b.getFieldValue('TRIG_UNIT') !== 'ms') b.setFieldValue('ms', 'TRIG_UNIT');
        if (b.getField('TIMER_UNIT') && b.getFieldValue('TIMER_UNIT') !== 'ms') b.setFieldValue('ms', 'TIMER_UNIT');
      }
    });
    if (isSyncWithBlocksRef.current && updateCodeRef.current) {
      updateCodeRef.current();
    }
  }, [
    robotHardwareConfig?.sensorCount,
    robotHardwareConfig?.hasEncoder,
    robotHardwareConfig?.motorRpm,
    robotHardwareConfig?.mcu,
    robotHardwareConfig?.sensorMode,
    JSON.stringify(robotHardwareConfig?.pids),
    JSON.stringify(robotHardwareConfig?.pins),
  ]);

  const CAT_ICON_CONFIG: Record<string, { color: string; rgb: string; section: string; svg: string }> = {
    'cat-robot-plan': { color: '#f97316', rgb: '249, 115, 22', section: 'ROBOTICS', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><rect x="4" y="8" width="16" height="12" rx="3"/><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v4M9 13h.01M15 13h.01M9 17h6"/></svg>` },
    'cat-logic':      { color: '#4c97ff', rgb: '76, 151, 255', section: 'CORE', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M11 4a2 2 0 114 0v1a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-1a2 2 0 100 4h1a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-1a2 2 0 10-4 0v1a1 1 0 01-1 1H7a1 1 0 01-1-1v-3a1 1 0 00-1-1H4a2 2 0 110-4h1a1 1 0 001-1V7a1 1 0 011-1h3a1 1 0 001-1V4z"/></svg>` },
    'cat-loop':       { color: '#ffab19', rgb: '255, 171, 25', section: 'CORE', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>` },
    'cat-math':       { color: '#40bf4a', rgb: '64, 191, 74', section: 'CORE', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>` },
    'cat-text':       { color: '#26c6da', rgb: '38, 198, 218', section: 'CORE', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"/></svg>` },
    'cat-variables':  { color: '#ff8c1a', rgb: '255, 140, 26', section: 'CORE', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>` },
    'cat-functions':  { color: '#ff6680', rgb: '255, 102, 128', section: 'CORE', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"/></svg>` },
    'cat-io':         { color: '#9966ff', rgb: '153, 102, 255', section: 'SYSTEM', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>` },
    'cat-time':       { color: '#f43f5e', rgb: '244, 63, 94', section: 'SYSTEM', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>` },
    'cat-arduino':    { color: '#14b8a6', rgb: '20, 184, 166', section: 'HARDWARE', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 5h10a2 2 0 012 2v10a2 2 0 01-2 2H7a2 2 0 01-2-2V7a2 2 0 012-2z"/></svg>` },
    'cat-esp32':      { color: '#10b981', rgb: '16, 185, 129', section: 'HARDWARE', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><rect x="6" y="6" width="12" height="12" rx="2"/><path stroke-linecap="round" stroke-linejoin="round" d="M9 1v3m6-3v3M9 20v3m6-3v3M20 9h3m-3 6h3M1 9h3m-3 6h3"/></svg>` },
    'cat-bluetooth':  { color: '#3b82f6', rgb: '59, 130, 246', section: 'HARDWARE', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M7 17l10-10-5-5v20l5-5L7 7"/></svg>` },
    'cat-servo':      { color: '#f97316', rgb: '249, 115, 22', section: 'HARDWARE', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><circle cx="12" cy="12" r="3"/><path stroke-linecap="round" stroke-linejoin="round" d="M12 3v3m0 12v3M3 12h3m12 0h3"/></svg>` },
    'cat-motor':      { color: '#22c55e', rgb: '34, 197, 94', section: 'EXTENSIONS', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><circle cx="12" cy="12" r="3"/></svg>` },
    'cat-servo-motor':{ color: '#f97316', rgb: '249, 115, 22', section: 'HARDWARE', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><circle cx="12" cy="12" r="3"/><path stroke-linecap="round" stroke-linejoin="round" d="M12 3v3m0 12v3M3 12h3m12 0h3"/></svg>` },
    'cat-sensor':     { color: '#a855f7', rgb: '168, 85, 247', section: 'HARDWARE', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/></svg>` },
    'cat-display':    { color: '#f59e0b', rgb: '245, 158, 11', section: 'HARDWARE', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>` },
    'cat-iot':        { color: '#0ea5e9', rgb: '14, 165, 233', section: 'HARDWARE', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0"/></svg>` },
    'cat-microbit':   { color: '#14b8a6', rgb: '20, 184, 166', section: 'MICRO:BIT', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><rect x="3" y="7" width="18" height="10" rx="5"/><circle cx="8" cy="12" r="1.5" fill="white"/><circle cx="12" cy="12" r="1.5" fill="white"/><circle cx="16" cy="12" r="1.5" fill="white"/></svg>` },
    'cat-mb-basic':   { color: '#2ac1bc', rgb: '42, 193, 188', section: 'MICRO:BIT', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>` },
    'cat-mb-input':   { color: '#12b886', rgb: '18, 184, 134', section: 'MICRO:BIT', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5"/></svg>` },
    'cat-mb-music':   { color: '#e286f2', rgb: '226, 134, 242', section: 'MICRO:BIT', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M9 19V6l12-3v13M9 10l12-3M9 19a3 3 0 11-6 0 3 3 0 016 0zm12-3a3 3 0 11-6 0 3 3 0 016 0z"/></svg>` },
    'cat-mb-radio':   { color: '#74c0fc', rgb: '116, 192, 252', section: 'MICRO:BIT', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M19 8a9 9 0 010 8M16 10a5 5 0 010 4M12 12a1 1 0 100-2 1 1 0 000 2z"/></svg>` },
    'cat-mb-pins':    { color: '#6366f1', rgb: '99, 102, 241', section: 'MICRO:BIT', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M8 5v4a4 4 0 008 0V5M12 13v8M10 21h4"/></svg>` },
    'cat-dht':        { color: '#06b6d4', rgb: '6, 182, 212', section: 'EXTENSIONS', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path d="M5 14V5a2 2 0 014 0v9a4 4 0 11-4 0zM7 9v8M17 5s-4 5-4 8a4 4 0 008 0c0-3-4-8-4-8z"/></svg>` },
    'cat-mpu':        { color: '#8b5cf6', rgb: '139, 92, 246', section: 'EXTENSIONS', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M12 3v18M3 12h18m-3-3l3 3-3 3M6 9l-3 3 3 3"/></svg>` },
    'cat-neopixel':   { color: '#ec4899', rgb: '236, 72, 153', section: 'EXTENSIONS', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"/></svg>` },
    'cat-ir':         { color: '#f97316', rgb: '249, 115, 22', section: 'EXTENSIONS', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"/></svg>` },
    'cat-ultrasonic': { color: '#a855f7', rgb: '168, 85, 247', section: 'EXTENSIONS', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="7" cy="12" r="3"/><circle cx="17" cy="12" r="3"/></svg>` },
    'cat-rfid':       { color: '#06b6d4', rgb: '6, 182, 212', section: 'EXTENSIONS', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><rect x="3" y="5" width="18" height="14" rx="2"/><path stroke-linecap="round" stroke-linejoin="round" d="M3 10h18M7 15h2m4 0h2"/></svg>` },
    'cat-sdcard':     { color: '#10b981', rgb: '16, 185, 129', section: 'EXTENSIONS', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M7 3h7l5 5v11a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2zm2 3v3m3-3v3m3-3v3"/></svg>` },
    'cat-pressure':   { color: '#8b5cf6', rgb: '139, 92, 246', section: 'EXTENSIONS', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><circle cx="12" cy="12" r="9"/><path stroke-linecap="round" stroke-linejoin="round" d="M12 12l3.5-3.5M12 7v1m5 4h-1M7 12h1"/></svg>` },
    'cat-gps':        { color: '#3b82f6', rgb: '59, 130, 246', section: 'EXTENSIONS', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path stroke-linecap="round" stroke-linejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></svg>` },
    'cat-keypad':     { color: '#f59e0b', rgb: '245, 158, 11', section: 'EXTENSIONS', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><rect x="4" y="4" width="4" height="4" rx="1"/><rect x="10" y="4" width="4" height="4" rx="1"/><rect x="16" y="4" width="4" height="4" rx="1"/><rect x="4" y="10" width="4" height="4" rx="1"/><rect x="10" y="10" width="4" height="4" rx="1"/><rect x="16" y="10" width="4" height="4" rx="1"/><rect x="4" y="16" width="4" height="4" rx="1"/><rect x="10" y="16" width="4" height="4" rx="1"/><rect x="16" y="16" width="4" height="4" rx="1"/></svg>` },
    'cat-default':    { color: '#6366f1', rgb: '99, 102, 241', section: 'EXTENSIONS', svg: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="white" stroke-width="2.3" style="width:16px;height:16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>` },
  };

  const getCatKey = (lowerText: string): string => {
    const t = lowerText.toLowerCase().trim();
    if (t.includes('strategi robot') || t.includes('robot plan') || t.includes('plan')) return 'cat-robot-plan';
    if (t.includes('logic')) return 'cat-logic';
    if (t.includes('loop')) return 'cat-loop';
    if (t.includes('math')) return 'cat-math';
    if (t.includes('text') || t === 'serial') return 'cat-text';
    if (t.includes('variable')) return 'cat-variables';
    if (t.includes('func') || t.includes('fung')) return 'cat-functions';
    if (t.includes('keypad') || t.includes('keyboard')) return 'cat-keypad';
    if (t.includes('input') || t === 'io' || t.includes('i/o')) return 'cat-io';
    if (t.includes('time') || t.includes('waktu')) return 'cat-time';
    if (t.includes('arduino')) return 'cat-arduino';
    if (t.includes('esp')) return 'cat-esp32';
    if (t.includes('bluetooth')) return 'cat-bluetooth';
    if (t.includes('servo')) return 'cat-servo';
    if (t.includes('motor') || t.includes('stepper')) return 'cat-motor';
    if (t.includes('dht')) return 'cat-dht';
    if (t.includes('mpu') || t.includes('imu')) return 'cat-mpu';
    if (t.includes('neo') || t.includes('fastled') || t.includes('led')) return 'cat-neopixel';
    if (t.includes('ir') || t.includes('infra') || t.includes('remote')) return 'cat-ir';
    if (t.includes('ultra')) return 'cat-ultrasonic';
    if (t.includes('rfid') || t.includes('nfc')) return 'cat-rfid';
    if (t.includes('display') || t.includes('screen') || t.includes('tft') || t.includes('oled') || t.includes('lcd')) return 'cat-display';
    if (t.includes('gps')) return 'cat-gps';
    if (t.includes('iot')) return 'cat-iot';
    if (t.includes('micro') || t.includes('mb')) return 'cat-microbit';
    if (t.includes('sd') || t.includes('card')) return 'cat-sdcard';
    if (t.includes('pressure') || t.includes('bmp') || t.includes('bme')) return 'cat-pressure';
    if (t.includes('sensor') || t.includes('sens')) return 'cat-sensor';
    return 'cat-default';
  };

  const isLightModeRef = React.useRef(false);

  const updateToolboxUI = useCallback(() => {
    const rootEl = blocklyDivRef.current;
    if (!rootEl) return;
    const isLight = isLightModeRef.current;
    const tbWidth = 'clamp(112px, 32vw, 205px)';

    // Inject permanent global CSS to kill native Blockly tree icons & 8px border-left bars
    if (!document.getElementById('codekit-toolbox-kill-icons')) {
      const killStyle = document.createElement('style');
      killStyle.id = 'codekit-toolbox-kill-icons';
      killStyle.textContent = `
        .blocklyTreeIcon, .blocklyTreeIconNone, .blocklyToolboxCategoryIcon, [class*="TreeIcon"] { display: none !important; width: 0 !important; height: 0 !important; min-width: 0 !important; border: none !important; border-left: none !important; visibility: hidden !important; opacity: 0 !important; }
        .blocklyTreeRow::before, .blocklyToolboxCategory::before { display: none !important; content: none !important; }
        .blocklyToolboxDiv [role="treeitem"] > div:not([role="group"]):not(.codekit-icon-box):not(.cat-active-bar) { border: none !important; border-left: none !important; background: transparent !important; background-color: transparent !important; padding: 0 !important; margin: 0 !important; }
        .blocklyTreeSelected .blocklyTreeLabel, .blocklyToolboxCategorySelected .blocklyToolboxCategoryLabel { background: transparent !important; background-color: transparent !important; border-left: none !important; }
        .blocklyToolboxContents { overflow: visible !important; padding-bottom: 32px !important; }
        .blocklyToolboxDiv { overflow-x: hidden !important; overflow-y: auto !important; }
        svg[display="none"], g[display="none"], path[display="none"], rect[display="none"],
        .blocklyFlyoutScrollbar[display="none"], .blocklyScrollbarVertical[display="none"], .blocklyScrollbarHorizontal[display="none"],
        [display="none"] { display: none !important; visibility: hidden !important; opacity: 0 !important; }
        .blocklyToolboxFlyout[style*="display: none"] ~ .blocklyFlyoutScrollbar,
        .blocklyToolboxFlyout[style*="display: none"] + .blocklyFlyoutScrollbar,
        .blocklyFlyout[style*="display: none"] ~ .blocklyFlyoutScrollbar,
        .blocklyFlyout[style*="display: none"] + .blocklyFlyoutScrollbar { display: none !important; visibility: hidden !important; }
      `;
      document.head.appendChild(killStyle);
    }

    try {
      const toolboxDiv = rootEl.querySelector('.blocklyToolbox, .blocklyToolboxDiv') as HTMLElement | null;
      if (toolboxDiv) {
        toolboxDiv.style.setProperty('width', tbWidth, 'important');
        toolboxDiv.style.setProperty('min-width', tbWidth, 'important');
        toolboxDiv.style.setProperty('max-width', tbWidth, 'important');
        toolboxDiv.style.setProperty('box-sizing', 'border-box', 'important');
        toolboxDiv.style.setProperty('padding-top', '0px', 'important');
        toolboxDiv.style.setProperty('padding-bottom', '32px', 'important');
        toolboxDiv.style.setProperty('background-color', 'var(--lab-surface)', 'important');
        toolboxDiv.style.setProperty('border-right', '1px solid var(--lab-stroke)', 'important');
        toolboxDiv.style.setProperty('box-shadow', '2px 0 8px rgba(16,42,68,.08)', 'important');
        toolboxDiv.style.setProperty('overflow-x', 'hidden', 'important');
        toolboxDiv.style.setProperty('overflow-y', 'auto', 'important');

        // Header element inside toolboxDiv
        let headerEl = toolboxDiv.querySelector('.codekit-toolbox-header') as HTMLElement | null;
        if (!headerEl) {
          headerEl = document.createElement('div');
          headerEl.className = 'codekit-toolbox-header';
          const title = document.createElement('strong');
          title.textContent = 'Blok';
          const search = document.createElement('button');
          search.type = 'button';
          search.textContent = 'Cari blok…';
          search.onclick = () => showGuide.current();
          headerEl.append(title, search);
          toolboxDiv.prepend(headerEl);
        }
      }

      const contentsEl = rootEl.querySelector('[role=tree]') as HTMLElement | null;
      const effectiveRows = rootEl.querySelectorAll('[role="treeitem"]');

      const renderedSections = new Set<string>();

      effectiveRows.forEach((rowEl: Element) => {
        const treeItem = rowEl as HTMLElement;
        const childGroup = treeItem.querySelector<HTMLElement>(':scope > [role="group"]');
        const row = childGroup
          ? treeItem.querySelector<HTMLElement>(':scope > .blocklyToolboxCategory, :scope > .blocklyTreeRow') || treeItem
          : treeItem;

        if (childGroup) {
          treeItem.style.setProperty('flex-direction', 'column', 'important');
          treeItem.style.setProperty('align-items', 'stretch', 'important');
          treeItem.style.setProperty('height', 'auto', 'important');
          treeItem.style.setProperty('max-height', 'none', 'important');
          childGroup.style.setProperty('padding-inline-start', '8px', 'important');
        }

        // Strip any native Blockly 8px left color border on inner rowDiv_ / rowContents_
        row.querySelectorAll('div:not(.codekit-icon-box):not(.cat-active-bar)').forEach((innerDivEl) => {
          const innerDiv = innerDivEl as HTMLElement;
          if (innerDiv.getAttribute('role') === 'group') return;
          innerDiv.style.setProperty('border', 'none', 'important');
          innerDiv.style.setProperty('border-left', 'none', 'important');
          innerDiv.style.setProperty('background', 'transparent', 'important');
          innerDiv.style.setProperty('background-color', 'transparent', 'important');
          innerDiv.style.setProperty('padding', '0px', 'important');
          innerDiv.style.setProperty('margin', '0px', 'important');
          innerDiv.style.setProperty('display', 'flex', 'important');
          innerDiv.style.setProperty('align-items', 'center', 'important');
          innerDiv.style.setProperty('flex', '1', 'important');
          innerDiv.style.setProperty('min-width', '0', 'important');
        });

        let labelEl = row.querySelector('.blocklyTreeLabel, .blocklyToolboxCategoryLabel, .blocklyToolboxCategoryName, [id$=".label"]') as HTMLElement | null;
        if (!labelEl) {
          const spans = Array.from(row.querySelectorAll('span')).filter(s => 
            !s.classList.contains('blocklyTreeIcon') && 
            !s.classList.contains('blocklyToolboxCategoryIcon') && 
            !s.classList.contains('codekit-icon-box') &&
            !s.classList.contains('cat-active-bar') &&
            (s.textContent || '').trim().length > 0
          );
          if (spans.length > 0) {
            labelEl = spans[0] as HTMLElement;
          }
        }

        try {
          let cleanedText = row.getAttribute('data-cat-label') || '';
          if (!cleanedText) {
            const rawText = (labelEl ? labelEl.textContent : row.textContent) || '';
            // Use Extended_Pictographic instead of Emoji so digits (e.g. ESP32, MPU6050) are never stripped!
            cleanedText = rawText.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').trim();
            if (cleanedText) {
              row.setAttribute('data-cat-label', cleanedText);
            }
          }
          if (labelEl && cleanedText && labelEl.textContent !== cleanedText) {
            labelEl.textContent = cleanedText;
          }

          const lowerText = cleanedText.toLowerCase();
          const catKey = [...row.classList, ...treeItem.classList].find(name => name.startsWith('cat-mb-')) || getCatKey(lowerText);
          const configuredIcon = CAT_ICON_CONFIG[catKey] || CAT_ICON_CONFIG[catKey.replace('cat-mb-', 'cat-')] || CAT_ICON_CONFIG['cat-default'];
          const palette = MICROBIT_CATEGORY_COLOURS[catKey] ?? '';
          const channels = /^#[0-9a-f]{6}$/i.test(palette) ? [1, 3, 5].map(index => parseInt(palette.slice(index, index + 2), 16)).join(', ') : '';
          const iconConf = channels ? { ...configuredIcon, color: palette, rgb: channels, section: 'MICRO:BIT' } : configuredIcon;
          // Section header insertion
          const sectionName = iconConf.section;
          if (contentsEl && !renderedSections.has(sectionName) && sectionName && treeItem.parentNode === contentsEl) {
            renderedSections.add(sectionName);
            let sectionHeader = contentsEl.querySelector(`.cat-section-header[data-section="${sectionName}"]`) as HTMLElement | null;
            if (!sectionHeader) {
              sectionHeader = document.createElement('div');
              sectionHeader.className = 'cat-section-header';
              sectionHeader.setAttribute('data-section', sectionName);
              sectionHeader.textContent = sectionName;
            }
            if (sectionHeader.parentNode !== contentsEl || treeItem.previousElementSibling !== sectionHeader) {
              contentsEl.insertBefore(sectionHeader, treeItem);
            }
          }

          const isSelected =
            row.classList.contains('blocklyTreeSelected') ||
            row.classList.contains('blocklyToolboxSelected') ||
            row.classList.contains('blocklyToolboxCategorySelected') ||
            row.getAttribute('aria-selected') === 'true' ||
            !!row.querySelector('.blocklyTreeSelected, .blocklyToolboxCategorySelected');

          row.style.setProperty('--cat-color', iconConf.color, 'important');
          row.style.setProperty('--cat-rgb', iconConf.rgb, 'important');

          // Kids-friendly colorful tactile card styling
          row.style.setProperty('display', 'flex', 'important');
          row.style.setProperty('align-items', 'center', 'important');
          row.style.setProperty('height', '42px', 'important');
          row.style.setProperty('min-height', '42px', 'important');
          row.style.setProperty('max-height', '42px', 'important');
          row.style.setProperty('padding', '0 10px 0 7px', 'important');
          row.style.setProperty('margin', '5px 10px', 'important');
          row.style.setProperty('border-radius', '12px', 'important');
          row.style.setProperty('cursor', 'pointer', 'important');
          row.style.setProperty('box-sizing', 'border-box', 'important');
          row.style.setProperty('position', 'relative', 'important');
          row.style.setProperty('transition', 'all 0.18s cubic-bezier(0.34, 1.56, 0.64, 1)', 'important');

          row.style.setProperty('background', isSelected ? `rgba(${iconConf.rgb},0.16)` : 'transparent', 'important');
          row.style.setProperty('border', '0', 'important');
          row.style.setProperty('box-shadow', isSelected ? `inset 3px 0 ${iconConf.color}` : 'none', 'important');
          row.style.setProperty('transform', 'none', 'important');

          // Hide legacy activeBar since the whole card now lights up playfully
          const activeBar = row.querySelector('.cat-active-bar') as HTMLElement | null;
          if (activeBar) {
            activeBar.style.setProperty('display', 'none', 'important');
          }

          if (labelEl) {
            labelEl.style.setProperty('font-family', "'Outfit', 'Inter', system-ui, -apple-system, sans-serif", 'important');
            labelEl.style.setProperty('font-size', '13.5px', 'important');
            labelEl.style.setProperty('font-weight', isSelected ? '700' : '600', 'important');
            labelEl.style.setProperty('letter-spacing', '0.01em', 'important');
            labelEl.style.setProperty('color', isLight ? '#1e293b' : '#f1f5f9', 'important');
            labelEl.style.setProperty('padding-left', '0', 'important');
            labelEl.style.setProperty('flex', '1', 'important');
            labelEl.style.setProperty('background', 'transparent', 'important');
            labelEl.style.setProperty('background-color', 'transparent', 'important');
            labelEl.style.setProperty('border', 'none', 'important');
          }

          // Strip all native Blockly icon spans/divs
          row.querySelectorAll('.blocklyTreeIcon, .blocklyTreeIconNone, .blocklyToolboxCategoryIcon, [class*="TreeIcon"], [id$=".icon"]').forEach((iconEl: Element) => {
            const icon = iconEl as HTMLElement;
            icon.style.setProperty('display', 'none', 'important');
            icon.style.setProperty('width', '0px', 'important');
            icon.style.setProperty('height', '0px', 'important');
            icon.style.setProperty('min-width', '0px', 'important');
            icon.style.setProperty('margin', '0px', 'important');
            icon.style.setProperty('padding', '0px', 'important');
            icon.style.setProperty('border', 'none', 'important');
            icon.style.setProperty('border-left', 'none', 'important');
            icon.style.setProperty('visibility', 'hidden', 'important');
          });

          let iconBox = row.querySelector('.codekit-icon-box') as HTMLElement | null;
          if (!iconBox) {
            iconBox = document.createElement('div');
            iconBox.className = 'codekit-icon-box';
            if (row.firstChild) {
              row.insertBefore(iconBox, row.firstChild);
            } else {
              row.appendChild(iconBox);
            }
          }
          iconBox.style.setProperty('width', '28px', 'important');
          iconBox.style.setProperty('min-width', '28px', 'important');
          iconBox.style.setProperty('height', '28px', 'important');
          iconBox.style.setProperty('border-radius', '9px', 'important');
          iconBox.style.setProperty('margin-right', boardRef.current === 'BBC micro:bit' ? '5px' : '10px', 'important');
          iconBox.style.setProperty('display', 'inline-flex', 'important');
          iconBox.style.setProperty('align-items', 'center', 'important');
          iconBox.style.setProperty('justify-content', 'center', 'important');
          iconBox.style.setProperty('flex-shrink', '0', 'important');
          iconBox.style.setProperty('background-color', iconConf.color, 'important');
          iconBox.style.setProperty('box-shadow', 'none', 'important');
          if (iconBox.dataset.category !== catKey) {
            iconBox.innerHTML = iconConf.svg;
            iconBox.dataset.category = catKey;
          }
        } catch (innerErr) {
          // ignore
        }
      });

      const flyout = (workspaceRef.current as any)?.getFlyout?.();
      if (flyout && !flyout.isVisible() && rootEl) {
        const flyoutSbs = rootEl.querySelectorAll('.blocklyFlyoutScrollbar');
        flyoutSbs.forEach((el) => {
          (el as HTMLElement).style.setProperty('display', 'none', 'important');
        });
      }

      if (workspaceRef.current) {
        Blockly.svgResize(workspaceRef.current);
      }
    } catch (outerErr) {
      // ignore
    }
  }, []);

  // Stable ref
  const updateToolboxUIRef = React.useRef(updateToolboxUI);
  useEffect(() => {
    updateToolboxUIRef.current = updateToolboxUI;
  }, [updateToolboxUI]);

  useEffect(() => {
    isLightModeRef.current = themeMode === 'light';
  }, [themeMode]);

  useEffect(() => {
    updateToolboxUIRef.current();
  }, [themeMode, board]);

  useEffect(() => {
    if (!blocklyDivRef.current) return;

    // Run once after render without heavy 500ms setInterval polling loop
    const t1 = setTimeout(() => updateToolboxUIRef.current(), 200);
    const t2 = setTimeout(() => updateToolboxUIRef.current(), 600);

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const observer = new MutationObserver(() => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        updateToolboxUIRef.current();
        debounceTimer = null;
      }, 200);
    });

    observer.observe(blocklyDivRef.current, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected'] });

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (debounceTimer) clearTimeout(debounceTimer);
      observer.disconnect();
    };
  }, []);

  const generateCodeForLang = useCallback((lang: 'arduino' | 'python', boardType?: string): string => {
    if (!workspaceRef.current) return '';
    const workspace = workspaceRef.current;
    
    // Check for active Robot Plan
    const containerBlocks = workspace.getBlocksByType('robot_plan_container').filter((b: any) => isBlockActive(b));
    const runPlanBlock = workspace.getBlocksByType('robot_run_plan').find((b: any) => isBlockActive(b));
    const hasRobotPlanBlocks = containerBlocks.length > 0 || !!runPlanBlock;

    if (hasRobotPlanBlocks) {
      let hw: RobotHardwareConfig = {
        ...activeRobotHwConfig,
        pins: { ...activeRobotHwConfig.pins },
      };

      const hwBlock = workspace.getBlocksByType('robot_hw_setup').find((b: any) => isBlockActive(b));
      let hwPatch: Partial<RobotHardwareConfig> | undefined;
      if (hwBlock) {
        const pwmL = hwBlock.getFieldValue('PWM_L') || hw.pins.pwmL;
        const pwmR = hwBlock.getFieldValue('PWM_R') || hw.pins.pwmR;
        const sensorCount = (Number(hwBlock.getFieldValue('SENSOR_COUNT') || hw.sensorCount) as SensorCount);
        let sensorMode = (hwBlock.getFieldValue('SENSOR_MODE') || hw.sensorMode) as 'direct' | 'mux_4051' | 'mux_4067';
        if (sensorCount === 2 || sensorCount === 4) {
          sensorMode = 'direct';
        } else if (sensorCount > 8) {
          sensorMode = 'mux_4067';
        }
        const muxSig = hwBlock.getFieldValue('MUX_SIG') || hw.pins.muxSig;
        const hasEncoder = (hwBlock.getFieldValue('HAS_ENCODER') || (hw.hasEncoder ? 'YES' : 'NO')) === 'YES';
        const encLA = hwBlock.getFieldValue('ENC_L') || hw.pins.encLA;
        const encRA = hwBlock.getFieldValue('ENC_R') || hw.pins.encRA;
        const motorRpm = Number(hwBlock.getFieldValue('MOTOR_RPM') || hw.motorRpm);

        hw = {
          ...hw,
          sensorCount,
          sensorMode,
          hasEncoder,
          motorRpm,
          pins: {
            ...hw.pins,
            pwmL,
            pwmR,
            muxSig,
            encLA,
            encRA,
          },
        };
        hwPatch = { sensorCount, sensorMode, hasEncoder, motorRpm, pins: hw.pins };
      }

      const readChainItems = (startBlock: any): RobotPlanItem[] => {
        const items: RobotPlanItem[] = [];
        let cur = startBlock;
        let autoIndex = 0;
        const reserved = new Set<number>();
        for (let block = startBlock; block; block = block.getNextBlock()) {
          if (block.type === 'robot_plan_step') reserved.add(Number(block.getFieldValue('INDEX')));
          else if (block.data != null && /^\d+$/.test(block.data)) reserved.add(Number(block.data));
        }
        while (cur) {
          if (cur.disabled || (typeof cur.isEnabled === 'function' && !cur.isEnabled())) {
            cur = cur.getNextBlock();
            continue;
          }
          if (['robot_drive','robot_drive_sensor','robot_rest','robot_follow_time','robot_follow_sensor'].includes(cur.type)) {
            const drive = cur.type.startsWith('robot_drive');
            const follow = cur.type.startsWith('robot_follow');
            const timed = cur.type === 'robot_follow_time';
            const action = drive ? cur.getFieldValue('ACTION') : follow ? 'MAJU' : 'PAUSE';
            const power = drive ? Number(cur.getFieldValue('POWER')) : 0;
            const saved = cur.data == null ? NaN : Number(cur.data);
            const taken = (idx: number) => items.some(it => it.type === 'step' && it.index === idx);
            while (taken(autoIndex) || reserved.has(autoIndex)) autoIndex++;
            const index = Number.isInteger(saved) && saved >= 0 && !taken(saved) ? saved : autoIndex;
            items.push({
              type: 'step', blockId: cur.id, index, action,
              triggerMode: cur.type.endsWith('_sensor') ? 'SENSOR' : 'MOTION',
              sensorPattern: normalizeSensorPattern(cur.getFieldValue('SENSOR_PRESET') || '',hw.sensorCount),
              logicOp: 'OR', brake: 0, speedL: action === 'LEFT' ? -power : power, speedR: action === 'RIGHT' ? -power : power,
              triggerValue: follow ? 0 : Number(cur.getFieldValue('TRIG_VAL')),
              triggerUnit: drive ? cur.getFieldValue('TRIG_UNIT') : 'ms',
              lineColor: follow ? cur.getFieldValue('LINE_COLOR') : 'HITAM',
              pidId: follow ? 2 : 0, speedA: follow ? Number(cur.getFieldValue('SPEED_A')) : 0,
              timerValue: timed ? Number(cur.getFieldValue('TIMER_VAL')) : 0,
              timerUnit: timed ? cur.getFieldValue('TIMER_UNIT') : 'ms',
            });
            autoIndex = 0;
          } else if (cur.type === 'robot_plan_step') {
            const rawIdx = Number(cur.getFieldValue('INDEX'));
            while (reserved.has(autoIndex) || items.some(it => it.type === 'step' && it.index === autoIndex)) autoIndex++;
            const idxVal = Number.isFinite(rawIdx) && !items.some(it => it.type === 'step' && it.index === rawIdx) ? rawIdx : autoIndex;
            items.push({
              type: 'step',
              blockId: cur.id,
              index: idxVal,
              action: (cur.getFieldValue('ACTION') || 'MAJU') as PlanActionType,
              triggerValue: Number(cur.getFieldValue('TRIG_VAL') ?? 100),
              triggerUnit: (cur.getFieldValue('TRIG_UNIT') || 'ms') as PlanDurationUnit,
              triggerMode: (cur.getFieldValue('TRIG_MODE') || 'SENSOR') as PlanTriggerMode,
              sensorPattern: normalizeSensorPattern(
                cur.getFieldValue('SENSOR_PRESET') || cur.getFieldValue('PATTERN') || '',
                hw.sensorCount
              ),
              logicOp: (cur.getFieldValue('LOGIC_OP') || 'OR') as PlanLogicOp,
              brake: Number(cur.getFieldValue('BRAKE') ?? 0),
              speedL: Number(cur.getFieldValue('SPEED_L') ?? 160),
              speedR: Number(cur.getFieldValue('SPEED_R') ?? 160),
              pidId: (Number(cur.getFieldValue('PID_ID') ?? 2) as 0 | 1 | 2 | 3 | 4 | 5),
              speedA: Number(cur.getFieldValue('SPEED_A') ?? 120),
              timerValue: Number(cur.getFieldValue('TIMER_VAL') ?? 120),
              timerUnit: (cur.getFieldValue('TIMER_UNIT') || 'ms') as PlanDurationUnit,
              lineColor: (cur.getFieldValue('LINE_COLOR') || 'HITAM') as PlanLineColor,
            });
            autoIndex = idxVal + 1;
          } else if (cur.type === 'robot_plan_stop') {
            items.push({
              type: 'stop_here',
              blockId: cur.id,
              stage: (cur.getFieldValue('STOP_STAGE') || 'SPEED_A') as StopHereStage,
            });
          }
          cur = cur.getNextBlock();
        }
        return items;
      };

      const extractedPlans: RobotPlan[] = [];
      containerBlocks.forEach((cb: any) => {
        const planId = Math.max(1, Math.min(10, Number(cb.getFieldValue('PLAN_ID') || 1)));
        const firstStep = cb.getInputTargetBlock('STEPS');
        const items = readChainItems(firstStep);
        extractedPlans.push({
          planId,
          blockId: cb.id,
          items,
        });
      });

      const activePlanId = runPlanBlock
        ? Number(runPlanBlock.getFieldValue('PLAN_ID') || 1)
        : extractedPlans[0]?.planId || 1;

      if (lang === 'arduino' && extractedPlans.length > 0) {
        onRobotPlansExtractedRef.current?.(extractedPlans, activePlanId, hwPatch);
      }

      return lang === 'arduino'
        ? generateRobotPlanArduinoCode(hw, extractedPlans, activePlanId)
        : generateRobotPlanPythonCode(hw, extractedPlans, activePlanId);
    }

    const topBlocks = workspace.getTopBlocks(false);
    const activeBoard = boardType ?? board;
    let generatedCode = '';

    if (lang === 'arduino') {
      generatedCode += '// RoboLab Studio - Generated Arduino Code\n';
      generatedCode += `// Blocks in workspace: ${workspace.getAllBlocks(false).filter((b: any) => isBlockActive(b)).map(b => b.type).join(', ')}\n`;
      
      // Include installed library headers only if they are used by workspace blocks
      const libs = installedLibrariesRef.current || [];
      libs.forEach((lib) => {
        if (isLibraryNeeded(lib, workspace)) {
          const libName = (typeof lib === 'string' ? lib : lib?.name) || '';
          let header = (typeof lib === 'object' && (lib?.parsedApi?.mainHeader || lib?.mainHeader)) ? (lib?.parsedApi?.mainHeader || lib?.mainHeader).replace(/\.h(pp)?$/i, '') : libName;
          const className = (typeof lib === 'object' && (lib?.parsedApi?.className || lib?.className)) ? (lib?.parsedApi?.className || lib?.className) : libName;
          const safeName = libName.replace(/[^a-zA-Z0-9_]/g, '_');
          const lowerLib = libName.toLowerCase();

          if (lowerLib.includes('dht')) {
            header = 'DHT';
          } else if (lowerLib.includes('mfrc522')) {
            header = 'MFRC522';
          } else if (lowerLib.includes('pn532') || lowerLib.includes('adafruit-pn532') || (lowerLib.includes('rfid') && !lowerLib.includes('mfrc522'))) {
            header = 'Adafruit_PN532';
          } else if (lowerLib.includes('servo')) {
            header = activeBoard.toLowerCase().includes('esp32') ? 'ESP32Servo' : 'Servo';
          } else if (lowerLib.includes('liquidcrystal') || lowerLib.includes('lcd')) {
            header = 'LiquidCrystal_I2C';
          } else if (lowerLib.includes('ssd1306') || lowerLib.includes('oled')) {
            header = 'Adafruit_SSD1306';
          } else if (lowerLib.includes('mpu6050') || lowerLib.includes('mpu')) {
            header = 'Adafruit_MPU6050';
          } else if (lowerLib.includes('neopixel')) {
            header = 'Adafruit_NeoPixel';
          } else if (lowerLib.includes('pubsub') || lowerLib.includes('mqtt')) {
            header = 'PubSubClient';
          }
          const sanitizedHeader = header.replace(/[^a-zA-Z0-9_]/g, '');
          if (!generatedCode.includes(`#include <${sanitizedHeader}.h>`)) {
            generatedCode += `#include <${sanitizedHeader}.h>\n`;
          }

          // Declare object instance for custom library if methods are called
          const hasCustomMethodCalls = workspace.getAllBlocks(false).some((b: any) =>
            isBlockActive(b) && (b.type || '').toLowerCase().startsWith(`custom_${safeName.toLowerCase()}_`)
          );
          const known = findKnownLibrary(libName);
          const meta = workspace.getAllBlocks(false)
            .map(block => (Blockly.Blocks[block.type] as any)?._libMeta)
            .find(entry => entry?.libName === libName && entry.methodName);
          const instance = meta?.instName || safeName.toLowerCase();
          const hasExplicitInit = workspace.getBlocksByType('custom_library_init', false)
            .some(block => isBlockActive(block) && block.getFieldValue('INSTANCE') === instance);
          if (hasCustomMethodCalls && !hasExplicitInit) {
            const initPin = workspace.getBlocksByType(`custom_${safeName.toLowerCase()}_init_pin`, false).find(isBlockActive);
            const args = initPin?.getFieldValue('PIN') ?? known?.constructors?.[0]?.defaultArgs ?? '';
            generatedCode += `${meta?.className || className} ${instance}${args ? '(' + args + ')' : ''};\n`;
          }
        }
      });

      // Scan and emit all #define pin and const macros at top of sketch (before object instantiations)
      const definePinBlocks = workspace.getAllBlocks(false).filter((b: any) => isBlockActive(b) && b.type === 'arduino_define_pin');
      const defineConstBlocks = workspace.getAllBlocks(false).filter((b: any) => isBlockActive(b) && b.type === 'arduino_define_const');
      if (definePinBlocks.length > 0 || defineConstBlocks.length > 0) {
        generatedCode += '// Pin & Constant Definitions\n';
        definePinBlocks.forEach((b: any) => {
          const pinName = b.getFieldValue('PIN_NAME') || 'PIN_LED';
          const pinNum = b.getFieldValue('PIN_NUM') || '2';
          const line = `#define ${pinName} ${pinNum}\n`;
          if (!generatedCode.includes(line)) generatedCode += line;
        });
        defineConstBlocks.forEach((b: any) => {
          const name = b.getFieldValue('NAME') || 'MY_CONST';
          const val = b.getFieldValue('VALUE') || '100';
          const line = `#define ${name} ${val}\n`;
          if (!generatedCode.includes(line)) generatedCode += line;
        });
        generatedCode += '\n';
      }

      // Custom Library Declarations & Headers from custom_library_init and custom_library_call
      const customInitBlocks = workspace.getAllBlocks(false).filter((b: any) => isBlockActive(b) && b.type === 'custom_library_init');
      customInitBlocks.forEach((b: any) => {
        const cls = (b.getFieldValue('CLASS') || '').trim();
        const inst = (b.getFieldValue('INSTANCE') || '').trim();
        const args = (b.getFieldValue('ARGS') || '').trim();
        if (cls) {
          if (cls.toLowerCase().includes('liquidcrystal') && !generatedCode.includes('#include <Wire.h>')) {
            generatedCode += '#include <Wire.h>\n';
          }
          if (cls.toLowerCase().includes('mpu6050')) {
            if (!generatedCode.includes('#include <Wire.h>')) generatedCode += '#include <Wire.h>\n';
            if (!generatedCode.includes('#include <Adafruit_Sensor.h>')) generatedCode += '#include <Adafruit_Sensor.h>\n';
          }
          const matchedLibrary = (installedLibraries || []).find(lib => {
            const api = typeof lib === 'object' ? lib.parsedApi : undefined;
            if (!api) return false;
            return (api.className && api.className.toLowerCase() === cls.toLowerCase()) ||
              (Array.isArray(api.classes) && api.classes.some((c: string) => c.toLowerCase() === cls.toLowerCase())) ||
              (Array.isArray(api.headers) && api.headers.some((h: string) => h.toLowerCase() === `${cls.toLowerCase()}.h`));
          });
          const matchedLib = typeof matchedLibrary === 'object' ? matchedLibrary : undefined;
          const targetHeader = matchedLib?.parsedApi?.mainHeader || `${cls}.h`;
          if (!generatedCode.includes(`#include <${targetHeader}>`) && !generatedCode.includes(`#include "${targetHeader}"`)) {
            generatedCode += `#include <${targetHeader}>\n`;
          }
          if (matchedLib?.parsedApi?.headers && Array.isArray(matchedLib.parsedApi.headers)) {
            const clsHeader = `${cls}.h`;
            if (matchedLib.parsedApi.headers.includes(clsHeader) && clsHeader.toLowerCase() !== targetHeader.toLowerCase()) {
              if (!generatedCode.includes(`#include <${clsHeader}>`) && !generatedCode.includes(`#include "${clsHeader}"`)) {
                generatedCode += `#include <${clsHeader}>\n`;
              }
            }
          }
          if (inst) {
            let decl = '';
            if (cls.includes('&')) {
              decl = `${cls} ${inst} = ${args};\n`;
            } else if (args) {
              decl = args.startsWith('{') ? `${cls} ${inst}${args};\n` : `${cls} ${inst}(${args});\n`;
            } else {
              decl = `${cls} ${inst};\n`;
            }
            if (!generatedCode.includes(decl)) {
              generatedCode += decl;
            }
          }
        }
      });

      // Also scan custom_library_call and custom_library_call_val for Wire or SPI
      const allLibCalls = workspace.getAllBlocks(false).filter((b: any) =>
        isBlockActive(b) && (b.type === 'custom_library_call' || b.type === 'custom_library_call_val')
      );
      allLibCalls.forEach((b: any) => {
        const inst = (b.getFieldValue('INSTANCE') || '').trim();
        if (inst.toLowerCase() === 'wire' && !generatedCode.includes('#include <Wire.h>')) {
          generatedCode += '#include <Wire.h>\n';
        }
        if (inst.toLowerCase() === 'spi' && !generatedCode.includes('#include <SPI.h>')) {
          generatedCode += '#include <SPI.h>\n';
        }
      });

      // Servo globals
      const servoPins = new Set<string>();
      workspace.getAllBlocks(false).forEach((block: any) => {
        if (!isBlockActive(block)) return;
        if (block.type === 'arduino_servo_write' || block.type === 'pins_servo_write') {
          const pin = block.getFieldValue('PIN');
          if (pin) servoPins.add(pin.toString());
        }
      });

      if (servoPins.size > 0) {
        const isEsp32Board = activeBoard.toLowerCase().includes('esp32');
        const servoHeader = isEsp32Board ? 'ESP32Servo' : 'Servo';
        // Clean mismatched servo headers if target board switched between ESP32 and AVR
        if (isEsp32Board) {
          generatedCode = generatedCode.replace(/#include\s*<Servo\.h>\n?/g, '');
        } else {
          generatedCode = generatedCode.replace(/#include\s*<ESP32Servo\.h>\n?/g, '');
        }
        if (!generatedCode.includes(`#include <${servoHeader}.h>`)) {
          generatedCode += `#include <${servoHeader}.h>\n`;
        }
        servoPins.forEach(pin => {
          const cleanPin = pin.replace(/[^a-zA-Z0-9_]/g, '');
          const varName = `myServo${cleanPin}`;
          if (!generatedCode.includes(`Servo ${varName};`)) {
            generatedCode += `Servo ${varName};\n`;
          }
        });
        generatedCode += '\n';
      }

      // DHT globals: declare DHT object whenever ANY DHT block (init, readTemperature, readHumidity) is active
      const activeDhtInit = workspace.getBlocksByType('dht_init').find((b: any) => isBlockActive(b));
      const hasActiveDhtRead = workspace.getBlocksByType('dht_read_temp').some((b: any) => isBlockActive(b)) ||
                               workspace.getBlocksByType('dht_read_humi').some((b: any) => isBlockActive(b));
      const hasActiveDht = !!activeDhtInit || hasActiveDhtRead;
      if (hasActiveDht) {
        if (!generatedCode.includes('#include <DHT.h>')) generatedCode += '#include <DHT.h>\n';
        // Prefer active dht_init; fall back to any dht_init on canvas (e.g. unattached), else default Pin 4 / DHT11
        const dhtCfgBlock = activeDhtInit || workspace.getBlocksByType('dht_init')[0];
        let pin = String(dhtCfgBlock?.getFieldValue('PIN') || '4').trim();
        const isEsp8266Board = activeBoard.toLowerCase().includes('esp8266') || activeBoard.toLowerCase().includes('nodemcu');
        if (!isEsp8266Board && /^D\d+$/i.test(pin)) pin = pin.slice(1);
        if (isEsp8266Board && /^\d+$/.test(pin)) pin = 'D' + pin;
        const type = dhtCfgBlock?.getFieldValue('TYPE') || 'DHT11';
        if (!/\bDHT\s+dht\b/.test(generatedCode)) {
          generatedCode += `DHT dht(${pin}, ${type});\n`;
        }
      }

      // MPU6050 globals
      const mpuBlock = workspace.getBlocksByType('mpu6050_init').find((b: any) => isBlockActive(b)) || 
                       workspace.getBlocksByType('mpu6050_read').find((b: any) => isBlockActive(b));
      if (mpuBlock) {
        generatedCode += `Adafruit_MPU6050 mpu;\nsensors_event_t a, g, temp;\n`;
      }

      // RFID / PN532 globals (Adafruit PN532 driver)
      const rfidBlock = workspace.getAllBlocks(false).find((b: any) => {
        if (!isBlockActive(b)) return false;
        const t = (b.type || '').toLowerCase();
        return !t.startsWith('custom_') && (t.includes('rfid') || t.includes('pn532') || t.includes('nfc') || t.includes('mfrc522'));
      });
      if (rfidBlock) {
        const i2cBeginBlock = workspace.getBlocksByType('lib_rfid_i2c_begin').find((b: any) => isBlockActive(b));
        const isI2CBlock = !!i2cBeginBlock || (rfidBlock.getField('SDA') && rfidBlock.getField('SCL')) || !workspace.getBlocksByType('lib_rfid_begin').some((b: any) => isBlockActive(b));
        
        if (!generatedCode.includes('#include <Wire.h>')) generatedCode += '#include <Wire.h>\n';
        if (!isI2CBlock && !generatedCode.includes('#include <SPI.h>')) generatedCode += '#include <SPI.h>\n';
        if (!generatedCode.includes('#include <Adafruit_PN532.h>')) generatedCode += '#include <Adafruit_PN532.h>\n\n';
        
        if (!generatedCode.includes('Adafruit_PN532 nfc')) {
          const targetBoard = (activeBoard || boardType || board || '').toLowerCase();
          const isEsp32Board = targetBoard.includes('esp32');
          const isUnoBoard = targetBoard.includes('uno') || targetBoard.includes('nano') || targetBoard.includes('avr');

          if (isI2CBlock) {
            let sdaPin = i2cBeginBlock ? (i2cBeginBlock.getFieldValue('SDA') || '').trim() : '';
            let sclPin = i2cBeginBlock ? (i2cBeginBlock.getFieldValue('SCL') || '').trim() : '';
            if (!sdaPin || (isEsp32Board && sdaPin === 'D2') || (isUnoBoard && sdaPin === 'D2')) {
              sdaPin = isEsp32Board ? '21' : (isUnoBoard ? 'A4' : 'D2');
            }
            if (!sclPin || (isEsp32Board && sclPin === 'D1') || (isUnoBoard && sclPin === 'D1')) {
              sclPin = isEsp32Board ? '22' : (isUnoBoard ? 'A5' : 'D1');
            }

            const defaultIrq = isEsp32Board ? '4' : (isUnoBoard ? '2' : 'D3');
            const defaultRst = isEsp32Board ? '5' : (isUnoBoard ? '3' : 'D4');
            generatedCode += `#define SDA_PIN ${sdaPin}\n#define SCL_PIN ${sclPin}\n#define PN532_IRQ   (${defaultIrq})\n#define PN532_RESET (${defaultRst})\n\n`;
            generatedCode += `Adafruit_PN532 nfc(PN532_IRQ, PN532_RESET);\nbool cardPresent = false;\n\n`;
          } else {
            let irqPin = '2';
            let rstPin = '3';
            try {
              irqPin = rfidBlock.getFieldValue('IRQ') || rfidBlock.getFieldValue('PIN') || '2';
              rstPin = rfidBlock.getFieldValue('RESET') || rfidBlock.getFieldValue('RST') || '3';
            } catch (_) {}

            const isEsp8266Board = targetBoard.includes('esp8266') || targetBoard.includes('nodemcu');
            if (isEsp8266Board && /^\d+$/.test(irqPin)) irqPin = `D${irqPin}`;
            if (isEsp8266Board && /^\d+$/.test(rstPin)) rstPin = `D${rstPin}`;

            generatedCode += `#define PN532_IRQ   (${irqPin})\n#define PN532_RESET (${rstPin})\nAdafruit_PN532 nfc(PN532_IRQ, PN532_RESET);\nbool cardPresent = false;\n\n`;
          }

          generatedCode += `String _lastUID = "";\n` +
            `unsigned long _lastUIDTime = 0;\n\n` +
            `String getRFIDUID() {\n` +
            `  if (millis() - _lastUIDTime < 250 && _lastUID != "") {\n` +
            `    return _lastUID;\n` +
            `  }\n` +
            `  uint8_t success;\n` +
            `  uint8_t uid[7];\n` +
            `  uint8_t uidLength;\n` +
            `  success = nfc.readPassiveTargetID(PN532_MIFARE_ISO14443A, uid, &uidLength, 50);\n` +
            `  if (success) {\n` +
            `    String uidStr = "";\n` +
            `    for (uint8_t i = 0; i < uidLength; i++) {\n` +
            `      if (uid[i] < 0x10) uidStr += "0";\n` +
            `      uidStr += String(uid[i], HEX);\n` +
            `      if (i < uidLength - 1) uidStr += " ";\n` +
            `    }\n` +
            `    uidStr.toUpperCase();\n` +
            `    _lastUID = uidStr;\n` +
            `    _lastUIDTime = millis();\n` +
            `    return uidStr;\n` +
            `  }\n` +
            `  _lastUID = "";\n` +
            `  return "";\n` +
            `}\n\n`;
        }
      }

      // Display globals (LiquidCrystal_I2C)
      const displayBlock = workspace.getBlocksByType('lib_display_begin').find((b: any) => isBlockActive(b)) || 
                           workspace.getBlocksByType('lib_display_clear').find((b: any) => isBlockActive(b)) || 
                           workspace.getBlocksByType('lib_display_print').find((b: any) => isBlockActive(b)) ||
                           workspace.getBlocksByType('lib_display_setcursor').find((b: any) => isBlockActive(b));
      if (displayBlock) {
        if (!generatedCode.includes('#include <Wire.h>')) generatedCode += '#include <Wire.h>\n';
        if (!generatedCode.includes('#include <LiquidCrystal_I2C.h>')) generatedCode += '#include <LiquidCrystal_I2C.h>\n';
        if (!generatedCode.includes('LiquidCrystal_I2C lcd')) {
          generatedCode += `LiquidCrystal_I2C lcd(0x27, 16, 2);\n`;
        }
      }

      // FastLED globals
      const fastledBlock = workspace.getBlocksByType('lib_fastled_begin').find((b: any) => isBlockActive(b)) || 
                           workspace.getBlocksByType('lib_fastled_setrgb').find((b: any) => isBlockActive(b));
      if (fastledBlock) {
        if (!generatedCode.includes('#include <FastLED.h>')) generatedCode += '#include <FastLED.h>\n';
        if (!generatedCode.includes('CRGB leds')) {
          generatedCode += `CRGB leds[60];\n`;
        }
      }

      // Stepper globals
      const stepperBlock = workspace.getBlocksByType('lib_stepper_begin').find((b: any) => isBlockActive(b)) || 
                           workspace.getBlocksByType('lib_stepper_step').find((b: any) => isBlockActive(b));
      if (stepperBlock) {
        if (!generatedCode.includes('#include <Stepper.h>')) generatedCode += '#include <Stepper.h>\n';
        if (!generatedCode.includes('Stepper stepper')) {
          generatedCode += `Stepper stepper(200, 8, 9, 10, 11);\n`;
        }
      }

      // SD globals
      const sdBlock = workspace.getBlocksByType('lib_sd_begin').find((b: any) => isBlockActive(b)) || 
                      workspace.getBlocksByType('lib_sd_open').find((b: any) => isBlockActive(b));
      if (sdBlock) {
        if (!generatedCode.includes('#include <SPI.h>')) generatedCode += '#include <SPI.h>\n';
        if (!generatedCode.includes('#include <SD.h>')) generatedCode += '#include <SD.h>\n';
        if (!generatedCode.includes('File myFile')) {
          generatedCode += `File myFile;\n`;
        }
      }

      // BME globals
      const bmeBlock = workspace.getBlocksByType('lib_bme_begin').find((b: any) => isBlockActive(b)) || 
                       workspace.getBlocksByType('lib_bme_temp').find((b: any) => isBlockActive(b));
      if (bmeBlock) {
        if (!generatedCode.includes('#include <Wire.h>')) generatedCode += '#include <Wire.h>\n';
        if (!generatedCode.includes('#include <Adafruit_Sensor.h>')) generatedCode += '#include <Adafruit_Sensor.h>\n';
        if (!generatedCode.includes('#include <Adafruit_BME280.h>')) generatedCode += '#include <Adafruit_BME280.h>\n';
        if (!generatedCode.includes('Adafruit_BME280 bme')) {
          generatedCode += `Adafruit_BME280 bme;\n`;
        }
      }

      // GPS globals
      const gpsBlock = workspace.getBlocksByType('lib_gps_begin').find((b: any) => isBlockActive(b)) || 
                       workspace.getBlocksByType('lib_gps_lat').find((b: any) => isBlockActive(b));
      if (gpsBlock) {
        if (!generatedCode.includes('#include <SoftwareSerial.h>')) generatedCode += '#include <SoftwareSerial.h>\n';
        if (!generatedCode.includes('#include <TinyGPS++.h>')) generatedCode += '#include <TinyGPS++.h>\n';
        if (!generatedCode.includes('TinyGPSPlus gps')) {
          generatedCode += `TinyGPSPlus gps;\nSoftwareSerial ss(4, 3);\n`;
        }
      }

      // NeoPixel globals
      const neoBlock = workspace.getBlocksByType('neopixel_init').find((b: any) => isBlockActive(b));
      if (neoBlock) {
        const pin = neoBlock.getFieldValue('PIN') || '5';
        const num = neoBlock.getFieldValue('NUM') || '8';
        generatedCode += `Adafruit_NeoPixel pixels(${num}, ${pin}, NEO_GRB + NEO_KHZ800);\n`;
      }

      // MQTT globals
      const mqttBlock = workspace.getBlocksByType('mqtt_init').find((b: any) => isBlockActive(b)) || 
                        workspace.getBlocksByType('mqtt_connect').find((b: any) => isBlockActive(b));
      if (mqttBlock) {
        generatedCode += `WiFiClient espClient;\nPubSubClient client(espClient);\n`;
      }
      
      const hasHttp = workspace.getBlocksByType('esp32_http_get').some((b: any) => isBlockActive(b)) || 
                      workspace.getBlocksByType('esp32_http_post').some((b: any) => isBlockActive(b));
      const hasWebSocket = workspace.getBlocksByType('esp32_websocket_connect').some((b: any) => isBlockActive(b)) ||
                           workspace.getBlocksByType('esp32_websocket_send').some((b: any) => isBlockActive(b)) ||
                           workspace.getBlocksByType('esp32_websocket_loop').some((b: any) => isBlockActive(b)) ||
                           workspace.getBlocksByType('esp32_websocket_has_message').some((b: any) => isBlockActive(b)) ||
                           workspace.getBlocksByType('esp32_websocket_get_message').some((b: any) => isBlockActive(b));

      const hasWiFi = workspace.getBlocksByType('esp32_wifi_connect').some((b: any) => isBlockActive(b)) || 
                    workspace.getBlocksByType('esp32_wifi_status').some((b: any) => isBlockActive(b)) || 
                    workspace.getBlocksByType('esp32_wifi_ip').some((b: any) => isBlockActive(b)) || hasHttp || hasWebSocket;
                    
      const hasBT = workspace.getBlocksByType('esp32_bluetooth_begin').some((b: any) => isBlockActive(b)) || 
                  workspace.getBlocksByType('esp32_bluetooth_available').some((b: any) => isBlockActive(b)) || 
                  workspace.getBlocksByType('esp32_bluetooth_read').some((b: any) => isBlockActive(b)) || 
                  workspace.getBlocksByType('esp32_bluetooth_write').some((b: any) => isBlockActive(b));

      const hasBlynk = workspace.getBlocksByType('blynk_config').some((b: any) => isBlockActive(b)) ||
                       workspace.getBlocksByType('blynk_begin').some((b: any) => isBlockActive(b)) ||
                       workspace.getBlocksByType('blynk_run').some((b: any) => isBlockActive(b)) ||
                       workspace.getBlocksByType('blynk_on_write').some((b: any) => isBlockActive(b)) ||
                       workspace.getBlocksByType('blynk_param_as_int').some((b: any) => isBlockActive(b)) ||
                       workspace.getBlocksByType('blynk_virtual_write').some((b: any) => isBlockActive(b));
                  
      const isESP8266Board = activeBoard.toLowerCase().includes('esp8266') || activeBoard.toLowerCase().includes('nodemcu');
      const isESP32Board = activeBoard.toLowerCase().includes('esp32');

      if (hasBlynk) {
        const blynkConfigBlock = workspace.getBlocksByType('blynk_config').find((b: any) => isBlockActive(b));
        if (blynkConfigBlock) {
          const tIdBlock = blynkConfigBlock.getInputTargetBlock('TEMPLATE_ID');
          const tNameBlock = blynkConfigBlock.getInputTargetBlock('TEMPLATE_NAME');
          const authBlock = blynkConfigBlock.getInputTargetBlock('AUTH_TOKEN');
          const tId = tIdBlock ? getBlockValue(tIdBlock, 'arduino') : '"TMPLxxxxxx"';
          const tName = tNameBlock ? getBlockValue(tNameBlock, 'arduino') : '"MyDevice"';
          // Text blocks store the raw value. Strip pasted delimiters before quoting once.
          const auth = authBlock?.type === 'text'
            ? JSON.stringify(String(authBlock.getFieldValue('TEXT') ?? '').trim().replace(/^[“”"'‘’\s]+|[“”"'‘’\s]+$/g, ''))
            : authBlock ? getBlockValue(authBlock, 'arduino') : '"YourAuthToken"';
          generatedCode += `#define BLYNK_TEMPLATE_ID ${tId}\n#define BLYNK_TEMPLATE_NAME ${tName}\n#define BLYNK_AUTH_TOKEN ${auth}\n\n`;
        }
        generatedCode += '#define BLYNK_PRINT Serial\n';
        if (isESP8266Board) {
          generatedCode += '#include <ESP8266WiFi.h>\n#include <BlynkSimpleEsp8266.h>\n';
        } else if (isESP32Board) {
          generatedCode += '#include <WiFi.h>\n#include <BlynkSimpleEsp32.h>\n';
        } else {
          generatedCode += '#if defined(ESP8266)\n#include <ESP8266WiFi.h>\n#include <BlynkSimpleEsp8266.h>\n#else\n#include <WiFi.h>\n#include <BlynkSimpleEsp32.h>\n#endif\n';
        }
      }

      if (hasWiFi && !hasBlynk) {
        if (isESP8266Board) {
          generatedCode += '#include <ESP8266WiFi.h>\n';
        } else if (isESP32Board) {
          generatedCode += '#include <WiFi.h>\n';
        } else {
          generatedCode += '#if defined(ESP8266)\n#include <ESP8266WiFi.h>\n#else\n#include <WiFi.h>\n#endif\n';
        }
      }
      if (hasHttp) {
        if (isESP8266Board) {
          generatedCode += '#include <ESP8266HTTPClient.h>\n#include <WiFiClientSecure.h>\n';
        } else if (isESP32Board) {
          generatedCode += '#include <HTTPClient.h>\n#include <WiFiClientSecure.h>\n';
        } else {
          generatedCode += '#if defined(ESP8266)\n#include <ESP8266HTTPClient.h>\n#else\n#include <HTTPClient.h>\n#endif\n#include <WiFiClientSecure.h>\n';
        }
      }
      if (hasWebSocket) {
        generatedCode += '#include <WebSocketsClient.h>\n';
        generatedCode += 'WebSocketsClient webSocket;\n';
        generatedCode += 'String _ws_last_message = "";\n';
        generatedCode += 'bool _ws_has_message = false;\n';
        generatedCode += 'void webSocketEvent(WStype_t type, uint8_t * payload, size_t length) {\n';
        generatedCode += '  if(type == WStype_TEXT) {\n';
        generatedCode += '    _ws_last_message = String((char*)payload);\n';
        generatedCode += '    _ws_has_message = true;\n';
        generatedCode += '  }\n';
        generatedCode += '}\n';
      }
      if (hasBT) {
        generatedCode += '#include <BluetoothSerial.h>\n';
        generatedCode += 'BluetoothSerial SerialBT;\n';
      }
      generatedCode += '\n';

      // Ultrasonic HC-SR04 globals & reading function
      const hasUltrasonicBlocks = workspace.getAllBlocks(false).some((b: any) =>
        isBlockActive(b) && (b.type === 'sensor_ultrasonic' || (b.type || '').toLowerCase().includes('ultrasonic'))
      );
      if (hasUltrasonicBlocks && !generatedCode.includes('long readUltrasonic(')) {
        generatedCode += '// Sensor Jarak Ultrasonik HC-SR04\n' +
          'long readUltrasonic(int trigPin, int echoPin) {\n' +
          '  pinMode(trigPin, OUTPUT);\n' +
          '  digitalWrite(trigPin, LOW);\n' +
          '  delayMicroseconds(2);\n' +
          '  digitalWrite(trigPin, HIGH);\n' +
          '  delayMicroseconds(10);\n' +
          '  digitalWrite(trigPin, LOW);\n' +
          '  pinMode(echoPin, INPUT);\n' +
          '  long duration = pulseIn(echoPin, HIGH, 30000);\n' +
          '  if (duration == 0) return 0;\n' +
          '  return duration * 0.034 / 2;\n' +
          '}\n\n';
      }

      // Declare all Blockly variables globally in Arduino C++ (infer String vs double from assigned blocks)
      const variables = workspace.getVariableMap().getAllVariables();
      const stringVarNames = getStringVariableNames(workspace);
      if (variables.length > 0) {
        generatedCode += '// Global Variables\n';
        variables.forEach((v: any) => {
          if (stringVarNames.has(v.name)) {
            generatedCode += `String ${v.name} = "";\n`;
          } else {
            generatedCode += `double ${v.name} = 0;\n`;
          }
        });
        generatedCode += '\n';
      }

      const setupBlocks = topBlocks.filter(b => isBlockActive(b) && b.type === 'arduino_setup');
      const loopBlocks = topBlocks.filter(b => isBlockActive(b) && b.type === 'arduino_loop');

      // Render Blynk Callback Functions
      const blynkWriteBlocks = topBlocks.filter(b => isBlockActive(b) && b.type === 'blynk_on_write');
      if (blynkWriteBlocks.length > 0) {
        generatedCode += '// Blynk Callback Functions\n';
        blynkWriteBlocks.forEach((bBlock: any) => {
          const vpin = bBlock.getFieldValue('VPIN') || 'V0';
          generatedCode += `BLYNK_WRITE(${vpin}) {\n`;
          generatedCode += `  int param_val = param.asInt();\n`;
          const stackContent = bBlock.getInputTargetBlock('STACK');
          if (stackContent) {
            generatedCode += generateBlockCode(stackContent, '  ', 'arduino');
          }
          generatedCode += '}\n\n';
        });
      }

      // Render custom procedure function definitions at global scope
      const funcBlocks = topBlocks.filter(b => isBlockActive(b) && (b.type === 'procedures_defnoreturn' || b.type === 'procedures_defreturn'));
      if (funcBlocks.length > 0) {
        generatedCode += '// Custom Functions\n';
        funcBlocks.forEach((funcBlock: any) => {
          const funcName = funcBlock.getFieldValue('NAME') || 'myFunction';
          const args: string[] = funcBlock.arguments_ || [];
          const typedArgs = args.map(a => `double ${a}`).join(', ');
          const isReturn = funcBlock.type === 'procedures_defreturn';
          const returnType = isReturn ? 'double' : 'void';
          
          generatedCode += `${returnType} ${funcName}(${typedArgs}) {\n`;
          const stackContent = funcBlock.getInputTargetBlock('STACK');
          if (stackContent) {
            generatedCode += generateBlockCode(stackContent, '  ', 'arduino');
          }
          if (isReturn) {
            const retBlock = funcBlock.getInputTargetBlock('RETURN');
            const retVal = retBlock ? getBlockValue(retBlock, 'arduino') : '0';
            generatedCode += `  return ${retVal};\n`;
          }
          generatedCode += '}\n\n';
        });
      }

      // Auto-collect used pins to generate pinMode declarations (only from active blocks)
      const outputs = new Set<string>();
      const inputs = new Set<string>();
      workspace.getAllBlocks(false).forEach(block => {
        if (!isBlockActive(block)) return;
        if (block.type === 'pin_digital_write' || block.type === 'pin_digital_write_value' || block.type === 'pin_analog_write') {
          const pin = block.getFieldValue('PIN');
          if (pin && (!isNaN(Number(pin)) || /^A\d+$/.test(pin))) {
            outputs.add(pin);
          }
        } else if (block.type === 'pin_digital_read' || block.type === 'pin_digital_read_value' || block.type === 'pin_analog_read') {
          const pin = block.getFieldValue('PIN');
          if (pin && (!isNaN(Number(pin)) || /^A\d+$/.test(pin))) {
            inputs.add(pin);
          }
        } else if (block.type === 'sensor_ultrasonic') {
          const trig = block.getFieldValue('TRIGGER') || block.getFieldValue('TRIG');
          const echo = block.getFieldValue('ECHO');
          if (trig && (!isNaN(Number(trig)) || /^[AD]\d+$/.test(trig))) {
            outputs.add(trig);
          }
          if (echo && (!isNaN(Number(echo)) || /^[AD]\d+$/.test(echo))) {
            inputs.add(echo);
          }
        }
      });

      // Render Setup
      generatedCode += 'void setup() {\n';
      const hasSerialBegin = workspace.getBlocksByType('serial_begin', false).some(isBlockActive);
      if (!hasSerialBegin) generatedCode += '  Serial.begin(115200);\n';
      
      // Auto-generated pinMode declarations
      if (outputs.size > 0 || inputs.size > 0) {
        generatedCode += '  // Configure I/O pins\n';
        outputs.forEach(pin => {
          generatedCode += `  pinMode(${pin}, OUTPUT);\n`;
        });
        inputs.forEach(pin => {
          generatedCode += `  pinMode(${pin}, INPUT);\n`;
        });
        generatedCode += '\n';
      }

      if (servoPins.size > 0) {
        generatedCode += '  // Initialize Servos\n';
        servoPins.forEach(pin => {
          const cleanPin = pin.replace(/[^a-zA-Z0-9_]/g, '');
          const varName = `myServo${cleanPin}`;
          generatedCode += `  ${varName}.attach(${pin});\n`;
        });
        generatedCode += '\n';
      }

      let setupBody = '';
      setupBlocks.forEach(sb => {
        const setupContent = sb.getInputTargetBlock('STACK');
        if (setupContent) {
          setupBody += generateBlockCode(setupContent, '  ', 'arduino');
        }
      });
      if (hasActiveDht && !/\bdht\.begin\s*\(/.test(setupBody)) {
        generatedCode += '  dht.begin();\n';
      }
      generatedCode += setupBody;
      generatedCode += '}\n\n';

      // Render Loop
      generatedCode += 'void loop() {\n';
      loopBlocks.forEach(lb => {
        const loopContent = lb.getInputTargetBlock('STACK');
        if (loopContent) {
          generatedCode += generateBlockCode(loopContent, '  ', 'arduino');
        }
      });
      
      // If no explicit arduino_loop exists, place active statement top-blocks into void loop()
      if (loopBlocks.length === 0) {
        const looseTopBlocks = topBlocks.filter(b => 
          isBlockActive(b) && 
          b.type !== 'arduino_setup' && 
          b.type !== 'arduino_define_pin' && 
          b.type !== 'arduino_define_const' && 
          b.type !== 'procedures_defnoreturn' && 
          b.type !== 'procedures_defreturn' && 
          b.type !== 'blynk_on_write' &&
          !b.outputConnection
        );
        looseTopBlocks.forEach(tb => {
          generatedCode += generateBlockCode(tb, '  ', 'arduino');
        });
      }
      generatedCode += '}\n';
    } else {
      if (activeBoard === 'BBC micro:bit') {
        // === BBC micro:bit: MicroPython langsung, tanpa wrapper def ===
        generatedCode += '# RoboLab Studio - Generated MicroPython Code (BBC micro:bit)\n';
        generatedCode += 'from microbit import *\n';
        const microbitTypes = workspace.getAllBlocks(false).filter(isBlockActive).map(block => block.type);
        if (microbitTypes.some(type => type.startsWith('music_') && type !== 'music_note_frequency')) generatedCode += 'import music\n';
        if (microbitTypes.some(type => type.startsWith('radio_'))) generatedCode += 'import radio\nradio.on()\n';
        if (microbitTypes.some(type => type.startsWith('mb_ext_neo_'))) generatedCode += 'import neopixel\n__robolab_pixels = {}\n';
        const importedModules = new Set(workspace.getAllBlocks(false).filter(isBlockActive)
          .filter(block => block.type.startsWith('mb_ext_python_'))
          .map(block => String(block.getFieldValue('MODULE') ?? '').trim()).filter(validPythonIdentifier));
        for (const module of importedModules) generatedCode += `import ${module} as _robolab_lib_${module}\n`;
        if (microbitTypes.some(type => type === 'mb_ext_lampbit_set_deadband' || type === 'mb_ext_lampbit_deadband')) {
          generatedCode += '_robolab_lampbit_deadband = [0]\n';
        }
        if (microbitTypes.some(type => type.startsWith('mb_ext_servo16_'))) generatedCode += kitronikServo16Python;
        if (microbitTypes.includes('mb_ext_sonar_distance')) generatedCode += [
          'from machine import time_pulse_us',
          'from utime import sleep_us',
          '',
          'def _robolab_sonar_cm(trigger, echo):',
          '    if trigger is echo:',
          '        return -1',
          '    echo.read_digital()',
          '    trigger.write_digital(0)',
          '    sleep_us(2)',
          '    trigger.write_digital(1)',
          '    sleep_us(10)',
          '    trigger.write_digital(0)',
          '    pulse = time_pulse_us(echo, 1, 30000)',
          '    return (pulse + 29) // 58 if pulse >= 0 else -1',
          '',
        ].join('\n') + '\n';
        if (microbitTypes.includes('mb_ext_speech_say')) generatedCode += 'import speech\n';
        if (microbitTypes.some(type => type.startsWith('mb_ext_log_'))) generatedCode += 'import log  # micro:bit V2\n';
        generatedCode += '\n';

        const mbFuncBlocks = topBlocks.filter(b => isBlockActive(b) && (b.type === 'procedures_defnoreturn' || b.type === 'procedures_defreturn'));
        mbFuncBlocks.forEach((funcBlock: any) => {
          const funcName = funcBlock.getFieldValue('NAME') || 'myFunction';
          const args: string[] = funcBlock.arguments_ || [];
          const isReturn = funcBlock.type === 'procedures_defreturn';
          generatedCode += `def ${funcName}(${args.join(', ')}):\n`;
          const stackContent = funcBlock.getInputTargetBlock('STACK');
          let hasContent = false;
          if (stackContent) {
            const body = generateBlockCode(stackContent, '    ', 'python');
            if (body.trim()) {
              generatedCode += body;
              hasContent = true;
            }
          }
          if (isReturn) {
            const retBlock = funcBlock.getInputTargetBlock('RETURN');
            const retVal = retBlock ? getBlockValue(retBlock, 'python') : 'None';
            generatedCode += `    return ${retVal}\n`;
            hasContent = true;
          }
          if (!hasContent) {
            generatedCode += '    pass\n';
          }
          generatedCode += '\n';
        });

        const mbSetupBlocks = topBlocks.filter(b => isBlockActive(b) && (b.type === 'arduino_setup' || b.type === 'basic_on_start'));
        const mbLoopBlocks = topBlocks.filter(b => isBlockActive(b) && b.type === 'arduino_loop');
        const mbForeverBlocks = topBlocks.filter(b => isBlockActive(b) && b.type === 'basic_forever');
        const mbEventBlocks = topBlocks.filter(b => isBlockActive(b) && (b.type === 'input_on_button_pressed' || b.type === 'input_on_gesture'));

        // Setup langsung (tanpa indentasi)
        mbSetupBlocks.forEach(sb => {
          if (sb.type === 'arduino_setup') {
            const setupContent = sb.getInputTargetBlock('STACK');
            if (setupContent) {
              generatedCode += generateBlockCode(setupContent, '', 'python');
            }
          } else {
            generatedCode += generateBlockCode(sb, '', 'python');
          }
        });

        if (mbLoopBlocks.length || mbForeverBlocks.length || mbEventBlocks.length) {
          generatedCode += '\nwhile True:\n';
          for (const event of mbEventBlocks) generatedCode += generateBlockCode(event, '    ', 'python');
          for (const loop of [...mbLoopBlocks, ...mbForeverBlocks]) {
            const body = loop.getInputTargetBlock(loop.type === 'arduino_loop' ? 'STACK' : 'HANDLER');
            if (body) generatedCode += generateBlockCode(body, '    ', 'python');
          }
          generatedCode += '    sleep(20)\n';
        }
      } else {
        // === Arduino / ESP32: Standard MicroPython ===
        generatedCode += 'import machine\n';
        generatedCode += 'import time\n\n';

        // Ultrasonic HC-SR04 for MicroPython
        const hasPyUltrasonic = workspace.getAllBlocks(false).some((b: any) =>
          isBlockActive(b) && (b.type === 'sensor_ultrasonic' || (b.type || '').toLowerCase().includes('ultrasonic'))
        );
        if (hasPyUltrasonic) {
          generatedCode += '# Sensor Jarak Ultrasonik HC-SR04 MicroPython\n' +
            'def read_ultrasonic(trig_pin, echo_pin):\n' +
            '    trig = machine.Pin(trig_pin, machine.Pin.OUT)\n' +
            '    echo = machine.Pin(echo_pin, machine.Pin.IN)\n' +
            '    trig.value(0)\n' +
            '    time.sleep_us(2)\n' +
            '    trig.value(1)\n' +
            '    time.sleep_us(10)\n' +
            '    trig.value(0)\n' +
            '    dur = machine.time_pulse_us(echo, 1, 30000)\n' +
            '    if dur < 0:\n' +
            '        return 0\n' +
            '    return int((dur * 0.034) / 2)\n\n' +
            'class _RobotUltrasonic:\n' +
            '    @staticmethod\n' +
            '    def read_ultrasonic(trig, echo):\n' +
            '        return read_ultrasonic(trig, echo)\n\n' +
            'robot = _RobotUltrasonic()\n\n';
        }
        
        // Auto-collect used pins (only from active blocks)
        const outputs = new Set<string>();
        const inputs = new Set<string>();
        workspace.getAllBlocks(false).forEach(block => {
          if (!isBlockActive(block)) return;
          if (block.type === 'pin_digital_write' || block.type === 'pin_digital_write_value' || block.type === 'pin_analog_write') {
            const pin = block.getFieldValue('PIN');
            if (pin) outputs.add(pin);
          } else if (block.type === 'pin_digital_read' || block.type === 'pin_digital_read_value' || block.type === 'pin_analog_read') {
            const pin = block.getFieldValue('PIN');
            if (pin) inputs.add(pin);
          }
        });

        if (outputs.size > 0 || inputs.size > 0) {
          outputs.forEach(pin => {
              if (Array.from(workspace.getAllBlocks(false)).some(b => isBlockActive(b) && b.type === 'pin_analog_write' && b.getFieldValue('PIN') === pin)) {
                 const pwmBlock = Array.from(workspace.getAllBlocks(false)).find(b => isBlockActive(b) && b.type === 'pin_analog_write' && b.getFieldValue('PIN') === pin);
                 const freq = pwmBlock?.data?.match(/^pwm-hz:(\d+)$/)?.[1] || 1000;
                 generatedCode += `pwm${pin} = machine.PWM(machine.Pin(${pin}), freq=${freq})\n`;
               } else {
               generatedCode += `pin${pin} = machine.Pin(${pin}, machine.Pin.OUT)\n`;
             }
          });
          inputs.forEach(pin => {
             const cleanPin = pin.replace(/\D/g, '');
             if (Array.from(workspace.getAllBlocks(false)).some(b => isBlockActive(b) && b.type === 'pin_analog_read' && b.getFieldValue('PIN') === pin)) {
               generatedCode += `adc${cleanPin} = machine.ADC(machine.Pin(${cleanPin}))\n`;
             } else {
               generatedCode += `pin${pin} = machine.Pin(${pin}, machine.Pin.IN)\n`;
             }
          });
          generatedCode += '\n';
        }

        const pyFuncBlocks = topBlocks.filter(b => isBlockActive(b) && (b.type === 'procedures_defnoreturn' || b.type === 'procedures_defreturn'));
        pyFuncBlocks.forEach((funcBlock: any) => {
          const funcName = funcBlock.getFieldValue('NAME') || 'myFunction';
          const args: string[] = funcBlock.arguments_ || [];
          const isReturn = funcBlock.type === 'procedures_defreturn';
          generatedCode += `def ${funcName}(${args.join(', ')}):\n`;
          const stackContent = funcBlock.getInputTargetBlock('STACK');
          let hasContent = false;
          if (stackContent) {
            const body = generateBlockCode(stackContent, '    ', 'python');
            if (body.trim()) {
              generatedCode += body;
              hasContent = true;
            }
          }
          if (isReturn) {
            const retBlock = funcBlock.getInputTargetBlock('RETURN');
            const retVal = retBlock ? getBlockValue(retBlock, 'python') : 'None';
            generatedCode += `    return ${retVal}\n`;
            hasContent = true;
          }
          if (!hasContent) {
            generatedCode += '    pass\n';
          }
          generatedCode += '\n';
        });

        const setupBlocks = topBlocks.filter(b => isBlockActive(b) && b.type === 'arduino_setup');
        const loopBlocks = topBlocks.filter(b => isBlockActive(b) && b.type === 'arduino_loop');

        // Render Setup Content
        setupBlocks.forEach(sb => {
          const setupContent = sb.getInputTargetBlock('STACK');
          if (setupContent) {
            generatedCode += generateBlockCode(setupContent, '', 'python');
          }
        });

        // Render Loop Content
        if (loopBlocks.length > 0) {
          generatedCode += '\nwhile True:\n';
          let hasContent = false;
          loopBlocks.forEach(lb => {
            const loopContent = lb.getInputTargetBlock('STACK');
            if (loopContent) {
              generatedCode += generateBlockCode(loopContent, '    ', 'python');
              hasContent = true;
            }
          });
          if (!hasContent) {
            generatedCode += '    pass\n';
          }
        } else if (setupBlocks.length === 0) {
          const looseTopBlocks = topBlocks.filter(b => 
            isBlockActive(b) && 
            b.type !== 'procedures_defnoreturn' && 
            b.type !== 'procedures_defreturn' && 
            !b.outputConnection
          );
          if (looseTopBlocks.length > 0) {
            generatedCode += '\nwhile True:\n';
            looseTopBlocks.forEach(tb => {
              generatedCode += generateBlockCode(tb, '    ', 'python');
            });
          }
        }
      }
    }

    return generatedCode;
  }, [board]);

  // Trigger code update when installed libraries change
  const installedLibrariesStr = JSON.stringify(installedLibraries);
  useEffect(() => {
    if (updateCodeRef.current) {
      updateCodeRef.current();
    }
  }, [installedLibrariesStr]);

  // Dynamic XML Toolbox generator based on installed libraries and active board
  const getToolboxXml = (libs: (string | { name: string; [key: string]: any })[] = [], boardType?: string) => {
    // ── BBC micro:bit: isolated toolbox with only Micro:bit categories ──
    if (boardType === 'BBC micro:bit') {
      const language = localStorage.getItem('robolab_language') || 'id';
      return `
    <xml xmlns="https://developers.google.com/blockly/xml" id="toolbox" style="display: none">
      <category name="${language === 'id' ? 'Dasar' : 'Basic'}" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-basic']}" css-container="cat-mb-basic" css-row="cat-mb-basic">
        <block type="basic_on_start"></block>
        <block type="basic_forever"></block>
        <block type="basic_show_string">
          <value name="TEXT">
            <block type="text">
              <field name="TEXT">Hello!</field>
            </block>
          </value>
        </block>
        <block type="basic_show_number">
          <value name="NUMBER">
            <block type="math_number">
              <field name="NUM">0</field>
            </block>
          </value>
        </block>
        <block type="basic_show_leds"></block>
        <block type="basic_show_icon"></block>
        <block type="basic_clear_screen"></block>
        <block type="basic_pause">
          <value name="MS">
            <block type="math_number">
              <field name="NUM">500</field>
            </block>
          </value>
        </block>
      </category>
      <category name="${language === 'id' ? 'Tombol &amp; sensor' : 'Input'}" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-input']}" css-container="cat-mb-input" css-row="cat-mb-input">
        <block type="input_on_button_pressed"></block>
        <block type="input_button_is_pressed"></block>
        <block type="input_on_gesture"></block>
        <block type="input_temperature"></block>
        <block type="input_light_level"></block>
        <block type="input_compass_heading"></block>
        <block type="mb_acceleration"></block>
        <block type="mb_running_time"></block>
      </category>
      <category name="${language === 'id' ? 'Bunyi' : 'Music'}" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-music']}" css-container="cat-mb-music" css-row="cat-mb-music">
        <block type="music_play_tone">
          <value name="NOTE">
            <block type="math_number"><field name="NUM">440</field></block>
          </value>
          <value name="DURATION">
            <block type="math_number"><field name="NUM">500</field></block>
          </value>
        </block>
        <block type="music_ring_tone"></block>
        <block type="music_rest"></block>
        <block type="music_stop"></block>
        <block type="music_set_tempo"></block>
        <block type="music_tempo"></block>
        <block type="music_beat"></block>
        <block type="music_note_frequency"></block>
      </category>
      <category name="LED" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-led']}" css-row="cat-mb-led">
        <block type="mb_led_plot"></block>
        <block type="mb_led_unplot"></block>
        <block type="mb_led_toggle"></block>
        <block type="mb_led_point"></block>
        <block type="mb_led_brightness"></block>
      </category>
      <category name="Radio" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-radio']}" css-container="cat-mb-radio" css-row="cat-mb-radio">
        <block type="radio_set_group"></block>
        <block type="radio_send_string"></block>
        <block type="radio_receive_string"></block>
        <block type="radio_send_number">
          <value name="NUMBER">
            <block type="math_number"><field name="NUM">0</field></block>
          </value>
        </block>
      </category>
      <category name="${language === 'id' ? 'Perulangan' : 'Loops'}" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-loop']}" css-container="cat-mb-loop" css-row="cat-mb-loop">
        <block type="controls_repeat_ext">
          <value name="TIMES">
            <block type="math_number">
              <field name="NUM">10</field>
            </block>
          </value>
        </block>
        <block type="controls_whileUntil"></block>
        <block type="controls_for">
          <value name="FROM">
            <block type="math_number"><field name="NUM">1</field></block>
          </value>
          <value name="TO">
            <block type="math_number"><field name="NUM">10</field></block>
          </value>
          <value name="BY">
            <block type="math_number"><field name="NUM">1</field></block>
          </value>
        </block>
      </category>
      <category name="${language === 'id' ? 'Logika' : 'Logic'}" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-logic']}" css-container="cat-mb-logic" css-row="cat-mb-logic">
        <block type="controls_if"></block>
        <block type="robolab_logic_compare"></block>
        <block type="logic_operation"></block>
        <block type="logic_negate"></block>
        <block type="logic_boolean"></block>
      </category>
      <category name="${language === 'id' ? 'Variabel' : 'Variables'}" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-variables']}" custom="VARIABLE" css-container="cat-mb-variables" css-row="cat-mb-variables">
      </category>
      <category name="${language === 'id' ? 'Angka' : 'Math'}" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-math']}" css-container="cat-mb-math" css-row="cat-mb-math">
        <block type="math_number"></block>
        <block type="math_arithmetic"></block>
        <block type="math_single"></block>
        <block type="math_round"></block>
      </category>
      <category name="${language === 'id' ? 'Fungsi' : 'Functions'}" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-functions']}" custom="PROCEDURE" css-row="cat-mb-functions"></category>
      <category name="${language === 'id' ? 'Daftar' : 'Arrays'}" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-arrays']}" css-row="cat-mb-arrays">
        <block type="lists_create_with"></block>
        <block type="lists_length"></block>
        <block type="lists_isEmpty"></block>
      </category>
      <category name="${language === 'id' ? 'Gambar' : 'Images'}" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-images']}" css-row="cat-mb-images">
        <block type="mb_image_show"><value name="IMAGE"><block type="mb_image_create"></block></value></block>
        <block type="mb_image_create"></block>
      </category>
      <category name="${language === 'id' ? 'Teks' : 'Text'}" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-text']}" css-container="cat-mb-text" css-row="cat-mb-text">
        <block type="text"></block>
        <block type="text_join"></block>
        <block type="text_number_to_string">
          <value name="VALUE"><shadow type="math_number"><field name="NUM">0</field></shadow></value>
        </block>
        <block type="text_number_to_string_fixed">
          <value name="VALUE"><shadow type="math_number"><field name="NUM">0</field></shadow></value>
        </block>
      </category>
      <category name="${language === 'id' ? 'Pin &amp; kabel' : 'Pins'}" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-pins']}" css-container="cat-mb-pins" css-row="cat-mb-pins">
        <block type="pins_digital_write">
          <field name="PIN">P0</field>
          <value name="VALUE">
            <block type="math_number"><field name="NUM">1</field></block>
          </value>
        </block>
        <block type="pins_analog_write">
          <field name="PIN">P0</field>
          <value name="VALUE">
            <block type="math_number"><field name="NUM">512</field></block>
          </value>
        </block>
        <block type="pins_servo_write">
          <field name="PIN">P0</field>
          <value name="VALUE">
            <block type="math_number"><field name="NUM">180</field></block>
          </value>
        </block>
        <block type="pins_digital_read"></block>
        <block type="pins_analog_read"></block>
        <block type="mb_pin_touched"></block>
        <block type="mb_pin_pull"></block>
        <block type="mb_pin_period"></block>
        <block type="mb_servo_pulse"></block>
      </category>
      <category name="Serial" colour="#357D91" css-container="cat-serial" css-row="cat-serial">
        <block type="mb_serial_line"></block>
        <block type="mb_serial_write"></block>
        <block type="mb_serial_value"></block>
        <block type="mb_serial_baud"></block>
        <block type="mb_serial_ready"></block>
        <block type="mb_serial_read"></block>
      </category>
      <category name="${language === 'id' ? 'Kontrol' : 'Control'}" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-control']}" css-row="cat-mb-control">
        <block type="mb_control_reset"></block>
      </category>
      ${microbitExtensions.includes('neopixel') ? `<category name="NeoPixel" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-neopixel']}" css-row="cat-mb-neopixel"><block type="mb_ext_neo_init"/><block type="mb_ext_neo_set"/><block type="mb_ext_neo_show"/><block type="mb_ext_neo_clear"/></category>` : ''}
      ${microbitExtensions.includes('servo') ? `<category name="Servo" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-servo']}" css-row="cat-mb-servo"><block type="pins_servo_write"/><block type="mb_servo_pulse"/><block type="mb_ext_servo_stop"/></category>` : ''}
      ${microbitExtensions.includes('datalogger') ? `<category name="Data Logger V2" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-datalogger']}" css-row="cat-mb-datalogger"><block type="mb_ext_log_label"/><block type="mb_ext_log_add"/><block type="input_temperature"/><block type="input_light_level"/></category>` : ''}
      ${microbitExtensions.includes('microphone') ? `<category name="Microphone V2" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-microphone']}" css-row="cat-mb-microphone"><block type="mb_ext_mic_level"/></category>` : ''}
      ${microbitExtensions.includes('speech') ? `<category name="Speech" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-speech']}" css-row="cat-mb-speech"><block type="mb_ext_speech_say"/></category>` : ''}
      ${microbitExtensions.includes('compass') ? `<category name="Compass" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-compass']}" css-row="cat-mb-compass"><block type="mb_ext_compass_calibrate"/><block type="input_compass_heading"/><block type="mb_ext_compass_strength"/></category>` : ''}
      ${microbitExtensions.includes('i2c') ? `<category name="I²C Tools" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-i2c']}" css-row="cat-mb-i2c"><block type="mb_ext_i2c_scan"/></category>` : ''}
      ${microbitExtensions.includes('sonar') ? `<category name="Sonar" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-sonar']}" css-row="cat-mb-sonar"><block type="mb_ext_sonar_distance"/></category>` : ''}
      ${microbitExtensions.includes('stopbit') ? `<category name="STOP:bit" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-stopbit']}" css-row="cat-mb-stopbit"><block type="mb_ext_stopbit_set"/><block type="mb_ext_stopbit_off"/></category>` : ''}
      ${microbitExtensions.includes('lampbit') ? `<category name="LAMP:bit" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-lampbit']}" css-row="cat-mb-lampbit">
        <block type="mb_ext_lampbit_set"/><block type="mb_ext_lampbit_light"/><block type="mb_ext_lampbit_set_deadband"/><block type="mb_ext_lampbit_deadband"/>
      </category>` : ''}
      ${microbitExtensions.includes('servo16') ? `<category name="I²C 16-Servo" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-servo16']}" css-row="cat-mb-servo16">
        <block type="mb_ext_servo16_write"><value name="ANGLE"><shadow type="math_number"><field name="NUM">90</field></shadow></value></block>
        <block type="mb_ext_servo16_off"/>
      </category>` : ''}
      ${microbitDriverBlocks ? `<category name="Pustaka Python" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-python-lib']}" css-row="cat-mb-python-lib">
        ${microbitDriverBlocks}
        <block type="mb_ext_driver_method_statement"/><block type="mb_ext_driver_method_value"/>
      </category>` : ''}
      <category name="${language === 'id' ? 'Ekstensi' : 'Extensions'}" colour="${MICROBIT_CATEGORY_COLOURS['cat-mb-extensions']}" css-row="cat-mb-extensions">
        <button text="${language === 'id' ? 'Cari ekstensi' : 'Find extensions'}" callbackKey="robolabMicrobitExtensions"></button>
      </category>
    </xml>`;
    }
    const curSc = activeRobotHwConfig?.sensorCount || 6;
    const presets = getSensorPresetOptions(curSc);
    const centerPreset = presets.find((p) => p.category === 'center') || presets[0] || { pattern: getDefaultSensorPattern(curSc) };
    let xml = `
    <xml xmlns="https://developers.google.com/blockly/xml" id="toolbox" style="display: none">
      ${showRobotPlan ? `<category name="Robot Plan" colour="#0284c7" css-container="cat-robot-plan" css-row="cat-robot-plan">
        <label text="Motion · Speed 0–255"/>
        <block type="robot_drive"/>
        <block type="robot_drive"><field name="ACTION">LEFT</field><field name="TRIG_VAL">180</field></block>
        <block type="robot_drive"><field name="ACTION">RIGHT</field><field name="TRIG_VAL">180</field></block>
        <block type="robot_rest"/>
        <label text="Line following and sensors"/>
        <block type="robot_follow_time"/>
        <block type="robot_follow_sensor"><field name="SENSOR_PRESET">${centerPreset.pattern}</field></block>
        <block type="robot_drive_sensor"><field name="SENSOR_PRESET">${centerPreset.pattern}</field></block>
        <block type="robot_plan_stop"/>
        <label text="Programs and advanced settings"/>
        <block type="robot_plan_container"/>
        <block type="robot_run_plan"/>
        <block type="robot_hw_setup"/>
        <block type="robot_plan_step"><field name="DETAIL">FULL</field></block>
      </category>` : ''}
      <category name="Logic" colour="#4C97FF" css-container="cat-logic" css-row="cat-logic">
        <block type="controls_if"></block>
        <block type="robolab_logic_compare"></block>
        <block type="logic_operation"></block>
        <block type="logic_negate"></block>
        <block type="logic_boolean"></block>
      </category>
      <category name="Loops" colour="#FFAB19" css-container="cat-loop" css-row="cat-loop">
        <block type="arduino_setup"></block>
        <block type="arduino_loop"></block>
        <block type="controls_repeat_ext">
          <value name="TIMES">
            <block type="math_number">
              <field name="NUM">10</field>
            </block>
          </value>
        </block>
        <block type="controls_whileUntil"></block>
        <block type="controls_for">
          <value name="FROM">
            <block type="math_number">
              <field name="NUM">1</field>
            </block>
          </value>
          <value name="TO">
            <block type="math_number">
              <field name="NUM">10</field>
            </block>
          </value>
          <value name="BY">
            <block type="math_number">
              <field name="NUM">1</field>
            </block>
          </value>
        </block>
      </category>
      <category name="Math" colour="#40BF4A" css-container="cat-math" css-row="cat-math">
        <block type="math_number"></block>
        <block type="math_arithmetic"></block>
        <block type="math_single"></block>
        <block type="math_round"></block>
        <block type="arduino_map"></block>
        <block type="arduino_constrain"></block>
        <block type="arduino_random"></block>
      </category>
      <category name="Text" colour="#4CBFE6" css-container="cat-text" css-row="cat-text">
        <block type="text"></block>
        <block type="text_join"></block>
        <block type="text_number_to_string">
          <value name="VALUE"><shadow type="math_number"><field name="NUM">0</field></shadow></value>
        </block>
        <block type="text_number_to_string_fixed">
          <value name="VALUE"><shadow type="math_number"><field name="NUM">0</field></shadow></value>
        </block>
      </category>
      <category name="Serial" colour="#4CBFE6" css-container="cat-text" css-row="cat-text">
        ${codeType === 'arduino' ? '<block type="serial_begin"></block>' : ''}
        <block type="arduino_serial_print"></block>
        <block type="arduino_serial_print_inline"></block>
        <block type="arduino_serial_write"></block>
        <block type="arduino_serial_available"></block>
        <block type="arduino_serial_read"></block>
      </category>
      <category name="Variables" colour="#FF8C1A" custom="VARIABLE" css-container="cat-variables" css-row="cat-variables">
      </category>
      <category name="Functions" colour="#FF6680" custom="PROCEDURE" css-container="cat-functions" css-row="cat-functions">
        <block type="arduino_setup"></block>
        <block type="arduino_loop"></block>
      </category>
      <category name="Input/Output" colour="#9966FF" css-container="cat-io" css-row="cat-io">
        <block type="arduino_define_pin"></block>
        <block type="arduino_define_const"></block>
        <block type="arduino_pin_mode"></block>
        <block type="pin_digital_write"></block>
        <block type="pin_digital_write_value"><value name="VALUE"><shadow type="math_number"><field name="NUM">0</field></shadow></value></block>
        <block type="pin_digital_read_value"></block>
        <block type="pin_digital_read"></block>
        <block type="pin_analog_write"><value name="VALUE"><shadow type="math_number"><field name="NUM">128</field></shadow></value></block>
        <block type="pin_analog_read"></block>
      </category>
      <category name="Time" colour="#FF4081" css-container="cat-time" css-row="cat-time">
        <block type="arduino_delay"></block>
        <block type="arduino_delay_microseconds"></block>
        <block type="arduino_millis"></block>
        <block type="arduino_micros"></block>
      </category>
      <category name="Arduino" colour="#14B8A6" css-container="cat-arduino" css-row="cat-arduino">
        <block type="arduino_setup"></block>
        <block type="arduino_loop"></block>
        <block type="arduino_pulsein"></block>
        <block type="arduino_tone"></block>
        <block type="arduino_notone"></block>
      </category>
      <category name="ESP32" colour="#059669" css-container="cat-esp32" css-row="cat-esp32">
        <block type="esp32_touch_read"></block>
        <block type="esp32_hall_read"></block>
      </category>
      <category name="Bluetooth" colour="#00B0FF" css-container="cat-bluetooth" css-row="cat-bluetooth">
        <block type="esp32_bluetooth_begin"></block>
        <block type="esp32_bluetooth_available"></block>
        <block type="esp32_bluetooth_read"></block>
        <block type="esp32_bluetooth_write"></block>
      </category>
      <category name="Servo" colour="#FF6D00" css-container="cat-servo" css-row="cat-servo">
        <block type="arduino_servo_write"></block>
      </category>
      <category name="IoT" colour="#0EA5E9" css-container="cat-iot" css-row="cat-iot">
        <block type="esp32_wifi_connect"></block>
        <block type="esp32_wifi_status"></block>
        <block type="esp32_wifi_ip"></block>
        <block type="esp32_http_get"></block>
        <block type="esp32_http_post"></block>
        <block type="esp32_websocket_connect"></block>
        <block type="esp32_websocket_loop"></block>
        <block type="esp32_websocket_send"></block>
        <block type="esp32_websocket_has_message"></block>
        <block type="esp32_websocket_get_message"></block>
        <block type="mqtt_init"></block>
        <block type="mqtt_connect"></block>
        <block type="mqtt_publish"></block>
        <block type="mqtt_subscribe"></block>
        <block type="blynk_config"></block>
        <block type="blynk_begin"></block>
        <block type="blynk_run"></block>
        <block type="blynk_on_write"></block>
        <block type="blynk_param_as_int"></block>
        <block type="blynk_virtual_write"></block>
      </category>
    `;

    const normalizedLibs = (Array.isArray(libs) ? libs : []).map(l => (typeof l === 'string' ? l : (l && typeof l === 'object' ? l.name : '') || '').toLowerCase());
    const ws = workspaceRef.current;

    // Hardcoded essential library categories (rendered only if installed or used in workspace)
    const hasDht = normalizedLibs.some(l => l.includes('dht'));
    const isDhtUsed = !!((ws && ws.getAllBlocks(false).some((b: any) => b.type.startsWith('dht_'))) || (workspaceXml && workspaceXml.includes('dht_')));
    if (hasDht || isDhtUsed) {
      xml += `
      <category name="DHT Sensor" colour="#2d9cdb" css-row="cat-dht">
        <block type="dht_init"></block>
        <block type="dht_read_temp"></block>
        <block type="dht_read_humi"></block>
      </category>
      `;
    }

    const hasMpu = normalizedLibs.some(l => l.includes('mpu6050') || l.includes('mpu_6050'));
    const isMpuUsed = !!((ws && ws.getAllBlocks(false).some((b: any) => b.type.startsWith('mpu6050_'))) || (workspaceXml && workspaceXml.includes('mpu6050_')));
    if (hasMpu || isMpuUsed) {
      xml += `
      <category name="MPU6050 IMU" colour="#9b51e0" css-row="cat-mpu">
        <block type="mpu6050_init"></block>
        <block type="mpu6050_read"></block>
      </category>
      `;
    }

    const hasNeo = normalizedLibs.some(l => l.includes('neopixel') || l.includes('neo_pixel'));
    const isNeoUsed = !!((ws && ws.getAllBlocks(false).some((b: any) => b.type.startsWith('neopixel_'))) || (workspaceXml && workspaceXml.includes('neopixel_')));
    if (hasNeo || isNeoUsed) {
      xml += `
      <category name="NeoPixel RGB" colour="#eb5757" css-row="cat-neopixel">
        <block type="neopixel_init"></block>
        <block type="neopixel_set_color"></block>
        <block type="neopixel_show"></block>
      </category>
      `;
    }

    const hasIR = normalizedLibs.some(l => l.includes('irremote') || l.includes('ir_remote') || l.includes('infrared'));
    if (hasIR) {
      xml += `
      <category name="IR Remote" colour="#f2994a" css-row="cat-ir">
        <block type="arduino_serial_available"></block>
        <block type="arduino_serial_read"></block>
      </category>
      `;
    }

    const hasUltrasonic = normalizedLibs.some(l => l.includes('ultrasonic') || l.includes('hcsr04') || l.includes('hc_sr04') || l.includes('newping'));
    const isUltrasonicUsed = !!((ws && ws.getAllBlocks(false).some((b: any) => b.type === 'sensor_ultrasonic')) || (workspaceXml && workspaceXml.includes('sensor_ultrasonic')));
    if (hasUltrasonic || isUltrasonicUsed) {
      xml += `
      <category name="Ultrasonik (HC-SR04)" colour="#a855f7" css-row="cat-ultrasonic">
        <block type="sensor_ultrasonic"></block>
      </category>
      `;
    }

    const hasLcd = normalizedLibs.some(l => l.includes('liquidcrystal') || l.includes('lcd'));
    const isLcdUsed = !!((ws && ws.getAllBlocks(false).some((b: any) => b.type.startsWith('lib_display_'))) || (workspaceXml && workspaceXml.includes('lib_display_')));
    if (hasLcd || isLcdUsed) {
      xml += `
      <category name="Display (LCD I2C)" colour="#F59E0B" css-container="cat-display" css-row="cat-display">
        <block type="lib_display_begin"></block>
        <block type="lib_display_clear"></block>
        <block type="lib_display_print"><value name="TEXT"><shadow type="text"><field name="TEXT">RoboLab</field></shadow></value></block>
        <block type="lib_display_setcursor"></block>
      </category>
      `;
    }

    // ── Dynamic & Hardware LIBRARY_SIGNATURES scan ──────────────────────────
    // Register library signatures and display toolbox categories only if active on workspace or matching an installed lib
    LIBRARY_SIGNATURES.forEach((sig, idx) => {
      registerLibraryBlocks(sig);
      if (sig.categoryName.toLowerCase().includes('display')) return;

      const isUsedInWorkspace = !!(ws && ws.getAllBlocks(false).some((b: any) => sig.blocks.some(bd => bd.type === b.type)));
      const isUsedInXml = !!(workspaceXml && sig.blocks.some(bd => workspaceXml.includes(bd.type)));
      const isInstalled = (libs || []).some((l: any) => {
        const name = ((typeof l === 'string' ? l : l?.name) || '').toLowerCase();
        return sig.patterns.some(p => name === p || name.includes(p));
      });

      if (!isUsedInWorkspace && !isUsedInXml && !isInstalled) return;

      xml += `<category name="${sig.categoryName}" colour="${sig.colour}" css-row="cat-lib-${idx}">`;
      sig.blocks.forEach(bd => {
        xml += `<block type="${bd.type}"></block>`;
      });
      xml += `</category>`;
    });

    // ── Dynamic Custom / GitHub Libraries Generator ────────────────────────
    const builtinCoreLibs = ['wire', 'spi', 'arduinojson', 'servo', 'esp32servo', 'robolab', 'robolab_core', 'irremote', 'dht', 'dht-sensor-library', 'dht_sensor_library', 'mpu6050', 'ultrasonic', 'hcsr04', 'liquidcrystal_i2c', 'liquidcrystal'];
    const customLibs = (libs || []).filter((lib: any) => {
      const name = (typeof lib === 'string' ? lib : lib?.name) || '';
      const lower = name.toLowerCase().trim();
      return lower && !builtinCoreLibs.includes(lower) && !['dht sensor library', 'blynk'].includes(lower);
    });

    if (customLibs.length > 0) {
      const escapeXmlVal = (str: string) => String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
      customLibs.forEach(lib => {
        const libName = (typeof lib === "string" ? lib : (lib as any)?.name) || "CustomLib";
        const safeName = libName.replace(/[^a-zA-Z0-9_]/g, "_");
        const prefix = `custom_${safeName}`.toLowerCase();
        const parsedApi = (typeof lib === "object" && lib) ? (lib as any).parsedApi : null;
        const known = findKnownLibrary(libName);

        // Register once, after resolving the API and category below.

        // Sanitize clean C++ class name (remove -Library or invalid chars)
        let rawClass = parsedApi?.className || known?.className || libName;
        rawClass = rawClass.replace(/[-_]Library$/i, "").replace(/[^a-zA-Z0-9_]/g, "_");
        if (/^Adafruit[-_]GFX/i.test(libName) || /^GFX/i.test(libName)) {
          rawClass = "Adafruit_GFX";
        }
        const className = rawClass;
        const lowerCls = className.toLowerCase();

        let instName = known?.instanceName || parsedApi?.instanceName;
        if (!instName) {
          if (lowerCls.includes("liquidcrystal") || lowerCls.includes("lcd")) instName = "lcd";
          else if (lowerCls.includes("gfx") || lowerCls.includes("oled") || lowerCls.includes("ssd1306") || lowerCls.includes("tft") || lowerCls.includes("display")) instName = "display";
          else if (lowerCls.includes("vl53") || lowerCls.includes("tof")) instName = "lox";
          else if (lowerCls.includes("hx711") || lowerCls.includes("scale")) instName = "scale";
          else if (lowerCls.includes("dfplayer") || lowerCls.includes("mp3")) instName = "myDFPlayer";
          else if (lowerCls.includes("newping") || lowerCls.includes("ultrasonic")) instName = "sonar";
          else if (lowerCls.includes("dht")) instName = "dht";
          else if (lowerCls.includes("mpu")) instName = "mpu";
          else if (lowerCls.includes("servo")) instName = "myServo";
          else if (lowerCls.includes("rtc")) instName = "rtc";
          else if (lowerCls.includes("pubsub") || lowerCls.includes("mqtt")) instName = "client";
          else {
            const stripped = className.replace(/^(?:Adafruit_|DFRobot_|SparkFun_)/i, "");
            instName = (stripped.charAt(0).toLowerCase() + stripped.slice(1)).replace(/[^a-zA-Z0-9_]/g, "_");
          }
        }

        let defaultArgs = "";
        if (known?.constructors && known.constructors.length > 0) {
          defaultArgs = known.constructors[0].defaultArgs || known.constructors[0].params.join(", ");
        } else if (parsedApi?.constructors && parsedApi.constructors.length > 0 && parsedApi.constructors[0].params) {
          defaultArgs = parsedApi.constructors[0].params.join(", ");
        } else if (lowerCls.includes("liquidcrystal")) {
          defaultArgs = "0x27, 16, 2";
        } else if (lowerCls.includes("ssd1306")) {
          defaultArgs = "128, 64, &Wire, -1";
        } else if (lowerCls.includes("newping")) {
          defaultArgs = "12, 11, 200";
        }

        const categoryTitle = known?.categoryName || libName;
        const categoryColour = known?.colour || "#6366f1";
        const escapedName = escapeXmlVal(categoryTitle);
        xml += `<category name="${escapedName}" colour="${categoryColour}" css-row="cat-default">`;

        // 1. Inisialisasi Objek Library
        xml += `<block type="custom_library_init">`;
        xml += `<field name="CLASS">${escapeXmlVal(className)}</field>`;
        xml += `<field name="INSTANCE">${escapeXmlVal(instName)}</field>`;
        xml += `<field name="ARGS">${escapeXmlVal(defaultArgs)}</field>`;
        xml += `</block>`;

        // 2. #define Pin Definitions jika ada
        const pinsToRender = (Array.isArray(parsedApi?.pins) && parsedApi.pins.length > 0) ? parsedApi.pins : (known?.pins || []);
        if (pinsToRender.length > 0) {
          pinsToRender.slice(0, 5).forEach((p: any) => {
            xml += `<block type="arduino_define_pin">`;
            xml += `<field name="PIN_NAME">${escapeXmlVal(p.name)}</field>`;
            xml += `<field name="PIN_NUM">${escapeXmlVal(p.value ?? "2")}</field>`;
            xml += `</block>`;
          });
        }

        // 3. #define Constants jika ada
        const constsToRender = (Array.isArray(parsedApi?.constants) && parsedApi.constants.length > 0) ? parsedApi.constants : (known?.constants || []);
        if (constsToRender.length > 0) {
          constsToRender.slice(0, 5).forEach((c: any) => {
            xml += `<block type="arduino_define_const">`;
            xml += `<field name="NAME">${escapeXmlVal(c.name)}</field>`;
            xml += `<field name="VALUE">${escapeXmlVal(c.value || "0")}</field>`;
            xml += `</block>`;
          });
        }

        // Register all library blocks with dedicated friendly titles
        registerCustomLibBlocks(prefix, libName, parsedApi, known, categoryColour);

        // 4. Specific Methods dari library (parsedApi atau known verified database)
        const rawMethods: any[] = (Array.isArray(parsedApi?.methods) && parsedApi.methods.length > 0)
          ? parsedApi.methods
          : (known?.methods || []);

        const methods: any[] = rawMethods.filter((m: any) =>
          m.name &&
          !m.name.startsWith("_") &&
          !m.name.startsWith("operator")
        );

        if (methods.length > 0) {
          methods.forEach((m: any) => {
            const safeM = m.name.toLowerCase().replace(/[^a-zA-Z0-9_]/g, '_');
            const dedicatedType = `${prefix}_${safeM}`;
            xml += `<block type="${dedicatedType}">`;
            (m.params || []).forEach((param: string, index: number) => {
              const value = String(param).trim();
              const singleStatement = m.params.length === 1 && m.returnType === 'void';
              if (singleStatement && (/(?:pin|rx|tx|sda|scl|cs)/i.test(value) || /^[AD]?\d+$/i.test(value))) {
                xml += `<field name="PIN">${escapeXmlVal(value)}</field>`;
                return;
              }
              const slot = singleStatement ? 'PARAM' : 'PARAM' + index;
              let shadow = '';
              if (/^-?\d+(\.\d+)?$/.test(value)) shadow = `<shadow type="math_number"><field name="NUM">${value}</field></shadow>`;
              else if (/^"[^"]*"$/.test(value)) shadow = `<shadow type="text"><field name="TEXT">${escapeXmlVal(value.slice(1, -1))}</field></shadow>`;
              else if (/^(true|false)$/.test(value)) shadow = `<shadow type="logic_boolean"><field name="BOOL">${value.toUpperCase()}</field></shadow>`;
              if (shadow) xml += `<value name="${slot}">${shadow}</value>`;
            });
            xml += `</block>`;
          });
        }

        // 5. Generic Custom Call blocks hanya jika tidak ada method spesifik yang terdeteksi
        if (methods.length === 0) {
          xml += `<block type="custom_library_call">`;
          xml += `<field name="INSTANCE">${escapeXmlVal(instName)}</field>`;
          xml += `<field name="METHOD">panggilMethod</field>`;
          xml += `<field name="PARAM"></field>`;
          xml += `</block>`;
          xml += `<block type="custom_library_call_val">`;
          xml += `<field name="INSTANCE">${escapeXmlVal(instName)}</field>`;
          xml += `<field name="METHOD">ambilNilai</field>`;
          xml += `<field name="PARAM"></field>`;
          xml += `</block>`;
        }

        xml += `</category>`;
      });
    }

    xml += `</xml>`;
    return xml;
  };

  function closeGuide() {
    setGuideOpen(false);
    requestAnimationFrame(() => guideTrigger.current?.focus());
  }

  function insertGuideBlock(xml: string) {
    const workspace = workspaceRef.current;
    const node = Blockly.utils.xml.textToDom(xml).firstElementChild;
    if (!workspace || !node) return;
    const block = Blockly.Xml.domToBlock(node, workspace) as Blockly.BlockSvg;
    const occupied = workspace.getTopBlocks(false).filter(item => item !== block);
    const bottom = Math.max(0, ...occupied.map(item => item.getRelativeToSurfaceXY().y + item.getHeightWidth().height));
    block.moveBy(32, bottom + 28);
    workspace.centerOnBlock(block.id);
    block.select();
    closeGuide();
  }

  function openBlockGuide() {
    guideTrigger.current = document.activeElement as HTMLElement;
    setGuideLimit(10);
    const xml = Blockly.utils.xml.textToDom(getToolboxXml(installedLibraries, board));
    const scratch = new Blockly.Workspace();
    const entries: typeof guideEntries = [];
    try {
      for (const category of Array.from(xml.querySelectorAll('category'))) {
        for (const node of Array.from(category.children)) {
          const type = node.getAttribute('type');
          if (node.tagName.toLowerCase() !== 'block' || !type || !Blockly.Blocks[type]) continue;
          const item = Blockly.Xml.domToBlock(node.cloneNode(true) as Element, scratch);
          const label = item.toString(100);
          const inputs = item.inputList.filter(input=>input.connection).map(input=>input.name).filter(Boolean);
          const hint = item.outputConnection ? 'Sisipkan ke isian nilai.' : item.previousConnection ? 'Sambungkan ke urutan perintah.' : 'Gunakan sebagai awal susunan.';
          entries.push({type,xml: `<xml>${Blockly.Xml.domToText(node)}</xml>`,label,category:category.getAttribute('name') || '',help:[item.getTooltip(),hint,inputs.length ? 'Isian: '+inputs.join(', ') : ''].filter(Boolean).join(' ')});
          item.dispose(false);
        }
      }
    } finally { scratch.dispose(); }
    setGuideEntries(entries);
    setGuideFilter('');
    setGuideOpen(true);
  }

  // Trigger code update and toolbox update when installed libraries or board changes
  useEffect(() => {
    if (workspaceRef.current) {
      try {
        const xmlText = getToolboxXml(installedLibraries, board);
        const xmlDom = Blockly.utils.xml.textToDom(xmlText);
        workspaceRef.current.updateToolbox(xmlDom);
      } catch (err) {
        console.warn('[BlocklyEditor] Failed to update toolbox:', err);
      }
      if (updateCodeRef.current) {
        updateCodeRef.current();
      }
      setTimeout(() => updateToolboxUI(), 50);
      setTimeout(() => updateToolboxUI(), 200);
    }
  }, [installedLibrariesStr, board, codeType, showRobotPlan, robotHardwareConfig?.sensorCount, updateToolboxUI, microbitExtensions, microbitDriverBlocks]);

  useEffect(() => {
    if (!blocklyDivRef.current) return;

    // Inject Blockly
    const xmlDom = Blockly.utils.xml.textToDom(getToolboxXml(installedLibrariesRef.current, board));
    const isLight = themeMode === 'light';
    const workspace = Blockly.inject(blocklyDivRef.current, {
      toolbox: xmlDom,
      grid: {
        spacing: 25,
        length: 1.5,
        colour: isLight ? '#cbd5e1' : '#1e293b',
        snap: true,
      },
      zoom: {
        controls: true,
        wheel: true,
        startScale: 0.85,
        maxScale: 2,
        minScale: 0.3,
        scaleSpeed: 1.15,
      },
      trashcan: true,
      media: 'media/',
      renderer: 'zelos',
      theme: {
        name: isLight ? 'light' : 'dark',
        base: Blockly.Themes.Classic,
        componentStyles: {
          workspaceBackgroundColour: isLight ? '#f8fafc' : '#08090d',
          toolboxBackgroundColour: isLight ? '#ffffff' : '#0f172a',
          toolboxTextColour: isLight ? '#1e293b' : '#c5c6ca',
          flyoutBackgroundColour: isLight ? '#f1f5f9' : '#14151b',
          flyoutTextColour: isLight ? '#334155' : '#c5c6ca',
          scrollbarColour: isLight ? '#cbd5e1' : '#2e323e',
          scrollbarOpacity: isLight ? 0.8 : 0.6,
          insertionMarkerColour: isLight ? '#0891b2' : '#38bdf8',
        } as any,
      },
      sounds: false, // Disable CDN audio to prevent fetch errors in offline/Electron mode
    });

    workspaceRef.current = workspace;
    workspace.registerButtonCallback('robolabMicrobitExtensions', () => setExtensionsOpen(true));

    // Keep Flyout sub-menu at a comfortable kid-friendly scale and refresh card highlight on category click
    try {
      const flyout = (workspace as any).getFlyout?.();
      if (flyout) {
        const flyoutScale = 0.78;
        flyout.MARGIN = 12;
        flyout.GAP_Y = 14;
        flyout.getFlyoutScale = () => flyoutScale;
        const flyoutWs = flyout.getWorkspace?.();
        if (flyoutWs) {
          flyoutWs.scale = flyoutScale;
          if (typeof flyoutWs.setScale === 'function') {
            flyoutWs.setScale(flyoutScale);
          }
        }
        const origShow = flyout.show?.bind(flyout);
        if (origShow) {
          flyout.show = (flyoutDef: any) => {
            const ws = flyout.getWorkspace?.();
            if (ws) {
              ws.scale = flyoutScale;
              if (typeof ws.setScale === 'function') ws.setScale(flyoutScale);
            }
            origShow(flyoutDef);
            if (ws) {
              ws.scale = flyoutScale;
              if (typeof ws.setScale === 'function') ws.setScale(flyoutScale);
            }
            if (typeof flyout.reflow === 'function') {
              flyout.reflow();
            }
            if (blocklyDivRef.current && flyout.isVisible()) {
              const flyoutSbs = blocklyDivRef.current.querySelectorAll('.blocklyFlyoutScrollbar');
              flyoutSbs.forEach((sb) => {
                if (sb.getAttribute('display') !== 'none') {
                  (sb as HTMLElement).style.removeProperty('display');
                }
              });
            }
            setTimeout(() => updateToolboxUIRef.current(), 20);
          };
        }

        const origHide = flyout.hide?.bind(flyout);
        if (origHide) {
          flyout.hide = () => {
            origHide();
            if (blocklyDivRef.current) {
              const flyoutSbs = blocklyDivRef.current.querySelectorAll('.blocklyFlyoutScrollbar');
              flyoutSbs.forEach((el) => {
                (el as HTMLElement).style.setProperty('display', 'none', 'important');
              });
            }
            setTimeout(() => updateToolboxUIRef.current(), 10);
          };
        }

        const origSetVisible = flyout.setVisible?.bind(flyout);
        if (origSetVisible) {
          flyout.setVisible = (visible: boolean) => {
            origSetVisible(visible);
            if (!visible && blocklyDivRef.current) {
              const flyoutSbs = blocklyDivRef.current.querySelectorAll('.blocklyFlyoutScrollbar');
              flyoutSbs.forEach((el) => {
                (el as HTMLElement).style.setProperty('display', 'none', 'important');
              });
            }
          };
        }
      }
    } catch (e) {
      // ignore
    }

    // Apply CodeKit toolbox styles after Blockly fully renders
    // Use ref to avoid stale closure (inject effect deps don't include updateToolboxUI)
    setTimeout(() => updateToolboxUIRef.current(), 250);
    setTimeout(() => updateToolboxUIRef.current(), 600);
    setTimeout(() => updateToolboxUIRef.current(), 1200);

    // Initial blocks
    try {
      const defaultXml = `
        <xml xmlns="https://developers.google.com/blockly/xml">
          <block type="arduino_setup" x="40" y="40">
          </block>
          <block type="arduino_loop" x="40" y="160">
          </block>
        </xml>
      `;
      const xmlToLoad = (workspaceXml !== undefined && workspaceXml !== null) ? workspaceXml : defaultXml;
      lastLoadedXmlRef.current = xmlToLoad;
      isLoadingXmlRef.current = true;
      Blockly.Events.disable();
      try {
        if (xmlToLoad.trim() === '' || (xmlToLoad.includes('<xml') && !xmlToLoad.includes('<block'))) {
          workspace.clear();
        } else {
          ensureCustomBlocks(xmlToLoad);
          Blockly.Xml.domToWorkspace(workspaceDom(xmlToLoad), workspace);
        }
      } catch (xmlErr) {
        console.warn("[RoboLab] Failed to load workspace XML, trying default XML:", xmlErr);
        workspace.clear();
        try {
          ensureCustomBlocks(defaultXml);
          Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(defaultXml), workspace);
        } catch (_) {}
      } finally {
        Blockly.Events.enable();
        isLoadingXmlRef.current = false;
      }
    } catch (e) {
      isLoadingXmlRef.current = false;
      console.error(e);
    }

    // Listener to generate code
    // Listener to generate code
    const MICROBIT_ICON_MAP: { [key: string]: string } = {
      HEART: "09090:99999:99999:09990:00900",
      SMALL_HEART: "00000:09090:09990:00900:00000",
      HAPPY: "00000:09090:00000:90009:09990",
      SAD: "00000:09090:00000:09990:90009",
      SURPRISED: "09090:00000:00900:09090:00900",
      SILLY: "90009:00000:99999:00990:09900",
      FABULOUS: "99099:99099:00000:09990:09990",
      MEH: "09090:00000:00990:09900:00000",
      YES: "00000:00009:00090:90900:09000",
      NO: "90009:09090:00900:09090:90009",
      TRIANGLE: "00000:00900:09090:99999:00000",
      TRIANGLE_LEFT: "90000:99000:90900:90090:99999",
      CHESSBOARD: "09090:90909:09090:90909:09090",
      DIAMOND: "00900:09990:90009:09990:00900",
      DIAMOND_SMALL: "00000:00900:09090:00900:00000",
      SQUARE: "99999:90009:90009:90009:99999",
      SQUARE_SMALL: "00000:09990:09090:09990:00000",
      RABBIT: "90900:90900:99990:90090:99990",
      COW: "90009:90009:99999:09990:00900",
      MUSIC_CROTCHET: "00900:00900:00900:99900:99900",
      MUSIC_QUAVER: "00910:00110:00100:99100:99000",
      PITCHFORK: "90909:90909:99999:00900:00900",
      XMAS: "00900:09990:00900:09990:99999",
      PACMAN: "09999:99090:99900:99990:09999",
      TARGET: "00900:09990:99099:09990:00900",
      TSHIRT: "99099:09990:09990:09990:09990",
      ROLLERSKATE: "00099:00099:99999:99999:09090",
      DUCK: "09900:99900:09999:09990:00000",
      HOUSE: "00900:09990:99999:09090:09990",
      TORTOISE: "00000:09990:99999:09090:00000",
      BUTTERFLY: "99099:99999:00900:99999:99099",
      STICKFIGURE: "00900:99999:00900:09090:90009",
      GHOST: "99999:90909:99999:99999:90909",
      SWORD: "00900:00900:00900:09090:00900",
      GIRAFFE: "99000:09000:09000:09990:09090",
      SKULL: "09990:90909:99999:09990:09990",
      UMBRELLA: "09990:99999:00900:90900:09900",
      SNAKE: "99000:00900:09990:09000:00999",
      ASLEEP: "00000:99099:00000:09990:00000",
      CONFUSED: "00000:09090:00000:09090:09090",
      ANGRY: "90009:09090:00000:99999:90909",
      LOVE: "09090:99999:99999:09990:00900",
      SMILE: "00000:09090:00000:00000:09990",
    };

    const extractMicrobitFrames = (): string[] => {
      if (!workspaceRef.current) return [];
      const ws = workspaceRef.current;
      const frames: string[] = [];

      const scanBlocks = (block: Blockly.Block | null) => {
        if (!block || !isBlockActive(block)) return;
        const type = block.type;

        if (type === 'basic_show_icon') {
          const icon = block.getFieldValue('ICON') || '';
          const pattern = MICROBIT_ICON_MAP[icon.toUpperCase()];
          if (pattern) frames.push(pattern);

        } else if (type === 'basic_show_string') {
          const valBlock = block.getInputTargetBlock('TEXT');
          let text = '';
          if (valBlock && valBlock.type === 'text') {
            text = valBlock.getFieldValue('TEXT') || '';
          } else if (valBlock) {
            // for variables or expressions, show placeholder
            text = valBlock.getFieldValue('VAR') || valBlock.getFieldValue('NAME') || '?';
          }
          frames.push('TEXT:' + text);

        } else if (type === 'basic_show_number') {
          const valBlock = block.getInputTargetBlock('NUMBER');
          let num = '0';
          if (valBlock && valBlock.type === 'math_number') {
            num = valBlock.getFieldValue('NUM') || '0';
          } else if (valBlock) {
            num = '?';
          }
          frames.push('TEXT:' + num);

        } else if (type === 'basic_show_leds') {
          // Extract 5x5 LED pattern
          let pattern = '';
          for (let r = 0; r < 5; r++) {
            let row = '';
            for (let c = 0; c < 5; c++) {
              const val = block.getFieldValue(`LED${r}${c}`);
              row += (val === 'TRUE' || val === true || val === '1') ? '9' : '0';
            }
            pattern += (r > 0 ? ':' : '') + row;
          }
          if (pattern) frames.push(pattern);

        } else if (type === 'basic_clear_screen') {
          frames.push('00000:00000:00000:00000:00000');
        }

        // Recurse into next block in sequence
        const next = block.getNextBlock();
        if (next) scanBlocks(next);

        // Recurse into child blocks (STACK inputs)
        ['STACK', 'DO', 'DO0', 'DO1'].forEach(name => {
          const child = block.getInputTargetBlock(name);
          if (child) scanBlocks(child);
        });
      };

      // Scan setup, loop, forever, on_start, and event blocks (only if active)
      const topBlocks = ws.getTopBlocks(false);
      topBlocks.forEach(tb => {
        if (!isBlockActive(tb)) return;
        if (tb.type === 'arduino_setup' || tb.type === 'arduino_loop') {
          const stack = tb.getInputTargetBlock('STACK');
          if (stack) scanBlocks(stack);
        } else if (tb.type === 'basic_on_start' || tb.type === 'basic_forever' || tb.type === 'input_on_button_pressed' || tb.type === 'input_on_gesture') {
          const handler = tb.getInputTargetBlock('HANDLER');
          if (handler) scanBlocks(handler);
        }
      });

      return frames;
    };

    const updateCode = () => {
      if (isLoadingXmlRef.current) return;
      try {
        // Baca board & codeType dari ref agar selalu dapat nilai terbaru (hindari stale closure)
        const currentBoard = boardRef.current;
        const currentCodeType = codeTypeRef.current;
        const generatedCode = generateCodeForLang(currentCodeType, currentBoard);
        latestCodeRef.current = generatedCode;
        
        const otherLang = currentCodeType === 'arduino' ? 'python' : 'arduino';
        const otherCode = generateCodeForLang(otherLang, currentBoard);
        if (onCodeChangeRef.current) {
          onCodeChangeRef.current(generatedCode, otherCode);
        }

        // BBC micro:bit: send display frames directly to simulator
        if (currentBoard === 'BBC micro:bit' && onMicrobitPreviewRef.current) {
          const frames = extractMicrobitFrames();
          onMicrobitPreviewRef.current(frames);
        }
      } catch (err) {
        console.error("[RoboLab Generator Error]:", err);
      }
    };


    // Listener to serialize workspace XML and notify parent
    const handleWorkspaceXmlChange = (event: any) => {
      if (isLoadingXmlRef.current) return;
      if (event.isUiEvent) return;
      if (workspace && onWorkspaceChangeRef.current) {
        const dom = Blockly.Xml.workspaceToDom(workspace);
        const xmlText = Blockly.Xml.domToText(dom);
        lastLoadedXmlRef.current = xmlText;
        generatedXmlsRef.current.add(xmlText);
        if (generatedXmlsRef.current.size > 100) {
          const firstKey = generatedXmlsRef.current.keys().next().value;
          if (firstKey !== undefined) {
            generatedXmlsRef.current.delete(firstKey);
          }
        }
        onWorkspaceChangeRef.current(xmlText);
      }
    };

    workspace.addChangeListener((event: any) => {
      if (event.type !== Blockly.Events.SELECTED) return;
      const block = event.newElementId && workspace.getBlockById(event.newElementId);
      if (!block) { setBlockHelp(''); return; }
      const tooltip = typeof block.getTooltip === 'function' ? block.getTooltip() : '';
      const slots = block.inputList.filter((input: Blockly.Input) => input.connection).map((input: Blockly.Input) => input.name).filter(Boolean);
      const role = block.outputConnection ? 'Pasang di lubang nilai pada blok lain.' : block.previousConnection ? 'Sambungkan dalam urutan perintah.' : 'Mulailah susunan program dari blok ini.';
      setBlockHelp([block.toString(75), tooltip, role, slots.length ? 'Isian: ' + slots.join(', ') : ''].filter(Boolean).join(' · '));
    });
    // Live Mode: immediately send digitalWrite / analogWrite / Servo / Tone / Read commands
    // when a block is dropped, clicked, or its field value is changed while Live Mode is active.
    workspace.addChangeListener((event: any) => {
      if (!liveActiveRef.current || !liveAutoTriggerRef.current) return;
      if (event.isUiEvent && event.type !== Blockly.Events.CLICK && event.type !== Blockly.Events.BLOCK_DRAG) return;
      let targetBlockId: string | undefined;
      if (event.type === Blockly.Events.BLOCK_CHANGE && event.element === 'field') {
        targetBlockId = event.blockId;
      } else if (event.type === Blockly.Events.CLICK && event.blockId) {
        targetBlockId = event.blockId;
      } else if (event.type === Blockly.Events.BLOCK_DRAG && event.isStart === false && event.blockId) {
        targetBlockId = event.blockId;
      }
      if (!targetBlockId) return;
      const block = workspace.getBlockById(targetBlockId);
      if (!block) return;
      const cmd = extractLiveCommandFromBlock(block, boardRef.current);
      if (cmd) {
        sharedLiveController.sendCommand(cmd);
      }
    });
    workspace.addChangeListener(updateCode);
    workspace.addChangeListener(handleWorkspaceXmlChange);
    workspace.addChangeListener((e: any) => {
      if (boardRef.current === 'BBC micro:bit' && e.type === Blockly.Events.TOOLBOX_ITEM_SELECT &&
          (e.newItem === 'Ekstensi' || e.newItem === 'Extensions')) {
        setExtensionsOpen(true);
        workspace.getToolbox()?.clearSelection();
        return;
      }
      if (e.type === Blockly.Events.TOOLBOX_ITEM_SELECT || e.type === Blockly.Events.CLICK || e.type === Blockly.Events.BLOCK_DRAG) {
        const flyout = (workspace as any)?.getFlyout?.();
        if (flyout && !flyout.isVisible() && blocklyDivRef.current) {
          const flyoutSbs = blocklyDivRef.current.querySelectorAll('.blocklyFlyoutScrollbar');
          flyoutSbs.forEach((el) => {
            (el as HTMLElement).style.setProperty('display', 'none', 'important');
          });
        }
      }
    });
    updateCodeRef.current = updateCode;

    // Force initial resize so SVG canvas fills the container correctly.
    // This fixes the "blank blockly canvas" bug when the panel has zero size at mount time.
    requestAnimationFrame(() => {
      Blockly.svgResize(workspace);
      if (isSyncWithBlocksRef.current) {
        updateCode(); // Initial generation after resize
      } else {
        latestCodeRef.current = generateCodeForLang(codeTypeRef.current, boardRef.current);
        if (boardRef.current === 'BBC micro:bit' && onMicrobitPreviewRef.current) {
          onMicrobitPreviewRef.current(extractMicrobitFrames());
        }
      }
    });

    // ResizeObserver: re-sync SVG whenever the container div changes size
    // (e.g., switching from split→full, panel collapse, window resize)
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && blocklyDivRef.current) {
      resizeObserver = new ResizeObserver(() => {
        if (workspaceRef.current) {
          Blockly.svgResize(workspaceRef.current);
        }
      });
      resizeObserver.observe(blocklyDivRef.current);
    }

    return () => {
      resizeObserver?.disconnect();
      workspace.dispose();
      workspaceRef.current = null;
    };
  }, []);

  // Re-generate code without destroying workspace when switching between C++ and Python tabs
  useEffect(() => {
    if (workspaceRef.current) {
      latestCodeRef.current = generateCodeForLang(codeType, boardRef.current);
      if (isSyncWithBlocksRef.current && updateCodeRef.current) {
        updateCodeRef.current();
      }
    }
  }, [codeType]);

  // Re-generate code whenever board prop changes (e.g., user switches board)
  useEffect(() => {
    if (isSyncWithBlocksRef.current && updateCodeRef.current) {
      updateCodeRef.current();
    }
  }, [board]);

  // Force code generation when sync is re-enabled
  useEffect(() => {
    if (isSyncWithBlocks && updateCodeRef.current) {
      updateCodeRef.current();
    }
  }, [isSyncWithBlocks]);

  // Load workspace XML programmatically if changed from parent (external sync)
  // PENTING: isSyncWithBlocks TIDAK boleh ada di dependency array ini.
  // Kalau ada, setiap kali sync toggle berubah, workspace akan di-clear dan
  // di-reload ulang dari XML sehingga menyebabkan blok hilang dan kode hancur.
  useEffect(() => {
    if (workspaceRef.current && workspaceXml) {
      try {
        if (workspaceXml !== lastLoadedXmlRef.current) {
          // If this XML was generated by our own edits, skip reloading it
          if (generatedXmlsRef.current.has(workspaceXml)) {
            lastLoadedXmlRef.current = workspaceXml;
            generatedXmlsRef.current.delete(workspaceXml);
            return;
          }

          // Blank XML handler
          if (workspaceXml === '' || (workspaceXml.includes('<xml') && !workspaceXml.includes('<block'))) {
            lastLoadedXmlRef.current = workspaceXml;
            workspaceRef.current.clear();
            if (isSyncWithBlocksRef.current && updateCodeRef.current) {
              updateCodeRef.current();
            }
            return;
          }

          // Jangan clear workspace jika XML kosong atau tidak valid
          if (!workspaceXml.includes('<block') && !workspaceXml.includes('<xml')) {
            return;
          }

          lastLoadedXmlRef.current = workspaceXml;
          isLoadingXmlRef.current = true;
          Blockly.Events.disable();
          try {
            ensureCustomBlocks(workspaceXml);
            workspaceRef.current.clear();
            Blockly.Xml.domToWorkspace(
              workspaceDom(workspaceXml),
              workspaceRef.current
            );
          } finally {
            Blockly.Events.enable();
            isLoadingXmlRef.current = false;
          }
          Blockly.svgResize(workspaceRef.current);
          // Setelah load XML selesai, generate ulang kode hanya jika sync aktif
          if (isSyncWithBlocksRef.current && updateCodeRef.current) {
            updateCodeRef.current();
          }
        }
      } catch (e) {
        isLoadingXmlRef.current = false;
        console.error("Error loading external workspace XML:", e);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceXml]); // <-- isSyncWithBlocks sengaja dikeluarkan dari deps!

  useEffect(() => {
    if (!libraryFocus) return;
    const toolbox = workspaceRef.current?.getToolbox();
    const names: Record<string,string> = {'DHT sensor library':'DHT Sensor', Blynk:'IoT',Servo:'Servo', LiquidCrystal_I2C:'Display'};
    const target = names[libraryFocus] || findKnownLibrary(libraryFocus)?.categoryName || libraryFocus;
    if (!(toolbox instanceof Blockly.Toolbox)) return;
    const item = toolbox.getToolboxItems().find(i=>i instanceof Blockly.ToolboxCategory && i.getName().includes(target));
    if (item) toolbox?.setSelectedItem(item);
  }, [libraryFocus, board]);

  function arduinoMethodCall(meta: any, instance: string, values: string[]) {
    const args = (meta.params || []).map((defaultValue: string, i: number) => values[i] || defaultValue);
    if (meta.className === 'FirebaseData') {
      if (meta.methodName === 'begin') return `Firebase.begin(${args.join(', ')})`;
      if (meta.methodName === 'reconnectWiFi') return `Firebase.reconnectNetwork(${args.join(', ')})`;
      const call = `Firebase.${meta.methodName}(${[instance, ...args].join(', ')})`;
      if (meta.methodName === 'getInt') return `(${call} ? ${instance}.intData() : 0)`;
      if (meta.methodName === 'getString') return `(${call} ? ${instance}.stringData() : String())`;
      if (meta.methodName === 'getBool') return `(${call} && ${instance}.boolData())`;
      return call;
    }
    return `${instance}.${meta.methodName}(${args.join(', ')})`;
  }

  // Helper to resolve the code representation of input blocks
  const getBlockValue = (block: Blockly.Block, lang: 'arduino' | 'python'): string => {
    if (!block) return '';
    
    if (block.type === 'text') {
      const val = block.getFieldValue('TEXT') || '';
      return `"${val}"`;
    }
    if (block.type === 'math_number') {
      return String(block.getFieldValue('NUM') ?? 0);
    }
    if (block.type === 'logic_boolean') {
      const val = block.getFieldValue('BOOL');
      if (lang === 'arduino') return val === 'TRUE' ? 'true' : 'false';
      return val === 'TRUE' ? 'True' : 'False';
    }
    if (block.type === 'arduino_millis') return lang === 'arduino' ? 'millis()' : 'time.ticks_ms()';
    if (block.type === 'arduino_micros') return lang === 'arduino' ? 'micros()' : 'time.ticks_us()';
    if (block.type === 'pin_digital_read' || block.type === 'pin_digital_read_value') {
      const pin = block.getFieldValue('PIN');
      if (lang === 'arduino') return `digitalRead(${pin})`;
      if (board === 'BBC micro:bit') return `pin${pin}.read_digital()`;
      return `pin${pin}.value()`;
    }
    if (block.type === 'pin_analog_read') {
      const pin = block.getFieldValue('PIN');
      if (lang === 'arduino') return `analogRead(${pin})`;
      const cleanPin = pin.replace(/\D/g, '');
      if (board === 'BBC micro:bit') return `pin${cleanPin}.read_analog()`;
      return `adc${cleanPin}.read()`;
    }
    if (block.type === 'procedures_callreturn') {
      const funcName = block.getFieldValue('NAME') || 'myFunction';
      const args: string[] = [];
      let i = 0;
      while (block.getInput('ARG' + i)) {
        const argBlock = block.getInputTargetBlock('ARG' + i);
        args.push(argBlock ? getBlockValue(argBlock, lang) : '0');
        i++;
      }
      return `${funcName}(${args.join(', ')})`;
    }
    if (block.type === 'sensor_ultrasonic') {
      const trig = block.getFieldValue('TRIGGER') || block.getFieldValue('TRIG') || '12';
      const echo = block.getFieldValue('ECHO') || '13';
      if (lang === 'arduino') return `readUltrasonic(${trig}, ${echo})`;
      return `read_ultrasonic(${trig}, ${echo})`;
    }
    if (block.type === 'ai_detect') {
      const obj = block.getFieldValue('OBJECT');
      if (lang === 'arduino') return `Robot.detectObject("${obj}")`;
      return `robot.detect("${obj}")`;
    }
    const blockTypeLower = (block.type || '').toLowerCase();
    if (!blockTypeLower.startsWith('custom_') && (blockTypeLower.includes('rfid') || blockTypeLower.includes('pn532') || blockTypeLower.includes('nfc') || blockTypeLower.includes('mfrc522'))) {
      if (blockTypeLower.includes('iscard') || blockTypeLower.includes('present') || blockTypeLower.includes('is_card')) {
        if (lang === 'arduino') return `(getRFIDUID() != "")`;
        return `robot.rfid_is_card()`;
      }
      if (lang === 'arduino') return `getRFIDUID()`;
      return `robot.rfid_read()`;
    }
    if (block.type === 'lib_bme_temp') {
      if (lang === 'arduino') return `bme.readTemperature()`;
      return `robot.bme_read_temp()`;
    }
    if (block.type === 'lib_bme_pressure') {
      if (lang === 'arduino') return `bme.readPressure()`;
      return `robot.bme_read_pressure()`;
    }
    if (block.type === 'lib_bme_humidity') {
      if (lang === 'arduino') return `bme.readHumidity()`;
      return `robot.bme_read_humidity()`;
    }
    if (block.type === 'lib_gps_lat') {
      if (lang === 'arduino') return `gps.location.lat()`;
      return `robot.gps_lat()`;
    }
    if (block.type === 'lib_gps_lng') {
      if (lang === 'arduino') return `gps.location.lng()`;
      return `robot.gps_lng()`;
    }
    if (block.type === 'lib_gps_speed') {
      if (lang === 'arduino') return `gps.speed.kmph()`;
      return `robot.gps_speed()`;
    }
    if (block.type === 'lib_keypad_read') {
      if (lang === 'arduino') return `keypad.getKey()`;
      return `robot.keypad_read()`;
    }
    if (block.type === 'custom_library_call_val') {
      const inst = block.getFieldValue('INSTANCE') || 'customLib';
      const method = block.getFieldValue('METHOD') || 'getValue';
      const paramField = block.getFieldValue('PARAM') || '';
      const paramBlock = block.getInputTargetBlock('PARAM_VAL');
      const paramVal = paramBlock ? getBlockValue(paramBlock, lang) : paramField;
      const sep = (inst.includes('::') || (/^[A-Z]/.test(inst) && !inst.startsWith('my'))) ? '::' : '.';
      if (lang === 'arduino') return `${inst}${sep}${method}(${paramVal})`;
      return `robot.custom_lib_val("${inst}", "${method}", "${String(paramVal || '').replace(/"/g, '\\"')}")`;
    }
    if (block.type.startsWith('custom_')) {
      const typeStr = block.type;
      const libSafe = typeStr.replace(/^custom_/, '').replace(/_(read|read_func|call_val|status|m_.*)$/, '');

      const meta = (Blockly.Blocks[typeStr] as any)?._libMeta;
      if (meta?.methodName && meta.returnType !== 'void') {
        const inst = meta.instName || libSafe;
        const mName = meta.methodName;
        const params: string[] = [];
        if (meta.params && meta.params.length === 1) {
          const pBlock = block.getInputTargetBlock('PARAM0') || block.getInputTargetBlock('PARAM');
          const pField = block.getFieldValue('PIN') || block.getFieldValue('PARAM');
          params.push(pBlock ? getBlockValue(pBlock, lang) : (pField ?? ''));
        } else if (meta.params && meta.params.length > 1) {
          meta.params.forEach((_: any, idx: number) => {
            const pBlock = block.getInputTargetBlock(`PARAM${idx}`);
            const pField = block.getFieldValue(`PARAM${idx}`);
            params.push(pBlock ? getBlockValue(pBlock, lang) : (pField ?? ''));
          });
        }
        const cleanParams = params.filter(p => p !== '').join(', ');
        if (lang === 'arduino') return arduinoMethodCall(meta, inst, params);
        return `robot.custom_lib_val("${inst}", "${mName}"${cleanParams ? `, "${cleanParams.replace(/"/g, '\\"')}"` : ''})`;
      }
      if (typeStr.endsWith('_read')) {
        if (lang === 'arduino') return `${libSafe}.read()`;
        return `${libSafe}_read()`;
      }
      if (typeStr.endsWith('_read_func')) {
        const func = block.getFieldValue('FUNC') || 'read';
        const paramBlock = block.getInputTargetBlock('PARAM');
        const paramVal = paramBlock ? getBlockValue(paramBlock, lang) : '';
        if (lang === 'arduino') return `${libSafe}.${func}(${paramVal})`;
        return `${libSafe}_${func}(${paramVal})`;
      }
      if (typeStr.endsWith('_call_val')) {
        const method = block.getFieldValue('METHOD') || 'getValue';
        const paramField = block.getFieldValue('PARAM') || '';
        const paramBlock = block.getInputTargetBlock('PARAM');
        const paramVal = paramBlock ? getBlockValue(paramBlock, lang) : paramField;
        if (lang === 'arduino') return `${libSafe}.${method}(${paramVal})`;
        return `${libSafe}_${method}(${paramVal})`;
      }
      if (typeStr.endsWith('_status')) {
        const check = block.getFieldValue('CHECK') || 'available()';
        if (lang === 'arduino') return `${libSafe}.${check}`;
        return `${libSafe}_${check.replace(/\(\)/, '')}()`;
      }
      if (typeStr.includes('_m_')) {
        const methodName = typeStr.split('_m_')[1];
        if (lang === 'arduino') return `${libSafe}.${methodName}()`;
        return `${libSafe}_${methodName}()`;
      }

    }
    if (block.type === 'arduino_serial_available') {
      if (lang === 'arduino') return `Serial.available()`;
      return `robot.serial_available()`;
    }
    if (block.type === 'arduino_serial_read') {
      if (lang === 'arduino') return `Serial.read()`;
      return `robot.serial_read()`;
    }
    if (block.type === 'robolab_logic_compare' || block.type === 'logic_compare') {
      const aBlock = block.getInputTargetBlock('A');
      const bBlock = block.getInputTargetBlock('B');
      const op = block.getFieldValue('OP');
      const aVal = aBlock ? getBlockValue(aBlock, lang) : '0';
      const bVal = bBlock ? getBlockValue(bBlock, lang) : '0';
      
      let opSign = '==';
      if (op === 'LT') opSign = '<';
      if (op === 'GT') opSign = '>';
      if (op === 'EQ') opSign = '==';
      if (op === 'NEQ') opSign = '!=';
      if (op === 'LTE') opSign = '<=';
      if (op === 'GTE') opSign = '>=';
      
      return `(${aVal} ${opSign} ${bVal})`;
    }
    if (block.type === 'logic_operation') {
      const aBlock = block.getInputTargetBlock('A');
      const bBlock = block.getInputTargetBlock('B');
      const op = block.getFieldValue('OP');
      const aVal = aBlock ? getBlockValue(aBlock, lang) : (lang === 'arduino' ? 'false' : 'False');
      const bVal = bBlock ? getBlockValue(bBlock, lang) : (lang === 'arduino' ? 'false' : 'False');
      
      let opSign = lang === 'arduino' ? '&&' : 'and';
      if (op === 'OR') opSign = lang === 'arduino' ? '||' : 'or';
      
      return `(${aVal} ${opSign} ${bVal})`;
    }
    if (block.type === 'logic_negate') {
      const aBlock = block.getInputTargetBlock('BOOL');
      const aVal = aBlock ? getBlockValue(aBlock, lang) : (lang === 'arduino' ? 'false' : 'False');
      if (lang === 'arduino') return `!(${aVal})`;
      return `not (${aVal})`;
    }
    if (block.type === 'math_arithmetic') {
      const aBlock = block.getInputTargetBlock('A');
      const bBlock = block.getInputTargetBlock('B');
      const op = block.getFieldValue('OP');
      const aVal = aBlock ? getBlockValue(aBlock, lang) : '0';
      const bVal = bBlock ? getBlockValue(bBlock, lang) : '0';
      
      let opSign = '+';
      if (op === 'MINUS') opSign = '-';
      if (op === 'MULTIPLY') opSign = '*';
      if (op === 'DIVIDE') opSign = '/';
      if (op === 'POWER') {
        if (lang === 'arduino') return `pow(${aVal}, ${bVal})`;
        return `(${aVal} ** ${bVal})`;
      }
      return `(${aVal} ${opSign} ${bVal})`;
    }
    if (block.type === 'variables_get') {
      const varModel = block.getField('VAR')?.getText() || 'x';
      return varModel;
    }
    if (block.type === 'text_join') {
      const parts: string[] = [];
      let i = 0;
      while (block.getInput('ADD' + i)) {
        const inputBlock = block.getInputTargetBlock('ADD' + i);
        if (inputBlock) {
          parts.push(getBlockValue(inputBlock, lang));
        }
        i++;
      }
      if (parts.length === 0) return '""';
      if (lang === 'arduino') {
        const wrapped = parts.map((p) => (/^String\s*\(/.test(p.trim()) ? p : `String(${p})`));
        return wrapped.join(' + ');
      }
      const wrapped = parts.map((p) => (/^str\s*\(/.test(p.trim()) ? p : `str(${p})`));
      return wrapped.join(' + ');
    }
    if (block.type === 'text_number_to_string') {
      const valBlock = block.getInputTargetBlock('VALUE');
      const val = valBlock ? getBlockValue(valBlock, lang) : '0';
      if (lang === 'arduino') {
        return /^String\s*\(/.test(val.trim()) ? val : `String(${val})`;
      }
      return /^str\s*\(/.test(val.trim()) ? val : `str(${val})`;
    }
    if (block.type === 'text_number_to_string_fixed') {
      const valBlock = block.getInputTargetBlock('VALUE');
      const val = valBlock ? getBlockValue(valBlock, lang) : '0';
      const decRaw = Number(block.getFieldValue('DECIMALS'));
      const dec = Number.isFinite(decRaw) ? Math.max(0, Math.min(6, Math.round(decRaw))) : 1;
      if (lang === 'arduino') {
        return `String((double)(${val}), ${dec})`;
      }
      return `"{:.${dec}f}".format(${val})`;
    }
    if (block.type === 'math_single') {
      const op = block.getFieldValue('OP');
      const valBlock = block.getInputTargetBlock('NUM');
      const val = valBlock ? getBlockValue(valBlock, lang) : '0';
      
      if (lang === 'arduino') {
        if (op === 'ROOT') return `sqrt(${val})`;
        if (op === 'ABS') return `abs(${val})`;
        if (op === 'NEG') return `-(${val})`;
        if (op === 'LN') return `log(${val})`;
        if (op === 'LOG10') return `log10(${val})`;
        if (op === 'EXP') return `exp(${val})`;
        if (op === 'POW10') return `pow(10, ${val})`;
        return `${op.toLowerCase()}(${val})`;
      } else {
        if (op === 'ROOT') return `math.sqrt(${val})`;
        if (op === 'ABS') return `abs(${val})`;
        if (op === 'NEG') return `-(${val})`;
        if (op === 'LN') return `math.log(${val})`;
        if (op === 'LOG10') return `math.log10(${val})`;
        if (op === 'EXP') return `math.exp(${val})`;
        if (op === 'POW10') return `math.pow(10, ${val})`;
        return `math.${op.toLowerCase()}(${val})`;
      }
    }
    if (block.type === 'math_round') {
      const op = block.getFieldValue('OP');
      const valBlock = block.getInputTargetBlock('NUM');
      const val = valBlock ? getBlockValue(valBlock, lang) : '0';
      
      if (lang === 'arduino') {
        if (op === 'ROUNDUP') return `ceil(${val})`;
        if (op === 'ROUNDDOWN') return `floor(${val})`;
        return `round(${val})`;
      } else {
        if (op === 'ROUNDUP') return `math.ceil(${val})`;
        if (op === 'ROUNDDOWN') return `math.floor(${val})`;
        return `round(${val})`;
      }
    }
    if (block.type === 'arduino_map') {
      const val = getBlockValue(block.getInputTargetBlock('VAL')!, lang);
      const fl = getBlockValue(block.getInputTargetBlock('FL')!, lang);
      const fh = getBlockValue(block.getInputTargetBlock('FH')!, lang);
      const tl = getBlockValue(block.getInputTargetBlock('TL')!, lang);
      const th = getBlockValue(block.getInputTargetBlock('TH')!, lang);
      if (lang === 'arduino') {
        return `map(${val || 0}, ${fl || 0}, ${fh || 0}, ${tl || 0}, ${th || 0})`;
      }
      return `int((${val || 0} - ${fl || 0}) * (${th || 0} - ${tl || 0}) / (${fh || 0} - ${fl || 0}) + ${tl || 0})`;
    }
    if (block.type === 'arduino_constrain') {
      const val = getBlockValue(block.getInputTargetBlock('VAL')!, lang);
      const low = getBlockValue(block.getInputTargetBlock('LOW')!, lang);
      const high = getBlockValue(block.getInputTargetBlock('HIGH')!, lang);
      if (lang === 'arduino') {
        return `constrain(${val || 0}, ${low || 0}, ${high || 0})`;
      }
      return `max(${low || 0}, min(${val || 0}, ${high || 0}))`;
    }
    if (block.type === 'arduino_random') {
      const min = getBlockValue(block.getInputTargetBlock('MIN')!, lang);
      const max = getBlockValue(block.getInputTargetBlock('MAX')!, lang);
      if (lang === 'arduino') {
        return `random(${min || 0}, ${max || 0})`;
      }
      return `random.randint(${min || 0}, ${max || 0})`;
    }
    if (block.type === 'arduino_pulsein') {
      const pin = block.getFieldValue('PIN');
      const state = block.getFieldValue('STATE');
      if (lang === 'arduino') return `pulseIn(${pin}, ${state})`;
      return `robot.pulse_in(${pin}, "${state}")`;
    }
    if (block.type === 'dht_read_temp') {
      if (lang === 'arduino') return `dht.readTemperature()`;
      return `robot.dht_read_temp()`;
    }
    if (block.type === 'dht_read_humi') {
      if (lang === 'arduino') return `dht.readHumidity()`;
      return `robot.dht_read_humi()`;
    }
    if (block.type === 'mpu6050_read') {
      const val = block.getFieldValue('VAL');
      if (lang === 'arduino') {
        if (val === 'ACCEL_X') return `(mpu.getEvent(&a, &g, &temp), a.acceleration.x)`;
        if (val === 'ACCEL_Y') return `(mpu.getEvent(&a, &g, &temp), a.acceleration.y)`;
        if (val === 'ACCEL_Z') return `(mpu.getEvent(&a, &g, &temp), a.acceleration.z)`;
        if (val === 'GYRO_X') return `(mpu.getEvent(&a, &g, &temp), g.gyro.x)`;
        if (val === 'GYRO_Y') return `(mpu.getEvent(&a, &g, &temp), g.gyro.y)`;
        if (val === 'GYRO_Z') return `(mpu.getEvent(&a, &g, &temp), g.gyro.z)`;
      }
      return `robot.mpu_read("${val}")`;
    }
    if (block.type === 'mqtt_connect') {
      const serverBlock = block.getInputTargetBlock('SERVER');
      const portBlock = block.getInputTargetBlock('PORT');
      const idBlock = block.getInputTargetBlock('CLIENT_ID');
      const server = serverBlock ? getBlockValue(serverBlock, lang) : '"broker.hivemq.com"';
      const port = portBlock ? getBlockValue(portBlock, lang) : '1883';
      const cid = idBlock ? getBlockValue(idBlock, lang) : '"ESP32_Client"';
      if (lang === 'arduino') {
        return `(client.setServer(${server}, ${port}), client.connect(${cid}))`;
      }
      return `robot.mqtt_connect(${server}, ${port}, ${cid})`;
    }
    if (block.type === 'esp32_wifi_status') {
      if (lang === 'arduino') return `(WiFi.status() == WL_CONNECTED)`;
      return `robot.wifi_is_connected()`;
    }
    if (block.type === 'esp32_wifi_ip') {
      if (lang === 'arduino') return `WiFi.localIP().toString()`;
      return `robot.wifi_get_ip()`;
    }
    if (block.type === 'esp32_http_get') {
      const urlBlock = block.getInputTargetBlock('URL');
      const url = urlBlock ? getBlockValue(urlBlock, lang) : '""';
      if (lang === 'arduino') {
        return `([]() -> String { String _u = ${url}; HTTPClient http; String payload = ""; if (_u.startsWith("https://")) { WiFiClientSecure client; client.setInsecure(); if (http.begin(client, _u)) { int httpCode = http.GET(); if (httpCode > 0) payload = http.getString(); http.end(); } } else { WiFiClient client; if (http.begin(client, _u)) { int httpCode = http.GET(); if (httpCode > 0) payload = http.getString(); http.end(); } } return payload; })()`;
      }
      return `robot.http_get(${url})`;
    }
    if (block.type === 'esp32_http_post') {
      const urlBlock = block.getInputTargetBlock('URL');
      const typeBlock = block.getInputTargetBlock('CONTENT_TYPE');
      const dataBlock = block.getInputTargetBlock('DATA');
      const url = urlBlock ? getBlockValue(urlBlock, lang) : '""';
      const type = typeBlock ? getBlockValue(typeBlock, lang) : '""';
      const data = dataBlock ? getBlockValue(dataBlock, lang) : '""';
      if (lang === 'arduino') {
        return `([]() -> String { String _u = ${url}; HTTPClient http; String payload = ""; if (_u.startsWith("https://")) { WiFiClientSecure client; client.setInsecure(); if (http.begin(client, _u)) { http.addHeader("Content-Type", ${type}); int httpCode = http.POST(${data}); if (httpCode > 0) payload = http.getString(); http.end(); } } else { WiFiClient client; if (http.begin(client, _u)) { http.addHeader("Content-Type", ${type}); int httpCode = http.POST(${data}); if (httpCode > 0) payload = http.getString(); http.end(); } } return payload; })()`;
      }
      return `robot.http_post(${url}, ${type}, ${data})`;
    }
    if (block.type === 'esp32_websocket_has_message') {
      if (lang === 'arduino') return `_ws_has_message`;
      return `robot.websocket_has_message()`;
    }
    if (block.type === 'esp32_websocket_get_message') {
      if (lang === 'arduino') return `([]() -> String { _ws_has_message = false; return _ws_last_message; })()`;
      return `robot.websocket_get_message()`;
    }
    if (block.type === 'esp32_bluetooth_available') {
      if (lang === 'arduino') return `SerialBT.available()`;
      return `robot.bluetooth_available()`;
    }
    if (block.type === 'esp32_bluetooth_read') {
      if (lang === 'arduino') return `SerialBT.read()`;
      return `robot.bluetooth_read()`;
    }
    if (block.type === 'esp32_touch_read') {
      const pin = block.getFieldValue('PIN');
      if (lang === 'arduino') return `touchRead(${pin})`;
      return `robot.touch_read(${pin})`;
    }
    if (block.type === 'esp32_hall_read') {
      if (lang === 'arduino') return `hallRead()`;
      return `robot.hall_read()`;
    }
    if (block.type === 'blynk_param_as_int') {
      return `param_val`;
    }
    
    if (lang === 'python' && block.type === 'mb_image_create') {
      const pixels = block.getFieldValue('IMAGE');
      const image = /^(?:[0-9]{5}:){4}[0-9]{5}$/.test(pixels) ? pixels : '00000:00000:00000:00000:00000';
      return `Image("${image}")`;
    }
    if (lang === 'python' && block.type === 'lists_create_with') {
      const inputs = block.inputList.filter(input => /^ADD\d+$/.test(input.name));
      return `[${inputs.map(input => {
        const value = input.connection?.targetBlock();
        return value ? getBlockValue(value, lang) : 'None';
      }).join(', ')}]`;
    }
    if (lang === 'python' && (block.type === 'lists_length' || block.type === 'lists_isEmpty')) {
      const value = block.getInputTargetBlock('VALUE');
      const list = value ? getBlockValue(value, lang) : '[]';
      return block.type === 'lists_length' ? `len(${list})` : `(not ${list})`;
    }
    if (lang === 'python' && ['mb_ext_python_value', 'mb_ext_driver_method_value'].includes(block.type)) {
      const module = String(block.getFieldValue('MODULE') ?? '').trim();
      const object = block.getInput('OBJECT')?.connection?.targetBlock();
      const target = object ? getBlockValue(object, lang) : validPythonIdentifier(module) ? `_robolab_lib_${module}` : '';
      const args = block.getInputTargetBlock('ARGS');
      return makeDriverCall(target, String(block.getFieldValue('FUNC')).trim(), args ? getBlockValue(args, lang) : null) ?? 'None';
    }
    if (lang === 'python' && block.type === 'mb_ext_sonar_distance') {
      return `_robolab_sonar_cm(pin${block.getFieldValue('TRIG')}, pin${block.getFieldValue('ECHO')})`;
    }
    if (lang === 'python' && block.type === 'mb_ext_lampbit_light') return 'pin1.read_analog()';
    if (lang === 'python' && block.type === 'mb_ext_lampbit_deadband') return '_robolab_lampbit_deadband[0]';
    if (lang === 'python' && block.type === 'mb_ext_i2c_scan') return 'i2c.scan()';
    if (lang === 'python' && block.type === 'mb_ext_compass_strength') return 'compass.get_field_strength()';
    if (lang === 'python' && block.type === 'mb_ext_mic_level') return 'microphone.sound_level()';
    if (block.type === 'mb_led_point') {
      return `bool(display.get_pixel(${block.getFieldValue('X')}, ${block.getFieldValue('Y')}))`;
    }
    if (block.type === 'mb_serial_ready') return 'bool(uart.any())';
    if (block.type === 'mb_serial_read') return '(uart.read() or b"").decode()';
    if (block.type === 'mb_pin_touched') return `pin${block.getFieldValue('PIN')}.is_touched()`;
    if (block.type === 'mb_running_time') return 'running_time()';

    if (block.type === 'mb_acceleration') {
      const axis = block.getFieldValue('AXIS');
      return axis === 'strength' ? 'int(sum(v * v for v in accelerometer.get_values()) ** 0.5)' : `accelerometer.get_${axis}()`;
    }
    if (block.type === 'music_note_frequency') return block.getFieldValue('NOTE');
    if (block.type === 'music_tempo') return 'music.get_tempo()[1]';
    if (block.type === 'music_beat') return `int(60000 * ${block.getFieldValue('BEAT')} / music.get_tempo()[1])`;
    if (block.type === 'radio_receive_string') return '(radio.receive() or "")';

    // Microbit E-Learning Expressions
    if (block.type === 'input_button_is_pressed') {
      const btn = block.getFieldValue('BUTTON');
      if (lang === 'arduino') return `(digitalRead(PIN_BUTTON_${btn}) == LOW)`;
      return `button_${btn.toLowerCase()}.is_pressed()`;
    }
    if (block.type === 'input_temperature') {
      if (lang === 'arduino') return `Microbit.readTemperature()`;
      return `temperature()`;
    }
    if (block.type === 'input_light_level') {
      if (lang === 'arduino') return `Microbit.readLightLevel()`;
      return `display.read_light_level()`;
    }
    if (block.type === 'input_compass_heading') {
      if (lang === 'arduino') return `Microbit.readCompassHeading()`;
      return `compass.heading()`;
    }
    if (block.type === 'pins_digital_read') {
      const pin = block.getFieldValue('PIN');
      if (lang === 'arduino') return `digitalRead(${pin})`;
      const pinNum = pin.replace(/\D/g, '');
      return `pin${pinNum}.read_digital()`;
    }
    if (block.type === 'pins_analog_read') {
      const pin = block.getFieldValue('PIN');
      if (lang === 'arduino') return `analogRead(${pin})`;
      const pinNum = pin.replace(/\D/g, '');
      return `pin${pinNum}.read_analog()`;
    }
    
    return '';

  };

  // Small custom generator helper to support clean output
  const generateBlockCode = (block: Blockly.Block, indent: string, lang: 'arduino' | 'python'): string => {
    let code = '';
    let currentBlock: Blockly.Block | null = block;

    const unwrapOuterParens = (str: string): string => {
      let s = str.trim();
      while (s.startsWith('(') && s.endsWith(')')) {
        let depth = 0;
        let canStrip = true;
        for (let i = 0; i < s.length - 1; i++) {
          if (s[i] === '(') depth++;
          else if (s[i] === ')') {
            depth--;
            if (depth === 0) {
              canStrip = false;
              break;
            }
          }
        }
        if (canStrip) {
          s = s.slice(1, -1).trim();
        } else {
          break;
        }
      }
      return s;
    };

    while (currentBlock) {
      if (!currentBlock.isEnabled()) {
        currentBlock = currentBlock.getNextBlock();
        continue;
      }
      if (currentBlock.type === 'arduino_delay') {
        const ms = currentBlock.getFieldValue('MS');
        if (lang === 'arduino') {
          code += `${indent}delay(${ms});\n`;
        } else {
          code += `${indent}time.sleep(${parseFloat(ms) / 1000.0})\n`;
        }
      } else if (currentBlock.type === 'arduino_delay_microseconds') {
        const us = currentBlock.getFieldValue('US');
        code += lang === 'arduino' ? `${indent}delayMicroseconds(${us});\n` : `${indent}time.sleep_us(${us})\n`;
      } else if (currentBlock.type === 'serial_begin') {
        const baud = currentBlock.getFieldValue('BAUD');
        code += lang === 'arduino'
          ? `${indent}Serial.begin(${baud}UL);\n`
          : `${indent}pass  # Serial.begin hanya mengatur port pada Arduino.\n`;
      } else if (currentBlock.type === 'pin_digital_write_value') {
        const pin = currentBlock.getFieldValue('PIN');
        const value = getBlockValue(currentBlock.getInputTargetBlock('VALUE')!, lang) || '0';
        if (lang === 'arduino') {
          code += `${indent}digitalWrite(${pin}, ${value});\n`;
        } else {
          const method = board === 'BBC micro:bit' ? 'write_digital' : 'value';
          code += `${indent}pin${pin}.${method}(${value})\n`;
        }
      } else if (currentBlock.type === 'pin_digital_write') {
        const pin = currentBlock.getFieldValue('PIN');
        const state = currentBlock.getFieldValue('STATE');
        const stateVal = state === 'HIGH' ? '1' : '0';
        if (lang === 'arduino') {
          code += `${indent}digitalWrite(${pin}, ${state});\n`;
        } else {
          if (board === 'BBC micro:bit') {
            code += `${indent}pin${pin}.write_digital(${stateVal})\n`;
          } else {
            code += `${indent}pin${pin}.value(${stateVal})\n`;
          }
        }
      } else if (currentBlock.type === 'pin_analog_write') {
        const pin = currentBlock.getFieldValue('PIN');
        const valBlock = currentBlock.getInputTargetBlock('VALUE');
        const value = valBlock ? getBlockValue(valBlock, lang) : '128';
        if (lang === 'arduino') {
          code += `${indent}analogWrite(${pin}, ${value});\n`;
        } else {
          if (board === 'BBC micro:bit') {
            code += `${indent}pin${pin}.write_analog(${value})\n`;
          } else {
            code += `${indent}pwm${pin}.duty(${value})\n`;
          }
        }
      } else if (currentBlock.type === 'arduino_serial_print') {
        const textBlock = currentBlock.getInputTargetBlock('TEXT');
        const valStr = textBlock ? getBlockValue(textBlock, lang) : '"Telemetry print"';
        if (lang === 'arduino') {
          code += `${indent}Serial.println(${valStr});\n`;
        } else {
          code += `${indent}print(${valStr})\n`;
        }
      } else if (currentBlock.type === 'arduino_serial_print_inline') {
        const textBlock = currentBlock.getInputTargetBlock('TEXT');
        const valStr = textBlock ? getBlockValue(textBlock, lang) : '"Telemetry print"';
        if (lang === 'arduino') {
          code += `${indent}Serial.print(${valStr});\n`;
        } else {
          code += `${indent}print(${valStr}, end='')\n`;
        }
      } else if (currentBlock.type === 'arduino_serial_write') {
        const textBlock = currentBlock.getInputTargetBlock('TEXT') || currentBlock.getInputTargetBlock('VALUE');
        const valStr = textBlock ? getBlockValue(textBlock, lang) : '65';
        if (lang === 'arduino') {
          code += `${indent}Serial.write(${valStr});\n`;
        } else {
          code += `${indent}print(chr(int(${valStr})) if str(${valStr}).isdigit() else str(${valStr}), end='')\n`;
        }
      } else if (currentBlock.type === 'arduino_servo_write') {
        const pin = currentBlock.getFieldValue('PIN');
        const angleBlock = currentBlock.getInputTargetBlock('ANGLE');
        const angleVal = angleBlock ? getBlockValue(angleBlock, lang) : '90';
        if (lang === 'arduino') {
          const cleanPin = pin.toString().replace(/[^a-zA-Z0-9_]/g, '');
          const varName = `myServo${cleanPin}`;
          code += `${indent}${varName}.write(${angleVal});\n`;
        } else {
          if (board === 'BBC micro:bit') {
            const cleanPin = pin.toString().replace(/\D/g, '');
            code += `${indent}if 'pin${cleanPin}_servo' not in globals():\n`;
            code += `${indent}    pin${cleanPin}.set_analog_period(20)\n`;
            code += `${indent}    pin${cleanPin}_servo = True\n`;
            code += `${indent}pin${cleanPin}.write_analog(int(30 + (${angleVal} * 90) / 180)) # Servo\n`;
          } else {
            code += `${indent}servo_write(${pin}, ${angleVal})\n`;
          }
        }
      } else if (currentBlock.type === 'arduino_tone') {
        const pin = currentBlock.getFieldValue('PIN');
        const freq = getBlockValue(currentBlock.getInputTargetBlock('FREQ')!, lang);
        const dur = getBlockValue(currentBlock.getInputTargetBlock('DURATION')!, lang);
        if (lang === 'arduino') {
          code += `${indent}tone(${pin}, ${freq || 1000}, ${dur || 500});\n`;
        } else {
          code += `${indent}tone(${pin}, ${freq || 1000}, ${dur || 500})\n`;
        }
      } else if (currentBlock.type === 'arduino_notone') {
        const pin = currentBlock.getFieldValue('PIN');
        if (lang === 'arduino') {
          code += `${indent}noTone(${pin});\n`;
        } else {
          code += `${indent}no_tone(${pin})\n`;
        }
      } else if (currentBlock.type === 'procedures_callnoreturn') {
        const funcName = currentBlock.getFieldValue('NAME') || 'myFunction';
        const args: string[] = [];
        let i = 0;
        while (currentBlock.getInput('ARG' + i)) {
          const argBlock = currentBlock.getInputTargetBlock('ARG' + i);
          args.push(argBlock ? getBlockValue(argBlock, lang) : '0');
          i++;
        }
        if (lang === 'arduino') {
          code += `${indent}${funcName}(${args.join(', ')});\n`;
        } else {
          code += `${indent}${funcName}(${args.join(', ')})\n`;
        }
      } else if (currentBlock.type === 'procedures_ifreturn') {
        const condBlock = currentBlock.getInputTargetBlock('CONDITION');
        const valBlock = currentBlock.getInputTargetBlock('VALUE');
        const condVal = condBlock ? getBlockValue(condBlock, lang) : (lang === 'arduino' ? 'true' : 'True');
        const retVal = valBlock ? getBlockValue(valBlock, lang) : '';
        if (lang === 'arduino') {
          code += `${indent}if (${condVal}) return${retVal ? ' ' + retVal : ''};\n`;
        } else {
          code += `${indent}if ${condVal}:\n${indent}    return${retVal ? ' ' + retVal : ''}\n`;
        }
      } else if (currentBlock.type === 'controls_if') {
        const condBlock0 = currentBlock.getInputTargetBlock('IF0');
        const condVal0 = condBlock0 ? getBlockValue(condBlock0, lang) : (lang === 'arduino' ? 'true' : 'True');
        
        if (lang === 'arduino') {
          code += `${indent}if (${unwrapOuterParens(condVal0)}) {\n`;
          const doBlock0 = currentBlock.getInputTargetBlock('DO0');
          if (doBlock0) {
            code += generateBlockCode(doBlock0, indent + '  ', 'arduino');
          }
          
          let i = 1;
          while (currentBlock.getInput(`IF${i}`)) {
            const condBlockI = currentBlock.getInputTargetBlock(`IF${i}`);
            const condValI = condBlockI ? getBlockValue(condBlockI, lang) : 'true';
            code += `${indent}} else if (${unwrapOuterParens(condValI)}) {\n`;
            const doBlockI = currentBlock.getInputTargetBlock(`DO${i}`);
            if (doBlockI) {
              code += generateBlockCode(doBlockI, indent + '  ', 'arduino');
            }
            i++;
          }
          
          const elseBlock = currentBlock.getInputTargetBlock('ELSE');
          if (elseBlock) {
            code += `${indent}} else {\n`;
            code += generateBlockCode(elseBlock, indent + '  ', 'arduino');
          }
          code += `${indent}}\n`;
        } else {
          code += `${indent}if ${unwrapOuterParens(condVal0)}:\n`;
          const doBlock0 = currentBlock.getInputTargetBlock('DO0');
          if (doBlock0) {
            code += generateBlockCode(doBlock0, indent + '    ', 'python');
          } else {
            code += `${indent}    pass\n`;
          }
          
          let i = 1;
          while (currentBlock.getInput(`IF${i}`)) {
            const condBlockI = currentBlock.getInputTargetBlock(`IF${i}`);
            const condValI = condBlockI ? getBlockValue(condBlockI, lang) : 'True';
            code += `${indent}elif ${unwrapOuterParens(condValI)}:\n`;
            const doBlockI = currentBlock.getInputTargetBlock(`DO${i}`);
            if (doBlockI) {
              code += generateBlockCode(doBlockI, indent + '    ', 'python');
            } else {
              code += `${indent}    pass\n`;
            }
            i++;
          }
          
          const elseBlock = currentBlock.getInputTargetBlock('ELSE');
          if (elseBlock) {
            code += `${indent}else:\n`;
            code += generateBlockCode(elseBlock, indent + '    ', 'python');
          }
        }
      } else if (currentBlock.type === 'esp32_wifi_connect') {
        const ssidBlock = currentBlock.getInputTargetBlock('SSID');
        const passBlock = currentBlock.getInputTargetBlock('PASS');
        const ssid = ssidBlock ? getBlockValue(ssidBlock, lang) : '"WiFi_SSID"';
        const pass = passBlock ? getBlockValue(passBlock, lang) : '"WiFi_PASSWORD"';
        if (lang === 'arduino') {
          code += `${indent}WiFi.mode(WIFI_STA);\n`;
          code += `${indent}WiFi.begin(${ssid}, ${pass});\n`;
          code += `${indent}int _wifi_retry = 0;\n`;
          code += `${indent}while ((WiFi.status() != WL_CONNECTED || WiFi.localIP() == IPAddress(0, 0, 0, 0)) && _wifi_retry < 60) {\n`;
          code += `${indent}  delay(500);\n`;
          code += `${indent}  Serial.print(".");\n`;
          code += `${indent}  _wifi_retry++;\n`;
          code += `${indent}}\n`;
          code += `${indent}int _gw_timeout = 0;\n`;
          code += `${indent}while (WiFi.gatewayIP() == IPAddress(0, 0, 0, 0) && _gw_timeout < 40) {\n`;
          code += `${indent}  delay(100);\n`;
          code += `${indent}  _gw_timeout++;\n`;
          code += `${indent}}\n`;
          code += `${indent}Serial.println("\\nConnected to WiFi!");\n`;
          code += `${indent}Serial.print("IP: ");\n`;
          code += `${indent}Serial.println(WiFi.localIP());\n`;
          code += `${indent}Serial.print("Gateway: ");\n`;
          code += `${indent}Serial.println(WiFi.gatewayIP());\n`;
          const ws = currentBlock.workspace || workspaceRef.current;
          const hasBlynkInWs = ws ? (ws.getBlocksByType('blynk_config').some((b: any) => isBlockActive(b)) || ws.getBlocksByType('blynk_run').some((b: any) => isBlockActive(b))) : false;
          const hasBlynkBeginInWs = ws ? ws.getBlocksByType('blynk_begin').some((b: any) => isBlockActive(b)) : false;
          if (hasBlynkInWs && !hasBlynkBeginInWs) {
            code += `${indent}delay(300);\n`;
            code += `${indent}Serial.println("Connecting to Blynk Cloud...");\n`;
            code += `${indent}Blynk.config(BLYNK_AUTH_TOKEN, "blynk.cloud", 80);\n`;
            code += `${indent}if (!Blynk.connect(7000)) {\n`;
            code += `${indent}  Serial.println("Mencoba jalur kluster langsung (sgp1.blynk.cloud)...");\n`;
            code += `${indent}  Blynk.config(BLYNK_AUTH_TOKEN, "sgp1.blynk.cloud", 80);\n`;
            code += `${indent}  Blynk.connect(7000);\n`;
            code += `${indent}}\n`;
            code += `${indent}if (Blynk.connected()) {\n`;
            code += `${indent}  Serial.println("✓ Connected to Blynk! Status: ONLINE 🎉");\n`;
            code += `${indent}} else {\n`;
            code += `${indent}  Serial.println("Blynk connection pending (retrying in loop)...");\n`;
            code += `${indent}}\n`;
          }
        } else {
          code += `${indent}robot.wifi_connect(${ssid}, ${pass})\n`;
        }
      } else if (currentBlock.type === 'esp32_websocket_connect') {
        const hostBlock = currentBlock.getInputTargetBlock('HOST');
        const portBlock = currentBlock.getInputTargetBlock('PORT');
        const pathBlock = currentBlock.getInputTargetBlock('PATH');
        const host = hostBlock ? getBlockValue(hostBlock, lang) : '""';
        const port = portBlock ? getBlockValue(portBlock, lang) : '80';
        const path = pathBlock ? getBlockValue(pathBlock, lang) : '"/"';
        if (lang === 'arduino') {
          code += `${indent}String _ws_host = ${host};\n`;
          code += `${indent}bool _ws_ssl = String(${port}) == "443" || _ws_host.startsWith("wss://") || _ws_host.startsWith("https://");\n`;
          code += `${indent}_ws_host.replace("https://", ""); _ws_host.replace("http://", ""); _ws_host.replace("wss://", ""); _ws_host.replace("ws://", "");\n`;
          code += `${indent}int _slash = _ws_host.indexOf('/'); if (_slash >= 0) _ws_host = _ws_host.substring(0, _slash);\n`;
          code += `${indent}if (_ws_ssl) {\n`;
          code += `${indent}  webSocket.beginSSL(_ws_host.c_str(), ${port}, ${path});\n`;
          code += `${indent}} else {\n`;
          code += `${indent}  webSocket.begin(_ws_host.c_str(), ${port}, ${path});\n`;
          code += `${indent}}\n`;
          code += `${indent}webSocket.onEvent(webSocketEvent);\n`;
        } else {
          code += `${indent}robot.websocket_connect(${host}, ${port}, ${path})\n`;
        }
      } else if (currentBlock.type === 'esp32_websocket_loop') {
        if (lang === 'arduino') {
          code += `${indent}webSocket.loop();\n`;
        } else {
          code += `${indent}robot.websocket_loop()\n`;
        }
      } else if (currentBlock.type === 'esp32_websocket_send') {
        const textBlock = currentBlock.getInputTargetBlock('TEXT');
        const text = textBlock ? getBlockValue(textBlock, lang) : '""';
        if (lang === 'arduino') {
          code += `${indent}webSocket.sendTXT(${text});\n`;
        } else {
          code += `${indent}robot.websocket_send(${text})\n`;
        }
      } else if (currentBlock.type === 'blynk_config') {
        // Rendered at top of file before Blynk includes
        code += '';
      } else if (currentBlock.type === 'blynk_begin') {
        const authBlock = currentBlock.getInputTargetBlock('AUTH');
        const ssidBlock = currentBlock.getInputTargetBlock('SSID');
        const passBlock = currentBlock.getInputTargetBlock('PASS');
        const ws = currentBlock.workspace || workspaceRef.current;
        const hasBlynkConfig = ws ? ws.getBlocksByType('blynk_config').some((b: any) => isBlockActive(b)) : false;
        let auth = authBlock ? getBlockValue(authBlock, lang) : 'BLYNK_AUTH_TOKEN';
        if (hasBlynkConfig || auth === '""' || auth === '"YourAuthToken"' || auth === '"BLYNK_AUTH_TOKEN"' || auth === 'BLYNK_AUTH_TOKEN') {
          if (lang === 'arduino') {
            auth = 'BLYNK_AUTH_TOKEN';
          }
        }
        let ssid = ssidBlock ? getBlockValue(ssidBlock, lang) : '""';
        if (!ssid) {
          ssid = '""';
        }
        let pass = passBlock ? getBlockValue(passBlock, lang) : '""';
        if (!pass) {
          pass = '""';
        }
        if (lang === 'arduino') {
          code += `${indent}WiFi.mode(WIFI_STA);\n`;
          code += `${indent}WiFi.begin(${ssid}, ${pass});\n`;
          code += `${indent}int _wifi_retry = 0;\n`;
          code += `${indent}while ((WiFi.status() != WL_CONNECTED || WiFi.localIP() == IPAddress(0, 0, 0, 0)) && _wifi_retry < 60) {\n`;
          code += `${indent}  delay(500);\n`;
          code += `${indent}  Serial.print(".");\n`;
          code += `${indent}  _wifi_retry++;\n`;
          code += `${indent}}\n`;
          code += `${indent}int _gw_timeout = 0;\n`;
          code += `${indent}while (WiFi.gatewayIP() == IPAddress(0, 0, 0, 0) && _gw_timeout < 40) {\n`;
          code += `${indent}  delay(100);\n`;
          code += `${indent}  _gw_timeout++;\n`;
          code += `${indent}}\n`;
          code += `${indent}Serial.println("\\nConnected to WiFi!");\n`;
          code += `${indent}Serial.print("IP: ");\n`;
          code += `${indent}Serial.println(WiFi.localIP());\n`;
          code += `${indent}Serial.print("Gateway: ");\n`;
          code += `${indent}Serial.println(WiFi.gatewayIP());\n`;
          code += `${indent}delay(300);\n`;
          code += `${indent}Serial.println("Connecting to Blynk Cloud...");\n`;
          code += `${indent}Blynk.config(${auth}, "blynk.cloud", 80);\n`;
          code += `${indent}if (!Blynk.connect(7000)) {\n`;
          code += `${indent}  Serial.println("Mencoba jalur kluster langsung (sgp1.blynk.cloud)...");\n`;
          code += `${indent}  Blynk.config(${auth}, "sgp1.blynk.cloud", 80);\n`;
          code += `${indent}  Blynk.connect(7000);\n`;
          code += `${indent}}\n`;
          code += `${indent}if (Blynk.connected()) {\n`;
          code += `${indent}  Serial.println("✓ Connected to Blynk! Status: ONLINE 🎉");\n`;
          code += `${indent}} else {\n`;
          code += `${indent}  Serial.println("Blynk connection pending (retrying in loop)...");\n`;
          code += `${indent}}\n`;
        } else {
          code += `${indent}robot.blynk_begin(${auth}, ${ssid}, ${pass})\n`;
        }
      } else if (currentBlock.type === 'blynk_run') {
        if (lang === 'arduino') {
          code += `${indent}static bool _blynkWasConnected = false;\n`;
          code += `${indent}if (Blynk.connected()) {\n`;
          code += `${indent}  if (!_blynkWasConnected) {\n`;
          code += `${indent}    _blynkWasConnected = true;\n`;
          code += `${indent}    Serial.println("✓ Connected to Blynk! Status: ONLINE 🎉");\n`;
          code += `${indent}  }\n`;
          code += `${indent}  Blynk.run();\n`;
          code += `${indent}} else {\n`;
          code += `${indent}  if (_blynkWasConnected) {\n`;
          code += `${indent}    _blynkWasConnected = false;\n`;
          code += `${indent}    Serial.println("⚠️ Blynk terputus, mencoba menyambung kembali...");\n`;
          code += `${indent}  }\n`;
          code += `${indent}  if (WiFi.status() == WL_CONNECTED) {\n`;
          code += `${indent}    static unsigned long _lastBlynkRetry = 0;\n`;
          code += `${indent}    if (millis() - _lastBlynkRetry > 4000) {\n`;
          code += `${indent}      _lastBlynkRetry = millis();\n`;
          code += `${indent}      if (!Blynk.connect(3000)) {\n`;
          code += `${indent}        Blynk.config(BLYNK_AUTH_TOKEN, "sgp1.blynk.cloud", 80);\n`;
          code += `${indent}      }\n`;
          code += `${indent}    }\n`;
          code += `${indent}  }\n`;
          code += `${indent}}\n`;
        } else {
          code += `${indent}robot.blynk_run()\n`;
        }
      } else if (currentBlock.type === 'blynk_virtual_write') {
        const vpin = currentBlock.getFieldValue('VPIN') || 'V0';
        const valBlock = currentBlock.getInputTargetBlock('VALUE');
        const val = valBlock ? getBlockValue(valBlock, lang) : '0';
        if (lang === 'arduino') {
          code += `${indent}Blynk.virtualWrite(${vpin}, ${val});\n`;
        } else {
          code += `${indent}robot.blynk_virtual_write("${vpin}", ${val})\n`;
        }
      } else if (currentBlock.type === 'dht_init') {
        const pin = currentBlock.getFieldValue('PIN');
        const type = currentBlock.getFieldValue('TYPE');
        if (lang === 'arduino') {
          code += `${indent}dht.begin();\n`;
        } else {
          code += `${indent}robot.dht_init(${pin}, "${type}")\n`;
        }
      } else if (currentBlock.type === 'mpu6050_init') {
        if (lang === 'arduino') {
          code += `${indent}if (!mpu.begin()) {\n`;
          code += `${indent}  Serial.println("Failed to find MPU6050 chip");\n`;
          code += `${indent}}\n`;
        } else {
          code += `${indent}robot.mpu_init()\n`;
        }
      } else if (
        !currentBlock.type.startsWith('custom_') && (currentBlock.type === 'lib_rfid_begin' ||
        currentBlock.type.toLowerCase().includes('rfid') || 
        currentBlock.type.toLowerCase().includes('pn532') || 
        currentBlock.type.toLowerCase().includes('nfc') ||
        currentBlock.type.toLowerCase().includes('mfrc522'))
      ) {
        const cType = currentBlock.type.toLowerCase();
        if (cType.includes('halt')) {
          if (lang === 'arduino') {
            code += `${indent}// RFID Halt\n`;
          } else {
            code += `${indent}# RFID Halt\n`;
          }
        } else if (cType.includes('print_uid') || cType.includes('print')) {
          if (lang === 'arduino') {
            code += `${indent}String cardUID = getRFIDUID();\n`;
            code += `${indent}if (cardUID != "") {\n`;
            code += `${indent}  if (!cardPresent) {\n`;
            code += `${indent}    cardPresent = true;\n`;
            code += `${indent}    Serial.println("==========================================");\n`;
            code += `${indent}    Serial.println("CARD DETECTED");\n`;
            code += `${indent}    Serial.print("UID : ");\n`;
            code += `${indent}    Serial.println(cardUID);\n`;
            code += `${indent}    Serial.println("==========================================");\n`;
            code += `${indent}  }\n`;
            code += `${indent}} else {\n`;
            code += `${indent}  if (cardPresent) {\n`;
            code += `${indent}    Serial.println("Card Removed. Waiting for next card...");\n`;
            code += `${indent}    cardPresent = false;\n`;
            code += `${indent}  }\n`;
            code += `${indent}}\n`;
            code += `${indent}delay(100);\n`;
          } else {
            code += `${indent}robot.rfid_print_uid()\n`;
          }
        } else if (cType.includes('read')) {
          if (lang === 'arduino') {
            code += `${indent}Serial.println(getRFIDUID());\n`;
          } else {
            code += `${indent}robot.rfid_read()\n`;
          }
        } else if (cType.includes('iscard') || cType.includes('present')) {
          if (lang === 'arduino') {
            code += `${indent}(getRFIDUID() != "");\n`;
          } else {
            code += `${indent}robot.rfid_is_card()\n`;
          }
        } else {
          let sda = currentBlock.getField('SDA') ? currentBlock.getFieldValue('SDA') : null;
          let scl = currentBlock.getField('SCL') ? currentBlock.getFieldValue('SCL') : null;
          let irq = '2';
          let rst = '3';
          try {
            irq = currentBlock.getFieldValue('IRQ') || currentBlock.getFieldValue('PIN') || '2';
            rst = currentBlock.getFieldValue('RESET') || currentBlock.getFieldValue('RST') || '3';
          } catch (_) {}

          const currentBoardStr = (boardRef.current || board || '').toLowerCase();
          const isEsp32Board = currentBoardStr.includes('esp32');
          const isUnoBoard = currentBoardStr.includes('uno') || currentBoardStr.includes('nano') || currentBoardStr.includes('avr');
          const isEsp8266Board = currentBoardStr.includes('esp8266') || currentBoardStr.includes('nodemcu');
          
          if (!sda && (cType.includes('begin') || cType.includes('init'))) {
            sda = isEsp32Board ? '21' : (isUnoBoard ? 'A4' : 'D2');
          }
          if (!scl && (cType.includes('begin') || cType.includes('init'))) {
            scl = isEsp32Board ? '22' : (isUnoBoard ? 'A5' : 'D1');
          }
          if (isEsp32Board && sda === 'D2') sda = '21';
          if (isEsp32Board && scl === 'D1') scl = '22';
          if (isUnoBoard && sda === 'D2') sda = 'A4';
          if (isUnoBoard && scl === 'D1') scl = 'A5';

          if (isEsp8266Board && sda && /^\d+$/.test(sda)) sda = `D${sda}`;
          if (isEsp8266Board && scl && /^\d+$/.test(scl)) scl = `D${scl}`;
          if (isEsp8266Board && /^\d+$/.test(irq)) irq = `D${irq}`;
          if (isEsp8266Board && /^\d+$/.test(rst)) rst = `D${rst}`;

          if (lang === 'arduino') {
            if (sda && scl) {
              code += `${indent}#if defined(ESP32) || defined(ESP8266)\n`;
              code += `${indent}Wire.begin(SDA_PIN, SCL_PIN);\n`;
              code += `${indent}#else\n`;
              code += `${indent}Wire.begin();\n`;
              code += `${indent}#endif\n`;
              code += `${indent}Wire.setClock(100000);\n`;
              code += `${indent}delay(100);\n\n`;
              code += `${indent}Serial.println("Initializing PN532...");\n`;
              code += `${indent}nfc.begin();\n\n`;
              code += `${indent}uint32_t versiondata = nfc.getFirmwareVersion();\n`;
              code += `${indent}if (!versiondata) {\n`;
              code += `${indent}  Serial.println("ERROR : PN532 NOT DETECTED (Periksa DIP Switch = I2C & Wiring SDA/SCL)");\n`;
              code += `${indent}  while (1) { delay(500); }\n`;
              code += `${indent}}\n\n`;
              code += `${indent}Serial.println("PN532 Successfully Detected");\n`;
              code += `${indent}Serial.print("Chip : PN5");\n`;
              code += `${indent}Serial.println((versiondata >> 24) & 0xFF, HEX);\n`;
              code += `${indent}nfc.SAMConfig();\n`;
              code += `${indent}nfc.setPassiveActivationRetries(0x02);\n`;
              code += `${indent}Serial.println("NFC MODULE IS READY");\n`;
            } else {
              code += `${indent}nfc.begin();\n`;
              code += `${indent}uint32_t versiondata = nfc.getFirmwareVersion();\n`;
              code += `${indent}if (versiondata) {\n`;
              code += `${indent}  nfc.SAMConfig();\n`;
              code += `${indent}  nfc.setPassiveActivationRetries(0x02);\n`;
              code += `${indent}}\n`;
            }
          } else {
            code += `${indent}robot.rfid_begin("${sda || '21'}", "${scl || '22'}")\n`;
          }
        }
      } else if (currentBlock.type === 'lib_display_begin') {
        if (lang === 'arduino') {
          code += `${indent}lcd.init();\n${indent}lcd.backlight();\n`;
        } else {
          code += `${indent}robot.display_begin()\n`;
        }
      } else if (currentBlock.type === 'lib_display_clear') {
        if (lang === 'arduino') {
          code += `${indent}lcd.clear();\n`;
        } else {
          code += `${indent}robot.display_clear()\n`;
        }
      } else if (currentBlock.type === 'lib_display_print') {
        const textBlock = currentBlock.getInputTargetBlock('TEXT');
        const valStr = textBlock ? getBlockValue(textBlock, lang) : '"Hello"';
        if (lang === 'arduino') {
          code += `${indent}lcd.print(${valStr});\n`;
        } else {
          code += `${indent}robot.display_print(${valStr})\n`;
        }
      } else if (currentBlock.type === 'lib_display_setcursor') {
        const x = currentBlock.getFieldValue('X') || 0;
        const y = currentBlock.getFieldValue('Y') || 0;
        if (lang === 'arduino') {
          code += `${indent}lcd.setCursor(${x}, ${y});\n`;
        } else {
          code += `${indent}robot.display_setcursor(${x}, ${y})\n`;
        }
      } else if (currentBlock.type === 'lib_fastled_begin') {
        const pin = currentBlock.getFieldValue('PIN') || 5;
        const num = currentBlock.getFieldValue('NUM') || 60;
        if (lang === 'arduino') {
          code += `${indent}FastLED.addLeds<WS2812, ${pin}, GRB>(leds, ${num});\n`;
        } else {
          code += `${indent}robot.fastled_begin(${pin}, ${num})\n`;
        }
      } else if (currentBlock.type === 'lib_fastled_show') {
        if (lang === 'arduino') {
          code += `${indent}FastLED.show();\n`;
        } else {
          code += `${indent}robot.fastled_show()\n`;
        }
      } else if (currentBlock.type === 'lib_fastled_setrgb') {
        const idx = currentBlock.getFieldValue('IDX') || 0;
        const r = currentBlock.getFieldValue('R') || 255;
        const g = currentBlock.getFieldValue('G') || 0;
        const b = currentBlock.getFieldValue('B') || 0;
        if (lang === 'arduino') {
          code += `${indent}leds[${idx}] = CRGB(${r}, ${g}, ${b});\n`;
        } else {
          code += `${indent}robot.fastled_setrgb(${idx}, ${r}, ${g}, ${b})\n`;
        }
      } else if (currentBlock.type === 'lib_fastled_brightness') {
        const val = currentBlock.getFieldValue('VAL') || 128;
        if (lang === 'arduino') {
          code += `${indent}FastLED.setBrightness(${val});\n`;
        } else {
          code += `${indent}robot.fastled_brightness(${val})\n`;
        }
      } else if (currentBlock.type === 'lib_stepper_begin') {
        const spd = currentBlock.getFieldValue('STEPS') || 200;
        if (lang === 'arduino') {
          code += `${indent}stepper.setSpeed(100);\n`;
        } else {
          code += `${indent}robot.stepper_begin(${spd})\n`;
        }
      } else if (currentBlock.type === 'lib_stepper_setspeed') {
        const spd = currentBlock.getFieldValue('SPD') || 100;
        if (lang === 'arduino') {
          code += `${indent}stepper.setSpeed(${spd});\n`;
        } else {
          code += `${indent}robot.stepper_setspeed(${spd})\n`;
        }
      } else if (currentBlock.type === 'lib_stepper_step') {
        const n = currentBlock.getFieldValue('N') || 100;
        if (lang === 'arduino') {
          code += `${indent}stepper.step(${n});\n`;
        } else {
          code += `${indent}robot.stepper_step(${n})\n`;
        }
      } else if (currentBlock.type === 'lib_sd_begin') {
        const pin = currentBlock.getFieldValue('PIN') || 5;
        if (lang === 'arduino') {
          code += `${indent}SD.begin(${pin});\n`;
        } else {
          code += `${indent}robot.sd_begin(${pin})\n`;
        }
      } else if (currentBlock.type === 'lib_sd_open') {
        const nameBlock = currentBlock.getInputTargetBlock('NAME');
        const name = nameBlock ? getBlockValue(nameBlock, lang) : '"test.txt"';
        if (lang === 'arduino') {
          code += `${indent}myFile = SD.open(${name}, FILE_WRITE);\n`;
        } else {
          code += `${indent}robot.sd_open(${name})\n`;
        }
      } else if (currentBlock.type === 'lib_sd_write') {
        const dataBlock = currentBlock.getInputTargetBlock('DATA');
        const data = dataBlock ? getBlockValue(dataBlock, lang) : '"data"';
        if (lang === 'arduino') {
          code += `${indent}if (myFile) { myFile.println(${data}); }\n`;
        } else {
          code += `${indent}robot.sd_write(${data})\n`;
        }
      } else if (currentBlock.type === 'lib_sd_close') {
        if (lang === 'arduino') {
          code += `${indent}if (myFile) { myFile.close(); }\n`;
        } else {
          code += `${indent}robot.sd_close()\n`;
        }
      } else if (currentBlock.type === 'lib_bme_begin') {
        if (lang === 'arduino') {
          code += `${indent}bme.begin(0x76);\n`;
        } else {
          code += `${indent}robot.bme_begin()\n`;
        }
      } else if (currentBlock.type === 'lib_gps_begin') {
        const baud = currentBlock.getFieldValue('BAUD') || 9600;
        if (lang === 'arduino') {
          code += `${indent}ss.begin(${baud});\n`;
        } else {
          code += `${indent}robot.gps_begin(${baud})\n`;
        }
      } else if (currentBlock.type === 'lib_keypad_begin') {
        if (lang === 'arduino') {
          code += `${indent}// Keypad Initialized\n`;
        } else {
          code += `${indent}robot.keypad_begin()\n`;
        }
      } else if (currentBlock.type === 'arduino_define_pin') {
        const pinName = currentBlock.getFieldValue('PIN_NAME') || 'PIN_LED';
        const pinNum = currentBlock.getFieldValue('PIN_NUM') || '2';
        if (lang === 'arduino') {
          // #define is already emitted globally at the top of the sketch
        } else {
          code += `${indent}${pinName} = ${pinNum}\n`;
        }
      } else if (currentBlock.type === 'arduino_define_const') {
        const name = currentBlock.getFieldValue('NAME') || 'MY_CONST';
        const val = currentBlock.getFieldValue('VALUE') || '100';
        if (lang === 'arduino') {
          // #define is already emitted globally at the top of the sketch
        } else {
          code += `${indent}${name} = ${val}\n`;
        }
      } else if (currentBlock.type === 'arduino_pin_mode') {
        const pin = currentBlock.getFieldValue('PIN') || '2';
        const mode = currentBlock.getFieldValue('MODE') || 'OUTPUT';
        if (lang === 'arduino') {
          code += `${indent}pinMode(${pin}, ${mode});\n`;
        } else {
          code += `${indent}pin${pin} = machine.Pin(${pin}, machine.Pin.${mode})\n`;
        }
      } else if (currentBlock.type === 'custom_library_init') {
        const inst = currentBlock.getFieldValue('INSTANCE') || 'customLib';
        if (lang === 'arduino') {
          code += `${indent}// Objek ${inst} diinisialisasi\n`;
        } else {
          code += `${indent}# Objek ${inst} diinisialisasi\n`;
        }
      } else if (currentBlock.type === 'custom_library_call') {
        const inst = currentBlock.getFieldValue('INSTANCE') || 'customLib';
        const method = currentBlock.getFieldValue('METHOD') || 'update';
        const paramField = currentBlock.getFieldValue('PARAM') || '';
        const paramBlock = currentBlock.getInputTargetBlock('PARAM_VAL');
        const paramVal = paramBlock ? getBlockValue(paramBlock, lang) : paramField;
        const sep = (inst.includes('::') || (/^[A-Z]/.test(inst) && !inst.startsWith('my'))) ? '::' : '.';
        if (lang === 'arduino') {
          code += `${indent}${inst}${sep}${method}(${paramVal});\n`;
        } else {
          code += `${indent}robot.custom_lib_call("${inst}", "${method}", "${String(paramVal || '').replace(/"/g, '\\"')}")\n`;
        }
      } else if (currentBlock.type.startsWith('custom_')) {
        const typeStr = currentBlock.type;
        const libSafe = typeStr.replace(/^custom_/, '').replace(/_(define_pin|set_pin|attach_pin|begin|begin_pin|init_pin|read|read_func|call_val|status|write|print|call|update|reset|def_.*|const_.*|m_.*)$/, '');

        if ((Blockly.Blocks[typeStr] as any)?._libMeta?.methodName) {
          const meta = (Blockly.Blocks[typeStr] as any)._libMeta;
          const inst = meta.instName || libSafe;
          const mName = meta.methodName;
          const params: string[] = [];
          if (meta.params && meta.params.length === 1) {
            const pBlock = currentBlock.getInputTargetBlock('PARAM');
            const pField = currentBlock.getFieldValue('PIN') || currentBlock.getFieldValue('PARAM');
            params.push(pBlock ? getBlockValue(pBlock, lang) : (pField ?? ''));
          } else if (meta.params && meta.params.length > 1) {
            const methodBlock = currentBlock;
            meta.params.forEach((_: any, idx: number) => {
              const pBlock = methodBlock.getInputTargetBlock(`PARAM${idx}`);
              const pField = methodBlock.getFieldValue(`PARAM${idx}`);
              params.push(pBlock ? getBlockValue(pBlock, lang) : (pField ?? ''));
            });
          }
          const cleanParams = params.filter(p => p !== '').join(', ');
          if (lang === 'arduino') {
            code += `${indent}${arduinoMethodCall(meta, inst, params)};\n`;
          } else {
            code += `${indent}robot.custom_lib_call("${inst}", "${mName}"${cleanParams ? `, "${cleanParams.replace(/"/g, '\\"')}"` : ''})\n`;
          }
        } else if (typeStr.endsWith('_define_pin')) {
          const pinName = currentBlock.getFieldValue('PIN_NAME') || `${libSafe.toUpperCase()}_PIN`;
          const pinNum = currentBlock.getFieldValue('PIN_NUM') || '2';
          if (lang === 'arduino') {
            code += `${indent}#define ${pinName} ${pinNum}\n`;
          } else {
            code += `${indent}${pinName} = ${pinNum}\n`;
          }
        } else if (typeStr.includes('_def_')) {
          const pinNum = currentBlock.getFieldValue('PIN_NUM') || '2';
          const macroName = typeStr.split('_def_')[1].toUpperCase();
          if (lang === 'arduino') {
            code += `${indent}#define ${macroName} ${pinNum}\n`;
          } else {
            code += `${indent}${macroName} = ${pinNum}\n`;
          }
        } else if (typeStr.includes('_const_')) {
          const val = currentBlock.getFieldValue('VAL') || '0';
          const macroName = typeStr.split('_const_')[1].toUpperCase();
          if (lang === 'arduino') {
            code += `${indent}#define ${macroName} ${val}\n`;
          } else {
            code += `${indent}${macroName} = ${val}\n`;
          }
        } else if (typeStr.endsWith('_set_pin')) {
          const pin = currentBlock.getFieldValue('PIN') || '2';
          const mode = currentBlock.getFieldValue('MODE') || 'OUTPUT';
          if (lang === 'arduino') {
            code += `${indent}${libSafe}.setPin(${pin}); // atau pinMode(${pin}, ${mode})\n`;
          } else {
            code += `${indent}${libSafe}_set_pin(${pin})\n`;
          }
        } else if (typeStr.endsWith('_attach_pin')) {
          const pin = currentBlock.getFieldValue('PIN') || '2';
          if (lang === 'arduino') {
            code += `${indent}${libSafe}.attach(${pin});\n`;
          } else {
            code += `${indent}${libSafe}_attach(${pin})\n`;
          }
        } else if (typeStr.endsWith('_begin')) {
          if (lang === 'arduino') {
            code += `${indent}${libSafe}.begin();\n`;
          } else {
            code += `${indent}${libSafe}_begin()\n`;
          }
        } else if (typeStr.endsWith('_begin_pin')) {
          const pin = currentBlock.getFieldValue('PIN') || '2';
          if (lang === 'arduino') {
            code += `${indent}${libSafe}.begin(${pin});\n`;
          } else {
            code += `${indent}${libSafe}_begin(${pin})\n`;
          }
        } else if (typeStr.endsWith('_init_pin')) {
          const pin = currentBlock.getFieldValue('PIN') || '2';
          if (lang === 'arduino') {
            code += `${indent}// Objek ${libSafe} terhubung ke pin ${pin}\n`;
          } else {
            code += `${indent}# Objek ${libSafe} terhubung ke pin ${pin}\n`;
          }
        } else if (typeStr.endsWith('_write')) {
          const valBlock = currentBlock.getInputTargetBlock('VAL');
          const valStr = valBlock ? getBlockValue(valBlock, lang) : '0';
          if (lang === 'arduino') {
            code += `${indent}${libSafe}.write(${valStr});\n`;
          } else {
            code += `${indent}${libSafe}_write(${valStr})\n`;
          }
        } else if (typeStr.endsWith('_update')) {
          if (lang === 'arduino') {
            code += `${indent}${libSafe}.update();\n`;
          } else {
            code += `${indent}${libSafe}_update()\n`;
          }
        } else if (typeStr.endsWith('_reset')) {
          const act = currentBlock.getFieldValue('ACTION') || 'reset';
          if (lang === 'arduino') {
            code += `${indent}${libSafe}.${act}();\n`;
          } else {
            code += `${indent}${libSafe}_${act}()\n`;
          }
        } else if (typeStr.endsWith('_print')) {
          const dataBlock = currentBlock.getInputTargetBlock('DATA');
          const dataVal = dataBlock ? getBlockValue(dataBlock, lang) : '""';
          if (lang === 'arduino') {
            const printFn = libSafe.toLowerCase().includes('lcd') ? 'print' : 'println';
            code += `${indent}${libSafe}.${printFn}(${dataVal});\n`;
          } else {
            code += `${indent}print(${dataVal})\n`;
          }
        } else if (typeStr.endsWith('_call')) {
          const method = currentBlock.getFieldValue('METHOD') || 'update';
          const paramField = currentBlock.getFieldValue('PARAM') || '';
          const paramBlock = currentBlock.getInputTargetBlock('PARAM');
          const paramVal = paramBlock ? getBlockValue(paramBlock, lang) : paramField;
          if (lang === 'arduino') {
            code += `${indent}${libSafe}.${method}(${paramVal});\n`;
          } else {
            code += `${indent}${libSafe}_${method}(${paramVal})\n`;
          }
        } else if (typeStr.includes('_m_')) {
          const methodName = typeStr.split('_m_')[1];
          if (lang === 'arduino') {
            code += `${indent}${libSafe}.${methodName}();\n`;
          } else {
            code += `${indent}${libSafe}_${methodName}()\n`;
          }
        } else if (typeStr.endsWith('_init')) {
          if (lang === 'arduino') {
            code += `${indent}// Objek ${libSafe} siap digunakan\n`;
          } else {
            code += `${indent}# Objek ${libSafe} siap digunakan\n`;
          }

        } else {
          if (lang === 'arduino') {
            code += `${indent}// Custom library statement\n`;
          } else {
            code += `${indent}pass # Custom library statement\n`;
          }
        }
      } else if (currentBlock.type === 'neopixel_init') {
        const pin = currentBlock.getFieldValue('PIN');
        const num = currentBlock.getFieldValue('NUM');
        if (lang === 'arduino') {
          code += `${indent}pixels.begin();\n`;
        } else {
          code += `${indent}robot.neopixel_init(${pin}, ${num})\n`;
        }
      } else if (currentBlock.type === 'neopixel_set_color') {
        const idxBlock = currentBlock.getInputTargetBlock('INDEX');
        const rBlock = currentBlock.getInputTargetBlock('R');
        const gBlock = currentBlock.getInputTargetBlock('G');
        const bBlock = currentBlock.getInputTargetBlock('B');
        const idx = idxBlock ? getBlockValue(idxBlock, lang) : '0';
        const r = rBlock ? getBlockValue(rBlock, lang) : '255';
        const g = gBlock ? getBlockValue(gBlock, lang) : '0';
        const b = bBlock ? getBlockValue(bBlock, lang) : '0';
        if (lang === 'arduino') {
          code += `${indent}pixels.setPixelColor(${idx}, pixels.Color(${r}, ${g}, ${b}));\n`;
        } else {
          code += `${indent}robot.neopixel_set_color(${idx}, ${r}, ${g}, ${b})\n`;
        }
      } else if (currentBlock.type === 'neopixel_show') {
        if (lang === 'arduino') {
          code += `${indent}pixels.show();\n`;
        } else {
          code += `${indent}robot.neopixel_show()\n`;
        }
      } else if (currentBlock.type === 'mqtt_init') {
        if (lang === 'arduino') {
          code += `${indent}// client initialized globally\n`;
        } else {
          code += `${indent}robot.mqtt_init()\n`;
        }
      } else if (currentBlock.type === 'mqtt_publish') {
        const topicBlock = currentBlock.getInputTargetBlock('TOPIC');
        const msgBlock = currentBlock.getInputTargetBlock('MSG');
        const topic = topicBlock ? getBlockValue(topicBlock, lang) : '"topic"';
        const msg = msgBlock ? getBlockValue(msgBlock, lang) : '"msg"';
        if (lang === 'arduino') {
          code += `${indent}client.publish(${topic}, ${msg});\n`;
        } else {
          code += `${indent}robot.mqtt_publish(${topic}, ${msg})\n`;
        }
      } else if (currentBlock.type === 'mqtt_subscribe') {
        const topicBlock = currentBlock.getInputTargetBlock('TOPIC');
        const topic = topicBlock ? getBlockValue(topicBlock, lang) : '"topic"';
        if (lang === 'arduino') {
          code += `${indent}client.subscribe(${topic});\n`;
        } else {
          code += `${indent}robot.mqtt_subscribe(${topic})\n`;
        }
      } else if (currentBlock.type === 'esp32_bluetooth_begin') {
        const nameBlock = currentBlock.getInputTargetBlock('NAME');
        const btName = nameBlock ? getBlockValue(nameBlock, lang) : '"ESP32_BT"';
        if (lang === 'arduino') {
          code += `${indent}SerialBT.begin(${btName});\n`;
        } else {
          code += `${indent}robot.bluetooth_begin(${btName})\n`;
        }
      } else if (currentBlock.type === 'esp32_bluetooth_write') {
        const dataBlock = currentBlock.getInputTargetBlock('DATA');
        const dataVal = dataBlock ? getBlockValue(dataBlock, lang) : '0';
        if (lang === 'arduino') {
          code += `${indent}SerialBT.write(${dataVal});\n`;
        } else {
          code += `${indent}robot.bluetooth_write(${dataVal})\n`;
        }
      } else if (currentBlock.type === 'variables_set') {
        const varName = currentBlock.getField('VAR')?.getText() || 'x';
        const valBlock = currentBlock.getInputTargetBlock('VALUE');
        const valStr = valBlock ? getBlockValue(valBlock, lang) : '0';
        if (lang === 'arduino') {
          const isStrVar = getStringVariableNames(currentBlock.workspace).has(varName);
          const rhs = isStrVar && valBlock && !isStringOutputBlock(valBlock) && !/^String\s*\(/.test(valStr.trim())
            ? `String(${valStr})`
            : valStr;
          code += `${indent}${varName} = ${rhs};\n`;
        } else {
          code += `${indent}${varName} = ${valStr}\n`;
        }
      } else if (currentBlock.type === 'controls_repeat_ext') {
        const timesBlock = currentBlock.getInputTargetBlock('TIMES');
        const times = timesBlock ? getBlockValue(timesBlock, lang) : '10';
        const doBlock = currentBlock.getInputTargetBlock('DO');
        if (lang === 'arduino') {
          code += `${indent}for (int i = 0; i < ${times}; i++) {\n`;
          if (doBlock) {
            code += generateBlockCode(doBlock, indent + '  ', 'arduino');
          }
          code += `${indent}}\n`;
        } else {
          code += `${indent}for i in range(${times}):\n`;
          if (doBlock) {
            code += generateBlockCode(doBlock, indent + '    ', 'python');
          } else {
            code += `${indent}    pass\n`;
          }
        }
      } else if (currentBlock.type === 'controls_whileUntil') {
        const mode = currentBlock.getFieldValue('MODE') || 'WHILE';
        const condBlock = currentBlock.getInputTargetBlock('BOOL');
        const cond = condBlock ? getBlockValue(condBlock, lang) : (lang === 'arduino' ? 'true' : 'True');
        const doBlock = currentBlock.getInputTargetBlock('DO');
        if (lang === 'arduino') {
          if (mode === 'WHILE') {
            code += `${indent}while (${cond}) {\n`;
          } else {
            code += `${indent}while (!(${cond})) {\n`;
          }
          if (doBlock) {
            code += generateBlockCode(doBlock, indent + '  ', 'arduino');
          }
          code += `${indent}}\n`;
        } else {
          if (mode === 'WHILE') {
            code += `${indent}while ${cond}:\n`;
          } else {
            code += `${indent}while not ${cond}:\n`;
          }
          if (doBlock) {
            code += generateBlockCode(doBlock, indent + '    ', 'python');
          } else {
            code += `${indent}    pass\n`;
          }
        }
      } else if (currentBlock.type === 'controls_for') {
        const varName = currentBlock.getField('VAR')?.getText() || 'i';
        const fromBlock = currentBlock.getInputTargetBlock('FROM');
        const toBlock = currentBlock.getInputTargetBlock('TO');
        const byBlock = currentBlock.getInputTargetBlock('BY');
        const fromVal = fromBlock ? getBlockValue(fromBlock, lang) : '1';
        const toVal = toBlock ? getBlockValue(toBlock, lang) : '10';
        const byVal = byBlock ? getBlockValue(byBlock, lang) : '1';
        const doBlock = currentBlock.getInputTargetBlock('DO');
        if (lang === 'arduino') {
          code += `${indent}for (int ${varName} = ${fromVal}; ${varName} <= ${toVal}; ${varName} += ${byVal}) {\n`;
          if (doBlock) {
            code += generateBlockCode(doBlock, indent + '  ', 'arduino');
          }
          code += `${indent}}\n`;
        } else {
          code += `${indent}for ${varName} in range(${fromVal}, ${toVal} + 1, ${byVal}):\n`;
          if (doBlock) {
            code += generateBlockCode(doBlock, indent + '    ', 'python');
          } else {
            code += `${indent}    pass\n`;
          }
        }
      } else if (currentBlock.type === 'raw_code') {
        const raw = (currentBlock.getFieldValue('CODE') || '').trim();
        if (lang === 'arduino') {
          const semi = raw.endsWith(';') || raw.endsWith('}') || raw.startsWith('#') || raw.startsWith('//') ? '' : ';';
          code += `${indent}${raw}${semi}\n`;
        } else {
          code += `${indent}${raw}\n`;
        }
      } else if (currentBlock.type === 'raw_statement') {
        const raw = currentBlock.getFieldValue('CODE');
        code += `${indent}${raw}\n`;
        const doBlock = currentBlock.getInputTargetBlock('STACK');
        if (doBlock) {
          code += generateBlockCode(doBlock, indent + '    ', 'python');
        } else {
          code += `${indent}    pass\n`;
        }
      }
      
      // Microbit E-Learning Statements
      else if (currentBlock.type === 'basic_on_start') {
        const handlerBlock = currentBlock.getInputTargetBlock('HANDLER');
        const handlerCode = handlerBlock ? generateBlockCode(handlerBlock, indent, lang) : '';
        if (lang === 'arduino') {
          code += `${indent}// saat mulai\n${handlerCode}`;
        } else {
          code += `${indent}# saat mulai\n${handlerCode}`;
        }
      } else if (currentBlock.type === 'basic_forever') {
        const handlerBlock = currentBlock.getInputTargetBlock('HANDLER');
        const handlerCode = handlerBlock ? generateBlockCode(handlerBlock, indent + '    ', lang) : `${indent}    pass\n`;
        if (lang === 'arduino') {
          code += `${indent}// selamanya\n${handlerCode}`;
        } else {
          code += `${indent}while True:\n${handlerCode}`;
        }
      } else if (currentBlock.type === 'basic_show_string') {
        const valBlock = currentBlock.getInputTargetBlock('TEXT');
        const val = valBlock ? getBlockValue(valBlock, lang) : '""';
        if (lang === 'arduino') {
          code += `${indent}Microbit.showString(${val});\n`;
        } else {
          code += `${indent}display.scroll(${val})\n`;
        }
      } else if (currentBlock.type === 'basic_show_number') {
        const valBlock = currentBlock.getInputTargetBlock('NUMBER');
        const val = valBlock ? getBlockValue(valBlock, lang) : '0';
        if (lang === 'arduino') {
          code += `${indent}Microbit.showNumber(${val});\n`;
        } else {
          code += `${indent}display.scroll(str(${val}))\n`;
        }
      } else if (currentBlock.type === 'basic_show_leds') {
        if (lang === 'arduino') {
          code += `${indent}// tampilkan LED\n`;
        } else {
          const gridRows: string[] = [];
          for (let r = 0; r < 5; r++) {
            let rowVal = '';
            for (let c = 0; c < 5; c++) {
              rowVal += currentBlock.getFieldValue(`LED${c}${r}`) === 'TRUE' ? '9' : '0';
            }
            gridRows.push(rowVal);
          }
          const imgStr = gridRows.join(':');
          code += `${indent}display.show(Image("${imgStr}"))\n`;
        }
      } else if (currentBlock.type === 'basic_show_icon') {
        const icon = currentBlock.getFieldValue('ICON');
        if (lang === 'arduino') {
          code += `${indent}Microbit.showIcon("${icon}");\n`;
        } else {
          code += `${indent}display.show(Image.${icon.toUpperCase()})\n`;
        }
      } else if (lang === 'python' && currentBlock.type === 'mb_image_show') {
        const image = currentBlock.getInputTargetBlock('IMAGE');
        code += `${indent}${image ? `display.show(${getBlockValue(image, lang)})` : 'display.clear()'}\n`;
      } else if (lang === 'python' && currentBlock.type === 'mb_led_toggle') {
        const point = `${currentBlock.getFieldValue('X')}, ${currentBlock.getFieldValue('Y')}`;
        code += `${indent}display.set_pixel(${point}, 0 if display.get_pixel(${point}) else 9)\n`;
      } else if (lang === 'python' && currentBlock.type === 'mb_led_brightness') {
        code += `${indent}display.set_pixel(${currentBlock.getFieldValue('X')}, ${currentBlock.getFieldValue('Y')}, ${currentBlock.getFieldValue('LEVEL')})\n`;
      } else if (lang === 'python' && currentBlock.type === 'mb_control_reset') {
        code += `${indent}reset()\n`;
      } else if (lang === 'python' && ['mb_ext_python_statement', 'mb_ext_driver_method_statement'].includes(currentBlock.type)) {
        const module = String(currentBlock.getFieldValue('MODULE') ?? '').trim();
        const object = currentBlock.getInput('OBJECT')?.connection?.targetBlock();
        const target = object ? getBlockValue(object, lang) : validPythonIdentifier(module) ? `_robolab_lib_${module}` : '';
        const args = currentBlock.getInputTargetBlock('ARGS');
        const call = makeDriverCall(target, String(currentBlock.getFieldValue('FUNC')).trim(), args ? getBlockValue(args, lang) : null);
        code += `${indent}${call ?? 'pass'}\n`;
      } else if (lang === 'python' && currentBlock.type === 'mb_ext_lampbit_set') {
        code += `${indent}pin0.write_digital(${currentBlock.getFieldValue('STATE')})\n`;
      } else if (lang === 'python' && currentBlock.type === 'mb_ext_lampbit_set_deadband') {
        code += `${indent}_robolab_lampbit_deadband[0] = 1023 * ${currentBlock.getFieldValue('PERCENT')} / 100\n`;
      } else if (lang === 'python' && ['mb_ext_servo16_write', 'mb_ext_servo16_off'].includes(currentBlock.type)) {
        const channel = currentBlock.getFieldValue('CHANNEL');
        const angle = currentBlock.getInput('ANGLE')?.connection?.targetBlock();
        const value = currentBlock.type === 'mb_ext_servo16_off' ? 'None' : angle ? getBlockValue(angle, lang) : '90';
        code += `${indent}_robolab_servo16(${channel}, ${value})\n`;
      } else if (lang === 'python' && currentBlock.type === 'mb_ext_stopbit_set') {
        code += `${indent}pin${currentBlock.getFieldValue('PIN')}.write_digital(${currentBlock.getFieldValue('STATE')})\n`;
      } else if (lang === 'python' && currentBlock.type === 'mb_ext_stopbit_off') {
        code += [0, 1, 2].map(pin => `${indent}pin${pin}.write_digital(0)\n`).join('');
      } else if (lang === 'python' && currentBlock.type === 'mb_ext_compass_calibrate') {
        code += `${indent}compass.calibrate()\n`;
      } else if (lang === 'python' && currentBlock.type === 'mb_ext_speech_say') {
        const value = currentBlock.getInputTargetBlock('TEXT');
        code += `${indent}speech.say(str(${value ? getBlockValue(value, lang) : '"Hello!"'}))\n`;
      } else if (lang === 'python' && currentBlock.type === 'mb_ext_servo_stop') {
        code += `${indent}pin${currentBlock.getFieldValue('PIN')}.write_analog(0)\n`;
      } else if (lang === 'python' && currentBlock.type.startsWith('mb_ext_neo_')) {
        const pin = currentBlock.getFieldValue('PIN');
        const strip = `__robolab_pixels[${pin}]`;
        if (currentBlock.type === 'mb_ext_neo_init') {
          code += `${indent}${strip} = neopixel.NeoPixel(pin${pin}, ${currentBlock.getFieldValue('COUNT')})\n`;
        } else if (currentBlock.type === 'mb_ext_neo_set') {
          const index = currentBlock.getFieldValue('INDEX');
          const rgb = ['RED', 'GREEN', 'BLUE'].map(channel => currentBlock!.getFieldValue(channel));
          code += `${indent}if ${pin} in __robolab_pixels and ${index} < len(${strip}):\n${indent}    ${strip}[${index}] = (${rgb.join(', ')})\n`;
        } else {
          const method = currentBlock.type === 'mb_ext_neo_clear' ? 'clear' : 'show';
          code += `${indent}if ${pin} in __robolab_pixels:\n${indent}    ${strip}.${method}()\n`;
        }
      } else if (lang === 'python' && currentBlock.type.startsWith('mb_ext_log_')) {
        const label = JSON.stringify(currentBlock.getFieldValue('LABEL'));
        if (currentBlock.type === 'mb_ext_log_label') {
          code += `${indent}log.set_labels(${label})\n`;
        } else {
          const value = currentBlock.getInputTargetBlock('VALUE');
          code += `${indent}log.add({${label}: ${value ? getBlockValue(value, lang) : '0'}})\n`;
        }
      } else if (currentBlock.type === 'mb_led_plot' || currentBlock.type === 'mb_led_unplot') {
        if (lang === 'python') {
          code += `${indent}display.set_pixel(${currentBlock.getFieldValue('X')}, ${currentBlock.getFieldValue('Y')}, ${currentBlock.type === 'mb_led_plot' ? 9 : 0})\n`;
        }
      } else if (currentBlock.type === 'basic_clear_screen') {
        if (lang === 'arduino') {
          code += `${indent}Microbit.clearScreen();\n`;
        } else {
          code += `${indent}display.clear()\n`;
        }
      } else if (currentBlock.type === 'basic_pause') {
        const valBlock = currentBlock.getInputTargetBlock('MS');
        const val = valBlock ? getBlockValue(valBlock, lang) : '500';
        if (lang === 'arduino') {
          code += `${indent}delay(${val});\n`;
        } else if (board === 'BBC micro:bit') {
          // micro:bit: sleep() dari 'from microbit import *', argumen dalam MILIDETIK
          code += `${indent}sleep(${val})\n`;
        } else {
          // ESP32 / MicroPython: time.sleep() dalam DETIK
          code += `${indent}time.sleep(${parseFloat(val || '500') / 1000.0})\n`;
        }
      } else if (currentBlock.type === 'input_on_button_pressed') {
        const btn = currentBlock.getFieldValue('BUTTON');
        const handlerBlock = currentBlock.getInputTargetBlock('HANDLER');
        const handlerCode = handlerBlock ? generateBlockCode(handlerBlock, indent + '    ', lang) : `${indent}    pass\n`;
        if (lang === 'arduino') {
          code += `${indent}// ketika tombol ${btn} ditekan\n`;
        } else {
          code += `${indent}if button_${btn.toLowerCase()}.was_pressed():\n${handlerCode}`;
        }
      } else if (currentBlock.type === 'input_on_gesture') {
        const gesture = currentBlock.getFieldValue('GESTURE');
        const handlerBlock = currentBlock.getInputTargetBlock('HANDLER');
        const handlerCode = handlerBlock ? generateBlockCode(handlerBlock, indent + '    ', lang) : `${indent}    pass\n`;
        if (lang === 'arduino') {
          code += `${indent}// ketika ${gesture}\n`;
        } else {
          code += `${indent}if accelerometer.was_gesture("${gesture}"):\n${handlerCode}`;
        }
      } else if (currentBlock.type === 'music_play_tone') {
        const noteBlock = currentBlock.getInputTargetBlock('NOTE');
        const note = noteBlock ? getBlockValue(noteBlock, lang) : '440';
        const durBlock = currentBlock.getInputTargetBlock('DURATION');
        const dur = durBlock ? getBlockValue(durBlock, lang) : '500';
        if (lang === 'arduino') {
          code += `${indent}tone(PIN_BUZZER, ${note}, ${dur});\n`;
        } else {
          code += `${indent}music.pitch(int(${note}), int(${dur}))\n`;
        }
      } else if (currentBlock.type === 'music_ring_tone' || currentBlock.type === 'music_rest' || currentBlock.type === 'music_stop' || currentBlock.type === 'music_set_tempo') {
        if (lang === 'python') {
          const value = (name: string, fallback: string) => {
            const input = currentBlock?.getInputTargetBlock(name);
            return input ? getBlockValue(input, lang) : fallback;
          };
          if (currentBlock.type === 'music_ring_tone') code += `${indent}music.pitch(int(${value('NOTE', '440')}), -1, wait=False)\n`;
          if (currentBlock.type === 'music_rest') code += `${indent}music.stop()\n${indent}sleep(int(${value('DURATION', '500')}))\n`;
          if (currentBlock.type === 'music_stop') code += `${indent}music.stop()\n`;
          if (currentBlock.type === 'music_set_tempo') code += `${indent}music.set_tempo(bpm=max(1, int(${value('BPM', '120')})))\n`;
        }
      } else if (currentBlock.type === 'radio_set_group' || currentBlock.type === 'radio_send_string') {
        if (lang === 'python') {
          const group = currentBlock.type === 'radio_set_group';
          const input = currentBlock.getInputTargetBlock(group ? 'GROUP' : 'TEXT');
          const value = input ? getBlockValue(input, lang) : group ? '0' : '""';
          code += group ? `${indent}radio.config(group=int(${value}) & 255)\n` : `${indent}radio.send(str(${value}))\n`;
        }
      } else if (currentBlock.type === 'radio_send_number') {
        const numBlock = currentBlock.getInputTargetBlock('NUM');
        const num = numBlock ? getBlockValue(numBlock, lang) : '0';
        if (lang === 'arduino') {
          code += `${indent}Radio.sendNumber(${num});\n`;
        } else {
          code += `${indent}radio.send(str(${num}))\n`;
        }
      } else if (currentBlock.type.startsWith('mb_serial_') || ['mb_pin_pull', 'mb_pin_period', 'mb_servo_pulse'].includes(currentBlock.type)) {
        if (lang === 'python') {
          const input = currentBlock.getInputTargetBlock('VALUE');
          const labelInput = currentBlock.getInputTargetBlock('LABEL');
          const label = labelInput ? getBlockValue(labelInput, lang) : '"nilai"';
          const pin = `pin${currentBlock.getFieldValue('PIN')}`;
          const value = (fallback: string) => input ? getBlockValue(input, lang) : fallback;
          switch (currentBlock.type) {
            case 'mb_serial_line': code += `${indent}print(${value('""')})\n`; break;
            case 'mb_serial_write': code += `${indent}uart.write(str(${value('""')}))\n`; break;
            case 'mb_serial_value': code += `${indent}print(str(${label}) + ":" + str(${value('0')}))\n`; break;
            case 'mb_serial_baud': code += `${indent}uart.init(baudrate=${currentBlock.getFieldValue('BAUD')})\n`; break;
            case 'mb_pin_pull': code += `${indent}${pin}.set_pull(${pin}.${currentBlock.getFieldValue('MODE')})\n`; break;
            case 'mb_pin_period': code += `${indent}${pin}.set_analog_period_microseconds(max(256, int(${value('20000')})))\n`; break;
            case 'mb_servo_pulse':
              code += `${indent}${pin}.set_analog_period(20)\n`;
              code += `${indent}${pin}.write_analog(int(min(2500, max(500, ${value('1500')})) * 1023 / 20000))\n`;
              break;
          }
        }
      } else if (currentBlock.type === 'pins_digital_write') {
        const pin = currentBlock.getFieldValue('PIN');
        const valBlock = currentBlock.getInputTargetBlock('VALUE');
        const val = valBlock ? getBlockValue(valBlock, lang) : '0';
        if (lang === 'arduino') {
          code += `${indent}digitalWrite(${pin}, ${val});\n`;
        } else {
          const pinNum = pin.replace(/\D/g, '');
          code += `${indent}pin${pinNum}.write_digital(1 if ${val} else 0)\n`;
        }
      } else if (currentBlock.type === 'pins_analog_write') {
        const pin = currentBlock.getFieldValue('PIN');
        const valBlock = currentBlock.getInputTargetBlock('VALUE');
        const val = valBlock ? getBlockValue(valBlock, lang) : '0';
        if (lang === 'arduino') {
          code += `${indent}analogWrite(${pin}, ${val});\n`;
        } else {
          const pinNum = pin.replace(/\D/g, '');
          code += `${indent}pin${pinNum}.write_analog(min(1023, max(0, int(${val}))))\n`;
        }
      } else if (currentBlock.type === 'pins_servo_write') {
        const pin = currentBlock.getFieldValue('PIN');
        const valBlock = currentBlock.getInputTargetBlock('VALUE');
        const val = valBlock ? getBlockValue(valBlock, lang) : '0';
        if (lang === 'arduino') {
          const cleanPin = pin.toString().replace(/[^a-zA-Z0-9_]/g, '');
          const varName = `myServo${cleanPin}`;
          code += `${indent}${varName}.write(${val});\n`;
        } else {
          const pinNum = pin.replace(/\D/g, '');
          if (board === 'BBC micro:bit') {
            code += `${indent}pin${pinNum}.set_analog_period(20)\n`;
            code += `${indent}pin${pinNum}.write_analog(int((500 + min(180, max(0, ${val})) * 2000 / 180) * 1023 / 20000)) # Servo\n`;
          } else {
            code += `${indent}pin${pinNum}.write_analog(${val}) # Servo\n`;
          }
        }
      }

      // Move to the next connected block
      currentBlock = currentBlock.getNextBlock();
    }

    return code;
  };

  const guideWords = guideFilter.trim().toLowerCase().split(/\s+/);
  const guideMatches = guideEntries.filter(entry => {
    const aliases = entry.type === 'pin_digital_write' ? 'LED lampu nyalakan matikan' : '';
    const terms = [entry.type, entry.label, entry.category, entry.help, aliases].join(' ').toLowerCase();
    return guideWords.every(word => terms.includes(word));
  });
  const isLight = themeMode === 'light';

  return (
    <div className={`w-full h-full relative overflow-hidden flex flex-col ${isLight ? 'bg-white' : 'bg-[#08090d]'} ${compact ? 'compact-blockly' : ''} ${board === 'BBC micro:bit' ? 'microbit-blockly' : ''}`}>
      <div className={`flex flex-wrap gap-1 items-center justify-between backdrop-blur-md border-b ${isLight ? 'bg-white/95 border-[var(--theme-border,rgba(186,230,253,0.9))]' : 'bg-[#0b0d14]/95 border-slate-800/80'} ${compact ? 'px-3 py-1.5' : 'px-4 py-2.5'} z-20 shadow-sm relative`}>
        <div className="flex items-center gap-2">
          <span className={`${compact ? 'text-[11px]' : 'text-xs'} font-extrabold ${isLight ? 'text-slate-800' : 'text-indigo-400'} uppercase tracking-wider flex items-center gap-1.5`}>
            <span>Editor blok</span>
          </span>
        </div>
        
        <div className="flex flex-wrap gap-1.5 items-center">
          {board === 'BBC micro:bit' && (
            <button type="button" onClick={() => setExtensionsOpen(true)} className="rounded-lg border border-sky-500/50 px-2 py-1 text-xs font-semibold">
              + Ekstensi
            </button>
          )}
          {!compact && (
            <LiveModeBar
              board={board}
              port={port}
              bridgeOnline={isLocalBridgeOnline}
              isLight={isLight}
              autoTrigger={liveAutoTrigger}
              setAutoTrigger={setLiveAutoTrigger}
              onActiveChange={handleLiveActiveChange}
              onPortSelected={onPortSelected}
            />
          )}
          <button type="button" onClick={openBlockGuide} className="rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-900">Kamus blok</button>
          {!isSyncWithBlocks && onSyncToCode && (
            <button
              onClick={() => {
                if (!window.confirm('Ganti kode di editor dengan hasil dari susunan blok ini?')) return;
                const arduinoCode = generateCodeForLang('arduino', boardRef.current);
                const pythonCode = generateCodeForLang('python', boardRef.current);
                if (onSyncToCode) {
                  onSyncToCode(arduinoCode, pythonCode);
                }
                if (onCodeChange) {
                  onCodeChange(codeType === 'arduino' ? arduinoCode : pythonCode, codeType === 'arduino' ? pythonCode : arduinoCode);
                }
                if (workspaceRef.current) {
                  Blockly.svgResize(workspaceRef.current);
                }
              }}
              className={`text-xs border ${isLight ? 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100' : 'bg-sky-500/15 text-sky-400 border-sky-500/30 hover:bg-sky-500/25'} ${compact ? 'px-2.5 py-1' : 'px-3 py-1'} rounded-full transition flex items-center gap-1.5 font-bold cursor-pointer shadow-sm`}
              title="Sinkronkan susunan block saat ini ke kode editor"
            >
              Sinkron ke Kode
            </button>
          )}

          {onRunSimulator && onStopSimulator && (
            isRunning ? (
              <button 
                onClick={onStopSimulator}
                className={`text-xs border ${isLight ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100' : 'bg-rose-500/15 text-rose-400 border-rose-500/30 hover:bg-rose-500/25'} ${compact ? 'px-2.5 py-1' : 'px-3.5 py-1'} rounded-full transition flex items-center gap-1.5 font-extrabold cursor-pointer shadow-sm`}
                title="Hentikan simulasi"
              >
                <Square className="w-3 h-3 fill-current" /> Hentikan simulasi
              </button>
            ) : (
              <button 
                onClick={() => onRunSimulator?.(latestCodeRef.current)}
                className={`text-xs border border-emerald-800 bg-emerald-800 text-white hover:bg-emerald-900 ${compact ? 'px-2.5 py-1' : 'px-3.5 py-1'} rounded-full transition flex items-center gap-1.5 font-extrabold cursor-pointer shadow-sm`}
                title="Jalankan simulasi"
              >
                <Play className="w-3 h-3 fill-current" /> Jalankan simulasi
              </button>
            )
          )}
          
          <details className="rl-block-more" onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) event.currentTarget.open = false;
          }}>
            <summary aria-label="Opsi kanvas">•••</summary>
            <div onClick={event => { const menu = event.currentTarget.closest('details'); if (menu) menu.open = false; }}>
              <button
                onClick={() => {
                  if (workspaceRef.current) {
                    workspaceRef.current.setScale(compact ? 0.72 : 0.85);
                    workspaceRef.current.scrollCenter();
                  }
                }}
                className={`flex items-center gap-1 text-xs font-bold border ${isLight ? 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100' : 'bg-[#151824] text-slate-200 border-slate-700/80 hover:bg-slate-800 hover:text-white'} ${compact ? 'px-2 py-1' : 'px-2.5 py-1'} rounded-full transition cursor-pointer shadow-sm`}
                title="Reset Posisi dan Zoom"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Pusatkan tampilan</span>
              </button>

              <button
                onClick={() => {
                  if (window.confirm("Hapus semua blok dari kanvas?")) {
                    if (workspaceRef.current) {
                      workspaceRef.current.clear();
                    }
                  }
                }}
                className={`flex items-center gap-1 text-xs font-bold border ${isLight ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100' : 'bg-[#151824] text-rose-400 border-slate-700/80 hover:bg-rose-500/15 hover:border-rose-500/40'} ${compact ? 'px-2 py-1' : 'px-2.5 py-1'} rounded-full transition cursor-pointer shadow-sm`}
                title="Bersihkan Semua Blok"
              >
                <Trash2 className="w-3 h-3" />
                <span>Hapus semua blok</span>
              </button>
            </div>
          </details>
        </div>
      </div>

      {board === 'BBC micro:bit' && extensionsOpen && (
        <MicrobitExtensions installed={microbitExtensions} onToggle={toggleMicrobitExtension}
          onInstallAdapters={ids => updateMicrobitExtensions([...new Set([...microbitExtensions, ...ids])])}
          onClose={() => setExtensionsOpen(false)} onOpenPxt={onOpenPxt ? dependency => {
            setExtensionsOpen(false);
            onOpenPxt(dependency);
          } : undefined} modules={microbitModules} onUpdateModule={onUpdateMicrobitModule} />
      )}
      {guideOpen && <section onKeyDown={event => {if (event.key === 'Escape') closeGuide();}} aria-label="Kamus toolbox" className="absolute inset-2 z-30 flex min-h-0 flex-col overflow-hidden rounded-xl rl-block-guide shadow-lg">
        <div className="shrink-0 border-b border-slate-200 p-4"><header className="flex items-center justify-between gap-2"><h2 className="text-lg font-bold">Kamus blok · {board}</h2><button onClick={closeGuide} className="rounded-lg border px-3 py-1">Tutup</button></header>
        <input autoFocus placeholder="Cari label, fungsi, atau kategori" aria-label="Cari di kamus blok" value={guideFilter} onChange={e=>{setGuideFilter(e.target.value);setGuideLimit(10);}} className="w-full mt-3 border rounded-lg p-2"/></div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4" aria-label="Daftar blok">
        {!guideMatches.length && <p className="py-4">Blok tidak ditemukan untuk board ini.</p>}
        {guideMatches.slice(0,guideLimit).map((e,i)=><article className="border-t py-3 text-sm" key={e.xml+i}>
          <small>{e.category}</small><BlocklyPreview xml={e.xml} themeMode={themeMode} minHeight={80} maxHeight={180} />
          <h3 className="font-bold">{e.label}</h3><p>{e.help}</p>
          <button className="rounded-lg border px-3 py-1 my-1" onClick={()=>insertGuideBlock(e.xml)}>Tambahkan ke kanvas</button>
        </article>)}
        {guideMatches.length > guideLimit && <button className="rounded-lg border px-3 py-2" onClick={()=>setGuideLimit(n=>n+10)}>Tampilkan lainnya</button>}
      </div>
      </section>}
      {blockHelp && <p role="status" className="px-4 py-2 bg-sky-50 text-sky-950 text-xs leading-relaxed">{blockHelp}</p>}
      <div className="flex-1 w-full relative z-10 overflow-hidden">
        <div ref={blocklyDivRef} className="w-full h-full" />
      </div>
    </div>
  );
};

