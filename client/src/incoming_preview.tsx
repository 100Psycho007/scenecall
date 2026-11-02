import React from 'react';
import ReactDOM from 'react-dom/client';
import { IncomingCallModal } from './components/call/IncomingCallModal.js';
import { INITIAL_PARTICIPANTS } from './data/mockData.js';
import './index.css';

const caller = INITIAL_PARTICIPANTS[1]; // Emma (Det. Vance)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <div className="w-full h-full bg-[#0b141a]">
      <IncomingCallModal
        caller={caller}
        isVideo={true}
        onAccept={() => console.log('Accepted')}
        onDecline={() => console.log('Declined')}
      />
    </div>
  </React.StrictMode>
);
