const cardDistribution = {
    "-2": 5,
    "-1": 10,
    "0": 15,
    "1": 10,
    "2": 10,
    "3": 10,
    "4": 10,
    "5": 10,
    "6": 10,
    "7": 10,
    "8": 10,
    "9": 10,
    "10": 10,
    "11": 10,
    "12": 10
};
export function createCard(id, value){
    return {
        id,
        value,
        isFaceUp: false,
        isRemoved: false
    };
}
export function createDeck(){
    const deck = []
    let idCounter = 1;
    for (const [value, count] of Object.entries(cardDistribution)){
        for (let i =0; i<count; i++){
            deck.push(createCard(idCounter++, Number(value)));
        }
    }
    return deck;
}
export function shuffleDeck(deck){
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
}