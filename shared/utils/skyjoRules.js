/**
 * Pure state machine for Skyjo game logic.
 * Decoupled from React UI to allow deterministic testing and future WebSocket multiplayer sync.
 */
import { createDeck, shuffleDeck } from "./cards.js";

// const GameState = {
//     phase: "SETUP", // LOBBY -> SetUp (flip 2) -> Play (Repeat) -> Final_Turn -> Scoring (Round Over) -> CheckScore (if ___ -> Game over, else-> SetUp) -> GAME_OVER
//     turnStep: "DRAW", // Draw (deck or discard) | RESOLVING (swap or discard+Flip) | Resolve (any columns)
//     players: [Player, Player], // will need to add multi (more than 2, maybe helper function?)
//     currentPlayerIndex: 0, //start with player 1, will need to add for change in SetUp (after flip 2 cards on each board)
//     drawPile: [Card],
//     discardPile: [Card],
//     heldCard: null //card currently drawn and awaiting to be in discard or players board 
// }; 

function createPlayer(id, name, deck){
    return {
        id: id,
        name: name, 
        grid: setupGrid(deck),
        roundScore: 0,
        totalScore: 0,
        hadFinishedRound: false
    };
}
function setupGrid(deck){
    const grid = [
        deck.splice(0,4),
        deck.splice(0,4),
        deck.splice(0,4)
    ];
    return grid;
}

export function flipInitialCard(gameState, playerId, cardId){
    if(gameState.phase !== "SETUP") return gameState;
    const nextState = structuredClone(gameState);
    const player = nextState.players.find(p=> p.id === playerId);
    if(!player){
        console.error("PLAYER NOT FOUND FOR ID:", playerId)
    }
    const flippedCount = player.grid.flat().filter(card=>card.isFaceUp).length;
    if(flippedCount >=2) return gameState;
    const targetCard = player.grid.flat().find(card=>card.id === cardId);
    if(targetCard && !targetCard.isFaceUp){
        targetCard.isFaceUp = true;
    }
    const allReady = nextState.players.every(
        (p)=> p.grid.flat().filter((c)=>c.isFaceUp).length>=2
    );
    if(allReady){
        nextState.phase = "PLAYING";
        let highestSum = -Infinity;
        nextState.players.forEach((p, idx)=>{
            const sum = p.grid.flat().filter((c)=>c.isFaceUp).reduce((total,c)=> total+c.value, 0);
            if(sum>highestSum){
                highestSum = sum;
                nextState.currentPlayerIndex = idx;
            }
        });
    }
    return nextState;
}
export function endTurn(nextState) {
    const currentIndex = nextState.currentPlayerIndex;
    const currentPlayer = nextState.players[currentIndex];
    console.log("endTurn entered", {phase:nextState.phase, currentIndex, currentPlayerId: currentPlayer.id, currentPlayerName: currentPlayer.name});
    for (let col = 0; col < 4; col++) {
        const column = [
            currentPlayer.grid[0][col],
            currentPlayer.grid[1][col],
            currentPlayer.grid[2][col]
        ];

        const matches =
            column.every(card => card.isFaceUp && !card.isRemoved) && column[0].value === column[1].value && column[1].value === column[2].value;
        console.log("column", col, column.map(card => ({
        id: card.id,
        value: card.value,
        faceUp: card.isFaceUp,
        removed: card.isRemoved
        })), "matches:", matches);
        if (!matches) continue;
        for (const card of column) {
            card.isRemoved = true;
            card.isFaceUp = false;
            nextState.discardPile.push({ ...card, isRemoved: false, isFaceUp: true});
        }
        }
        const boardComplete = currentPlayer.grid.flat().every(card => card.isRemoved || card.isFaceUp);
        if(nextState.phase === "PLAYING" && boardComplete){
            nextState.phase = "FINAL_TURN";
            currentPlayer.hadFinishedRound = true;
            nextState.finalTurnsLeft = nextState.players.length - 1;
        } else if (nextState.phase === "FINAL_TURN") {
            nextState.finalTurnsLeft = (nextState.finalTurnsLeft ?? 1) - 1;
        }

        nextState.currentPlayerIndex = (currentIndex + 1) % nextState.players.length;
        nextState.turnStep = "DRAW";
        nextState.drewFromDiscardPile = false;
        nextState.heldCard = null;

        if (
            nextState.phase === "FINAL_TURN" &&
            nextState.finalTurnsLeft <= 0
        ) {
            nextState.players.forEach(player => {
            player.grid.flat().forEach(card => {
                if (!card.isRemoved) card.isFaceUp = true;
            });
            });

            return roundScore(nextState);
        }

        return nextState;
}
export function drawFromDeck(gameState){
    if(gameState.phase !== "PLAYING" && gameState.phase !== "FINAL_TURN") return gameState;
    if(gameState.turnStep !== "DRAW") return gameState;
    const nextState = structuredClone(gameState);
    if(nextState.drawPile.length === 0){
        // keep top catd of discard pile 
        const topDiscard = nextState.discardPile.pop();
        // set isFaceUp to be false for the remaining cards and then shuffle them
        const cardsToShuffle = nextState.discardPile.map((card) => ({
            ...card,
            isFaceUp: false,
        }));
        nextState.drawPile = shuffleDeck(cardsToShuffle);
        nextState.discardPile = topDiscard ? [topDiscard] : [];
    }
    let heldCard = nextState.drawPile.pop();
    heldCard.isFaceUp = true;
    nextState.heldCard = heldCard;
    nextState.turnStep = "RESOLVE";
    nextState.drewFromDiscardPile = false;
    return nextState;
}
export function drawFromDiscard(gameState){
    if(gameState.phase !== "PLAYING" && gameState.phase !== "FINAL_TURN") return gameState;
    if(gameState.turnStep !== "DRAW") return gameState;
    const nextState = structuredClone(gameState);
    let heldCard = nextState.discardPile.pop();
    nextState.heldCard = heldCard;
    nextState.heldCard.isFaceUp = true;
    nextState.turnStep = "RESOLVE";
    nextState.drewFromDiscardPile = true;
    return nextState;
}

