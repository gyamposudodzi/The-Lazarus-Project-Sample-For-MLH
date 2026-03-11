# Lazarus Project: High-Performance Trading Terminal

I developed this collection of code samples to showcase the core components of the **Lazarus Project**. Lazarus is an institutional-grade trading platform I built, focusing on high-frequency execution and high-fidelity market data visualization.


## 🏛️ Project Architecture

Lazarus follows a **Hybrid Polyglot Architecture**, combining the high-level flexibility of Python/React with the low-level performance of Rust.

```mermaid
graph TD
    subgraph "Frontend (React + Vite)"
        UI["Lazarus Terminal (UI)"]
        WS["WebSocket Client"]
        WC["Wallet/Auth Context"]
    end

    subgraph "Backend (Python + FastAPI)"
        API["FastAPI Gateway"]
        EM["Exchange Manager"]
        RE["Strategy Engine"]
    end

    subgraph "Performance Core (Rust)"
        RC["Rust Core (PyO3)"]
        OB["L2 Order Book Sync"]
        CALC["Math/Indicator Engine"]
    end

    UI <--> WS
    WS <--> API
    API <--> EM
    EM <--> Binance["Binance Adapter"]
    EM <--> MT5["MT5 Adapter"]
    API <--> RC
    RC <--> OB
    RC <--> CALC
```

### 🗝️ How these Samples fit in:

| Sample File | Category | Architecture Role | Skill Demonstrated |
| :--- | :--- | :--- | :--- |
| `rust/engine.rs` | **Rust** | The primary execution loop and PyO3 bridge. | **High-Performance Bridge**: Showing how to manage memory safety and speed in a hybrid system. |
| `rust/orderbook.rs` | **Rust** | Reconstructs L2 Order Books from raw WebSocket deltas. | **Data Engineering**: Handling complex, high-velocity data structures with millisecond precision. |
| `backend/exchange_base.py` | **Python** | The abstract blueprint for all exchange connections. | **Clean Architecture**: Usage of OOP and the Template Method pattern for extensibility. |
| `backend/exchange_factory.py` | **Python** | Dynamically instantiates the correct adapter. | **Design Patterns**: Implementation of the Factory Pattern to decouple the core logic from specific APIs. |
| `backend/binance_adapter.py` | **Python** | Production implementation of the Binance API. | **Asynchronous IO**: Managing complex WebSocket/REST state in a non-blocking environment. |
| `frontend/components/PositionsManager.jsx` | **React** | Real-time P&L and position tracking. | **Complex State Management**: Handling high-frequency UI updates without performance degradation. |
| `frontend/components/InteractiveChart.jsx` | **React** | Institutional-grade charting hub. | **UX/DX Engineering**: Building custom, high-fidelity components for professional trading terminals. |
| `frontend/context/WalletContext.jsx` | **React** | Web3/Auth orchestration layer. | **Web3/Security**: Managing non-custodial wallet sessions and cryptographic verification. |

---

## 🚀 Technical Highlights & Methodology

1. **Performance Offloading**: Critical bottlenecks (Order Book reconstruction, Indicator calculation) are offloaded to **Rust**, while leaving management and orchestration to **Python**.
2. **Unified Data Normalization**: Using the **Adapter Pattern** shown in the `backend/` samples, Lazarus treats every exchange (Binance, MT5, Uniswap) exactly the same, allowing a single strategy to run anywhere without code changes.
3. **Institutional UI/UX**: The frontend is built for "Bloomberg-style" density, using **Vite** for sub-second hot-reloads and optimized canvas/charting libraries for real-time visualization.

## 🏆 Recommendation for Reviewers

- **Focus on the Rust-Python bridge**: Notice the shared memory patterns and how types are mapped between the two languages.
- **Review the Test Coverage**: The architecture is built for rigorous backtesting and Monte Carlo simulations (referenced in the backend requirements).
- **Observe the Scalability**: The `exchange_factory.py` demonstrates that the system is built to scale to hundreds of exchanges with zero technical debt.

---

*This codebase represents a commitment to high-performance, modular, and maintainable software engineering.*
