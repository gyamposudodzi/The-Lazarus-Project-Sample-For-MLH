use pyo3::prelude::*;
use std::collections::BTreeMap;

#[pyclass]
#[derive(Clone)]
pub struct OrderBook {
    // I use a BTreeMap so my prices stay sorted automatically.
    // I store prices as scaled i64 integers to avoid floating point issues.
    bids: BTreeMap<i64, f64>, // Price (scaled integer) -> Volume
    asks: BTreeMap<i64, f64>, // Price (scaled integer) -> Volume
    pub last_update_id: u64,
}

#[pymethods]
impl OrderBook {
    #[new]
    pub fn new() -> Self {
        OrderBook {
            bids: BTreeMap::new(),
            asks: BTreeMap::new(),
            last_update_id: 0,
        }
    }

    // I use this function to process the initial snapshot I get from the REST API.
    pub fn process_snapshot(&mut self, last_update_id: u64, bids_str: Vec<(String, String)>, asks_str: Vec<(String, String)>) -> PyResult<()> {
        self.bids.clear();
        self.asks.clear();
        self.last_update_id = last_update_id;

        for (price_str, qty_str) in bids_str {
            if let (Ok(price), Ok(qty)) = (price_str.parse::<f64>(), qty_str.parse::<f64>()) {
                // I scale the price by 10^8 to keep it precise.
                let price_scaled = (price * 100_000_000.0).round() as i64;
                self.bids.insert(price_scaled, qty);
            }
        }

        for (price_str, qty_str) in asks_str {
            if let (Ok(price), Ok(qty)) = (price_str.parse::<f64>(), qty_str.parse::<f64>()) {
                let price_scaled = (price * 100_000_000.0).round() as i64;
                self.asks.insert(price_scaled, qty);
            }
        }

        Ok(())
    }

    // This handles the delta updates I get from my WebSocket stream.
    pub fn process_delta(&mut self, final_update_id: u64, bids_str: Vec<(String, String)>, asks_str: Vec<(String, String)>) -> PyResult<()> {
        self.last_update_id = final_update_id;

        for (price_str, qty_str) in bids_str {
            if let (Ok(price), Ok(qty)) = (price_str.parse::<f64>(), qty_str.parse::<f64>()) {
                let price_scaled = (price * 100_000_000.0).round() as i64;
                if qty == 0.0 {
                    // If the quantity is 0, I remove the price level entirely.
                    self.bids.remove(&price_scaled);
                } else {
                    self.bids.insert(price_scaled, qty);
                }
            }
        }

        for (price_str, qty_str) in asks_str {
            if let (Ok(price), Ok(qty)) = (price_str.parse::<f64>(), qty_str.parse::<f64>()) {
                let price_scaled = (price * 100_000_000.0).round() as i64;
                if qty == 0.0 {
                    self.asks.remove(&price_scaled);
                } else {
                    self.asks.insert(price_scaled, qty);
                }
            }
        }

        Ok(())
    }

    // I use this to get the current best bid and ask prices and volumes.
    pub fn get_best_bid_ask(&self) -> PyResult<(f64, f64, f64, f64)> {
        // Since BTreeMap is sorted, the last entry in my bids is the highest price.
        let (best_bid_price, best_bid_qty) = match self.bids.last_key_value() {
            Some((&p, &q)) => (p as f64 / 100_000_000.0, q),
            None => (0.0, 0.0)
        };

        // And the first entry in my asks is the lowest price.
        let (best_ask_price, best_ask_qty) = match self.asks.first_key_value() {
            Some((&p, &q)) => (p as f64 / 100_000_000.0, q),
            None => (0.0, 0.0)
        };

        Ok((best_bid_price, best_bid_qty, best_ask_price, best_ask_qty))
    }

    // I use this for my Depth of Market visualization on the frontend.
    pub fn get_top_n(&self, n: usize) -> PyResult<(Vec<(f64, f64)>, Vec<(f64, f64)>)> {
        let mut top_bids = Vec::with_capacity(n);
        let mut top_asks = Vec::with_capacity(n);

        // I iterate backwards through my bids to get the highest ones first.
        for (&p, &q) in self.bids.iter().rev().take(n) {
            top_bids.push((p as f64 / 100_000_000.0, q));
        }

        // For asks, I just take the first few since they're already sorted low to high.
        for (&p, &q) in self.asks.iter().take(n) {
            top_asks.push((p as f64 / 100_000_000.0, q));
        }

        Ok((top_bids, top_asks))
    }

    // I calculate slippage by simulating a market order and sweeping the book.
    pub fn calculate_slippage(&self, side: &str, order_qty: f64) -> PyResult<f64> {
        if order_qty <= 0.0 {
            return Ok(0.0);
        }

        let mut remaining_qty = order_qty;
        let mut total_cost = 0.0;

        if side.to_uppercase() == "BUY" {
            // If I'm buying, I sweep through my sellers (the asks).
            for (&price_scaled, &volume) in self.asks.iter() {
                let exact_price = price_scaled as f64 / 100_000_000.0;
                
                if remaining_qty <= volume {
                    total_cost += remaining_qty * exact_price;
                    remaining_qty = 0.0;
                    break;
                } else {
                    total_cost += volume * exact_price;
                    remaining_qty -= volume;
                }
            }
        } else if side.to_uppercase() == "SELL" {
            // If I'm selling, I sweep through my buyers (the bids).
            for (&price_scaled, &volume) in self.bids.iter().rev() {
                let exact_price = price_scaled as f64 / 100_000_000.0;
                
                if remaining_qty <= volume {
                    total_cost += remaining_qty * exact_price;
                    remaining_qty = 0.0;
                    break;
                } else {
                    total_cost += volume * exact_price;
                    remaining_qty -= volume;
                }
            }
        } else {
            return Ok(0.0);
        }

        // If I couldn't fill the whole order, I return 0 to flag that there's not enough liquidity.
        if remaining_qty > 0.0 {
            return Ok(0.0);
        }

        Ok(total_cost / order_qty)
    }
}
