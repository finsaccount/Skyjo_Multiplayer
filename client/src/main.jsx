import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './main.css'
import App from './App.jsx'
import Greet, { Avatar, SetUpDeck } from './Trial.jsx'
import GameContainer from './GameContainer.jsx'
createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* <App /> */}
    {/* <Avatar /> */}
    <GameContainer />
    {/* <SetUpDeck /> */}
  </StrictMode>,
)
