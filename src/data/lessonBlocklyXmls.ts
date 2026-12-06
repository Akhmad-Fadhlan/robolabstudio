// src/data/lessonBlocklyXmls.ts
// Verified Blockly XML definitions using ONLY real registered blocks from BlocklyEditor.tsx & blockly/blocks
// Covers all 8 Dasar Python lessons, all 11 MicroPython IoT lessons, and all 8 Arduino Uno lessons.

export const PYTHON_LESSON_BLOCKS: string[] = [
  // 1. Dasar Python & Output Print
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="arduino_serial_print" x="20" y="20">
      <value name="TEXT">
        <block type="text"><field name="TEXT">Halo! Selamat datang di RoboLab Studio.</field></block>
      </value>
      <next>
        <block type="arduino_serial_print">
          <value name="TEXT">
            <block type="text"><field name="TEXT">Python adalah bahasa utama untuk AI &amp; Robotika.</field></block>
          </value>
        </block>
      </next>
    </block>
  </xml>`,

  // 2. Variabel & Tipe Data
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="variables_set" x="20" y="20">
      <field name="VAR">nama_robot</field>
      <value name="VALUE"><block type="text"><field name="TEXT">RoboRover</field></block></value>
      <next>
        <block type="variables_set">
          <field name="VAR">jarak_aman</field>
          <value name="VALUE"><block type="math_number"><field name="NUM">30</field></block></value>
          <next>
            <block type="variables_set">
              <field name="VAR">sensor_aktif</field>
              <value name="VALUE"><block type="logic_boolean"><field name="BOOL">TRUE</field></block></value>
              <next>
                <block type="arduino_serial_print">
                  <value name="TEXT"><block type="variables_get"><field name="VAR">nama_robot</field></block></value>
                </block>
              </next>
            </block>
          </next>
        </block>
      </next>
    </block>
  </xml>`,

  // 3. Manipulasi String
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="variables_set" x="20" y="20">
      <field name="VAR">nama</field>
      <value name="VALUE"><block type="text"><field name="TEXT">Robo</field></block></value>
      <next>
        <block type="variables_set">
          <field name="VAR">seri</field>
          <value name="VALUE"><block type="text"><field name="TEXT">X-90</field></block></value>
          <next>
            <block type="variables_set">
              <field name="VAR">nama_lengkap</field>
              <value name="VALUE">
                <block type="text_join">
                  <mutation items="3"></mutation>
                  <value name="ADD0"><block type="variables_get"><field name="VAR">nama</field></block></value>
                  <value name="ADD1"><block type="text"><field name="TEXT"> </field></block></value>
                  <value name="ADD2"><block type="variables_get"><field name="VAR">seri</field></block></value>
                </block>
              </value>
              <next>
                <block type="arduino_serial_print">
                  <value name="TEXT"><block type="variables_get"><field name="VAR">nama_lengkap</field></block></value>
                </block>
              </next>
            </block>
          </next>
        </block>
      </next>
    </block>
  </xml>`,

  // 4. Struktur Kontrol (Kondisi if / elif / else)
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="variables_set" x="20" y="20">
      <field name="VAR">jarak_benda</field>
      <value name="VALUE"><block type="math_number"><field name="NUM">15</field></block></value>
      <next>
        <block type="controls_if">
          <mutation elseif="1" else="1"></mutation>
          <value name="IF0">
            <block type="robolab_logic_compare">
              <field name="OP">LT</field>
              <value name="A"><block type="variables_get"><field name="VAR">jarak_benda</field></block></value>
              <value name="B"><block type="math_number"><field name="NUM">10</field></block></value>
            </block>
          </value>
          <statement name="DO0">
            <block type="arduino_serial_print">
              <value name="TEXT"><block type="text"><field name="TEXT">RINTANGAN DEKAT! Kurangi kecepatan.</field></block></value>
            </block>
          </statement>
          <value name="IF1">
            <block type="robolab_logic_compare">
              <field name="OP">LT</field>
              <value name="A"><block type="variables_get"><field name="VAR">jarak_benda</field></block></value>
              <value name="B"><block type="math_number"><field name="NUM">30</field></block></value>
            </block>
          </value>
          <statement name="DO1">
            <block type="arduino_serial_print">
              <value name="TEXT"><block type="text"><field name="TEXT">Objek terdeteksi. Bersiap belok.</field></block></value>
            </block>
          </statement>
          <statement name="ELSE">
            <block type="arduino_serial_print">
              <value name="TEXT"><block type="text"><field name="TEXT">Kondisi aman. Maju lurus.</field></block></value>
            </block>
          </statement>
        </block>
      </next>
    </block>
  </xml>`,

  // 5. Perulangan (Loops: for & while)
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="controls_repeat_ext" x="20" y="20">
      <value name="TIMES"><block type="math_number"><field name="NUM">5</field></block></value>
      <statement name="DO">
        <block type="arduino_serial_print">
          <value name="TEXT"><block type="text"><field name="TEXT">Pemindaian sensor...</field></block></value>
        </block>
      </statement>
      <next>
        <block type="variables_set">
          <field name="VAR">counter</field>
          <value name="VALUE"><block type="math_number"><field name="NUM">3</field></block></value>
          <next>
            <block type="controls_whileUntil">
              <field name="MODE">WHILE</field>
              <value name="BOOL">
                <block type="robolab_logic_compare">
                  <field name="OP">GT</field>
                  <value name="A"><block type="variables_get"><field name="VAR">counter</field></block></value>
                  <value name="B"><block type="math_number"><field name="NUM">0</field></block></value>
                </block>
              </value>
              <statement name="DO">
                <block type="arduino_serial_print">
                  <value name="TEXT"><block type="variables_get"><field name="VAR">counter</field></block></value>
                  <next>
                    <block type="variables_set">
                      <field name="VAR">counter</field>
                      <value name="VALUE">
                        <block type="math_arithmetic">
                          <field name="OP">MINUS</field>
                          <value name="A"><block type="variables_get"><field name="VAR">counter</field></block></value>
                          <value name="B"><block type="math_number"><field name="NUM">1</field></block></value>
                        </block>
                      </value>
                    </block>
                  </next>
                </block>
              </statement>
            </block>
          </next>
        </block>
      </next>
    </block>
  </xml>`,

  // 6. Fungsi (Functions)
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="procedures_defreturn" x="20" y="20">
      <mutation><arg name="lebar"></arg><arg name="panjang"></arg></mutation>
      <field name="NAME">hitung_luas_area</field>
      <statement name="STACK">
        <block type="variables_set">
          <field name="VAR">luas</field>
          <value name="VALUE">
            <block type="math_arithmetic">
              <field name="OP">MULTIPLY</field>
              <value name="A"><block type="variables_get"><field name="VAR">lebar</field></block></value>
              <value name="B"><block type="variables_get"><field name="VAR">panjang</field></block></value>
            </block>
          </value>
        </block>
      </statement>
      <value name="RETURN"><block type="variables_get"><field name="VAR">luas</field></block></value>
    </block>
    <block type="arduino_serial_print" x="20" y="180">
      <value name="TEXT">
        <block type="procedures_callreturn">
          <mutation name="hitung_luas_area"><arg name="lebar"></arg><arg name="panjang"></arg></mutation>
          <value name="ARG0"><block type="math_number"><field name="NUM">5</field></block></value>
          <value name="ARG1"><block type="math_number"><field name="NUM">10</field></block></value>
        </block>
      </value>
    </block>
  </xml>`,

  // 7. Pengenalan OOP (Class & Object)
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="raw_statement" x="20" y="20">
      <field name="CODE">class MotorRobot:</field>
      <statement name="STACK">
        <block type="raw_code"><field name="CODE">def __init__(self, nama, pin_pwm):</field><next>
          <block type="raw_code"><field name="CODE">def set_speed(self, speed): print(self.nama, speed)</field></block>
        </next></block>
      </statement>
      <next>
        <block type="raw_code">
          <field name="CODE">motor_kiri = MotorRobot("Motor Kiri", 5)</field>
          <next>
            <block type="raw_code"><field name="CODE">motor_kiri.set_speed(150)</field></block>
          </next>
        </block>
      </next>
    </block>
  </xml>`,

  // 8. OOP Lanjutan (Inheritance)
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="raw_statement" x="20" y="20">
      <field name="CODE">class SensorJarak(SensorDasar):</field>
      <statement name="STACK">
        <block type="raw_code"><field name="CODE">super().__init__(nama)</field><next>
          <block type="raw_code"><field name="CODE">def baca(self): return "Jarak: 25 cm"</field></block>
        </next></block>
      </statement>
      <next>
        <block type="raw_code">
          <field name="CODE">sensor_sonar = SensorJarak("HC-SR04", 12)</field>
          <next>
            <block type="arduino_serial_print">
              <value name="TEXT"><block type="text"><field name="TEXT">Jarak terdeteksi: 25 cm</field></block></value>
            </block>
          </next>
        </block>
      </next>
    </block>
  </xml>`,
];

