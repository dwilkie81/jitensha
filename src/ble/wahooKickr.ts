import type { TrainerTelemetry } from '../types/game';

const FTMS_SERVICE_UUID = 0x1826;
const INDOOR_BIKE_DATA_UUID = 0x2ad2;
const FTMS_CONTROL_POINT_UUID = 0x2ad9;

export type KickrStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface KickrCallbacks {
  onStatusChange: (status: KickrStatus, message?: string) => void;
  onTelemetry: (telemetry: TrainerTelemetry) => void;
  onLog?: (msg: string) => void;
}

/**
 * Web Bluetooth driver for Wahoo KICKR (and standard FTMS 0x1826 smart trainers).
 * Reads Indoor Bike Data (0x2AD2) and writes Simulation Parameters (0x11) to Control Point (0x2AD9).
 */
export class WahooKickrDriver {
  private device: BluetoothDevice | null = null;
  private controlPoint: BluetoothRemoteGATTCharacteristic | null = null;
  private indoorBikeData: BluetoothRemoteGATTCharacteristic | null = null;
  private callbacks: KickrCallbacks;
  private hasControl = false;
  private writeInFlight = false;
  private pendingSimParams: { grade: number; crr: number; cw: number; wind: number } | null = null;
  private lastSentGrade: number | null = null;
  private lastSentCrr: number | null = null;

  constructor(callbacks: KickrCallbacks) {
    this.callbacks = callbacks;
  }

