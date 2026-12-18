/**
 * Lightweight, Zero-Dependency MQTT 3.1.1 over WebSocket (WSS) Relay for DARK QUEEN.
 *
 * Purpose:
 * - Acts as an automatic, NAT-proof fallback transport when direct WebRTC P2P is blocked
 *   by CGNAT, Symmetric NAT, strict firewalls, mobile carriers (4G/5G), or Brave Shields.
 * - Requires ZERO custom backend (uses public TLS WebSocket MQTT brokers with failover).
 * - Implements clean MQTT 3.1.1 framing (CONNECT, CONNACK, SUBSCRIBE, SUBACK, PUBLISH,
 *   PINGREQ, DISCONNECT) with multi-byte Remaining Length support for large payloads.
 */

export interface RelayBrokerConfig {
  name: string;
  url: string;
}

export const DEFAULT_RELAY_BROKERS: readonly RelayBrokerConfig[] = [
  { name: 'EMQX-WSS', url: 'wss://broker.emqx.io:8084/mqtt' },
  { name: 'HiveMQ-WSS', url: 'wss://broker.hivemq.com:8884/mqtt' },
];

export interface MqttRelayCallbacks {
  onReady?: (brokerName: string) => void;
  onMessage: (payloadText: string) => void;
  onError?: (reason: string, brokerName: string) => void;
  onDisconnected?: (brokerName: string) => void;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function encodeRemainingLength(length: number): Uint8Array {
  const out: number[] = [];
  let x = length;
  do {
    let encodedByte = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) {
      encodedByte |= 0x80;
    }
    out.push(encodedByte);
  } while (x > 0);
  return new Uint8Array(out);
}

export function decodeRemainingLength(
  buf: Uint8Array,
  offset: number,
): { value: number; bytesRead: number } | null {
  let multiplier = 1;
  let value = 0;
  let bytesRead = 0;
  while (offset + bytesRead < buf.length) {
    const encodedByte = buf[offset + bytesRead];
    bytesRead += 1;
    value += (encodedByte & 0x7f) * multiplier;
    if ((encodedByte & 0x80) === 0) {
      return { value, bytesRead };
    }
    multiplier *= 128;
    if (bytesRead >= 4) {
      return null;
    }
  }
  return null;
}

