// One WebRTC data channel between the host and one guest (GDD 6, ADR-0005). No
// signaling server: the host writes an offer code, the guest answers with a reply
// code, each carried by hand (the invite link, a chat message). ICE is not trickled:
// each side waits for its addresses before writing its code, so one code each way
// is enough. Messages are JSON, one per data-channel message, ordered and reliable.

import { decodeSignal, encodeSignal } from './signal-code';

/** The channel as the sessions use it. */
export interface PeerLink {
  /** Sends one message (dropped while the channel is not open). */
  send(msg: unknown): void;
  close(): void;
  readonly open: boolean;
  /** Each message, parsed from JSON; a message that is not JSON arrives as its raw string. */
  onMessage: (data: unknown) => void;
  onOpen: () => void;
  /** The channel closed or the connection failed. */
  onClose: () => void;
}

/** The ICE settings both sides use: data/config.json's `network` block. */
export interface IceSettings {
  readonly iceServers: readonly string[];
  readonly gatherSeconds: number;
}

/** The host's side of one seat's connection: the invite code, then the guest's reply. */
export interface HostOffer {
  readonly code: string;
  readonly link: PeerLink;
  /** Takes the guest's reply code; false when it is not a valid reply. */
  accept(reply: string): Promise<boolean>;
}

/** Opens a connection for one seat and writes its invite code. */
export async function hostOffer(ice: IceSettings): Promise<HostOffer> {
  const pc = connection(ice);
  const link = wrap(pc, pc.createDataChannel('game', { ordered: true }));
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc, ice.gatherSeconds);
  const code = encodeSignal({ type: 'offer', sdp: pc.localDescription!.sdp });
  return {
    code, link,
    async accept(reply: string): Promise<boolean> {
      const s = decodeSignal(reply);
      if (!s || s.type !== 'answer' || pc.signalingState !== 'have-local-offer') return false;
      try { await pc.setRemoteDescription({ type: 'answer', sdp: s.sdp }); return true; } catch { return false; }
    },
  };
}

/** The guest's side: reads the invite code and writes the reply. Null when the code is not an invite. */
export async function guestAnswer(invite: string, ice: IceSettings): Promise<{ code: string; link: PeerLink } | null> {
  const s = decodeSignal(invite);
  if (!s || s.type !== 'offer') return null;
  const pc = connection(ice);
  const link = wrapLater(pc);
  try {
    await pc.setRemoteDescription({ type: 'offer', sdp: s.sdp });
    await pc.setLocalDescription(await pc.createAnswer());
  } catch {
    pc.close();
    return null;
  }
  await gathered(pc, ice.gatherSeconds);
  return { code: encodeSignal({ type: 'answer', sdp: pc.localDescription!.sdp }), link };
}

function connection(ice: IceSettings): RTCPeerConnection {
  return new RTCPeerConnection({ iceServers: ice.iceServers.length ? [{ urls: [...ice.iceServers] }] : [] });
}

/** Waits until the browser has its addresses, or `seconds` pass: the code carries what it has. */
function gathered(pc: RTCPeerConnection, seconds: number): Promise<void> {
  return new Promise(resolve => {
    if (pc.iceGatheringState === 'complete') { resolve(); return; }
    const done = (): void => { clearTimeout(timer); pc.removeEventListener('icegatheringstatechange', check); resolve(); };
    const check = (): void => { if (pc.iceGatheringState === 'complete') done(); };
    const timer = setTimeout(done, seconds * 1000);
    pc.addEventListener('icegatheringstatechange', check);
  });
}

/** A link over a channel the guest receives once the connection is up. */
function wrapLater(pc: RTCPeerConnection): PeerLink {
  const link = new Link(pc);
  pc.addEventListener('datachannel', e => link.attach(e.channel));
  return link;
}

function wrap(pc: RTCPeerConnection, ch: RTCDataChannel): PeerLink {
  const link = new Link(pc);
  link.attach(ch);
  return link;
}

/** A PeerLink over one connection and its channel. */
class Link implements PeerLink {
  onMessage: (data: unknown) => void = () => {};
  onOpen: () => void = () => {};
  onClose: () => void = () => {};
  private ch: RTCDataChannel | null = null;
  private closed = false;
  private opened = false;

  constructor(private readonly pc: RTCPeerConnection) {
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.lost();
    });
  }

  get open(): boolean { return this.ch?.readyState === 'open'; }

  send(msg: unknown): void {
    if (this.ch?.readyState === 'open') this.ch.send(JSON.stringify(msg));
  }

  close(): void {
    this.ch?.close();
    this.pc.close();
    this.lost();
  }

  attach(ch: RTCDataChannel): void {
    this.ch = ch;
    ch.addEventListener('open', () => this.opening());
    ch.addEventListener('close', () => this.lost());
    ch.addEventListener('message', e => {
      const text = typeof e.data === 'string' ? e.data : '';
      let data: unknown = text;
      try { data = JSON.parse(text); } catch { /* not JSON: the session refuses it */ }
      this.onMessage(data);
    });
    // A channel the guest receives can be open already, and still fire 'open': once is enough.
    if (ch.readyState === 'open') queueMicrotask(() => this.opening());
  }

  private opening(): void {
    if (this.opened) return;
    this.opened = true;
    this.onOpen();
  }

  private lost(): void {
    if (this.closed) return;
    this.closed = true;
    this.onClose();
  }
}
