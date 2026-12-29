import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import {
    initializeGame,
    flipInitialCard,
    drawFromDeck,
    drawFromDiscard,
    swapWithBoardCard,
    discardHeldCard,
    flipBoardCard,
    startNextRound
} from '../shared/utils/skyjoRules.js';

const allowedOrigins = [
    "http://localhost:5173",
    "https://localhost:5173",
    process.env.CLIENT_URL
].filter(Boolean);

const app = express();
app.use(cors({ origin: allowedOrigins }));

app.get('/', (req, res) => {
    res.status(200).send('Skyjo Multiplayer WebSocket Server is running.');
});

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: allowedOrigins,
        methods: ["GET", "POST"]
    }
});

const rooms = {};

function sanitizeState(gameState) {
    const clean = structuredClone(gameState);
    clean.drawCount = clean.drawPile.length;
    delete clean.drawPile;

    clean.players.forEach((p) => {
        p.grid.flat().forEach((card) => {
            if (!card.isFaceUp) {
                delete card.value;
            }
        });
    });
    return clean;
}

function broadcastGameState(roomId) {
    const room = rooms[roomId];
    if (!room || !room.gameState) return;
    const cleanState = sanitizeState(room.gameState);
    io.to(roomId).emit('game_update', cleanState);
}

export function computeBotMove(gameState, bot) {
    const botGrid = bot.grid.flat().filter((c) => !c.isRemoved);
    const firstFaceDown = botGrid.find((c) => !c.isFaceUp);
    const faceUpCards = botGrid.filter((c) => c.isFaceUp);

    // 1. SETUP: flip up to 2 starting cards
    if (gameState.phase === "SETUP") {
        const faceUpCount = faceUpCards.length;
        if (faceUpCount >= 2 || !firstFaceDown) return gameState;
        return flipInitialCard(gameState, bot.id, firstFaceDown.id);
    }

    if (gameState.phase !== "PLAYING" && gameState.phase !== "FINAL_TURN") {
        return gameState;
    }

    // 2. DRAW: take top discard if <= 1, otherwise draw from deck
    if (gameState.turnStep === "DRAW") {
        const topDiscard = gameState.discardPile[gameState.discardPile.length - 1];
        if (topDiscard && topDiscard.value <= 1) {
            return drawFromDiscard(gameState);
        }
        return drawFromDeck(gameState);
    }

    // 3. RESOLVE: swap if held <= 2, otherwise discard (if from deck) or swap
    if (gameState.turnStep === "RESOLVE" && gameState.heldCard) {
        const highestFaceUp = [...faceUpCards].sort((a, b) => b.value - a.value)[0];

        if (gameState.heldCard.value <= 2) {
            const target = highestFaceUp || firstFaceDown;
            if (target) {
                return swapWithBoardCard(gameState, bot.id, target.id);
            }
        }

        if (!gameState.drewFromDiscardPile) {
            return discardHeldCard(gameState);
        }

        const fallbackTarget = highestFaceUp || firstFaceDown;
        if (fallbackTarget) {
            return swapWithBoardCard(gameState, bot.id, fallbackTarget.id);
        }
        return gameState;
    }

    // 4. FLIP_ONE: flip a face-down card on the bot's grid
    if (gameState.turnStep === "FLIP_ONE") {
        if (firstFaceDown) {
            return flipBoardCard(gameState, bot.id, firstFaceDown.id);
        }
        // Fallback if no face-down cards remain: swap with highest face-up card
        const highestFaceUp = [...faceUpCards].sort((a, b) => b.value - a.value)[0];
        if (highestFaceUp) {
            // If no face-down cards remain, endTurn is normally already triggered,
            // so return gameState safely without looping.
            return gameState;
        }
    }

    return gameState;
}

function scheduleBotMove(roomId) {
    const room = rooms[roomId];
    if (!room || !room.gameState) return;

    if (room.botTimer) {
        clearTimeout(room.botTimer);
        room.botTimer = null;
    }

    const state = room.gameState;
    if (state.phase === "ROUND_OVER" || state.phase === "GAME_OVER") return;

    let botId = null;
    if (state.phase === "SETUP") {
        const bot = state.players.find(
            (p) => p.isBot && p.grid.flat().filter((c) => !c.isRemoved && c.isFaceUp).length < 2
        );
        botId = bot?.id ?? null;
    } else {
        const activePlayer = state.players[state.currentPlayerIndex];
        if (activePlayer?.isBot) {
            botId = activePlayer.id;
        }
    }

    if (!botId) return;

    room.botTimer = setTimeout(() => {
        const currentRoom = rooms[roomId];
        const currentState = currentRoom?.gameState;
        if (!currentRoom || !currentState) return;

        currentRoom.botTimer = null;

        const bot = currentState.players.find((p) => p.id === botId);
        if (!bot) return;

        console.log("bot move", {
            botId,
            phase: currentState.phase,
            turnStep: currentState.turnStep,
            faceUp: bot.grid.flat().filter((c) => !c.isRemoved && c.isFaceUp).length
        });

        const nextState = computeBotMove(currentState, bot);

        if (nextState !== currentState) {
            currentRoom.gameState = nextState;
            broadcastGameState(roomId);
            scheduleBotMove(roomId);
        } else {
            console.warn("BOT MOVE PRODUCED NO STATE CHANGE", {
                botId,
                phase: currentState.phase,
                turnStep: currentState.turnStep
            });
        }
    }, 650);
}

