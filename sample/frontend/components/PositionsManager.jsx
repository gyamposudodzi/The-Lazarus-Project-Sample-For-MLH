import React, { useState, useEffect, useCallback } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Trash2,
  ShieldAlert,
  ShieldCheck,
  RefreshCw,
  Search,
  ArrowRightLeft
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { api } from '../services/api';

const PositionsManager = () => {
  // I track my open positions and a search query to filter them.
  const [positions, setPositions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isClosingId, setIsClosingId] = useState(null);

  // I fetch all my open positions from the backend.
  const fetchPositions = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await api.get('/positions');
      // I ensure the data is an array before setting it to avoid map errors.
      setPositions(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      console.error("I couldn't fetch my positions:", err);
      toast.error("Failed to load positions. Is the backend running?");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPositions();
    // I set up a poll to refresh my positions every 10 seconds.
    const interval = setInterval(fetchPositions, 10000);
    return () => clearInterval(interval);
  }, [fetchPositions]);

  // I handle closing a single position here.
  const handleClosePosition = async (ticket) => {
    if (!window.confirm(`Am I sure I want to close position #${ticket}?`)) return;

    setIsClosingId(ticket);
    try {
      await api.post(`/positions/${ticket}/close`);
      toast.success(`Position #${ticket} closed successfully.`);
      // I'll filter out the closed position immediately for a snappy UI.
      setPositions(prev => prev.filter(p => p.ticket !== ticket));
    } catch (err) {
      console.error(`I failed to close position ${ticket}:`, err);
      toast.error("Failed to close position. Check logs.");
    } finally {
      setIsClosingId(null);
    }
  };

  // I use this function to calculate the total unrealized PNL across all positions.
  const totalPnL = positions.reduce((sum, p) => sum + (p.pnl || 0), 0);

  // I filter my positions based on the search query.
  const filteredPositions = positions.filter(p =>
    p.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.ticket.toString().includes(searchQuery)
  );

  return (
    <div className="flex flex-col gap-4 p-6 bg-slate-900/50 rounded-2xl border border-slate-800 backdrop-blur-md">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-blue-400" />
            Active Positions
          </h2>
          <p className="text-slate-400 text-sm">Managing my current market exposure</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              placeholder="Search symbol..."
              className="bg-slate-950/50 border border-slate-700 rounded-lg py-2 pl-10 pr-4 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/50 w-full md:w-64"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <button
            onClick={fetchPositions}
            className="p-2 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors text-slate-300"
            title="Refresh positions"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Summary Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-slate-950/50 rounded-xl border border-slate-800">
          <span className="text-xs text-slate-500 block mb-1 uppercase tracking-wider">Total Positions</span>
          <span className="text-2xl font-mono text-white">{positions.length}</span>
        </div>
        <div className="p-4 bg-slate-950/50 rounded-xl border border-slate-800">
          <span className="text-xs text-slate-500 block mb-1 uppercase tracking-wider">Unrealized PnL</span>
          <span className={`text-2xl font-mono font-bold ${totalPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {totalPnL >= 0 ? '+' : ''}{totalPnL.toFixed(2)} USDT
          </span>
        </div>
        <div className="p-4 bg-slate-950/50 rounded-xl border border-slate-800 flex items-center gap-3">
          {totalPnL >= 0 ? (
            <div className="w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-emerald-500" />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-full bg-rose-500/10 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6 text-rose-500" />
            </div>
          )}
          <div>
            <span className="text-xs text-slate-500 block">Risk Status</span>
            <span className={`text-sm font-semibold ${totalPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {totalPnL >= 0 ? 'Healthy' : 'Watching'}
            </span>
          </div>
        </div>
      </div>

      {/* Table Section */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-slate-500 text-xs uppercase tracking-widest border-b border-slate-800">
              <th className="py-4 px-2 font-medium">Ticket</th>
              <th className="py-4 px-2 font-medium">Symbol</th>
              <th className="py-4 px-2 font-medium">Type</th>
              <th className="py-4 px-2 font-medium text-right">Volume</th>
              <th className="py-4 px-2 font-medium text-right">Entry</th>
              <th className="py-4 px-2 font-medium text-right">Current</th>
              <th className="py-4 px-2 font-medium text-right">PnL</th>
              <th className="py-4 px-2 font-medium text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="text-sm">
            {filteredPositions.map((pos) => (
              <tr key={pos.ticket} className="border-b border-slate-800/50 hover:bg-slate-800/20 transition-colors group">
                <td className="py-4 px-2 font-mono text-slate-400">#{pos.ticket}</td>
                <td className="py-4 px-2">
                  <div className="font-bold text-white">{pos.symbol}</div>
                  <div className="text-[10px] text-slate-500">{new Date(pos.open_time).toLocaleString()}</div>
                </td>
                <td className="py-4 px-2">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${pos.type === 'BUY' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'
                    }`}>
                    {pos.type}
                  </span>
                </td>
                <td className="py-4 px-2 text-right font-mono text-slate-300">{pos.volume.toFixed(3)}</td>
                <td className="py-4 px-2 text-right font-mono text-slate-300">{pos.entry_price.toFixed(5)}</td>
                <td className="py-4 px-2 text-right font-mono text-slate-300">{pos.current_price.toFixed(5)}</td>
                <td className="py-4 px-2 text-right">
                  <div className={`font-mono font-bold flex items-center justify-end gap-1 ${pos.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}>
                    {pos.pnl >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    {pos.pnl >= 0 ? '+' : ''}{pos.pnl.toFixed(2)}
                  </div>
                </td>
                <td className="py-4 px-2 text-center">
                  <button
                    onClick={() => handleClosePosition(pos.ticket)}
                    disabled={isClosingId === pos.ticket}
                    className="p-2 text-slate-500 hover:text-rose-400 hover:bg-rose-400/10 rounded-lg transition-all"
                  >
                    {isClosingId === pos.ticket ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                </td>
              </tr>
            ))}
            {filteredPositions.length === 0 && !isLoading && (
              <tr>
                <td colSpan="8" className="py-12 text-center text-slate-500 italic">
                  I don't have any matching positions open right now.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Footer / Status */}
      <div className="mt-auto pt-4 border-t border-slate-800 flex justify-between items-center text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          I'm connected to the real-time trade server
        </div>
        <div>
          Last updated: {new Date().toLocaleTimeString()}
        </div>
      </div>
    </div>
  );
};

export default PositionsManager;
