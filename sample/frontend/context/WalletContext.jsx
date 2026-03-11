import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { MetaMaskSDK } from '@metamask/sdk';
import { ethers } from 'ethers';
import { toast } from 'react-hot-toast';

// I'm creating this context to handle everything related to wallet connections.
// It makes it easy to access the wallet state from any component in my app.
const WalletContext = createContext(null);

export const WalletProvider = ({ children }) => {
  // I track the account, connection status, and the provider here.
  const [account, setAccount] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [provider, setProvider] = useState(null);
  const [balance, setBalance] = useState('0');

  // I initialize the MetaMask SDK so users can connect easily.
  const sdk = useMemo(() => {
    // I only want to initialize this once.
    if (typeof window === 'undefined') return null;

    return new MetaMaskSDK({
      dappMetadata: {
        name: "Lazarus Project",
        url: window.location.href,
      },
      // I've enabled debug mode here to help me troubleshoot connection issues.
      debug: process.env.NODE_ENV === 'development',
    });
  }, []);

  // I use this function to refresh the user's ETH balance.
  const updateBalance = useCallback(async (addr, ethProvider) => {
    if (!addr || !ethProvider) return;
    try {
      const rawBalance = await ethProvider.getBalance(addr);
      // I format it to 4 decimal places for a cleaner UI.
      setBalance(parseFloat(ethers.formatEther(rawBalance)).toFixed(4));
    } catch (err) {
      console.error("I couldn't fetch the wallet balance:", err);
    }
  }, []);

  // This is my main function for connecting the wallet.
  const connectWallet = useCallback(async () => {
    if (isConnecting) return;

    setIsConnecting(true);
    try {
      // I'm using the browser-injected provider (EIP-1193).
      const ethereum = window.ethereum;
      if (!ethereum) {
        toast.error("I can't find a wallet extension. Please install MetaMask!");
        return;
      }

      const accounts = await ethereum.request({ method: 'eth_requestAccounts' });
      const newAccount = accounts[0];

      // I'll set up the ethers provider once I have the account.
      const newProvider = new ethers.BrowserProvider(ethereum);
      const network = await newProvider.getNetwork();

      setAccount(newAccount);
      setChainId(network.chainId.toString());
      setProvider(newProvider);

      await updateBalance(newAccount, newProvider);
      toast.success("Wallet connected! Ready to trade.");
    } catch (err) {
      console.error("I hit an error while connecting:", err);
      toast.error("Failed to connect wallet. Check the console for details.");
    } finally {
      setIsConnecting(false);
    }
  }, [isConnecting, updateBalance]);

  // I use this to sign out and clear the local state.
  const disconnectWallet = useCallback(() => {
    setAccount(null);
    setChainId(null);
    setProvider(null);
    setBalance('0');
    toast.success("Wallet disconnected.");
  }, []);

  // I set up listeners for account or chain changes so the UI stays in sync.
  useEffect(() => {
    const ethereum = window.ethereum;
    if (ethereum && ethereum.on) {
      const handleAccountsChanged = (accounts) => {
        if (accounts.length === 0) {
          disconnectWallet();
        } else {
          setAccount(accounts[0]);
          // I trigger a balance update when the account changes.
          if (provider) updateBalance(accounts[0], provider);
        }
      };

      const handleChainChanged = (hexChainId) => {
        // I just reload the page on chain changes to avoid weird state issues.
        window.location.reload();
      };

      ethereum.on('accountsChanged', handleAccountsChanged);
      ethereum.on('chainChanged', handleChainChanged);

      return () => {
        if (ethereum.removeListener) {
          ethereum.removeListener('accountsChanged', handleAccountsChanged);
          ethereum.removeListener('chainChanged', handleChainChanged);
        }
      };
    }
  }, [provider, disconnectWallet, updateBalance]);

  // I provide these values so they're accessible throughout the app.
  const value = {
    account,
    chainId,
    isConnecting,
    balance,
    provider,
    connectWallet,
    disconnectWallet,
    isConnected: !!account,
  };

  return (
    <WalletContext.Provider value={value}>
      {children}
    </WalletContext.Provider>
  );
};

// I made this custom hook so it's super easy to use the wallet context.
export const useWallet = () => {
  const context = useContext(WalletContext);
  if (!context) {
    throw new Error("I can only use useWallet inside a WalletProvider!");
  }
  return context;
};