io.on('connection', (socket) => {
    const playerId = socket.handshake.auth?.playerId || socket.id;

    socket.on('join_room', ({ roomId, playerName }) => {
        if (!roomId) return;
        socket.join(roomId);
        socket.data.roomId = roomId;

        if (!rooms[roomId]) {
            rooms[roomId] = {
                players: [],
                gameState: null,
                disconnectTimers: {},
                botTimer: null
            };
        }
        const room = rooms[roomId];

        const existingPlayer = room.players.find((p) => p.id === playerId);
        if (existingPlayer) {
            clearTimeout(room.disconnectTimers[playerId]);
            delete room.disconnectTimers[playerId];
            existingPlayer.socketId = socket.id;
            existingPlayer.disconnected = false;

            io.to(roomId).emit('room_update', room.players);
            if (room.gameState) {
                socket.emit('game_update', sanitizeState(room.gameState));
                scheduleBotMove(roomId);
            }
            return;
        }

        if (!room.gameState) {
            room.players.push({
                id: playerId,
                socketId: socket.id,
                name: playerName || 'Player',
                isBot: false,
                disconnected: false
            });
            io.to(roomId).emit('room_update', room.players);
        }
    });

    socket.on('disconnect', () => {
        const roomId = socket.data.roomId;
        const room = rooms[roomId];
        if (!room) return;

        const player = room.players.find((p) => p.id === playerId);
        if (!player || player.isBot) return;

        player.disconnected = true;
        io.to(roomId).emit('room_update', room.players);

        room.disconnectTimers[playerId] = setTimeout(() => {
            room.players = room.players.filter((p) => p.id !== playerId);
            delete room.disconnectTimers[playerId];

            const humanCount = room.players.filter((p) => !p.isBot).length;
            if (room.players.length === 0 || humanCount === 0) {
                if (room.botTimer) clearTimeout(room.botTimer);
                delete rooms[roomId];
            } else {
                io.to(roomId).emit('player_left', `${player.name} left the game.`);
                io.to(roomId).emit('room_update', room.players);
            }
        }, 30000);
    });

    socket.on('add_bot', (roomId) => {
        const room = rooms[roomId];
        console.log("add_bot received", { roomId, roomExists: Boolean(room), hasGame: Boolean(room?.gameState) });
        if (!room || room.gameState) return;

        const botIndex = room.players.filter((p) => p.isBot).length + 1;
        room.players.push({
            id: `bot_${Date.now()}_${room.players.length}`,
            socketId: null,
            name: `Bot ${botIndex}`,
            isBot: true,
            disconnected: false
        });
        io.to(roomId).emit('room_update', room.players);
    });

    socket.on('start_game', (roomId) => {
        const room = rooms[roomId];
        console.log("start_game received", { roomId, playerCount: room?.players?.length });
        if (!room || room.players.length < 2) return;

        room.gameState = initializeGame(room.players);
        broadcastGameState(roomId);
        scheduleBotMove(roomId);
    });

    socket.on('player_action', ({ roomId, type, cardId }) => {
        const room = rooms[roomId];
        if (!room || !room.gameState) return;

        const state = room.gameState;
        const activePlayerId = state.players[state.currentPlayerIndex]?.id;

        if (state.phase !== "SETUP" && type !== "NEXT_ROUND" && playerId !== activePlayerId) {
            return;
        }

        switch (type) {
            case 'FLIP_INITIAL':
                room.gameState = flipInitialCard(state, playerId, cardId);
                break;
            case 'DRAW_DECK':
                room.gameState = drawFromDeck(state);
                break;
            case 'DRAW_DISCARD':
                room.gameState = drawFromDiscard(state);
                break;
            case 'SWAP_CARD':
                room.gameState = swapWithBoardCard(state, playerId, cardId);
                break;
            case 'DISCARD_HELD':
                room.gameState = discardHeldCard(state);
                break;
            case 'FLIP_BOARD':
                room.gameState = flipBoardCard(state, playerId, cardId);
                break;
            case 'NEXT_ROUND':
                room.gameState = startNextRound(state);
                break;
        }

        broadcastGameState(roomId);
        scheduleBotMove(roomId);
    });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));