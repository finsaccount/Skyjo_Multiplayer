import { useState } from 'react'
function Greet(){
    return <h1>"Hello WORLD!"</h1>
}
export function Avatar({
    src = "src/assets/dog_avatar.jpg",
    alt = "Dog Avatar"
}){
    return (
        <img
            className = "avatar"
            src = {src}
            alt={alt}
        />
    );
}

function createShuffledDeck(){
    // build & Shuffle card deck and return to other functions
    const rawDeck = [
        ...Array(5).fill(-2),
        ...Array(10).fill(-1),
        ...Array(15).fill(0)
    ]; for (let i =1; i<=12; i++){
        rawDeck.push(...Array(10).fill(i));
    }
    const cards = rawDeck.map((value)=>({
        value: value,
        isFaceUp: false,
    }));
    // fisher - yates shuffle
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
}
export function SetUpDeck(){
    const [deck, setDeck] = useState([]);
    const handleShuffleClick = () => {
        const newDeck = createShuffledDeck();
        setDeck(newDeck);
    }
    return (
        <div>
            <button onClick={handleShuffleClick}>Shuffle Deck</button>
            {deck.length> 0 && (
                <ul>
                    {deck.slice(0,5).map((card, index)=>(
                        <li key={index}>
                            Card {index+1}: {card.value}({card.isFaceUp ? 'Face Up': 'Face Down'})
                        </li>
                    ))}
                </ul>
            )}
           
        </div>
        
    );
}
export default Greet;