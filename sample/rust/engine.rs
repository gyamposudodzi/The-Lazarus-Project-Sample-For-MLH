use crate::types::{MarketData, Trade, EquityPoint, BacktestResult};
use crate::strategies::Strategy;

// I use this struct to hold the results of my fast backtests.
// It's optimized so I can run thousands of iterations quickly.
pub struct FastBacktestResult {
    pub total_return_pct: f64,
    pub total_trades: usize,
    pub win_rate: f64,
    pub profit_factor: f64,
    pub sharpe_ratio: f64,
    pub max_drawdown: f64,
    pub sqn: f64,
    pub equity_curve: Vec<f64>, // I only track equity values here to keep it snappy.
}

// This is my main loop for running optimized backtests.
// I avoid unnecessary allocations here so I can use it for things like grid searches.
pub fn run_fast_backtest<S: Strategy>(
    strategy: &mut S,
    data: &MarketData,
    initial_balance: f64,
    fee_pct: f64,
    slippage_pct: f64,
) -> FastBacktestResult {
    let mut balance = initial_balance;
    let mut position: f64 = 0.0;
    let mut entry_price = 0.0;
    let mut in_trade = false;
    
    let mut total_trades = 0;
    let mut winning_trades = 0;
    let mut gross_profit = 0.0;
    let mut gross_loss = 0.0;
    let mut trade_pnls: Vec<f64> = Vec::new();
    
    // I track the equity curve here so I can calculate the Sharpe ratio later.
    let mut equity_curve = Vec::with_capacity(data.len());
    
    for i in 0..data.len() {
        let signal = strategy.next(i, data);
        let current_price = data.closes[i];
        
        // I apply slippage to my prices to make the simulation more realistic.
        let ask = current_price * (1.0 + slippage_pct);
        let bid = current_price * (1.0 - slippage_pct);
        
        if signal == 1 { // I'm handling a BUY signal here.
            // If I'm currently short, I need to close that position first.
            if in_trade && position < 0.0 {
                 let exit_val = position.abs() * ask;
                 let entry_val = position.abs() * entry_price;
                 let fee = exit_val * fee_pct;
                 let pnl = entry_val - exit_val - fee;
                 
                 balance = entry_val + pnl; // I'm returning the collateral here.
                 position = 0.0;
                 in_trade = false;
                 
                 total_trades += 1;
                 trade_pnls.push(pnl);
                 if pnl > 0.0 { winning_trades += 1; gross_profit += pnl; } else { gross_loss += pnl.abs(); }
            }
            
            // Now I'll open a long position.
            if !in_trade && balance > 0.0 {
                let amount = balance / (ask * (1.0 + fee_pct));
                position = amount;
                entry_price = ask;
                balance = 0.0;
                in_trade = true;
            }
            
        } else if signal == -1 { // I'm handling a SELL signal here.
            // If I'm currently long, I'll close the position.
            if in_trade && position > 0.0 {
                let proceeds = position * bid;
                let fee = proceeds * fee_pct;
                let entry_val = position * entry_price;
                let pnl = proceeds - entry_val - fee;
                
                balance = proceeds - fee;
                position = 0.0;
                in_trade = false;
                
                total_trades += 1;
                trade_pnls.push(pnl);
                if pnl > 0.0 { winning_trades += 1; gross_profit += pnl; } else { gross_loss += pnl.abs(); }
            }
            
            // Or I'll open a short position if I'm not in a trade.
            if !in_trade && balance > 0.0 {
                // I use a collateral-based logic for my shorts.
                let entry_fee = balance * fee_pct;
                let collateral = balance - entry_fee;
                let amount = collateral / bid;
                
                position = -amount;
                entry_price = bid;
                balance = 0.0; 
                in_trade = true;
            }
        }
        
        // At each step, I calculate the current equity of my account.
        let equity = if in_trade {
            if position > 0.0 {
                position * current_price // This is my long value.
            } else {
                // For shorts, I use the parity logic I set up in my other modules.
                position.abs() * (2.0 * entry_price - current_price)
            }
        } else {
            balance
        };
        equity_curve.push(equity);
    }
    
    // I finalize my metrics here.
    let final_equity = *equity_curve.last().unwrap_or(&initial_balance);
    let total_return_pct = (final_equity - initial_balance) / initial_balance * 100.0;
    let win_rate = if total_trades > 0 { winning_trades as f64 / total_trades as f64 } else { 0.0 };
    let profit_factor = if gross_loss > 0.0 { gross_profit / gross_loss } else { gross_profit };
    
    // I calculate a simplified Sharpe Ratio.
    let returns: Vec<f64> = equity_curve.windows(2).map(|w| (w[1] - w[0]) / w[0]).collect();
    let mean_return: f64 = if !returns.is_empty() { returns.iter().sum::<f64>() / returns.len() as f64 } else { 0.0 };
    let variance: f64 = if !returns.is_empty() {
        returns.iter().map(|r| (r - mean_return).powi(2)).sum::<f64>() / returns.len() as f64
    } else { 0.0 };
    let std_dev = variance.sqrt();
    let sharpe_ratio = if std_dev > 0.0 { mean_return / std_dev * (252.0f64.sqrt()) } else { 0.0 };
    
    // I also track the Maximum Drawdown as a percentage.
    let mut peak = initial_balance;
    let mut max_drawdown = 0.0;
    for &eq in &equity_curve {
        if eq > peak {
            peak = eq;
        }
        if peak > 0.0 {
            let dd = ((peak - eq) / peak) * 100.0;
            if dd > max_drawdown {
                max_drawdown = dd;
            }
        }
    }

    // I calculate the SQN score to see how stable my strategy is.
    let sqn = if trade_pnls.len() >= 2 {
        let n = trade_pnls.len() as f64;
        let mean = trade_pnls.iter().sum::<f64>() / n;
        let var = trade_pnls
            .iter()
            .map(|p| {
                let d = p - mean;
                d * d
            })
            .sum::<f64>()
            / (n - 1.0);
        let std = var.sqrt();
        if std > 0.0 {
            n.sqrt() * mean / std
        } else {
            0.0
        }
    } else {
        0.0
    };

    FastBacktestResult {
        total_return_pct,
        total_trades,
        win_rate,
        profit_factor,
        sharpe_ratio,
        max_drawdown,
        sqn,
        equity_curve,
    }
}

