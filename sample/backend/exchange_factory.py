from typing import Dict, Type, Optional
from app.adapters.exchange_base import BaseExchange
from app.adapters.binance_adapter import BinanceAdapter
# I'll add more adapters like Kraken or Bybit here as I build them.

class ExchangeFactory:
    """
    I'm using this factory class to manage my different exchange instances.
    It helps me keep my code clean and decoupled from specific exchange APIs.
    """
    _instance = None
    _adapters: Dict[str, Type[BaseExchange]] = {
        "binance": BinanceAdapter
    }
    _cache: Dict[str, BaseExchange] = {}

    def __new__(cls):
        # I'm using a singleton pattern here so I only ever have one factory instance.
        if cls._instance is None:
            cls._instance = super(ExchangeFactory, cls).__new__(cls)
        return cls._instance

    @classmethod
    def register_adapter(cls, name: str, adapter_class: Type[BaseExchange]):
        """
        I can use this to add new exchange adapters at runtime without 
        modifying the factory code itself.
        """
        cls._adapters[name.lower()] = adapter_class
        # If I had a cached instance with this name, I'll clear it to be safe.
        if name.lower() in cls._cache:
            del cls._cache[name.lower()]

    def get_exchange(self, name: str, **kwargs) -> BaseExchange:
        """
        I use this to get an instance of an exchange. 
        It'll return a cached one if I've already created it.
        """
        name_lower = name.lower()
        
        if name_lower not in self._adapters:
            # I'm raising a ValueError if I don't know the exchange.
            # I should probably create a custom exception class for this later.
            raise ValueError(f"I haven't implemented an adapter for '{name}' yet.")

        if name_lower not in self._cache:
            # I'm creating the adapter instance and caching it here.
            adapter_class = self._adapters[name_lower]
            self._cache[name_lower] = adapter_class()
        
        return self._cache[name_lower]

    def clear_cache(self):
        """I use this to wipe my cached instances if I need to reset everything."""
        self._cache.clear()
