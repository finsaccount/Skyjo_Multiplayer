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
function getTurnPrompt({ phase, turnStep, isLocalTurn, activePlayerName, drewFromDiscardPile, localFaceUpCount }) {
    if(phase === "SETUP") {
        if(localFaceUpCount < 2) {
            return `Reveal 2 starting cards on your grid (${localFaceUpCount}/2 revealed)`;
        }
        return 'Waiting for other players to reveal their starting cards...';
    }
    if(!isLocalTurn) {
        return `Waiting for ${activePlayerName} to take their turn...`;
    }
    if(turnStep === "DRAW") {
        return 'Choose to draw from the deck or discard pile.';
    }if(turnStep === "RESOLVE") {
        if(drewFromDiscardPile) {
            return 'You took the Discard card. Choose a card from your grid to swap with it.';
        }
        return 'Replace card on your grid, or discard this card to flip a face-down card on your grid.';
    }if(turnStep === "FLIP_ONE") {
        return 'Flip one face-down card on your grid.';
    }
    return phase; 
}
// Card Component
function Card({card, isInteractive, onClick, label}){
    // rendering the card 
    // firing onClick(card.id) if its interactive
    if(!card) return <div className="card empty">{label || 'EMPTY'}</div>;
    if (card.isRemoved) return <div className="card removed" aria-hidden="true"/>;
    const colorClass = getCardColorClass(card);
//     const handleClick = () =>{
//         if(isInteractive && onClick){
//             onClick(card.id);
//         }
//     }
//     return(
//         <div
//             className={`card ${colorClass} ${isInteractive ? 'interactive' : ''}`}
//             onClick={() => isInteractive && onClick && onClick(card.id)}
//         >
//             {card.isFaceUp ? card.value : 'SKYJO'}
//         </div>
//   );
    return (
        <button
            type="button"
            disabled={!isInteractive}
            className={`card ${colorClass} ${isInteractive ? 'interactive' : ''}`}
            onClick={() => isInteractive && onClick && onClick(card.id)}
            aria-label={label || (card.isFaceUp ? `Card value ${card.value}` : 'Face-down card')}
        >
            {card.isFaceUp ? card.value : 'SKYJO'}
        </button>
    );
}
function CardGrid({grid, isInteractive, isCardInteractive, onCardClick}){
    // map through array to render the card components
    return(
        <div className="cardGrid">
            {grid.flat().map((card)=>{
                const cardCanClick = isInteractive && !card.isRemoved && (isCardInteractive? isCardInteractive(card): true);
                return(
                    <Card
                        key={card.id}
                        card={card}
                        isInteractive = {cardCanClick}
                        onClick = {onCardClick}
                    />
                    );
                })}
        </div>
    );
}
function PlayerBoard({player, isCurrentTurn, turnStep, phase, isLocal,  onCardClick }){
    // passing grid data to CardGrid
    const faceUpCount = player.grid.flat().filter((c) => !c.isRemoved && c.isFaceUp).length;
    const canInteractWithGrid =
        isLocal &&
        ((phase === 'SETUP' && faceUpCount < 2) ||
            ((phase === 'PLAYING' || phase === 'FINAL_TURN') &&
                isCurrentTurn &&
                (turnStep === 'RESOLVE' || turnStep === 'FLIP_ONE')));

    const isCardInteractive = (card) => {
        if (!canInteractWithGrid) return false;
        if (phase === 'SETUP') return !card.isFaceUp;
        if (turnStep === 'RESOLVE') return true;
        if (turnStep === 'FLIP_ONE') return !card.isFaceUp;
        return false;
    };
    return (
        <section
            className={`playerBoard ${isLocal ? 'local-board' : 'opponent-board'} ${
                isCurrentTurn ? 'active-turn' : ''
            }`}
        >
            <div className="board-header">
                <span className="player-name">
                    {player.name} {isLocal ? '(You)' : ''}
                </span>
                <span className="player-scores">
                    Board: <strong>{currentScorePlayer(player)}</strong> · Total:{' '}
                    <strong>{player.totalScore ?? 0}</strong>
                </span>
            </div>

            <CardGrid
                grid={player.grid}
                isInteractive={canInteractWithGrid}
                isCardInteractive={isCardInteractive}
                onCardClick={(cardId) => onCardClick(player.id, cardId)}
            />
        </section>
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
function CenterBoard({drawCount,topDiscard,heldCard,turnStep,drewFromDiscardPile,isLocalTurn, phase,onDrawDeck,onDrawDiscard,onDiscardHeld}){
    // deck Pile (clickable when the turn is draw state)
    // discard Pile (clickabe to draw or discardd)
    // active card Slot (held card)
    const isActiveTurnPhase = phase === "PLAYING" || phase === "FINAL_TURN";
    const canDraw = isLocalTurn && isActiveTurnPhase && turnStep === 'DRAW';
    const canDiscardHeld =
        isLocalTurn && isActiveTurnPhase && turnStep === 'RESOLVE' && !drewFromDiscardPile;

    const handleDiscardClick = () => {
        if (canDraw && topDiscard) {
            onDrawDiscard();
        } else if (canDiscardHeld) {
            onDiscardHeld();
        }
    };
    return (
        <div className="center-lane">
            <div className="pile-slot">
                <span className="slot-label">Deck ({drawCount})</span>
                <button
                    type="button"
                    disabled={!canDraw || drawCount <= 0}
                    className={`card face-down ${canDraw && drawCount > 0 ? 'interactive' : ''}`}
                    onClick={canDraw ? onDrawDeck : undefined}
                >
                    {drawCount > 0 ? 'DRAW' : '0'}
                </button>
            </div>

            <div className="flow-arrow" aria-hidden="true">→</div>

            <div className="pile-slot">
                <span className="slot-label">Held Card</span>
                <Card
                    card={heldCard}
                    isInteractive={false}
                    label={heldCard ? undefined : 'None'}
                />
                {canDiscardHeld && (
                    <button
                        type="button"
                        className="secondary-action-btn"
                        onClick={onDiscardHeld}
                    >
                        Discard &amp; Flip 1
                    </button>
                )}
            </div>

            <div className="flow-arrow" aria-hidden="true">→</div>

            <div className="pile-slot">
                <span className="slot-label">
                    {canDiscardHeld ? 'Click to Discard' : 'Discard Pile'}
                </span>
                <Card
                    card={topDiscard}
                    isInteractive={Boolean((canDraw && topDiscard) || canDiscardHeld)}
                    onClick={handleDiscardClick}
                />
            </div>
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
            setRoomId(savedRoom);
            setPlayerName(savedName);
            setJoined(true);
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
                        <div className="lobby-actions">
                            <button onClick={() => socket.emit('start_game', roomId)}>Start Game</button>
                            <button onClick={()=> socket.emit('add_bot', roomId)}>Add Bot</button>
                            <button type="button" className="ghost-btn" onClick={handleLeaveRoom}>Leave Room</button>
                        </div>
                    </>
                )}
            </div>
        );
    }

    // 2. Active Game Screen
    const topDiscard = gameState.discardPile[gameState.discardPile.length - 1];
    const localPlayer = gameState.players.find((p) => p.id === playerId) || gameState.players[0];
    const opponents = gameState.players.filter((p) => p.id !== localPlayer.id);
    const activePlayer = gameState.players[gameState.currentPlayerIndex];
    const isLocalTurn = activePlayer?.id === localPlayer.id;
    const localFaceUpCount = localPlayer.grid.flat().filter((c) => !c.isRemoved && c.isFaceUp).length;
    const handleCardClick = (clickedPlayerId, cardId) => {
        console.log("board card clicked", {
            clickedPlayerId,
            localPlayerId: playerId,
            cardId,
            phase: gameState.phase,
            turnStep: gameState.turnStep,
            activePlayerId:
            gameState.players[gameState.currentPlayerIndex]?.id
        });
        if (clickedPlayerId !== localPlayer.id) return; // Can only click your own board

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
    const promptText = getTurnPrompt({phase:gameState.phase, turnStep: gameState.turnStep, isLocalTurn, activePlayerName: activePlayer?.name||'Player', drewFromDiscardPile: gameState.drewFromDiscardPile, localFaceUpCount});
    const activePlayerId = gameState.players[gameState.currentPlayerIndex].id;
    return (
        <div className="game-screen strip-layout">
            <header className="status-bar">
                <div className="status-meta">
                    <span>Round <strong>{gameState.round || 1}</strong></span>
                    <span className="phase-pill">{gameState.phase.replace('_', ' ')}</span>
                </div>
                <p className="context-banner">{promptText}</p>
                <button type="button" className="ghost-btn" onClick={handleLeaveRoom}>
                    Leave
                </button>
            </header>

            {(gameState.phase === 'ROUND_OVER' || gameState.phase === 'GAME_OVER') && (
                <div className="scoreboard-modal">
                    <h2>{gameState.phase === 'GAME_OVER' ? 'Final Standings' : 'Round Summary'}</h2>
                    {gameState.players.map((p) => (
                        <p key={p.id}>
                            {p.name}: +{p.roundScore} pts (Total: {p.totalScore})
                        </p>
                    ))}
                    {gameState.phase === 'ROUND_OVER' && (
                        <button
                            type="button"
                            onClick={() => socket.emit('player_action', { roomId, type: 'NEXT_ROUND' })}
                        >
                            Start Next Round
                        </button>
                    )}
                </div>
            )}

            <main className="strip-main">
                <div className="opponents-strip">
                    {opponents.map((op) => (
                        <PlayerBoard
                            key={op.id}
                            player={op}
                            phase={gameState.phase}
                            turnStep={gameState.turnStep}
                            isCurrentTurn={op.id === activePlayer?.id}
                            isLocal={false}
                            onCardClick={handleCardClick}
                        />
                    ))}
                </div>

                <CenterBoard
                    drawCount={gameState.drawCount}
                    topDiscard={topDiscard}
                    heldCard={gameState.heldCard}
                    turnStep={gameState.turnStep}
                    drewFromDiscardPile={gameState.drewFromDiscardPile}
                    isLocalTurn={isLocalTurn}
                    phase={gameState.phase}
                    onDrawDeck={() => socket.emit('player_action', { roomId, type: 'DRAW_DECK' })}
                    onDrawDiscard={() => socket.emit('player_action', { roomId, type: 'DRAW_DISCARD' })}
                    onDiscardHeld={() => socket.emit('player_action', { roomId, type: 'DISCARD_HELD' })}
                />

                <div className="local-dock">
                    <PlayerBoard
                        player={localPlayer}
                        phase={gameState.phase}
                        turnStep={gameState.turnStep}
                        isCurrentTurn={isLocalTurn}
                        isLocal={true}
                        onCardClick={handleCardClick}
                    />
                </div>
            </main>
        </div>
    );
}
export default GameContainer;