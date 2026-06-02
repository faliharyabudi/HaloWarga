import React, { createContext, useState, useContext } from 'react';

type GlobalStateContextType = {
  serverIp: string;
  setServerIp: (ip: string) => void;
};

const GlobalStateContext = createContext<GlobalStateContextType>({
  serverIp: '10.40.172.68',
  setServerIp: () => {},
});

export const GlobalStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [serverIp, setServerIp] = useState('10.40.172.68');

  return (
    <GlobalStateContext.Provider value={{ serverIp, setServerIp }}>
      {children}
    </GlobalStateContext.Provider>
  );
};

export const useGlobalState = () => useContext(GlobalStateContext);

export default GlobalStateProvider;