function encodeUtf8String(str: string): Uint8Array {
  const bytes = textEncoder.encode(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

export function buildConnectPacket(clientId: string, keepAliveSec = 30): Uint8Array<ArrayBuffer> {
  const protocolName = encodeUtf8String('MQTT');
  const variableHeader = concatBytes(
    protocolName,
    new Uint8Array([
      0x04, // MQTT 3.1.1
      0x02, // Clean Session
      (keepAliveSec >> 8) & 0xff,
      keepAliveSec & 0xff,
    ]),
  );
  const payload = encodeUtf8String(clientId);
  const body = concatBytes(variableHeader, payload);
  return concatBytes(new Uint8Array([0x10]), encodeRemainingLength(body.length), body);
}

export function buildSubscribePacket(packetId: number, topic: string): Uint8Array<ArrayBuffer> {
  const idBytes = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const topicBytes = encodeUtf8String(topic);
  const qosByte = new Uint8Array([0x00]);
  const body = concatBytes(idBytes, topicBytes, qosByte);
  return concatBytes(new Uint8Array([0x82]), encodeRemainingLength(body.length), body);
}

export function buildPublishPacket(topic: string, payloadText: string): Uint8Array<ArrayBuffer> {
  const topicBytes = encodeUtf8String(topic);
  const payloadBytes = textEncoder.encode(payloadText);
  const body = concatBytes(topicBytes, payloadBytes);
  return concatBytes(new Uint8Array([0x30]), encodeRemainingLength(body.length), body);
}

export const MQTT_PINGREQ_PACKET = new Uint8Array([0xc0, 0x00]);
export const MQTT_DISCONNECT_PACKET = new Uint8Array([0xe0, 0x00]);

export interface ParsedMqttPacket {
  type: number;
  flags: number;
  payload: Uint8Array;
}

export function parseMqttPackets(buf: Uint8Array): ParsedMqttPacket[] {
  const packets: ParsedMqttPacket[] = [];
  let offset = 0;
  while (offset + 2 <= buf.length) {
    const header = buf[offset];
    const type = (header >> 4) & 0x0f;
    const flags = header & 0x0f;
    const rem = decodeRemainingLength(buf, offset + 1);
    if (!rem) break;
    const bodyStart = offset + 1 + rem.bytesRead;
    const bodyEnd = bodyStart + rem.value;
    if (bodyEnd > buf.length) break;
    packets.push({
      type,
      flags,
      payload: buf.slice(bodyStart, bodyEnd),
    });
    offset = bodyEnd;
  }
  return packets;
}

export function extractPublishPayload(pkt: ParsedMqttPacket): { topic: string; text: string } | null {
  if (pkt.type !== 3 || pkt.payload.length < 2) return null;
  const topicLen = (pkt.payload[0] << 8) | pkt.payload[1];
  if (2 + topicLen > pkt.payload.length) return null;
  const topic = textDecoder.decode(pkt.payload.slice(2, 2 + topicLen));
  const qos = (pkt.flags >> 1) & 0x03;
  const payloadOffset = 2 + topicLen + (qos > 0 ? 2 : 0);
  if (payloadOffset > pkt.payload.length) return null;
  const text = textDecoder.decode(pkt.payload.slice(payloadOffset));
  return { topic, text };
}

export class MqttWsRelay {
  private ws: WebSocket | null = null;
  private readonly topic: string;
  private readonly clientId: string;
  private readonly callbacks: MqttRelayCallbacks;
  private readonly brokers: readonly RelayBrokerConfig[];
  private brokerIndex = 0;
  private isReady = false;
  private closed = false;
  private packetId = 1;
  private pendingOutbound: string[] = [];
  private rxBuffer: Uint8Array = new Uint8Array(0);
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    topic: string,
    clientId: string,
    callbacks: MqttRelayCallbacks,
    brokers: readonly RelayBrokerConfig[] = DEFAULT_RELAY_BROKERS,
  ) {
    this.topic = topic;
    this.clientId = clientId;
    this.callbacks = callbacks;
    this.brokers = brokers;
  }

  public get ready(): boolean {
    return this.isReady && !this.closed && this.ws?.readyState === WebSocket.OPEN;
  }

  public get activeBrokerName(): string {
    return this.brokers[this.brokerIndex]?.name ?? 'WSS-Relay';
  }

  public connect(): void {
    if (this.closed) return;
    if (typeof WebSocket === 'undefined') {
      this.callbacks.onError?.('WebSocket unavailable', this.activeBrokerName);
      return;
    }
    this.openBroker(this.brokerIndex);
  }

  public ensureConnected(): void {
    if (this.closed || typeof WebSocket === 'undefined') return;
    const rs = this.ws?.readyState;
    if (this.isReady && rs === WebSocket.OPEN) return;
    if (rs === WebSocket.CONNECTING) return;
    this.openBroker(this.brokerIndex);
  }

  private clearTimers(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.connectTimer !== null) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private openBroker(index: number): void {
    if (this.closed) return;
    this.clearTimers();
    this.isReady = false;
    this.rxBuffer = new Uint8Array(0);
    this.brokerIndex = index % this.brokers.length;
    const broker = this.brokers[this.brokerIndex];

    try {
      this.ws?.close();
    } catch {
      /* noop */
    }

    let ws: WebSocket;
    try {
      ws = new WebSocket(broker.url, 'mqtt');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'WebSocket init failed';
      this.callbacks.onError?.(msg, broker.name);
      this.scheduleNextBroker();
      return;
    }

    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    this.connectTimer = setTimeout(() => {
      if (this.ws !== ws || this.closed || this.isReady) return;
      this.callbacks.onError?.('CONNECT_TIMEOUT', broker.name);
      try {
        ws.close();
      } catch {
        /* noop */
      }
      this.scheduleNextBroker();
    }, 6000);

    ws.onopen = () => {
      if (this.ws !== ws || this.closed) return;
      try {
        ws.send(buildConnectPacket(this.clientId, 30));
      } catch {
        this.scheduleNextBroker();
      }
    };

    ws.onmessage = (ev: MessageEvent) => {
      if (this.ws !== ws || this.closed) return;
      const handleBytes = (incoming: Uint8Array) => {
        const combined =
          this.rxBuffer.length > 0 ? concatBytes(this.rxBuffer, incoming) : incoming;
        let offset = 0;
        const packets: ParsedMqttPacket[] = [];
        while (offset + 2 <= combined.length) {
          const header = combined[offset];
          const type = (header >> 4) & 0x0f;
          const flags = header & 0x0f;
          const rem = decodeRemainingLength(combined, offset + 1);
          if (!rem) break;
          const bodyStart = offset + 1 + rem.bytesRead;
          const bodyEnd = bodyStart + rem.value;
          if (bodyEnd > combined.length) break;
          packets.push({
            type,
            flags,
            payload: combined.slice(bodyStart, bodyEnd),
          });
          offset = bodyEnd;
        }
        this.rxBuffer = offset < combined.length ? combined.slice(offset) : new Uint8Array(0);
        for (const pkt of packets) {
          if (pkt.type === 2) {
            // CONNACK
            const returnCode = pkt.payload[1] ?? 0xff;
            if (returnCode === 0) {
              this.packetId = (this.packetId % 0xffff) + 1;
              ws.send(buildSubscribePacket(this.packetId, this.topic));
            } else {
              this.callbacks.onError?.(`CONNACK_${returnCode}`, broker.name);
              try {
                ws.close();
              } catch {
                /* noop */
              }
              this.scheduleNextBroker();
            }
          } else if (pkt.type === 9) {
            // SUBACK
            if (this.connectTimer !== null) {
              clearTimeout(this.connectTimer);
              this.connectTimer = null;
            }
            if (!this.isReady) {
              this.isReady = true;
              this.startPingLoop(ws);
              this.flushPending();
              this.callbacks.onReady?.(broker.name);
            }
          } else if (pkt.type === 3) {
            // PUBLISH
            const decoded = extractPublishPayload(pkt);
            if (decoded && decoded.topic === this.topic) {
              this.callbacks.onMessage(decoded.text);
            }
          }
        }
      };

      if (ev.data instanceof ArrayBuffer) {
        handleBytes(new Uint8Array(ev.data));
      } else if (ev.data instanceof Uint8Array) {
        handleBytes(ev.data);
      } else if (typeof Blob !== 'undefined' && ev.data instanceof Blob) {
        ev.data
          .arrayBuffer()
          .then((ab) => {
            if (this.ws === ws && !this.closed) {
              handleBytes(new Uint8Array(ab));
            }
          })
          .catch(() => {
            /* ignore */
          });
      }
    };

    ws.onerror = () => {
      if (this.ws !== ws || this.closed) return;
      this.callbacks.onError?.('WS_ERROR', broker.name);
    };

    ws.onclose = () => {
      if (this.ws !== ws || this.closed) return;
      const wasReady = this.isReady;
      this.isReady = false;
      this.clearTimers();
      if (wasReady) {
        this.callbacks.onDisconnected?.(broker.name);
      }
      this.scheduleNextBroker();
    };
  }

  private startPingLoop(ws: WebSocket): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
    }
    this.pingTimer = setInterval(() => {
      if (this.ws !== ws || this.closed || ws.readyState !== WebSocket.OPEN) return;
      try {
        ws.send(MQTT_PINGREQ_PACKET);
      } catch {
        /* reconnect handled by onclose */
      }
    }, 20000);
  }

  private scheduleNextBroker(): void {
    if (this.closed || this.reconnectTimer !== null) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.closed) return;
      this.openBroker(this.brokerIndex + 1);
    }, 1200);
  }

  private flushPending(): void {
    if (!this.ready || !this.ws) return;
    while (this.pendingOutbound.length > 0) {
      const next = this.pendingOutbound.shift()!;
      try {
        this.ws.send(buildPublishPacket(this.topic, next));
      } catch {
        this.pendingOutbound.unshift(next);
        break;
      }
    }
  }

  public publish(payloadText: string): boolean {
    if (this.closed) return false;
    if (this.ready && this.ws) {
      try {
        this.ws.send(buildPublishPacket(this.topic, payloadText));
        return true;
      } catch {
        this.pendingOutbound.push(payloadText);
        return false;
      }
    }
    // Queue up to 16 messages while connecting/reconnecting
    if (this.pendingOutbound.length < 16) {
      this.pendingOutbound.push(payloadText);
    }
    return true;
  }

  public close(): void {
    this.closed = true;
    this.isReady = false;
    this.pendingOutbound = [];
    this.rxBuffer = new Uint8Array(0);
    this.clearTimers();
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(MQTT_DISCONNECT_PACKET);
        }
        this.ws.close();
      } catch {
        /* noop */
      }
      this.ws = null;
    }
  }
}