export function swapWithBoardCard(gameState, playerId, cardId){
    if(gameState.turnStep !== "RESOLVE") return gameState;
    const nextState = structuredClone(gameState);
    const activePlayer = nextState.players[nextState.currentPlayerIndex];
    if(!activePlayer || activePlayer.id !== playerId) return gameState;
    if(nextState.drewFromDiscardPile === false && nextState.turnStep === "RESOLVE"){

    }
    for (let r= 0; r<activePlayer.grid.length; r++){
        const c = activePlayer.grid[r].findIndex((card)=>card?.id === cardId);
        if(c!==-1){
            const oldCard = activePlayer.grid[r][c];
            activePlayer.grid[r][c] =nextState.heldCard;
            activePlayer.grid[r][c].isFaceUp = true;
            oldCard.isFaceUp = true;
            nextState.discardPile.push(oldCard);
            nextState.heldCard = null;
            return endTurn(nextState);
        }
    }
    return gameState;
}

export function discardHeldCard(gameState){
    if (gameState.turnStep!=="RESOLVE") return gameState;
    if (gameState.drewFromDiscardPile) return gameState; // must swap a card taken from the discard pile
    const nextState = structuredClone(gameState);
    nextState.discardPile.push(nextState.heldCard);
    nextState.heldCard = null;
    nextState.turnStep = "FLIP_ONE";
    return nextState;
}
export function flipBoardCard(gameState, playerId, cardId){
    if(gameState.turnStep !== "FLIP_ONE") return gameState;
    const nextState = structuredClone(gameState);
    const activePlayer = nextState.players[nextState.currentPlayerIndex];
    if(!activePlayer || activePlayer.id !== playerId) return gameState;
    for (let r= 0; r<activePlayer.grid.length; r++){
        const c = activePlayer.grid[r].findIndex((card)=>card?.id === cardId);
        if(c!==-1){
            const targetCard = activePlayer.grid[r][c];
            if(!targetCard.isFaceUp){
                targetCard.isFaceUp = true;
                return endTurn(nextState);
            }
        }
        
    }
    return gameState;
}
export function roundScore(nextState){
    for(const player of nextState.players){
        player.roundScore = player.grid
            .flat()
            .filter((c) => !c.isRemoved)
            .reduce((sum, c)=>sum+c.value, 0);
    }
    const lowestScore = Math.min(...nextState.players.map((p)=> p.roundScore));
    // DOUBLE RULE APPLICATION 
    for (const player of nextState.players){
        const didNotStrictlyWin = player.roundScore > lowestScore || nextState.players.filter((p)=> p.roundScore === lowestScore).length >1;
        if(player.hadFinishedRound && didNotStrictlyWin && player.roundScore>0){
            player.roundScore *= 2;
        }
        player.totalScore += player.roundScore;
    }

    // set the next phase based on if game over condition has been met (score >= 100)
    const isGameOver = nextState.players.some(p=> p.totalScore >= 100);
    nextState.phase = isGameOver ? "GAME_OVER" : "ROUND_OVER";
    return nextState;
}
export function currentScorePlayer(player){
    let currentScore = player.grid.flat().filter((c) => c.isFaceUp && !c.isRemoved).reduce((sum, c)=>sum+c.value,0);
    return currentScore;
}
export function startNextRound(gameState){
    const deck = shuffleDeck(createDeck());
    const nextState = structuredClone(gameState);
    const finisherIndex = nextState.players.findIndex(p=>p.hadFinishedRound);
    nextState.players.forEach((player)=>{
        player.grid = setupGrid(deck);
        player.roundScore = 0;
        player.hadFinishedRound = false;
    });
    const firstDiscard = deck.pop();
    firstDiscard.isFaceUp = true;
    nextState.phase = "SETUP";
    nextState.turnStep = "DRAW";
    nextState.currentPlayerIndex = finisherIndex !== -1 ? finisherIndex : 0;
    nextState.finalTurnsLeft = 0;
    nextState.drawPile = deck;
    nextState.discardPile = [firstDiscard];
    nextState.heldCard = null;
    nextState.drewFromDiscardPile = false;
    return nextState;
}
export function initializeGame(roomPlayers){
    const deck = shuffleDeck(createDeck());
    const players = roomPlayers.map((player)=>
        createPlayer(player.id, player.name, deck)
    );
    const firstDiscard = deck.pop();
    firstDiscard.isFaceUp = true;
    //returning the gameState Object
    return {
        players,
        phase: "SETUP",
        turnStep: "DRAW",
        currentPlayerIndex: 0,
        finalTurnsLeft: 0,
        drawPile: deck,
        drewFromDiscardPile: false,
        discardPile: [firstDiscard],
        heldCard: null
    };
}