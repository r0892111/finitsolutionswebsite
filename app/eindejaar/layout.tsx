import * as React from 'react';

import './eindejaar.css';
import './kit-onderdelen.css';

// De eindejaarspagina: zoals de hub zonder navbar of footer van de site, in de kitkleuren (.hub-kit).
export default function EindejaarLayout({ children }: { children: React.ReactNode }) {
  return <div className="hp hub-kit">{children}</div>;
}
