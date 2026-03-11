from abc import ABC, abstractmethod
from typing import Dict, List, Any, Optional
from app.schemas.exchange import ExchangeOrder, ExchangePosition, ExchangeBalance, ExchangeTrade, ExchangeSymbolInfo

class BaseExchange(ABC):
    """
    I'm defining this abstract base class so all my exchange adapters 
    share the same basic structure and methods.
    """
    
    def __init__(self):
        self.connected = False
        self.name = "base"

    @abstractmethod
    def connect(self, **kwargs) -> bool:
        """I use this to connect to the exchange API."""
        pass

    @abstractmethod
    def get_account_info(self) -> ExchangeBalance:
        """I use this to fetch my account balance and current status."""
        pass

    @abstractmethod
    def get_symbol_info(self, symbol: str) -> ExchangeSymbolInfo:
        """I use this to get validation and price info for a specific symbol."""
        pass

    @abstractmethod
    def get_available_symbols(self) -> List[str]:
        """I use this to list all the symbols currently available on the exchange."""
        pass

    @abstractmethod
    def execute_trade(self, symbol: str, order_type: str, volume: float, 
                     stop_loss: Optional[float] = None, 
                     take_profit: Optional[float] = None, **kwargs) -> ExchangeOrder:
        """I use this to execute a new trade."""
        pass

    @abstractmethod
    def get_open_positions(self, symbol: Optional[str] = None) -> List[ExchangePosition]:
        """I use this to check my current open positions."""
        pass

    @abstractmethod
    def close_position(self, ticket: Any, **kwargs) -> ExchangeOrder:
        """I use this to close a specific position by its ticket ID."""
        pass

    @abstractmethod
    def get_ohlc_data(self, symbol: str, timeframe: str, limit: int = 100) -> Any:
        """I use this to get historical candlestick data for charting or analysis."""
        pass

    @abstractmethod
    def get_trade_history(self, limit: int = 100, **kwargs) -> List[ExchangeTrade]:
        """I use this to fetch my past executed trades."""
        pass
