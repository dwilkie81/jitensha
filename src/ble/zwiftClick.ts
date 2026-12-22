import type { ClickButton } from '../types/game';

const ZWIFT_SERVICE_UUID = '00000001-19ca-4651-86e5-fa29dcdd09d1';
const ZWIFT_MEASUREMENT_UUID = '00000002-19ca-4651-86e5-fa29dcdd09d1';
const ZWIFT_CONTROL_POINT_UUID = '00000003-19ca-4651-86e5-fa29dcdd09d1';
const ZWIFT_RESPONSE_UUID = '00000004-19ca-4651-86e5-fa29dcdd09d1';
const BATTERY_SERVICE_UUID = 0x180f;
const BATTERY_LEVEL_UUID = 0x2a19;

export type ZwiftClickStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface ZwiftClickCallbacks {
  onStatusChange: (status: ZwiftClickStatus, message?: string) => void;
  onButtonPress: (button: ClickButton) => void;
  onBatteryLevel?: (percent: number) => void;
  onLog?: (msg: string) => void;
}

/**
 * Web Bluetooth driver for Zwift Click (and compatible Zwift Ride/Play controllers).
 * Performs the "RideOn" handshake and decodes Up (+) / Down (-) button press edges.
 */
export class ZwiftClickDriver {
  private device: BluetoothDevice | null = null;
  private measurementChar: BluetoothRemoteGATTCharacteristic | null = null;
  private responseChar: BluetoothRemoteGATTCharacteristic | null = null;
  private callbacks: ZwiftClickCallbacks;

  private prevUpPressed = false;
  private prevDownPressed = false;

  constructor(callbacks: ZwiftClickCallbacks) {
    this.callbacks = callbacks;
  }

  private log(msg: string) {
    this.callbacks.onLog?.(`[ZwiftClick] ${msg}`);
  }

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);
  }

  public async connect(): Promise<void> {
    if (!navigator.bluetooth) {
      this.callbacks.onStatusChange('error', 'Web Bluetooth is not supported in this browser.');
      return;
    }

    try {
      this.callbacks.onStatusChange('connecting', 'Scanning for Zwift Click...');
      this.device = await navigator.bluetooth.requestDevice({
        filters: [
          { services: [ZWIFT_SERVICE_UUID] },
          { namePrefix: 'Zwift' },
        ],
        optionalServices: [ZWIFT_SERVICE_UUID, BATTERY_SERVICE_UUID, 0x180a],
      });

      this.device.addEventListener('gattserverdisconnected', this.handleDisconnect);

      const server = await this.device.gatt!.connect();
      const zwiftService = await server.getPrimaryService(ZWIFT_SERVICE_UUID);

      // Subscribe to response/indication characteristic first
      this.responseChar = await zwiftService.getCharacteristic(ZWIFT_RESPONSE_UUID);
      this.responseChar.addEventListener('characteristicvaluechanged', this.handleResponsePacket);
      await this.responseChar.startNotifications();

      // Subscribe to measurement notifications
      this.measurementChar = await zwiftService.getCharacteristic(ZWIFT_MEASUREMENT_UUID);
      this.measurementChar.addEventListener('characteristicvaluechanged', this.handleMeasurementPacket);
      await this.measurementChar.startNotifications();

      // Send "RideOn" handshake to Control Point
      const controlPoint = await zwiftService.getCharacteristic(ZWIFT_CONTROL_POINT_UUID);
      const rideOn = new TextEncoder().encode('RideOn');
      await controlPoint.writeValueWithoutResponse(rideOn);
      this.log('Sent RideOn handshake');

      // Try reading battery level
      try {
        const batteryService = await server.getPrimaryService(BATTERY_SERVICE_UUID);
        const batteryChar = await batteryService.getCharacteristic(BATTERY_LEVEL_UUID);
        const batVal = await batteryChar.readValue();
        if (batVal.byteLength >= 1) {
          this.callbacks.onBatteryLevel?.(batVal.getUint8(0));
        }
      } catch {
        // Optional battery service
      }

      this.callbacks.onStatusChange('connected', this.device.name || 'Zwift Click');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.log(`Connection failed: ${msg}`);
      this.callbacks.onStatusChange('error', msg);
    }
  }

  public disconnect(): void {
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.cleanup();
    this.callbacks.onStatusChange('disconnected');
  }

  private handleDisconnect = () => {
    this.log('Zwift Click disconnected');
    this.cleanup();
    this.callbacks.onStatusChange('disconnected', 'Zwift Click disconnected');
  };

  private cleanup() {
    this.prevUpPressed = false;
    this.prevDownPressed = false;
    if (this.measurementChar) {
      this.measurementChar.removeEventListener('characteristicvaluechanged', this.handleMeasurementPacket);
      this.measurementChar = null;
    }
    if (this.responseChar) {
      this.responseChar.removeEventListener('characteristicvaluechanged', this.handleResponsePacket);
      this.responseChar = null;
    }
  }

  private handleResponsePacket = (event: Event) => {
    const target = event.target as BluetoothRemoteGATTCharacteristic;
    const data = target.value;
    if (!data) return;
    const text = new TextDecoder().decode(data.buffer);
    if (text.includes('RideOn')) {
      this.log('Received RideOn handshake ACK');
    }
  };

  /**
   * Decodes Zwift Click / Ride button state packets.
   * Supports:
   * - Message ID 0x37 (Zwift Click v1 protobuf): field 1 (0x08) = Plus (+), field 2 (0x10) = Minus (-), 0 = pressed, 1 = released
   * - Message ID 0x23 (Zwift Ride / Click v2 bitmask): 32-bit LE bitmap where 0 = pressed, 1 = released
   */
  private handleMeasurementPacket = (event: Event) => {
    const target = event.target as BluetoothRemoteGATTCharacteristic;
    const data = target.value;
    if (!data || data.byteLength < 2) return;

    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const msgId = bytes[0];

    let upPressed = false;
    let downPressed = false;

    if (msgId === 0x37 && bytes.length >= 5) {
      // Zwift Click v1 protobuf: 0x37 0x08 <plus: 0|1> 0x10 <minus: 0|1>
      for (let i = 1; i < bytes.length - 1; i += 2) {
        const tag = bytes[i];
        const val = bytes[i + 1];
        if (tag === 0x08) upPressed = val === 0;
        if (tag === 0x10) downPressed = val === 0;
      }
    } else if (msgId === 0x23 && bytes.length >= 6) {
      // Zwift Click v2 / Ride keypad bitmap (inverse logic: bit 0 = pressed)
      const bitmap = bytes[2] | (bytes[3] << 8) | (bytes[4] << 16) | (bytes[5] << 24);
      // Bit 0 / Bit 12 / Bit 14 depending on controller mapping; ShiftUp/Down are lower bits
      upPressed = (bitmap & 0x01) === 0;
      downPressed = (bitmap & 0x02) === 0;
    } else {
      // Ignore idle/keepalive packets (e.g. 0x15, 0x19)
      return;
    }

    if (upPressed && !this.prevUpPressed) {
      this.callbacks.onButtonPress('up');
    }
    if (downPressed && !this.prevDownPressed) {
      this.callbacks.onButtonPress('down');
    }

    this.prevUpPressed = upPressed;
    this.prevDownPressed = downPressed;
  };
}
