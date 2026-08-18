'use client';

import React, { useState, useEffect } from 'react';
import {
  Sun,
  Moon,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronDown,
  Trash2,
  Utensils,
  Wifi,
  Fuel,
  Zap,
  MoreHorizontal,
  Wallet,
  RotateCcw
} from 'lucide-react';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseAnonKey);

interface Transaction {
  id: string;
  type: 'EXPENSE' | 'INCOME' | 'BANK';
  category: string;
  description: string;
  amount: number;
  created_at: string;
}

export default function FintracMobilePro() {
  const [darkMode, setDarkMode] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [type, setType] = useState<'EXPENSE' | 'INCOME' | 'BANK'>('EXPENSE');
  const [category, setCategory] = useState<string>('MISC');
  const [description, setDescription] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [transactionDate, setTransactionDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>({});

  // Undo state
  const [lastDeletedTx, setLastDeletedTx] = useState<Transaction | null>(null);
  const [undoTimer, setUndoTimer] = useState<NodeJS.Timeout | null>(null);

  const expenseCategories = [
    { id: 'FOOD', label: 'Food', icon: Utensils },
    { id: 'DATA', label: 'Data', icon: Wifi },
    { id: 'PETROL', label: 'Petrol', icon: Fuel },
    { id: 'LIGHT', label: 'Light', icon: Zap },
    { id: 'MISC', label: 'Misc', icon: MoreHorizontal },
  ];

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
      setDarkMode(true);
    }
  }, []);

  const toggleTheme = () => {
    setDarkMode(!darkMode);
    localStorage.setItem('theme', !darkMode ? 'dark' : 'light');
  };

  useEffect(() => {
    fetchTransactions();
  }, []);

  const fetchTransactions = async () => {
    const { data, error } = await supabase
      .from('ledger_entries')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      setTransactions(data);
    } else if (error) {
      console.error('Fetch error:', error.message);
    }
  };

  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) return;

    setLoading(true);

    const selectedDateObj = new Date(transactionDate);
    const now = new Date();
    selectedDateObj.setHours(now.getHours(), now.getMinutes(), now.getSeconds());

    const newTx = {
      type,
      category: type === 'EXPENSE' ? category : type,
      description: description.trim() || (type === 'EXPENSE' ? category : type),
      amount: numericAmount,
      created_at: selectedDateObj.toISOString(),
    };

    const { data, error } = await supabase
      .from('ledger_entries')
      .insert([newTx])
      .select();

    if (!error && data) {
      const updatedList = [data[0], ...transactions].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      setTransactions(updatedList);
      setAmount('');
      setDescription('');
      setTransactionDate(new Date().toISOString().split('T')[0]);
    }
    setLoading(false);
  };

  const handleDelete = async (id: string) => {
    const targetTx = transactions.find((tx) => tx.id === id);
    if (!targetTx) return;

    const { error } = await supabase.from('ledger_entries').delete().eq('id', id);
    if (!error) {
      setTransactions(transactions.filter((tx) => tx.id !== id));

      // Handle Undo Stack
      if (undoTimer) clearTimeout(undoTimer);
      setLastDeletedTx(targetTx);

      const timer = setTimeout(() => {
        setLastDeletedTx(null);
      }, 5000); // 5-second undo window
      setUndoTimer(timer);
    }
  };

  const handleUndo = async () => {
    if (!lastDeletedTx) return;

    const { data, error } = await supabase
      .from('ledger_entries')
      .insert([lastDeletedTx])
      .select();

    if (!error && data) {
      const restoredList = [data[0], ...transactions].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      setTransactions(restoredList);
      setLastDeletedTx(null);
      if (undoTimer) clearTimeout(undoTimer);
    }
  };

  const totalIncome = transactions
    .filter((tx) => tx.type === 'INCOME')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const totalExpense = transactions
    .filter((tx) => tx.type === 'EXPENSE')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const totalBank = transactions
    .filter((tx) => tx.type === 'BANK')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const globalBalance = totalIncome - totalExpense;

  const formatMoney = (val: number) =>
    `₦${val.toLocaleString('en-NG', { minimumFractionDigits: 0 })}`;

  const groupTransactions = () => {
    const months: Record<string, any> = {};

    transactions.forEach((tx) => {
      const date = new Date(tx.created_at || Date.now());
      const monthKey = date.toLocaleString('default', { month: 'long', year: 'numeric' });
      const weekKey = `Week ${Math.ceil(date.getDate() / 7)}`;
      const dayKey = date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

      if (!months[monthKey]) months[monthKey] = { weeks: {} };
      if (!months[monthKey].weeks[weekKey]) months[monthKey].weeks[weekKey] = { days: {} };
      if (!months[monthKey].weeks[weekKey].days[dayKey]) months[monthKey].weeks[weekKey].days[dayKey] = [];

      months[monthKey].weeks[weekKey].days[dayKey].push(tx);
    });

    return months;
  };

  const organizedData = groupTransactions();
  const sortedMonthKeys = Object.keys(organizedData);

  const toggleMonth = (mKey: string) => {
    setExpandedMonths((prev) => ({ ...prev, [mKey]: !prev[mKey] }));
  };

  return (
    <div className={`min-h-screen transition-colors duration-300 ${darkMode ? 'bg-[#0f172a] text-slate-100' : 'bg-[#f8fafc] text-slate-800'} p-4 md:p-8 flex justify-center pb-20`}>
      <div className="w-full max-w-md flex flex-col gap-6">

        {/* Header & Theme Toggle */}
        <div className="flex justify-between items-center pt-2">
          <div>
            <h1 className="text-2xl font-black tracking-tight">Hello, tzitservices</h1>
            <p className={`text-xs font-medium ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>Your financial overview is ready.</p>
          </div>
          <button
            onClick={toggleTheme}
            className={`p-2.5 rounded-full border transition-all ${darkMode ? 'bg-slate-800 border-slate-700 text-amber-400 hover:bg-slate-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'}`}
          >
            {darkMode ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>

        {/* Global Balance Card */}
        <div className="relative overflow-hidden bg-gradient-to-br from-orange-500 to-amber-600 text-white rounded-3xl p-6 shadow-xl shadow-orange-500/20">
          <div className="flex justify-between items-start mb-4">
            <div>
              <span className="text-xs uppercase tracking-wider font-semibold opacity-80">Global Balance</span>
              <h2 className="text-3xl font-black mt-1 tracking-tight">{formatMoney(globalBalance)}</h2>
            </div>
            <div className="p-2 bg-white/10 backdrop-blur-md rounded-2xl">
              <Wallet size={20} className="text-white" />
            </div>
          </div>
          <div className="pt-4 border-t border-white/20 flex justify-between items-center">
            <div>
              <span className="text-[10px] uppercase tracking-wider font-semibold opacity-75">In Bank</span>
              <p className="text-lg font-bold">{formatMoney(totalBank)}</p>
            </div>
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
              <Plus size={16} />
            </div>
          </div>
        </div>

        {/* Income / Spent Summary */}
        <div className="grid grid-cols-2 gap-4">
          <div className={`p-4 rounded-2xl border ${darkMode ? 'bg-slate-800/60 border-slate-700/60' : 'bg-white border-slate-100 shadow-sm'} flex items-center gap-3`}>
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-500">
              <ArrowUpRight size={18} />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Income</span>
              <p className="text-sm font-black text-emerald-500">{formatMoney(totalIncome)}</p>
            </div>
          </div>

          <div className={`p-4 rounded-2xl border ${darkMode ? 'bg-slate-800/60 border-slate-700/60' : 'bg-white border-slate-100 shadow-sm'} flex items-center gap-3`}>
            <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-500">
              <ArrowDownLeft size={18} />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Spent</span>
              <p className="text-sm font-black text-rose-500">{formatMoney(totalExpense)}</p>
            </div>
          </div>
        </div>

        {/* Transaction Input Card */}
        <div className={`p-5 rounded-3xl border transition-all ${darkMode ? 'bg-slate-800/80 border-slate-700' : 'bg-white border-slate-100 shadow-xl shadow-slate-100'}`}>

          <div className={`grid grid-cols-3 p-1 rounded-2xl mb-5 ${darkMode ? 'bg-slate-900' : 'bg-slate-100'}`}>
            {(['EXPENSE', 'INCOME', 'BANK'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setType(t)}
                className={`py-2 rounded-xl text-xs font-bold transition-all ${type === t
                    ? darkMode
                      ? 'bg-slate-800 text-orange-400 shadow'
                      : 'bg-white text-orange-600 shadow-sm'
                    : darkMode
                      ? 'text-slate-400 hover:text-slate-200'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
              >
                {t}
              </button>
            ))}
          </div>

          {type === 'EXPENSE' && (
            <div className="grid grid-cols-5 gap-1.5 mb-5">
              {expenseCategories.map((cat) => {
                const Icon = cat.icon;
                const isSelected = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setCategory(cat.id)}
                    className={`py-2.5 px-1 rounded-xl flex flex-col items-center gap-1 text-[10px] font-bold border transition-all ${isSelected
                        ? 'border-orange-500 bg-orange-500/10 text-orange-500'
                        : darkMode
                          ? 'border-slate-700 bg-slate-800 text-slate-400 hover:border-slate-600'
                          : 'border-slate-100 bg-slate-50/50 text-slate-500 hover:bg-slate-100'
                      }`}
                  >
                    <Icon size={14} />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <form onSubmit={handleAddTransaction} className="flex flex-col gap-3">
            <input
              type="text"
              placeholder="What is this for?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={`w-full px-4 py-3 rounded-2xl text-xs font-medium border outline-none transition-all ${darkMode
                  ? 'bg-slate-900 border-slate-700 text-white placeholder-slate-500 focus:border-orange-500'
                  : 'bg-slate-50 border-slate-100 text-slate-800 placeholder-slate-400 focus:border-orange-500'
                }`}
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="Enter Amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={`w-full px-4 py-3 rounded-2xl text-xs font-bold border outline-none transition-all ${darkMode
                    ? 'bg-slate-900 border-slate-700 text-white placeholder-slate-500 focus:border-orange-500'
                    : 'bg-slate-50 border-slate-100 text-slate-800 placeholder-slate-400 focus:border-orange-500'
                  }`}
              />

              <div className="relative flex items-center">
                <input
                  type="date"
                  value={transactionDate}
                  onChange={(e) => setTransactionDate(e.target.value)}
                  className={`w-full px-3 py-3 rounded-2xl text-xs font-semibold border outline-none transition-all ${darkMode
                      ? 'bg-slate-900 border-slate-700 text-white focus:border-orange-500'
                      : 'bg-slate-50 border-slate-100 text-slate-800 focus:border-orange-500'
                    }`}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-3.5 bg-slate-900 dark:bg-orange-500 hover:bg-slate-800 dark:hover:bg-orange-600 text-white font-bold rounded-2xl text-xs transition-all shadow-lg shadow-slate-900/10 active:scale-[0.99] disabled:opacity-50"
            >
              {loading ? 'Processing...' : 'Execute Transaction'}
            </button>
          </form>
        </div>

        {/* Transaction History Accordion */}
        <div className="flex flex-col gap-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Transaction Ledger</h3>

          {sortedMonthKeys.length === 0 ? (
            <div className={`text-center py-8 text-xs ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>No records found.</div>
          ) : (
            sortedMonthKeys.map((mKey) => {
              const isExpanded = expandedMonths[mKey] ?? true;
              return (
                <div key={mKey} className={`rounded-2xl border overflow-hidden transition-all ${darkMode ? 'bg-slate-800/40 border-slate-700/60' : 'bg-white border-slate-100'}`}>
                  <button
                    onClick={() => toggleMonth(mKey)}
                    className={`w-full p-4 flex justify-between items-center text-xs font-black uppercase tracking-wider transition-colors ${darkMode ? 'bg-slate-800/80 hover:bg-slate-800' : 'bg-slate-50/50 hover:bg-slate-100/50'}`}
                  >
                    <span>{mKey}</span>
                    <ChevronDown size={14} className={`transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                  </button>

                  {isExpanded && (
                    <div className="p-3 max-h-80 overflow-y-auto flex flex-col gap-4 custom-scrollbar">
                      {Object.keys(organizedData[mKey].weeks).map((wKey) => (
                        <div key={wKey} className="flex flex-col gap-2">
                          <span className="text-[10px] font-bold text-orange-500 tracking-wider uppercase px-1">{wKey}</span>

                          {Object.keys(organizedData[mKey].weeks[wKey].days).map((dKey) => (
                            <div key={dKey} className="flex flex-col gap-1.5">
                              <span className={`text-[10px] font-semibold px-1 ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>{dKey}</span>

                              {organizedData[mKey].weeks[wKey].days[dKey].map((tx: Transaction) => {
                                // Determine label display
                                const badgeLabel = tx.type === 'EXPENSE'
                                  ? (tx.category ? tx.category.slice(0, 4) : 'EXP')
                                  : tx.type;

                                return (
                                  <div
                                    key={tx.id}
                                    className={`p-3 rounded-xl border flex justify-between items-center transition-all ${darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50/50 border-slate-100'
                                      }`}
                                  >
                                    <div className="flex items-center gap-2.5">
                                      <div
                                        className={`p-2 rounded-lg text-[10px] font-bold ${tx.type === 'INCOME'
                                            ? 'bg-emerald-500/10 text-emerald-500'
                                            : tx.type === 'BANK'
                                              ? 'bg-blue-500/10 text-blue-500'
                                              : 'bg-rose-500/10 text-rose-500'
                                          }`}
                                      >
                                        {badgeLabel}
                                      </div>
                                      <div>
                                        <p className="text-xs font-bold capitalize">{tx.description}</p>
                                        <span className={`text-[9px] uppercase font-semibold ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>{tx.type}</span>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-3">
                                      <span
                                        className={`text-xs font-black ${tx.type === 'INCOME'
                                            ? 'text-emerald-500'
                                            : tx.type === 'BANK'
                                              ? 'text-blue-500'
                                              : 'text-rose-500'
                                          }`}
                                      >
                                        {tx.type === 'INCOME' ? '+' : '-'}{formatMoney(tx.amount)}
                                      </span>
                                      <button
                                        onClick={() => handleDelete(tx.id)}
                                        className="text-slate-400 hover:text-rose-500 transition-colors p-1"
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

      </div>

      {/* Floating Undo Toast */}
      {lastDeletedTx && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-4 z-50 animate-bounce-short">
          <span className="text-xs font-semibold">Transaction deleted</span>
          <button
            onClick={handleUndo}
            className="flex items-center gap-1 text-xs font-bold text-orange-400 hover:text-orange-300 transition-colors"
          >
            <RotateCcw size={14} />
            <span>Undo</span>
          </button>
        </div>
      )}
    </div>
  );
}