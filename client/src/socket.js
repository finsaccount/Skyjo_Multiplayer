import { io } from "socket.io-client";
const SERVER_URL = import.meta.env.VITE_SERVER_URL || "http://localhost:3001";

// persistent ID for this browser tab  (to allow for reload and rejoining)
let playerId = sessionStorage.getItem("skyjo_player_id");
if (!playerId){
    playerId = crypto.randomUUID();
    sessionStorage.setItem("skyjo_player_id", playerId);
}
export const socket = io(SERVER_URL, {
    auth: { playerId } //auto sent on every connect and reconnect 
});
export { playerId };