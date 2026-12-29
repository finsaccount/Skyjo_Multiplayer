import { useEffect, useState } from 'react'
import { playerId, socket } from './socket.js';
import { currentScorePlayer } from '../../shared/utils/skyjoRules.js';
function Header(){
    // Round #, Phase, Scoreboard
}
    //helper class for handling color coding of cards
function getCardColorClass(card){
    if(!card || !card.isFaceUp) return 'face-down';
    if(card.value <0) return 'val-negative';
    if(card.value ===0) return 'val-zero';
    if(card.value <=4) return 'val-low';
    if(card.value <=8) return 'val-mid';
    return 'val-high';
}
// Card Component
function Card({card, isInteractive, onClick}){
    // rendering the card 
    // firing onClick(card.id) if its interactive
    if(!card) return <div className="card empty">Empty</div>;
    if (card.isRemoved) return <div className="card removed"/>;
    const colorClass = getCardColorClass(card);
    const handleClick = () =>{
        if(isInteractive && onClick){
            onClick(card.id);
        }
    }
    return(
        <div
            className={`card ${colorClass} ${isInteractive ? 'interactive' : ''}`}
            onClick={() => isInteractive && onClick && onClick(card.id)}
        >
            {card.isFaceUp ? card.value : 'SKYJO'}
        </div>
  );
}
function CardGrid({grid, isInteractive, onCardClick}){
    // map through array to render the card components
    return(
        <div className="cardGrid">
            {grid.flat().map((card)=>(
                <Card
                    key={card.id}
                    card={card}
                    isInteractive = {isInteractive}
                    onClick = {onCardClick}
                />
            ))}
        </div>
    )
}
function PlayerBoard({player, isCurrentTurn, turnStep, phase, onCardClick }){
    // passing grid data to CardGrid
    const isLocalPlayer = player.id === playerId;
    const canInteractWithGrid =
    (phase === "SETUP" &&
        isLocalPlayer &&
        player.grid.flat().filter(c => c.isFaceUp).length < 2) ||
    ((phase === "PLAYING" || phase === "FINAL_TURN") &&
        isLocalPlayer &&
        isCurrentTurn &&
        (turnStep === "RESOLVE" || turnStep === "FLIP_ONE"));    
    return (
        <div 
            className={`playerBoard ${isCurrentTurn? 'active-turn': ''}`}
        >
            <p>{player.name}</p>
            <p>{currentScorePlayer(player)}</p>
            <CardGrid
                grid = {player.grid}
                isInteractive = {canInteractWithGrid}
                onCardClick={(cardId) => canInteractWithGrid && onCardClick(player.id, cardId)}            
            />
        </div>
    );

}
function OpponentsArea({ ops, activePlayerId, phase, onCardClick }){
    // rendering of opponents board 
    return (
        <div className="opponents-row">
            {ops.map(player => (
                <PlayerBoard
                    key={player.id}
                    player={player}
                    phase = {phase}
                    isCurrentTurn={player.id === activePlayerId}
                    onCardClick={onCardClick}
                />
            ))}
        </div>
    );
}
function CenterBoard({drawCount, topDiscard, heldCard, onDrawDeck, onDrawDiscard, onDiscardHeld, turnStep, drewFromDiscardPile}){
    // deck Pile (clickable when the turn is draw state)
    // discard Pile (clickabe to draw or discardd)
    // active card Slot (held card)
    const canDiscardHeld = turnStep === "RESOLVE" && !drewFromDiscardPile;    
    const handleDiscardClick = () => {
        if(turnStep === "DRAW"){
            onDrawDiscard();
        }else if(canDiscardHeld){
            onDiscardHeld();
        }
    };
    return (
        <div className="CenterBoard">
        {/* A 3 Column Design of HeldCard/TopDiscard/#CardsLeft */}
         {/* Deck Pile */}
            <div
                className="card"
                onClick={turnStep === "DRAW" ? onDrawDeck : undefined}
            >
                {drawCount}
            </div>

            {/* Discard Pile */}
            <Card
                card={topDiscard}
                isInteractive={turnStep === "DRAW" || canDiscardHeld}
                onClick={handleDiscardClick}
            />

            {/* Active Card Slot (Held Card) */}
            <Card card={heldCard} isInteractive={false} onClick={() => {}} />
        </div>
    );
}
function CurrentPlayerArea({player, activePlayerId, phase, onCardClick}){
    //YOUR BOARD 
    return (
    <PlayerBoard
            player={player}
            phase = {phase}
            isCurrentTurn = {player.id === activePlayerId}
            onCardClick={onCardClick}
        />
    );
}
function GameContainer(){
    const [playerName, setPlayerName] = useState('');
    const [roomId, setRoomId] = useState('');
    const [joined, setJoined] = useState(false);
    const [roomPlayers, setRoomPlayers] = useState([]);
    const [gameState, setGameState] = useState(null);
    
    useEffect(() => {
        socket.on('room_update', (players) => setRoomPlayers(players));
        socket.on('game_update', (newState) => setGameState(newState));
        const savedRoom = sessionStorage.getItem('skyjo_room');
        const savedName = sessionStorage.getItem('skyjo_name');
        if(savedRoom && savedName){
            socket.emit('join_room', {roomId: savedRoom, playerName: savedName});

        }
        return () => {
            socket.off('room_update');
            socket.off('game_update');
        };
    }, []);
    const handleJoinRoom = () =>{
        if(!playerName.trim() || !roomId.trim()) return;
        sessionStorage.setItem('skyjo_name', playerName);
        sessionStorage.setItem('skyjo_room', roomId);
        socket.emit('join_room', { roomId, playerName });
        setJoined(true);
    };

    const handleLeaveRoom = () => {
        sessionStorage.removeItem('skyjo_name');
        sessionStorage.removeItem('skyjo_room');
        setJoined(false);
        setGameState(null);
        window.location.reload();
    };
    // 1. Lobby Screen (before game starts)
    if (!gameState) {
        return (
            <div className="lobby">
                <h2>Skyjo Multiplayer</h2>
                {!joined ? (
                    <>
                        <input placeholder="Your Name" value={playerName} onChange={e => setPlayerName(e.target.value)} />
                        <input placeholder="Room Code" value={roomId} onChange={e => setRoomId(e.target.value)} />
                        <button onClick={handleJoinRoom}>Join Room</button>
                    </>
                ) : (
                    <>
                        <h3>Room: {roomId}</h3>
                        <ul>{roomPlayers.map(p => <li key={p.id}>{p.name}</li>)}</ul>
                        <button onClick={() => socket.emit('start_game', roomId)}>Start Game</button>
                    </>
                )}
            </div>
        );
    }

    // 2. Active Game Screen
    const topDiscard = gameState.discardPile[gameState.discardPile.length - 1];
    const localPlayer = gameState.players.find(p => p.id === playerId);
    const opponents = gameState.players.filter(p => p.id !== playerId);

    const handleCardClick = (clickedPlayerId, cardId) => {
        if (clickedPlayerId !== playerId) return; // Can only click your own board

        if (gameState.phase === "SETUP") {
            socket.emit('player_action', { roomId, type: 'FLIP_INITIAL', cardId });
        } else if (gameState.phase === "PLAYING" || gameState.phase === "FINAL_TURN") {
            if (gameState.turnStep === "RESOLVE") {
                socket.emit('player_action', { roomId, type: 'SWAP_CARD', cardId });
            } else if (gameState.turnStep === "FLIP_ONE") {
                socket.emit('player_action', { roomId, type: 'FLIP_BOARD', cardId });
            }
        }
    };
    const activePlayerId = gameState.players[gameState.currentPlayerIndex].id;
    return (
        <div className="game-screen">
        <div className="rotate-warning">Rotate your phone horizontally to play!</div>
        {/*Status Bars */}
        <header className="status-bar">
            <span>Phase: <strong>{gameState.phase}</strong></span>
            <span>Turn: <strong>{gameState.players[gameState.currentPlayerIndex].name}</strong> ({gameState.turnStep})</span>
        </header>
            {(gameState.phase === "ROUND_OVER" || gameState.phase === "GAME_OVER") && (
                <div className="scoreboard-modal">
                    <h2>
                        {gameState.phase === "GAME_OVER"
                            ? "Final Standings"
                            : "Round Summary"}
                    </h2>

                    {gameState.players.map(p => (
                        <p key={p.id}>
                            {p.name}: +{p.roundScore} pts (Total: {p.totalScore})
                        </p>
                    ))}

                    {gameState.phase === "ROUND_OVER" && (
                        <button
                            onClick={() => socket.emit(
                                'player_action',
                                { roomId, type: 'NEXT_ROUND' }
                            )}
                        >
                            Start Next Round
                        </button>
                    )}
                </div>
            )}

            <main
                className={[
                    "table-matrix",
                    `player-count-${gameState.players.length}`,
                    gameState.players.length === 2 ? "two-player" : "",
                    gameState.players.length === 3 ? "player-count-3" : ""
                ].filter(Boolean).join(" ")}
            >
                <div className="center-zone">
                    <CenterBoard
                        drawCount={gameState.drawCount}
                        topDiscard={topDiscard}
                        heldCard={gameState.heldCard}
                        drewFromDiscardPile={gameState.drewFromDiscardPile}
                        onDrawDeck={() => socket.emit(
                            'player_action',
                            { roomId, type: 'DRAW_DECK' }
                        )}
                        onDrawDiscard={() => socket.emit(
                            'player_action',
                            { roomId, type: 'DRAW_DISCARD' }
                        )}
                        onDiscardHeld={() => socket.emit(
                            'player_action',
                            { roomId, type: 'DISCARD_HELD' }
                        )}
                        turnStep={gameState.turnStep}
                    />
                </div>

                <div className="seat seat-me">
                    <PlayerBoard
                        player={localPlayer}
                        phase = {gameState.phase}
                        turnStep = {gameState.turnStep}
                        isCurrentTurn={localPlayer.id === activePlayerId}
                        onCardClick={handleCardClick}
                    />
                </div>

                {opponents.map((op, idx) => (
                    <div key={op.id} className={`seat seat-opp-${idx + 1}`}>
                        <PlayerBoard
                            key={op.id}
                            player={op}
                            phase = {gameState.phase}
                            turnStep = {gameState.turnStep}
                            isCurrentTurn={op.id === activePlayerId}
                            onCardClick={handleCardClick}
                        />
                    </div>
                ))}
        </main>
    </div>
    );
}
export default GameContainer;