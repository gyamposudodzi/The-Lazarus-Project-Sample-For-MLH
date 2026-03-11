import pandas as pd
from typing import Dict, List, Any, Optional
from binance.client import Client
from binance.exceptions import BinanceAPIException
from app.adapters.exchange_base import BaseExchange
from app.core.config import settings
from app.schemas.exchange import (
    ExchangeOrder, 
    ExchangePosition, 
    ExchangeBalance, 
    ExchangeTrade, 
    ExchangeSymbolInfo
)

# I'm importing my Rust orderbook here via the pyo3 bridge I built.
try:
    from app.core.lazarus_rust import OrderBook
except ImportError:
    # If I haven't compiled the Rust module yet, I'll just use a placeholder.
    OrderBook = None

class BinanceAdapter(BaseExchange):
    """
    I use this adapter to handle all my interactions with the Binance API.
    I've designed it to be robust so my bot doesn't crash during volatile markets.
    """
    
    def __init__(self):
        super().__init__()
        self.client = None
        self.name = "binance"
        self._symbol_cache = {}
        self._orderbook = None

    def connect(self, api_key: Optional[str] = None, api_secret: Optional[str] = None) -> bool:
        """
        I use this to initialize my Binance client.
        I'll fall back to my settings if I don't provide keys here.
        """
        key = api_key or settings.BINANCE_API_KEY
        secret = api_secret or settings.BINANCE_API_SECRET
        
        # I check if I have keys before trying to connect.
        if not key or not secret:
            print("I'm missing my Binance API keys, so I can't connect.")
            return False
            
        try:
            self.client = Client(key, secret)
            # I do a quick ping to make sure the connection is actually working.
            self.client.ping()
            self.connected = True
            
            # I initialize my Rust orderbook if the module is available.
            if OrderBook:
                self._orderbook = OrderBook()
                
            return True
        except Exception as e:
            print(f"I ran into an error while connecting to Binance: {e}")
            self.connected = False
            return False

    def get_account_info(self) -> ExchangeBalance:
        """I fetch my account balance and map it to my standard schema."""
        if not self.client:
            raise ConnectionError("I'm not connected to Binance yet.")
            
        try:
            info = self.client.get_account()
            balances = {}
            for asset in info['balances']:
                free = float(asset['free'])
                locked = float(asset['locked'])
                if free > 0 or locked > 0:
                    balances[asset['asset']] = free + locked
            
            # I'm assuming USDT as my primary collateral here.
            # TODO: I should probably make the base currency configurable.
            total_balance = sum([float(b['free']) + float(b['locked']) for b in info['balances'] if b['asset'] == 'USDT'])
            
            return ExchangeBalance(
                total=total_balance,
                available=float(next((b['free'] for b in info['balances'] if b['asset'] == 'USDT'), 0.0)),
                currency="USDT",
                assets=balances
            )
        except BinanceAPIException as e:
            print(f"I couldn't get my account info: {e}")
            raise

    def get_symbol_info(self, symbol: str) -> ExchangeSymbolInfo:
        """
        I fetch the trading rules for a symbol and cache them.
        I need this to make sure my orders satisfy Binance's filters.
        """
        if symbol in self._symbol_cache:
            return self._symbol_cache[symbol]
            
        try:
            info = self.client.get_symbol_info(symbol)
            if not info:
                raise ValueError(f"I can't find info for {symbol} on Binance.")
                
            # I'm extracting the precision and filter info I need for my orders.
            filters = {f['filterType']: f for f in info['filters']}
            lot_filter = filters.get('LOT_SIZE', {})
            price_filter = filters.get('PRICE_FILTER', {})
            
            symbol_info = ExchangeSymbolInfo(
                symbol=symbol,
                base_currency=info['baseAsset'],
                quote_currency=info['quoteAsset'],
                min_lot_size=float(lot_filter.get('minQty', 0)),
                max_lot_size=float(lot_filter.get('maxQty', 0)),
                lot_step_size=float(lot_filter.get('stepSize', 0)),
                min_price_step=float(price_filter.get('tickSize', 0)),
                status=info['status']
            )
            
            self._symbol_cache[symbol] = symbol_info
            return symbol_info
        except Exception as e:
            print(f"I had trouble getting symbol info for {symbol}: {e}")
            raise

    def execute_trade(self, symbol: str, order_type: str, volume: float, 
                     stop_loss: Optional[float] = None, 
                     take_profit: Optional[float] = None, **kwargs) -> ExchangeOrder:
        """
        I use this to place orders on Binance.
        I've added some basic validation to prevent common API errors.
        """
        if not self.client:
            raise ConnectionError("I'm not connected to Binance.")

        # I make sure I'm using the right side (BUY or SELL).
        side = order_type.upper()
        if side not in [Client.SIDE_BUY, Client.SIDE_SELL]:
            raise ValueError(f"I don't recognize this order side: {side}")

        # I'll validate my volume against the symbol's filters here.
        sym_info = self.get_symbol_info(symbol)
        if volume < sym_info.min_lot_size:
            raise ValueError(f"My volume {volume} is too small for {symbol}.")

        try:
            # For now, I'm just doing market orders because they're simpler to implement.
            # TODO: I need to add support for LIMIT orders soon.
            order = self.client.create_order(
                symbol=symbol,
                side=side,
                type=Client.ORDER_TYPE_MARKET,
                quantity=volume
            )
            
            return ExchangeOrder(
                order_id=str(order['orderId']),
                symbol=symbol,
                type=order['type'],
                side=order['side'],
                price=float(order.get('fills', [{}])[0].get('price', 0.0)),
                amount=float(order['executedQty']),
                status=order['status'],
                timestamp=order['transactTime']
            )
        except BinanceAPIException as e:
            print(f"Binance rejected my order: {e}")
            raise

    def get_ohlc_data(self, symbol: str, timeframe: str, limit: int = 100) -> pd.DataFrame:
        """
        I fetch historical candlestick data and format it into a DataFrame.
        I find Pandas really useful for my strategy calculations.
        """
        # I map my internal timeframe strings to Binance's constants.
        mapping = {"M1": "1m", "M5": "5m", "M15": "15m", "H1": "1h", "D1": "1d"}
        binance_tf = mapping.get(timeframe, "1h")
        
        try:
            klines = self.client.get_klines(symbol=symbol, interval=binance_tf, limit=limit)
            
            df = pd.DataFrame(klines, columns=[
                'timestamp', 'open', 'high', 'low', 'close', 'volume',
                'close_time', 'quote_asset_volume', 'n_trades',
                'taker_buy_base', 'taker_buy_quote', 'ignore'
            ])
            
            # I convert the columns I care about to numeric types.
            cols = ['open', 'high', 'low', 'close', 'volume']
            df[cols] = df[cols].apply(pd.to_numeric)
            
            # I convert the timestamps to readable datetime objects.
            df['timestamp'] = pd.to_datetime(df['timestamp'], unit='ms')
            
            return df
        except Exception as e:
            print(f"I couldn't get OHLC data for {symbol}: {e}")
            raise

    def update_orderbook(self, symbol: str):
        """
        I use this to sync my local Rust-based orderbook with the exchange.
        This gives me very low-latency data for my execution logic.
        """
        if not self._orderbook:
            return
            
        try:
            # I get the initial snapshot first.
            snapshot = self.client.get_order_book(symbol=symbol, limit=100)
            
            # I pass these strings directly to my Rust module for processing.
            self._orderbook.process_snapshot(
                snapshot['lastUpdateId'],
                snapshot['bids'],
                snapshot['asks']
            )
        except Exception as e:
            print(f"I failed to update my orderbook for {symbol}: {e}")

    # TODO: I still need to implement these methods to reach full functionality.
    def get_open_positions(self, symbol: Optional[str] = None) -> List[ExchangePosition]:
        return []

    def close_position(self, ticket: Any, **kwargs) -> ExchangeOrder:
        return None

    def get_trade_history(self, limit: int = 100, **kwargs) -> List[ExchangeTrade]:
        return []