  private log(msg: string) {
    this.callbacks.onLog?.(`[Kickr] ${msg}`);
  }

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);
  }

  public async connect(): Promise<void> {
    if (!navigator.bluetooth) {
      this.callbacks.onStatusChange('error', 'Web Bluetooth is not supported in this browser (use Chrome/Edge).');
      return;
    }

    try {
      this.callbacks.onStatusChange('connecting', 'Scanning for Wahoo KICKR / FTMS trainer...');
      this.device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [FTMS_SERVICE_UUID] }],
        optionalServices: [FTMS_SERVICE_UUID, 0x1818, 0x180a, 0x180f],
      });

      this.device.addEventListener('gattserverdisconnected', this.handleDisconnect);

      this.log(`Connecting to ${this.device.name || 'FTMS Trainer'}...`);
      const server = await this.device.gatt!.connect();
      const ftmsService = await server.getPrimaryService(FTMS_SERVICE_UUID);

      // 1. Subscribe to Indoor Bike Data (0x2AD2)
      this.indoorBikeData = await ftmsService.getCharacteristic(INDOOR_BIKE_DATA_UUID);
      this.indoorBikeData.addEventListener('characteristicvaluechanged', this.handleIndoorBikeData);
      await this.indoorBikeData.startNotifications();
      this.log('Subscribed to Indoor Bike Data (0x2AD2)');

      // 2. Setup Fitness Machine Control Point (0x2AD9)
      try {
        this.controlPoint = await ftmsService.getCharacteristic(FTMS_CONTROL_POINT_UUID);
        await this.controlPoint.startNotifications();
        this.controlPoint.addEventListener('characteristicvaluechanged', this.handleControlPointResponse);

        // Request Control (OpCode 0x00)
        await this.controlPoint.writeValueWithResponse(new Uint8Array([0x00]));
        this.hasControl = true;
        this.log('Acquired FTMS Control (0x00)');

        // Start / Resume (OpCode 0x07)
        await this.controlPoint.writeValueWithResponse(new Uint8Array([0x07]));
        this.log('Sent Start/Resume (0x07)');
      } catch (cpErr) {
        this.log(`Control point warning: ${cpErr instanceof Error ? cpErr.message : String(cpErr)}`);
      }

      this.callbacks.onStatusChange('connected', this.device.name || 'Wahoo KICKR');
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
    this.log('Trainer disconnected');
    this.cleanup();
    this.callbacks.onStatusChange('disconnected', 'Trainer disconnected');
  };

  private cleanup() {
    this.hasControl = false;
    this.writeInFlight = false;
    this.pendingSimParams = null;
    this.lastSentGrade = null;
    this.lastSentCrr = null;
    if (this.indoorBikeData) {
      this.indoorBikeData.removeEventListener('characteristicvaluechanged', this.handleIndoorBikeData);
      this.indoorBikeData = null;
    }
    if (this.controlPoint) {
      this.controlPoint.removeEventListener('characteristicvaluechanged', this.handleControlPointResponse);
      this.controlPoint = null;
    }
  }

  private handleControlPointResponse = (event: Event) => {
    const target = event.target as BluetoothRemoteGATTCharacteristic;
    const value = target.value;
    if (!value || value.byteLength < 3) return;
    const opCode = value.getUint8(0);
    const reqOpCode = value.getUint8(1);
    const result = value.getUint8(2);
    if (opCode === 0x80 && result !== 0x01) {
      this.log(`FTMS Control error for op 0x${reqOpCode.toString(16)}: result 0x${result.toString(16)}`);
    }
  };

  /**
   * Parses Bluetooth SIG FTMS Indoor Bike Data (0x2AD2)
   */
  private handleIndoorBikeData = (event: Event) => {
    const target = event.target as BluetoothRemoteGATTCharacteristic;
    const data = target.value;
    if (!data || data.byteLength < 2) return;

    const flags = data.getUint16(0, true);
    let offset = 2;

    let speedKmh = 0;
    let cadenceRpm = 0;
    let powerWatts = 0;
    let heartRateBpm: number | undefined;

    // Bit 0: More Data (0 = Instantaneous Speed present)
    if ((flags & 0x0001) === 0 && offset + 2 <= data.byteLength) {
      speedKmh = data.getUint16(offset, true) * 0.01;
      offset += 2;
    }
    // Bit 1: Average Speed present
    if ((flags & 0x0002) !== 0) offset += 2;

    // Bit 2: Instantaneous Cadence present (0.5 rpm resolution)
    if ((flags & 0x0004) !== 0 && offset + 2 <= data.byteLength) {
      cadenceRpm = Math.round(data.getUint16(offset, true) * 0.5);
      offset += 2;
    }
    // Bit 3: Average Cadence present
    if ((flags & 0x0008) !== 0) offset += 2;

    // Bit 4: Total Distance present (3 bytes)
    if ((flags & 0x0010) !== 0) offset += 3;

    // Bit 5: Resistance Level present (SINT16)
    if ((flags & 0x0020) !== 0) offset += 2;

    // Bit 6: Instantaneous Power present (SINT16, 1W resolution)
    if ((flags & 0x0040) !== 0 && offset + 2 <= data.byteLength) {
      powerWatts = Math.max(0, data.getInt16(offset, true));
      offset += 2;
    }
    // Bit 7: Average Power present
    if ((flags & 0x0080) !== 0) offset += 2;

    // Bit 8: Expended Energy present (5 bytes)
    if ((flags & 0x0100) !== 0) offset += 5;

    // Bit 9: Heart Rate present (UINT8)
    if ((flags & 0x0200) !== 0 && offset + 1 <= data.byteLength) {
      heartRateBpm = data.getUint8(offset);
    }

    this.callbacks.onTelemetry({
      powerWatts,
      cadenceRpm,
      speedKmh,
      heartRateBpm,
      timestamp: Date.now(),
    });
  };

  /**
   * Sends FTMS OpCode 0x11 (Set Indoor Bike Simulation Parameters) to Wahoo KICKR.
   * Coalesces rapid updates so only the latest target is written.
   */
  public async setSimulationParameters(
    gradePercent: number,
    crr = 0.004,
    cw = 0.51,
    windSpeedMs = 0
  ): Promise<void> {
    if (!this.controlPoint || !this.hasControl) return;

    const clampedGrade = Math.max(-20, Math.min(25, Math.round(gradePercent * 10) / 10));
    const roundedCrr = Math.round(crr * 10000) / 10000;

    if (this.lastSentGrade === clampedGrade && this.lastSentCrr === roundedCrr) {
      return;
    }

    if (this.writeInFlight) {
      this.pendingSimParams = { grade: clampedGrade, crr: roundedCrr, cw, wind: windSpeedMs };
      return;
    }

    this.writeInFlight = true;
    try {
      const buffer = new ArrayBuffer(7);
      const view = new DataView(buffer);
      view.setUint8(0, 0x11);
      view.setInt16(1, Math.round(windSpeedMs * 1000), true);
      view.setInt16(3, Math.round(clampedGrade * 100), true);
      view.setUint8(5, Math.min(255, Math.round(roundedCrr * 10000)));
      view.setUint8(6, Math.min(255, Math.round(cw * 100)));

      await this.controlPoint.writeValueWithResponse(buffer);
      this.lastSentGrade = clampedGrade;
      this.lastSentCrr = roundedCrr;
    } catch (err) {
      this.log(`Sim write failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.writeInFlight = false;
      if (this.pendingSimParams) {
        const next = this.pendingSimParams;
        this.pendingSimParams = null;
        void this.setSimulationParameters(next.grade, next.crr, next.cw, next.wind);
      }
    }
  }
}
