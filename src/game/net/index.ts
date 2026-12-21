// The network system's door (GDD 6, ADR-0009): the protocol and the two sessions.
// Pure and synchronous like the rest of src/game: the WebRTC transport is in src/play.

export { cleanName, parseGuestMessage, parseHostMessage, PROTOCOL_VERSION, STARTING_MAX, TOKEN_MIN } from './protocol';
export type { GuestMessage, HostMessage, RefuseReason, RoomGuest, RoomLook, RoomPack, RoomSeat, RoomSetup } from './protocol';
export { HostSession } from './host';
export type { HookSeat, HostGuest, HostOutbox, RoomHooks } from './host';
export { GuestSession } from './guest';
export type { GuestOutbox, GuestState } from './guest';