// When I need more detail, I use this function to get a full list of trades.
pub fn run_full_backtest<S: Strategy>(
    strategy: &mut S,
    data: &MarketData,
    initial_balance: f64,
    fee_pct: f64,
    slippage_pct: f64,
) -> BacktestResult {
    let mut balance = initial_balance;
    let mut position: f64 = 0.0;
    let mut entry_price = 0.0;
    let mut in_trade = false;
    
    let mut trades: Vec<Trade> = Vec::new();
    let mut equity_curve: Vec<EquityPoint> = Vec::with_capacity(data.len());
    
    for i in 0..data.len() {
        let signal = strategy.next(i, data);
        let current_price = data.closes[i];
        let current_time = data.timestamps[i];
        
        // I apply slippage here just like in my fast version.
        let ask = current_price * (1.0 + slippage_pct);
        let bid = current_price * (1.0 - slippage_pct);
        
        if signal == 1 { // I'm opening or closing a position on a BUY signal.
            // Closing a short position.
            if in_trade && position < 0.0 {
                 let effective_price = ask;
                 let exit_value = position.abs() * effective_price;
                 let entry_value = position.abs() * entry_price;
                 let fee = exit_value * fee_pct;
                 let pnl_raw = entry_value - exit_value;
                 let net_pnl = pnl_raw - fee;
                 
                 balance = entry_value + net_pnl;
                 let pnl_pct = (entry_price - effective_price) / entry_price * 100.0;
                 
                 trades.push(Trade {
                     trade_type: "BUY (Cover)".to_string(),
                     price: effective_price,
                     time: current_time,
                     amount: position.abs(),
                     value: exit_value,
                     pnl_pct: Some(pnl_pct),
                     pnl_value: Some(net_pnl),
                     balance_after: balance,
                     fee,
                 });
                 
                 position = 0.0;
                 in_trade = false;
            }
            
            // Opening a long position.
            if !in_trade && balance > 0.0 {
                let effective_price = ask;
                let amount = balance / (effective_price * (1.0 + fee_pct));
                let cost = amount * effective_price;
                let fee = cost * fee_pct;
                
                position = amount;
                entry_price = effective_price;
                balance = 0.0;
                in_trade = true;
                
                trades.push(Trade {
                    trade_type: "BUY".to_string(),
                    price: effective_price,
                    time: current_time,
                    amount: position,
                    value: cost,
                    pnl_pct: None,
                    pnl_value: None,
                    balance_after: 0.0,
                    fee,
                });
            }
            
        } else if signal == -1 { // I'm opening or closing a position on a SELL signal.
            // Closing a long position.
            if in_trade && position > 0.0 {
                let effective_price = bid;
                let proceeds = position * effective_price;
                let fee = proceeds * fee_pct;
                let entry_val = position * entry_price;
                let net_pnl = proceeds - entry_val - fee;
                
                balance = proceeds - fee;
                let pnl_pct = (effective_price - entry_price) / entry_price * 100.0;
                
                trades.push(Trade {
                    trade_type: "SELL".to_string(),
                    price: effective_price,
                    time: current_time,
                    amount: position,
                    value: proceeds,
                    pnl_pct: Some(pnl_pct),
                    pnl_value: Some(net_pnl),
                    balance_after: balance,
                    fee,
                });
                
                position = 0.0;
                in_trade = false;
            }
            
            // Opening a short position.
            if !in_trade && balance > 0.0 {
                let effective_price = bid;
                let entry_fee = balance * fee_pct;
                let collateral = balance - entry_fee;
                let amount = collateral / effective_price;
                
                position = -amount;
                entry_price = effective_price;
                balance = 0.0;
                in_trade = true;
                
                trades.push(Trade {
                    trade_type: "SELL (Short)".to_string(),
                    price: effective_price,
                    time: current_time,
                    amount: amount,
                    value: collateral,
                    pnl_pct: None,
                    pnl_value: None,
                    balance_after: 0.0,
                    fee: entry_fee,
                });
            }
        }
        
        // I track the equity at each time step.
        let equity = if in_trade {
            if position > 0.0 {
                position * current_price
            } else {
                 position.abs() * (2.0 * entry_price - current_price)
            }
        } else {
            balance
        };
        
        equity_curve.push(EquityPoint {
            time: current_time,
            equity,
        });
    }
    
    let final_balance = equity_curve.last().map(|e| e.equity).unwrap_or(initial_balance);
    let total_return_pct = (final_balance - initial_balance) / initial_balance * 100.0;
    
    BacktestResult {
        final_balance,
        total_trades: trades.len(),
        total_return_pct,
        trades,
        equity_curve,
    }
}
