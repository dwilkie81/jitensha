---
description: Rules for Web Bluetooth Wahoo KICKR and Zwift Click drivers
---

# BLE Hardware Steering (`src/ble/`)

## Wahoo KICKR (FTMS `0x1826`)
- Request Control (`0x00`) and Start/Resume (`0x07`) on Control Point (`0x2AD9`) before sending simulation parameters (`0x11`).
- Coalesce/rate-limit GATT writes (`writeInFlight` / `pendingSimParams`) so rapid virtual gear shifts or grade changes never cause overlapping GATT write errors.
- Target grade sent to KICKR must be `min(10, routeGradePercent + detourExtraGradePercent) + (virtualGear - 12) * 0.55` (see `computeKickrTargetGrade` in `src/utils/physics.ts`). The 10% cap keeps detours pedalable; gear offset is added after it.

## Zwift Click (`00000001-19ca-4651-86e5-fa29dcdd09d1`)
- **Dual Handshake Support**: Send plain `"RideOn"` first; if no unencrypted ACK arrives within `700ms`, send `"RideOn" + 0x01 0x02 + 64-byte P-256 public key`.
- **Public Key Extraction**: Accept any `>= 70`-byte `"RideOn"` response on `00000004-...` and slice the last 64 bytes (`bytes.slice(bytes.length - 64)`) as the device's raw P-256 public key (do not hardcode header bytes like `0x01 0x01`, as firmware versions send `0x00 0x09` / `0x01 0x03`).
- **AES-256-CCM Decryption**:
  - HKDF-SHA256 salt is `devicePub64 || localPubKeyRaw64` (in that exact order), deriving **36 bytes**:
    - `symKey.slice(0, 32)` = **32-byte AES-256 key** (never 16-byte AES-128).
    - `symKey.slice(32, 36)` = 4-byte nonce prefix.
  - Packet layout: `4-byte LE counter + ciphertext + 4-byte MIC`.
- **Packet Parsing**: Support `0x37` (v1 protobuf, `>= 3` bytes), `0x07`, and `0x23` (v2/Ride bitmap) with inverse press logic (`0 = pressed`, `1 = released`) and edge detection so each physical press fires once.
- **Sim Mode Independence**: Zwift Click button events must work even when the Wahoo KICKR is disconnected (Sim Mode active).
- **Diagnostics**: Log non-idle BLE events to the UI `BLE Log` buffer (30 lines) for hardware troubleshooting.