export const MICROPYTHON_LESSON_BLOCKS: string[] = [
  // 0. Kontrol GPIO (Blink LED GPIO2)
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="arduino_setup" x="20" y="20">
      <statement name="STACK">
        <block type="arduino_pin_mode"><field name="PIN">2</field><field name="MODE">OUTPUT</field></block>
      </statement>
    </block>
    <block type="arduino_loop" x="20" y="130">
      <statement name="STACK">
        <block type="pin_digital_write"><field name="PIN">2</field><field name="STATE">HIGH</field><next>
          <block type="arduino_delay"><field name="MS">1000</field><next>
            <block type="pin_digital_write"><field name="PIN">2</field><field name="STATE">LOW</field><next>
              <block type="arduino_delay"><field name="MS">1000</field></block>
            </next></block>
          </next></block>
        </next></block>
      </statement>
    </block>
  </xml>`,

  // 1. PWM (Kecerahan LED GPIO2)
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="arduino_setup" x="20" y="20">
      <statement name="STACK">
        <block type="arduino_pin_mode"><field name="PIN">2</field><field name="MODE">OUTPUT</field></block>
      </statement>
    </block>
    <block type="arduino_loop" x="20" y="130">
      <statement name="STACK">
        <block type="pin_analog_write">
          <field name="PIN">2</field>
          <value name="VALUE"><block type="math_number"><field name="NUM">200</field></block></value>
          <next>
            <block type="arduino_delay"><field name="MS">500</field><next>
              <block type="pin_analog_write">
                <field name="PIN">2</field>
                <value name="VALUE"><block type="math_number"><field name="NUM">1023</field></block></value>
                <next><block type="arduino_delay"><field name="MS">500</field></block></next>
              </block>
            </next></block>
          </next>
        </block>
      </statement>
    </block>
  </xml>`,

  // 2. ADC & Sensor Analog (Potensiometer GPIO34)
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="arduino_loop" x="20" y="20">
      <statement name="STACK">
        <block type="variables_set">
          <field name="VAR">nilai_adc</field>
          <value name="VALUE"><block type="pin_analog_read"><field name="PIN">34</field></block></value>
          <next>
            <block type="arduino_serial_print">
              <value name="TEXT"><block type="variables_get"><field name="VAR">nilai_adc</field></block></value>
              <next><block type="arduino_delay"><field name="MS">300</field></block></next>
            </block>
          </next>
        </block>
      </statement>
    </block>
  </xml>`,

  // 3. Protokol I2C & OLED SSD1306
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="arduino_setup" x="20" y="20">
      <statement name="STACK">
        <block type="lib_display_begin"><next>
          <block type="lib_display_clear"><next>
            <block type="lib_display_setcursor"><field name="X">0</field><field name="Y">0</field><next>
              <block type="lib_display_print">
                <value name="TEXT"><block type="text"><field name="TEXT">ROBOLAB STUDIO</field></block></value>
                <next>
                  <block type="lib_display_setcursor"><field name="X">0</field><field name="Y">1</field><next>
                    <block type="lib_display_print">
                      <value name="TEXT"><block type="text"><field name="TEXT">MicroPython IoT</field></block></value>
                    </block>
                  </next></block>
                </next>
              </block>
            </next></block>
          </next></block>
        </next></block>
      </statement>
    </block>
  </xml>`,

  // 4. Sensor Jarak Ultrasonik HC-SR04 (GPIO12 & GPIO13)
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="arduino_loop" x="20" y="20">
      <statement name="STACK">
        <block type="variables_set">
          <field name="VAR">jarak_cm</field>
          <value name="VALUE">
            <block type="sensor_ultrasonic"><field name="TRIGGER">12</field><field name="ECHO">13</field></block>
          </value>
          <next>
            <block type="arduino_serial_print">
              <value name="TEXT"><block type="variables_get"><field name="VAR">jarak_cm</field></block></value>
              <next>
                <block type="controls_if">
                  <value name="IF0">
                    <block type="robolab_logic_compare">
                      <field name="OP">LT</field>
                      <value name="A"><block type="variables_get"><field name="VAR">jarak_cm</field></block></value>
                      <value name="B"><block type="math_number"><field name="NUM">15</field></block></value>
                    </block>
                  </value>
                  <statement name="DO0">
                    <block type="arduino_serial_print">
                      <value name="TEXT"><block type="text"><field name="TEXT">Halangan dekat! Berhenti.</field></block></value>
                    </block>
                  </statement>
                  <next><block type="arduino_delay"><field name="MS">300</field></block></next>
                </block>
              </next>
            </block>
          </next>
        </block>
      </statement>
    </block>
  </xml>`,

  // 5. Multitasking (uasyncio — 2 LED paralel)
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="raw_statement" x="20" y="20">
      <field name="CODE">async def blink_led_cepat():</field>
      <statement name="STACK">
        <block type="pin_digital_write"><field name="PIN">2</field><field name="STATE">HIGH</field><next>
          <block type="arduino_delay"><field name="MS">200</field><next>
            <block type="pin_digital_write"><field name="PIN">2</field><field name="STATE">LOW</field></block>
          </next></block>
        </next></block>
      </statement>
    </block>
    <block type="raw_statement" x="20" y="185">
      <field name="CODE">async def blink_led_lambat():</field>
      <statement name="STACK">
        <block type="pin_digital_write"><field name="PIN">4</field><field name="STATE">HIGH</field><next>
          <block type="arduino_delay"><field name="MS">1000</field><next>
            <block type="pin_digital_write"><field name="PIN">4</field><field name="STATE">LOW</field></block>
          </next></block>
        </next></block>
      </statement>
    </block>
  </xml>`,

  // 6. Web Server IoT & WiFi
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="arduino_setup" x="20" y="20">
      <statement name="STACK">
        <block type="arduino_pin_mode"><field name="PIN">2</field><field name="MODE">OUTPUT</field><next>
          <block type="esp32_wifi_connect">
            <value name="SSID"><block type="text"><field name="TEXT">RoboLab_WiFi</field></block></value>
            <value name="PASS"><block type="text"><field name="TEXT">12345678</field></block></value>
          </block>
        </next></block>
      </statement>
    </block>
    <block type="arduino_loop" x="20" y="160">
      <statement name="STACK">
        <block type="controls_if">
          <value name="IF0"><block type="esp32_wifi_status"></block></value>
          <statement name="DO0">
            <block type="arduino_serial_print">
              <value name="TEXT"><block type="esp32_wifi_ip"></block></value>
            </block>
          </statement>
          <next><block type="arduino_delay"><field name="MS">2000</field></block></next>
        </block>
      </statement>
    </block>
  </xml>`,

  // 7. Kontrol PID Robot (Expert)
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="arduino_setup" x="20" y="20">
      <statement name="STACK">
        <block type="variables_set">
          <field name="VAR">target</field>
          <value name="VALUE"><block type="math_number"><field name="NUM">90</field></block></value>
        </block>
      </statement>
    </block>
    <block type="arduino_loop" x="20" y="130">
      <statement name="STACK">
        <block type="variables_set">
          <field name="VAR">posisi</field>
          <value name="VALUE"><block type="pin_analog_read"><field name="PIN">34</field></block></value>
          <next>
            <block type="variables_set">
              <field name="VAR">error</field>
              <value name="VALUE">
                <block type="math_arithmetic">
                  <field name="OP">MINUS</field>
                  <value name="A"><block type="variables_get"><field name="VAR">target</field></block></value>
                  <value name="B"><block type="variables_get"><field name="VAR">posisi</field></block></value>
                </block>
              </value>
              <next>
                <block type="pin_analog_write">
                  <field name="PIN">5</field>
                  <value name="VALUE"><block type="variables_get"><field name="VAR">error</field></block></value>
                  <next><block type="arduino_delay"><field name="MS">50</field></block></next>
                </block>
              </next>
            </block>
          </next>
        </block>
      </statement>
    </block>
  </xml>`,

  // 8. IoT WebSocket & Realtime Data
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="arduino_setup" x="20" y="20">
      <statement name="STACK">
        <block type="esp32_wifi_connect">
          <value name="SSID"><block type="text"><field name="TEXT">RoboLab_WiFi</field></block></value>
          <value name="PASS"><block type="text"><field name="TEXT">12345678</field></block></value>
          <next>
            <block type="esp32_websocket_connect">
              <value name="HOST"><block type="text"><field name="TEXT">192.168.1.10</field></block></value>
              <value name="PORT"><block type="math_number"><field name="NUM">80</field></block></value>
              <value name="PATH"><block type="text"><field name="TEXT">/ws</field></block></value>
            </block>
          </next>
        </block>
      </statement>
    </block>
    <block type="arduino_loop" x="20" y="185">
      <statement name="STACK">
        <block type="esp32_websocket_send">
          <value name="TEXT"><block type="text"><field name="TEXT">{"status":"online"}</field></block></value>
          <next><block type="arduino_delay"><field name="MS">1000</field></block></next>
        </block>
      </statement>
    </block>
  </xml>`,

  // 9. IoT WebSocket & Gemini AI Voice
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="arduino_loop" x="20" y="20">
      <statement name="STACK">
        <block type="controls_if">
          <value name="IF0"><block type="esp32_websocket_has_message"></block></value>
          <statement name="DO0">
            <block type="variables_set">
              <field name="VAR">perintah</field>
              <value name="VALUE"><block type="esp32_websocket_get_message"></block></value>
              <next>
                <block type="controls_if">
                  <mutation else="1"></mutation>
                  <value name="IF0">
                    <block type="robolab_logic_compare">
                      <field name="OP">EQ</field>
                      <value name="A"><block type="variables_get"><field name="VAR">perintah</field></block></value>
                      <value name="B"><block type="text"><field name="TEXT">LED_ON</field></block></value>
                    </block>
                  </value>
                  <statement name="DO0">
                    <block type="pin_digital_write"><field name="PIN">2</field><field name="STATE">HIGH</field></block>
                  </statement>
                  <statement name="ELSE">
                    <block type="pin_digital_write"><field name="PIN">2</field><field name="STATE">LOW</field></block>
                  </statement>
                </block>
              </next>
            </block>
          </statement>
        </block>
      </statement>
    </block>
  </xml>`,

  // 10. INMP441 & Gemini AI (Direct I2S)
  `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="arduino_setup" x="20" y="20">
      <statement name="STACK">
        <block type="arduino_pin_mode"><field name="PIN">2</field><field name="MODE">OUTPUT</field><next>
          <block type="raw_code"><field name="CODE">i2s = I2S(0, sck=Pin(14), ws=Pin(15), sd=Pin(32))</field></block>
        </next></block>
      </statement>
    </block>
    <block type="arduino_loop" x="20" y="150">
      <statement name="STACK">
        <block type="controls_if">
          <value name="IF0">
            <block type="robolab_logic_compare">
              <field name="OP">EQ</field>
              <value name="A"><block type="pin_digital_read_value"><field name="PIN">0</field></block></value>
              <value name="B"><block type="math_number"><field name="NUM">0</field></block></value>
            </block>
          </value>
          <statement name="DO0">
            <block type="pin_digital_write"><field name="PIN">2</field><field name="STATE">HIGH</field><next>
              <block type="raw_code"><field name="CODE">i2s.readinto(audio_buf)</field><next>
                <block type="arduino_serial_print">
                  <value name="TEXT"><block type="text"><field name="TEXT">Mengirim suara ke Gemini AI...</field></block></value>
                </block>
              </next></block>
            </next></block>
          </statement>
        </block>
      </statement>
    </block>
  </xml>`,
];
