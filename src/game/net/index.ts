// The network system's door (GDD 6, ADR-0009): the protocol and the two sessions.
// Pure and synchronous like the rest of src/game: the WebRTC transport is in src/play.

export { cleanName, parseGuestMessage, parseHostMessage, PROTOCOL_VERSION } from './protocol';
export type { GuestMessage, HostMessage, RefuseReason, RoomSeat } from './protocol';
export { HostSession } from './host';
export type { HostOutbox, HostSeat } from './host';
export { GuestSession } from './guest';
export type { GuestOutbox, GuestState } from './guest';
