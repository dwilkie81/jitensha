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

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join(' ');
}

/**
 * Web Bluetooth driver for Zwift Click (v1 encrypted & v2/Ride unencrypted).
 * Supports both plain "RideOn" and ECDH P-256 + HKDF-SHA256 + AES-CCM/CTR encrypted sessions.
 */
export class ZwiftClickDriver {
  private device: BluetoothDevice | null = null;
  private measurementChar: BluetoothRemoteGATTCharacteristic | null = null;
  private responseChar: BluetoothRemoteGATTCharacteristic | null = null;
  private controlPointChar: BluetoothRemoteGATTCharacteristic | null = null;
  private callbacks: ZwiftClickCallbacks;

  private prevUpPressed = false;
  private prevDownPressed = false;

  // Encryption state (for Zwift Click v1 / Play)
  private localKeyPair: CryptoKeyPair | null = null;
  private localPubKeyRaw64: Uint8Array | null = null;
  private aesCtrKey: CryptoKey | null = null;
  private noncePrefix4: Uint8Array | null = null;
  private isEncrypted = false;
  private handshakeAcked = false;
  private handshakeFallbackTimer: number | null = null;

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
        filters: [{ services: [ZWIFT_SERVICE_UUID] }, { namePrefix: 'Zwift' }],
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

      this.controlPointChar = await zwiftService.getCharacteristic(ZWIFT_CONTROL_POINT_UUID);

      // Prepare ECDH P-256 keypair in case device uses encrypted handshake
      await this.prepareEcdhKeyPair();

      // Step 1: Send plain "RideOn" first (works for unencrypted Click v2 / Ride)
      this.handshakeAcked = false;
      this.isEncrypted = false;
      const plainRideOn = new TextEncoder().encode('RideOn');
      await this.writeControlPoint(plainRideOn);
      this.log('Sent plain RideOn handshake');

      // Step 2: If no plain RideOn ACK arrives within 700ms, send encrypted RideOn + 0x01 0x02 + pubKey
      this.handshakeFallbackTimer = window.setTimeout(() => {
        if (!this.handshakeAcked && this.controlPointChar && this.localPubKeyRaw64) {
          void this.sendEncryptedHandshake();
        }
      }, 700);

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

  private async writeControlPoint(data: Uint8Array): Promise<void> {
    if (!this.controlPointChar) return;
    const buf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
    try {
      await this.controlPointChar.writeValueWithoutResponse(buf);
    } catch {
      await this.controlPointChar.writeValueWithResponse(buf);
    }
  }

