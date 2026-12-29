import { io } from "socket.io-client";

const rawServerUrl = import.meta.env.VITE_SERVER_URL?.trim();

// Persistent ID for this browser tab (allows reloading and rejoining the same room)
let playerId = sessionStorage.getItem("skyjo_player_id");
if (!playerId) {
  playerId = crypto.randomUUID();
  sessionStorage.setItem("skyjo_player_id", playerId);
}
// console.log("socket:", socket.id, "player:", playerId);
export const socket = io(
  rawServerUrl || "http://localhost:3001",
  { auth: { playerId } }
);
// export const socket = io(SERVER_URL, {
//   auth: { playerId }, // Automatically sent on every connect and reconnect
// });

export { playerId };