  private async prepareEcdhKeyPair(): Promise<void> {
    try {
      this.localKeyPair = await crypto.subtle.generateKey(
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        ['deriveBits']
      );
      const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', this.localKeyPair.publicKey));
      // Raw uncompressed P-256 is 65 bytes (0x04 + 64 bytes X||Y)
      this.localPubKeyRaw64 = rawPub.length === 65 ? rawPub.slice(1) : rawPub;
    } catch (err) {
      this.log(`WebCrypto ECDH unavailable: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private async sendEncryptedHandshake(): Promise<void> {
    if (!this.localPubKeyRaw64) return;
    const prefix = new TextEncoder().encode('RideOn');
    const payload = new Uint8Array(prefix.length + 2 + this.localPubKeyRaw64.length);
    payload.set(prefix, 0);
    payload[prefix.length] = 0x01;
    payload[prefix.length + 1] = 0x02;
    payload.set(this.localPubKeyRaw64, prefix.length + 2);
    await this.writeControlPoint(payload);
    this.log('Sent encrypted RideOn + P-256 public key');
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
    if (this.handshakeFallbackTimer) {
      window.clearTimeout(this.handshakeFallbackTimer);
      this.handshakeFallbackTimer = null;
    }
    this.prevUpPressed = false;
    this.prevDownPressed = false;
    this.isEncrypted = false;
    this.handshakeAcked = false;
    this.aesCtrKey = null;
    this.noncePrefix4 = null;
    if (this.measurementChar) {
      this.measurementChar.removeEventListener('characteristicvaluechanged', this.handleMeasurementPacket);
      this.measurementChar = null;
    }
    if (this.responseChar) {
      this.responseChar.removeEventListener('characteristicvaluechanged', this.handleResponsePacket);
      this.responseChar = null;
    }
    this.controlPointChar = null;
  }

  private handleResponsePacket = (event: Event) => {
    const target = event.target as BluetoothRemoteGATTCharacteristic;
    const data = target.value;
    if (!data) return;

    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    this.log(`Response (${bytes.length}B): ${toHex(bytes.slice(0, 16))}${bytes.length > 16 ? '...' : ''}`);

    const header = new TextDecoder().decode(bytes.slice(0, 6));
    if (header === 'RideOn') {
      this.handshakeAcked = true;
      if (this.handshakeFallbackTimer) {
        window.clearTimeout(this.handshakeFallbackTimer);
        this.handshakeFallbackTimer = null;
      }

      // Check if device returned an ECDH public key (70 or 72+ bytes starting with "RideOn")
      if (bytes.length >= 70) {
        const devicePub64 = bytes.slice(bytes.length - 64);
        void this.deriveSessionKey(devicePub64);
      } else if (bytes.length >= 8 && bytes[6] === 0x01 && bytes[7] === 0x02) {
        // Device is requesting our public key
        void this.sendEncryptedHandshake();
      } else {
        this.isEncrypted = false;
        this.log('Unencrypted RideOn session active');
      }
    }
  };

  private async deriveSessionKey(devicePub64: Uint8Array): Promise<void> {
    if (!this.localKeyPair || !this.localPubKeyRaw64) return;
    try {
      // Prepend 0x04 for uncompressed P-256 point
      const uncompressed = new Uint8Array(65);
      uncompressed[0] = 0x04;
      uncompressed.set(devicePub64, 1);

      const devicePubKey = await crypto.subtle.importKey(
        'raw',
        uncompressed,
        { name: 'ECDH', namedCurve: 'P-256' },
        false,
        []
      );

      const sharedSecret = await crypto.subtle.deriveBits(
        { name: 'ECDH', public: devicePubKey },
        this.localKeyPair.privateKey,
        256
      );

      // Salt = devicePub64 || localPubKeyRaw64 (or vice versa depending on firmware; standard is device || local)
      const salt = new Uint8Array(devicePub64.length + this.localPubKeyRaw64.length);
      salt.set(devicePub64, 0);
      salt.set(this.localPubKeyRaw64, devicePub64.length);

      const hkdfBase = await crypto.subtle.importKey('raw', sharedSecret, 'HKDF', false, ['deriveBits']);
      const derivedBits = await crypto.subtle.deriveBits(
        {
          name: 'HKDF',
          hash: 'SHA-256',
          salt,
          info: new Uint8Array(0),
        },
        hkdfBase,
        36 * 8
      );

      const symKey = new Uint8Array(derivedBits);
      const aesKeyBytes = symKey.slice(0, 32); // AES-256 key (32 bytes)
      this.noncePrefix4 = symKey.slice(32, 36);

      this.aesCtrKey = await crypto.subtle.importKey('raw', aesKeyBytes, { name: 'AES-CTR' }, false, ['decrypt']);
      this.isEncrypted = true;
      this.log('Derived encrypted Zwift Click session key (AES-CCM/CTR)');
    } catch (err) {
      this.log(`Key derivation failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private async decryptAesCcmPayload(packet: Uint8Array): Promise<Uint8Array | null> {
    if (!this.aesCtrKey || !this.noncePrefix4 || packet.length < 9) return null;
    // Packet: 4-byte LE counter + ciphertext + 4-byte MIC
    const counter4 = packet.slice(0, 4);
    const ciphertext = packet.slice(4, packet.length - 4);

    // AES-CCM 16-byte CTR block:
    // Byte 0: flags = (L - 1) where L = 15 - 8 = 7 -> 0x06
    // Bytes 1..8: 8-byte nonce (noncePrefix4 || counter4)
    // Bytes 9..15: 7-byte big-endian block counter starting at 1
    const ctrBlock = new Uint8Array(16);
    ctrBlock[0] = 0x06;
    ctrBlock.set(this.noncePrefix4, 1);
    ctrBlock.set(counter4, 5);
    ctrBlock[15] = 0x01;

    try {
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-CTR', counter: ctrBlock, length: 56 },
        this.aesCtrKey,
        ciphertext
      );
      return new Uint8Array(plainBuf);
    } catch {
      return null;
    }
  }

  private handleMeasurementPacket = (event: Event) => {
    const target = event.target as BluetoothRemoteGATTCharacteristic;
    const data = target.value;
    if (!data || data.byteLength < 2) return;

    const rawBytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);

    if (this.isEncrypted) {
      void this.decryptAesCcmPayload(rawBytes).then((plain) => {
        if (plain) {
          this.parsePlaintextPacket(plain);
        }
      });
    } else {
      this.parsePlaintextPacket(rawBytes);
    }
  };

  /**
   * Parses decrypted or unencrypted Zwift controller packets.
   */
  private parsePlaintextPacket(bytes: Uint8Array) {
    if (bytes.length < 2) return;
    const msgId = bytes[0];

    // Ignore periodic idle/keepalive packets (0x15, 0x19)
    if (msgId === 0x15 || msgId === 0x19) {
      return;
    }

    this.log(`Packet 0x${msgId.toString(16).padStart(2, '0')} (${bytes.length}B): ${toHex(bytes)}`);

    let upPressed: boolean | null = null;
    let downPressed: boolean | null = null;

    if (msgId === 0x37 || msgId === 0x07) {
      // Protobuf tag-value pairs: field 1 (0x08) = Plus (+), field 2 (0x10) = Minus (-)
      // Value 0 = pressed, 1 = released (inverse logic)
      for (let i = 1; i < bytes.length - 1; i += 2) {
        const tag = bytes[i];
        const val = bytes[i + 1];
        if (tag === 0x08) upPressed = val === 0;
        if (tag === 0x10) downPressed = val === 0;
      }
    } else if (msgId === 0x23 && bytes.length >= 6) {
      // Zwift Ride / Click v2 32-bit LE bitmap (inverse logic: 0 = pressed)
      const bitmap = bytes[2] | (bytes[3] << 8) | (bytes[4] << 16) | (bytes[5] << 24);
      upPressed = (bitmap & 0x01) === 0;
      downPressed = (bitmap & 0x02) === 0;
    }

    if (upPressed !== null) {
      if (upPressed && !this.prevUpPressed) {
        this.log('Button UP (+) pressed');
        this.callbacks.onButtonPress('up');
      }
      this.prevUpPressed = upPressed;
    }

    if (downPressed !== null) {
      if (downPressed && !this.prevDownPressed) {
        this.log('Button DOWN (-) pressed');
        this.callbacks.onButtonPress('down');
      }
      this.prevDownPressed = downPressed;
    }
  }
}
