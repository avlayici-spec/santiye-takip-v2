"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { 
  Wallet, 
  TrendingUp, 
  AlertTriangle,
  HardHat,
  Briefcase,
  Users,
  ArrowRightLeft,
  Plus,
  Trash2,
  Edit,
  Filter,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
  FileText,
  Landmark,
  PiggyBank,
  X,
  ScrollText,
  Clock,
  RotateCcw
} from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from "recharts";
import { createAccount, updateAccount, deleteAccount, createManualTransaction, transferMoney, deleteTransaction } from "@/app/actions/kasa";
import { markCheckAsPaid, revertCheckToPending, deleteSupplierPayment } from "@/app/actions/supplier";

export default function ClientPage({ 
  initialData, 
  initialAccounts = [], 
  initialSummary = null, 
  initialTransactions = [],
  initialChecks = []
}: { 
  initialData: any;
  initialAccounts?: any[];
  initialSummary?: any;
  initialTransactions?: any[];
  initialChecks?: any[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"accounts" | "partners" | "checks" | "transactions" | "transfer" | "forecast">("accounts");
  const [payingCheck, setPayingCheck] = useState<any | null>(null);
  const [checkPayAccountId, setCheckPayAccountId] = useState("");
  const [checkPayDate, setCheckPayDate] = useState(new Date().toISOString().split('T')[0]);
  const [checkStatusFilter, setCheckStatusFilter] = useState<"BEKLEMEDE" | "ODENDI" | "ALL">("BEKLEMEDE");
  
  // Modals state
  const [showAddAccountModal, setShowAddAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Account form
  const [accName, setAccName] = useState("");
  const [accType, setAccType] = useState("BANKA"); // KASA, BANKA, ORTAK, POS
  const [accCurrency, setAccCurrency] = useState("TL");
  const [accInitialBalance, setAccInitialBalance] = useState("");
  const [accNumber, setAccNumber] = useState("");
  const [accBankName, setAccBankName] = useState("");
  const [accBranchName, setAccBranchName] = useState("");

  // Transfer form
  const [fromAccId, setFromAccId] = useState("");
  const [toAccId, setToAccId] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferDesc, setTransferDesc] = useState("");
  const [transferDate, setTransferDate] = useState(new Date().toISOString().split('T')[0]);

  // Manual Tx form
  const [manualAccId, setManualAccId] = useState("");
  const [manualType, setManualType] = useState<"GELIR" | "GIDER">("GELIR");
  const [manualAmount, setManualAmount] = useState("");
  const [manualCategory, setManualCategory] = useState("DIGER_GELIR");
  const [manualDesc, setManualDesc] = useState("");
  const [manualPartnerId, setManualPartnerId] = useState("NONE");
  const [manualDate, setManualDate] = useState(new Date().toISOString().split('T')[0]);

  // Filters
  const [filterAccId, setFilterAccId] = useState("ALL");
  const [filterType, setFilterType] = useState("ALL");

  if (!initialData) {
    return (
      <div className="p-8 text-center text-slate-500">
        Nakit akışı verileri yüklenirken bir sorun oluştu.
      </div>
    );
  }

  const { forecast, unallocatedDebt, monthlyStaffCost, pendingChecksTotal = 0, currentCashBalance } = initialData;
  const pendingChecksList = initialChecks.filter((c) => c.status === "BEKLEMEDE");
  const filteredChecksList = initialChecks.filter((c) =>
    checkStatusFilter === "ALL" ? true : c.status === checkStatusFilter
  );
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const summary = initialSummary || { totalCashTL: 0, totalBankTL: 0, totalPartnerContribution: 0, totalLiquidTL: 0 };

  // Filtered accounts by type
  const cashAccounts = initialAccounts.filter(a => a.type === "KASA");
  const bankAccounts = initialAccounts.filter(a => a.type === "BANKA" || a.type === "POS");
  const partnerAccounts = initialAccounts.filter(a => a.type === "ORTAK");

  // Filtered transactions
  const filteredTransactions = initialTransactions.filter(tx => {
    if (filterAccId !== "ALL" && tx.accountId !== filterAccId) return false;
    if (filterType !== "ALL" && tx.type !== filterType) return false;
    return true;
  });

  // Convert month numbers to Turkish names
  const monthNames = [
    "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", 
    "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"
  ];

  const chartData = forecast.map((f: any) => ({
    name: `${monthNames[f.month]} ${f.year}`,
    Gelir: f.income,
    Gider: f.staffExpense + f.subcontractorExpense + (f.checkExpense || 0),
    "Çek/Senet": f.checkExpense || 0,
    Fark: f.netCashFlow,
    "Kümülatif Kasa": f.cumulativeCash
  }));

  const totalExpectedExpense = forecast.reduce((sum: number, f: any) => sum + f.staffExpense + (f.checkExpense || 0), 0);
  const negativeMonths = forecast.filter((f: any) => f.cumulativeCash < 0);

  // Handle Account Submit
  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");
    
    try {
      if (editingAccount) {
        const res = await updateAccount(editingAccount.id, {
          name: accName,
          type: accType,
          currency: accCurrency,
          accountNumber: accNumber,
          bankName: accBankName,
          branchName: accBranchName
        });
        if (!res.success) throw new Error(res.error);
      } else {
        const res = await createAccount({
          name: accName,
          type: accType,
          currency: accCurrency,
          initialBalance: parseFloat(accInitialBalance) || 0,
          accountNumber: accNumber,
          bankName: accBankName,
          branchName: accBranchName
        });
        if (!res.success) throw new Error(res.error);
      }
      setShowAddAccountModal(false);
      setEditingAccount(null);
      resetAccForm();
      router.refresh();
    } catch (err: any) {
      setErrorMsg(err.message || "Bir hata oluştu.");
    } finally {
      setLoading(false);
    }
  }

  function resetAccForm() {
    setAccName("");
    setAccType("BANKA");
    setAccCurrency("TL");
    setAccInitialBalance("");
    setAccNumber("");
    setAccBankName("");
    setAccBranchName("");
  }

  // Handle Transfer Submit
  async function handleTransferSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const res = await transferMoney({
        fromAccountId: fromAccId,
        toAccountId: toAccId,
        amount: parseFloat(transferAmount),
        description: transferDesc,
        date: transferDate
      });
      if (!res.success) throw new Error(res.error);
      
      setSuccessMsg("Transfer başarıyla gerçekleştirildi!");
      setTransferAmount("");
      setTransferDesc("");
      router.refresh();
    } catch (err: any) {
      setErrorMsg(err.message || "Transfer yapılamadı.");
    } finally {
      setLoading(false);
    }
  }

  // Handle Manual Tx Submit
  async function handleManualTxSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const res = await createManualTransaction({
        accountId: manualAccId,
        type: manualType,
        amount: parseFloat(manualAmount),
        category: manualCategory,
        description: manualDesc,
        date: manualDate,
        partnerAccountId: manualPartnerId
      });
      if (!res.success) throw new Error(res.error);

      setSuccessMsg("İşlem başarıyla kaydedildi!");
      setManualAmount("");
      setManualDesc("");
      router.refresh();
    } catch (err: any) {
      setErrorMsg(err.message || "İşlem kaydedilemedi.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteAccount(id: string) {
    if (!confirm("Bu hesabı silmek veya pasif duruma getirmek istediğinize emin misiniz?")) return;
    setLoading(true);
    const res = await deleteAccount(id);
    if (!res.success && res.error) {
      alert(res.error);
    } else {
      router.refresh();
    }
    setLoading(false);
  }

  async function handleDeleteTransaction(id: string) {
    if (!confirm("Bu manuel işlemi / transferi iptal edip silmek istediğinize emin misiniz? Hesap bakiyeleri otomatik düzeltilecektir.")) return;
    setLoading(true);
    const res = await deleteTransaction(id);
    if (!res.success) {
      alert(res.error || "İşlem silinemedi.");
    } else {
      router.refresh();
    }
    setLoading(false);
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-300 pb-16">
      {/* Üst Başlık ve Özetler */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/20">
              <Wallet size={22} />
            </div>
            Kasa, Banka & Finansal Yönetim
          </h1>
          <p className="text-slate-500 mt-1 font-medium">Hızır İnşaat nakit varlıkları, banka hesapları, ortak sermayeleri ve nakit akış öngörüsü.</p>
        </div>
        
        {(activeTab === "accounts" || activeTab === "partners") && (
          <button
            onClick={() => {
              resetAccForm();
              setEditingAccount(null);
              if (activeTab === "partners") {
                setAccType("ORTAK");
              } else {
                setAccType("BANKA");
              }
              setShowAddAccountModal(true);
            }}
            className="bg-slate-900 hover:bg-slate-800 text-white font-bold px-5 py-2.5 rounded-xl shadow-md transition-all flex items-center gap-2 self-start md:self-auto animate-in fade-in duration-200"
          >
            <Plus size={18} />
            {activeTab === "partners" ? "Yeni Ortak Hesabı Ekle" : "Yeni Kasa / Banka Ekle"}
          </button>
        )}
      </div>

      {/* Özet Kartları */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="premium-card p-5 border-l-4 border-l-emerald-500 bg-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Toplam Nakit Varlık</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <PiggyBank size={18} />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 mt-3">{formatCurrency(summary.totalLiquidTL)}</p>
          <p className="text-xs font-medium text-emerald-600 mt-1 flex items-center gap-1">
            <CheckCircle2 size={14} /> Kasa + Bankalar Toplamı
          </p>
        </div>

        <div className="premium-card p-5 border-l-4 border-l-blue-500 bg-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Banka Hesapları (TL)</span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Landmark size={18} />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 mt-3">{formatCurrency(summary.totalBankTL)}</p>
          <p className="text-xs font-medium text-slate-500 mt-1">{bankAccounts.length} Aktif Banka & POS Hesabı</p>
        </div>

        <div className="premium-card p-5 border-l-4 border-l-amber-500 bg-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Merkez Kasalar (Nakit)</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Wallet size={18} />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 mt-3">{formatCurrency(summary.totalCashTL)}</p>
          <p className="text-xs font-medium text-slate-500 mt-1">{cashAccounts.length} Nakit Kasa</p>
        </div>

        <div className="premium-card p-5 border-l-4 border-l-purple-500 bg-purple-50/20 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-purple-600 uppercase tracking-wider">Ortaklar Toplam Katkı</span>
            <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center">
              <Users size={18} />
            </div>
          </div>
          <p className="text-2xl font-black text-purple-700 mt-3">{formatCurrency(summary.totalPartnerContribution)}</p>
          <p className="text-xs font-medium text-purple-600/80 mt-1">Sermaye + Cebinden Ödenen Giderler</p>
        </div>
      </div>

      {/* Sekmeler (Tab Navigation) */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab("accounts")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
            activeTab === "accounts" 
              ? "bg-blue-600 text-white shadow-md shadow-blue-500/20" 
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Landmark size={18} />
          Kasalar & Bankalar ({cashAccounts.length + bankAccounts.length})
        </button>

        <button
          onClick={() => setActiveTab("partners")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
            activeTab === "partners" 
              ? "bg-purple-600 text-white shadow-md shadow-purple-500/20" 
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Users size={18} />
          Ortaklar Sermaye & Cari ({partnerAccounts.length})
        </button>

        <button
          onClick={() => setActiveTab("checks")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
            activeTab === "checks" 
              ? "bg-rose-600 text-white shadow-md shadow-rose-500/20" 
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <ScrollText size={18} />
          Verilen Çekler ({pendingChecksList.length})
        </button>

        <button
          onClick={() => setActiveTab("transactions")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
            activeTab === "transactions" 
              ? "bg-slate-900 text-white shadow-md" 
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <FileText size={18} />
          Hesap Ekstresi & Hareketler
        </button>

        <button
          onClick={() => setActiveTab("transfer")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
            activeTab === "transfer" 
              ? "bg-emerald-600 text-white shadow-md shadow-emerald-500/20" 
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <ArrowRightLeft size={18} />
          Transfer & Manuel İşlem
        </button>

        <button
          onClick={() => setActiveTab("forecast")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
            activeTab === "forecast" 
              ? "bg-amber-600 text-white shadow-md shadow-amber-500/20" 
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <TrendingUp size={18} />
          Nakit Akış Projeksiyonu
        </button>
      </div>

      {/* SEKME 1: KASALAR & BANKALAR */}
      {activeTab === "accounts" && (
        <div className="space-y-8 animate-in fade-in duration-200">
          {/* Banka Hesapları */}
          <div>
            <h3 className="text-lg font-black text-slate-800 mb-4 flex items-center gap-2">
              <Landmark className="text-blue-600" />
              Banka Hesapları & POS ({bankAccounts.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {bankAccounts.map((acc) => (
                <div key={acc.id} className="premium-card p-5 bg-white border border-slate-200 hover:border-blue-400 transition-all flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                          <Landmark size={20} />
                        </div>
                        <div>
                          <h4 className="font-bold text-slate-900 text-base">{acc.name}</h4>
                          <p className="text-xs text-slate-400 font-medium">{acc.bankName || "Banka"} {acc.branchName ? `- ${acc.branchName}` : ""}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button 
                          onClick={() => {
                            setEditingAccount(acc);
                            setAccName(acc.name);
                            setAccType(acc.type);
                            setAccCurrency(acc.currency);
                            setAccNumber(acc.accountNumber || "");
                            setAccBankName(acc.bankName || "");
                            setAccBranchName(acc.branchName || "");
                            setShowAddAccountModal(true);
                          }}
                          className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-all"
                        >
                          <Edit size={16} />
                        </button>
                        <button 
                          onClick={() => handleDeleteAccount(acc.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>

                    {acc.accountNumber && (
                      <div className="mt-4 p-2 bg-slate-50 rounded-lg font-mono text-xs text-slate-600 break-all border border-slate-100">
                        IBAN / No: <span className="font-bold text-slate-800">{acc.accountNumber}</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-400 uppercase">Güncel Bakiye</span>
                    <span className={`text-xl font-black ${acc.currentBalance >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                      {formatCurrency(acc.currentBalance)}
                    </span>
                  </div>
                </div>
              ))}
              {bankAccounts.length === 0 && (
                <div className="col-span-full p-8 border-2 border-dashed border-slate-200 rounded-2xl text-center text-slate-400 font-medium">
                  Henüz kayıtlı bir banka hesabı bulunmuyor.
                </div>
              )}
            </div>
          </div>

          {/* Nakit Kasalar */}
          <div>
            <h3 className="text-lg font-black text-slate-800 mb-4 flex items-center gap-2">
              <Wallet className="text-amber-600" />
              Merkez & Şantiye Nakit Kasaları ({cashAccounts.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {cashAccounts.map((acc) => (
                <div key={acc.id} className="premium-card p-5 bg-white border border-slate-200 hover:border-amber-400 transition-all flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
                          <Wallet size={20} />
                        </div>
                        <div>
                          <h4 className="font-bold text-slate-900 text-base">{acc.name}</h4>
                          <p className="text-xs text-slate-400 font-medium">Nakit Kasa ({acc.currency})</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button 
                          onClick={() => {
                            setEditingAccount(acc);
                            setAccName(acc.name);
                            setAccType(acc.type);
                            setAccCurrency(acc.currency);
                            setShowAddAccountModal(true);
                          }}
                          className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-all"
                        >
                          <Edit size={16} />
                        </button>
                        <button 
                          onClick={() => handleDeleteAccount(acc.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-400 uppercase">Güncel Nakit</span>
                    <span className={`text-xl font-black ${acc.currentBalance >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                      {formatCurrency(acc.currentBalance)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SEKME 2: ORTAKLAR SERMAYE & CARİ */}
      {activeTab === "partners" && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="bg-gradient-to-r from-purple-900 to-indigo-900 text-white rounded-2xl p-6 shadow-lg">
            <h3 className="text-xl font-black flex items-center gap-2">
              <Users className="text-purple-300" />
              Ortaklar Sermaye & Katkı Payı Raporu
            </h3>
            <p className="text-purple-200 text-sm mt-1 max-w-3xl">
              İnşaat ortaklıklarında her ortağın şirkete/kasaya koyduğu nakit sermaye ile kendi cebinden şantiyeye ödediği harcamalar bu ekrandan kuruşu kuruşuna takip edilir.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {partnerAccounts.map((acc) => (
              <div key={acc.id} className="premium-card p-6 bg-white border-2 border-purple-100 hover:border-purple-300 transition-all shadow-sm">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center font-black text-lg">
                      {acc.name.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="font-black text-slate-900 text-lg">{acc.name}</h4>
                      <span className="inline-block bg-purple-50 text-purple-700 text-xs font-bold px-2 py-0.5 rounded-md mt-1">
                        Ortak Cari / Sermaye
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button 
                      onClick={() => {
                        setEditingAccount(acc);
                        setAccName(acc.name);
                        setAccType(acc.type);
                        setAccCurrency(acc.currency);
                        setShowAddAccountModal(true);
                      }}
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-all"
                    >
                      <Edit size={16} />
                    </button>
                    <button 
                      onClick={() => handleDeleteAccount(acc.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-400">ŞİRKETTEN TOPLAM ALACAĞI / KATKISI:</span>
                    <span className={`text-2xl font-black ${acc.currentBalance >= 0 ? "text-purple-700" : "text-red-600"}`}>
                      {formatCurrency(acc.currentBalance)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 font-medium">
                    * Kasaya yatırdığı sermaye ve cebinden yaptığı şantiye harcamalarının toplamından, çektiği paralar çıkılarak hesaplanmıştır.
                  </p>
                </div>
              </div>
            ))}
            {partnerAccounts.length === 0 && (
              <div className="col-span-full p-8 border-2 border-dashed border-slate-200 rounded-2xl text-center text-slate-400 font-medium">
                Henüz bir ortak hesabı açılmamış. "Yeni Hesap Ekle" butonundan türü "ORTAK" seçerek ekleyebilirsiniz.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SEKME 3: HESAP EKSTRESİ & HAREKETLER */}
      {activeTab === "transactions" && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Filtre Barı */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <Filter size={16} className="text-slate-400" />
                <span className="text-xs font-bold text-slate-600 uppercase">Filtrele:</span>
              </div>
              <select
                value={filterAccId}
                onChange={(e) => setFilterAccId(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-sm font-semibold text-slate-700 outline-none focus:border-blue-500"
              >
                <option value="ALL">Tüm Hesaplar & Kasalar</option>
                {initialAccounts.map(a => (
                  <option key={a.id} value={a.id}>{a.name} ({a.type})</option>
                ))}
              </select>

              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-sm font-semibold text-slate-700 outline-none focus:border-blue-500"
              >
                <option value="ALL">Tüm İşlem Türleri</option>
                <option value="GELIR">Gelirler / Tahsilat</option>
                <option value="GIDER">Giderler / Harcama</option>
                <option value="TRANSFER_GIRIS">Transfer Girişleri</option>
                <option value="TRANSFER_CIKIS">Transfer Çıkışları</option>
              </select>
            </div>

            <div className="text-xs font-bold text-slate-400">
              Gösterilen İşlem: {filteredTransactions.length}
            </div>
          </div>

          {/* Ekstre Tablosu */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70">
                    <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-wider">Tarih</th>
                    <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-wider">Hesap / Kasa</th>
                    <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-wider">İşlem Türü & Kategori</th>
                    <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-wider">Açıklama / Proje</th>
                    <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-wider text-right">Tutar</th>
                    <th className="p-4 text-xs font-black text-slate-500 uppercase tracking-wider text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm font-medium text-slate-700">
                  {filteredTransactions.map((tx) => {
                    const isIncome = tx.type === "GELIR" || tx.type === "TRANSFER_GIRIS";
                    const canDeleteManual = !tx.expenseId && !tx.paymentPlanId;
                    return (
                      <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-4 whitespace-nowrap text-slate-500 font-mono text-xs">
                          {new Date(tx.date).toLocaleDateString("tr-TR")}
                        </td>
                        <td className="p-4 font-bold text-slate-900">
                          {tx.account?.name || "-"}
                        </td>
                        <td className="p-4">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold ${
                            isIncome ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
                          }`}>
                            {isIncome ? <ArrowDownRight size={14} /> : <ArrowUpRight size={14} />}
                            {tx.type === "GELIR" && "GELİR"}
                            {tx.type === "GIDER" && "GİDER"}
                            {tx.type === "TRANSFER_GIRIS" && "TRANSFER GİRİŞ"}
                            {tx.type === "TRANSFER_CIKIS" && "TRANSFER ÇIKIŞ"}
                          </span>
                          {tx.category && (
                            <span className="ml-2 text-xs text-slate-400 font-semibold">
                              ({tx.category})
                            </span>
                          )}
                        </td>
                        <td className="p-4 max-w-md">
                          <p className="text-slate-800 font-semibold truncate">{tx.description || "-"}</p>
                          {tx.expense?.project && (
                            <span className="text-[11px] text-blue-600 font-bold">Proje: {tx.expense.project.name}</span>
                          )}
                          {tx.paymentPlan?.unit && (
                            <span className="text-[11px] text-emerald-600 font-bold">
                              Daire Satışı: {tx.paymentPlan.unit.project?.name || ""} - Blok/Daire: {tx.paymentPlan.unit.unitNumber}
                            </span>
                          )}
                        </td>
                        <td className={`p-4 text-right font-black whitespace-nowrap ${isIncome ? "text-emerald-600" : "text-red-600"}`}>
                          {isIncome ? "+" : "-"}{formatCurrency(tx.amount)}
                        </td>
                        <td className="p-4 text-right whitespace-nowrap">
                          {canDeleteManual ? (
                            <button
                              onClick={() => handleDeleteTransaction(tx.id)}
                              disabled={loading}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                              title="Manuel İşlemi / Transferi İptal Et ve Sil"
                            >
                              <Trash2 size={15} />
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-bold">Modül Kaydı</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredTransactions.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400 font-medium">
                        Seçilen kriterlere uygun işlem hareketi bulunamadı.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SEKME 4: TRANSFER & MANUEL İŞLEM */}
      {activeTab === "transfer" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 animate-in fade-in duration-200">
          {/* Transfer Formu */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <ArrowRightLeft className="text-emerald-600" />
                Hesaplar Arası Para Transferi
              </h3>
              <p className="text-xs text-slate-500 mt-1">Örneğin Bankadan Kasaya nakit çekimi veya Ortaktan Kasaya sermaye aktarımı yapabilirsiniz.</p>
            </div>

            {errorMsg && <div className="p-3 bg-red-50 text-red-700 text-xs font-bold rounded-xl">{errorMsg}</div>}
            {successMsg && <div className="p-3 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-xl">{successMsg}</div>}

            <form onSubmit={handleTransferSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Gönderen Kasa / Banka</label>
                  <select
                    required
                    value={fromAccId}
                    onChange={(e) => setFromAccId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                  >
                    <option value="">Seçiniz...</option>
                    {initialAccounts.map(a => (
                      <option key={a.id} value={a.id}>{a.name} (Bakiye: {formatCurrency(a.currentBalance)})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Alıcı Kasa / Banka</label>
                  <select
                    required
                    value={toAccId}
                    onChange={(e) => setToAccId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                  >
                    <option value="">Seçiniz...</option>
                    {initialAccounts.map(a => (
                      <option key={a.id} value={a.id}>{a.name} (Bakiye: {formatCurrency(a.currentBalance)})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Transfer Tutarı (TL)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">İşlem Tarihi</label>
                  <input
                    type="date"
                    required
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Açıklama</label>
                <input
                  type="text"
                  placeholder="Örn: Bankadan şantiye kasasına nakit çekimi"
                  value={transferDesc}
                  onChange={(e) => setTransferDesc(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
              >
                <ArrowRightLeft size={18} />
                {loading ? "İşleniyor..." : "Transferi Gerçekleştir"}
              </button>
            </form>
          </div>

          {/* Manuel Gelir / Gider / Ortak Sermaye Girişi */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <Plus className="text-blue-600" />
                Manuel Gelir / Gider & Ortak Sermaye Ekle
              </h3>
              <p className="text-xs text-slate-500 mt-1">Harici gelirler (hurda/malzeme satışı) veya ortakların kasaya koyduğu sermaye işlemlerini kaydedin.</p>
            </div>

            <form onSubmit={handleManualTxSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">İşlem Yapılacak Kasa / Banka</label>
                  <select
                    required
                    value={manualAccId}
                    onChange={(e) => setManualAccId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                  >
                    <option value="">Seçiniz...</option>
                    {initialAccounts.map(a => (
                      <option key={a.id} value={a.id}>{a.name} ({a.type})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">İşlem Türü</label>
                  <select
                    value={manualType}
                    onChange={(e: any) => setManualType(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                  >
                    <option value="GELIR">GELİR (Kasaya Para Girişi)</option>
                    <option value="GIDER">GİDER (Kasadan Para Çıkışı)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Kategori</label>
                  <select
                    value={manualCategory}
                    onChange={(e) => setManualCategory(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                  >
                    <option value="DIGER_GELIR">Diğer Gelir / Tahsilat</option>
                    <option value="ORTAK_SERMAYE">Ortak Sermaye Girişi / Kar Payı Çekimi</option>
                    <option value="MALZEME_SATISI">Malzeme / Hurda Satışı</option>
                    <option value="DIGER_GIDER">Diğer Harcama / Gider</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Ortak Hesabı (Opsiyonel)</label>
                  <select
                    value={manualPartnerId}
                    onChange={(e) => setManualPartnerId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                  >
                    <option value="NONE">Yok (Normal İşlem)</option>
                    {partnerAccounts.map(a => (
                      <option key={a.id} value={a.id}>{a.name} (Ortak)</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tutar (TL)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={manualAmount}
                    onChange={(e) => setManualAmount(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tarih</label>
                  <input
                    type="date"
                    required
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Açıklama</label>
                <input
                  type="text"
                  placeholder="Örn: Mehmet Bey tarafından kasaya yatırılan nakit sermaye"
                  value={manualDesc}
                  onChange={(e) => setManualDesc(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
              >
                <Plus size={18} />
                {loading ? "Kaydediliyor..." : "İşlemi Kaydet"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SEKME 2.5: VERİLEN ÇEKLER & SENETLER */}
      {activeTab === "checks" && (
        <div className="space-y-5 animate-in fade-in duration-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <ScrollText className="text-rose-600" />
                Verilen Çekler &amp; Senetler (Bekleyen: {formatCurrency(pendingChecksTotal)})
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Tedarikçilere verilen çek ve senetlerin vadesi geldiğinde buradan &quot;Ödendi&quot; diyerek ilgili bankadan düşebilirsiniz.
              </p>
            </div>
            <select
              value={checkStatusFilter}
              onChange={(e) => setCheckStatusFilter(e.target.value as any)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 w-fit"
            >
              <option value="BEKLEMEDE">⏳ Bekleyenler ({pendingChecksList.length})</option>
              <option value="ODENDI">✅ Ödenenler</option>
              <option value="ALL">Tüm Evraklar ({initialChecks.length})</option>
            </select>
          </div>

          <div className="premium-card overflow-hidden bg-white">
            {filteredChecksList.length === 0 ? (
              <div className="p-12 text-center text-slate-400 font-bold">
                Bu filtreye uygun çek veya senet kaydı bulunmamaktadır.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/70">
                      <th className="p-4 text-[10px] font-black text-slate-400 uppercase border-b border-slate-100">Vade Tarihi</th>
                      <th className="p-4 text-[10px] font-black text-slate-400 uppercase border-b border-slate-100">Tedarikçi Cari</th>
                      <th className="p-4 text-[10px] font-black text-slate-400 uppercase border-b border-slate-100">Evrak / Banka</th>
                      <th className="p-4 text-[10px] font-black text-slate-400 uppercase border-b border-slate-100">Durum</th>
                      <th className="p-4 text-[10px] font-black text-slate-400 uppercase border-b border-slate-100">Tutar</th>
                      <th className="p-4 text-[10px] font-black text-slate-400 uppercase border-b border-slate-100 text-right">İşlem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredChecksList.map((check) => {
                      const due = check.dueDate ? new Date(check.dueDate) : null;
                      const daysLeft = due
                        ? Math.ceil((due.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24))
                        : null;
                      const isOverdue = check.status === "BEKLEMEDE" && daysLeft !== null && daysLeft < 0;
                      const isSoon = check.status === "BEKLEMEDE" && daysLeft !== null && daysLeft >= 0 && daysLeft <= 7;

                      return (
                        <tr key={check.id} className="hover:bg-slate-50/40">
                          <td className="p-4 whitespace-nowrap">
                            <div className="font-extrabold text-slate-900">
                              {check.dueDate ? formatDate(check.dueDate) : "-"}
                            </div>
                            {check.status === "BEKLEMEDE" && daysLeft !== null && (
                              <div className={`text-[11px] font-bold ${isOverdue ? "text-red-600" : isSoon ? "text-amber-600" : "text-slate-400"}`}>
                                {isOverdue ? `${Math.abs(daysLeft)} gün gecikti!` : daysLeft === 0 ? "Vadesi BUGÜN!" : `${daysLeft} gün kaldı`}
                              </div>
                            )}
                          </td>
                          <td className="p-4 font-extrabold text-slate-800">{check.supplier?.name}</td>
                          <td className="p-4">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-black mr-1.5">
                              {check.paymentMethod === "SENET" ? "SENET" : "ÇEK"}
                            </span>
                            {check.checkNumber && <span className="font-bold text-slate-800 mr-1">#{check.checkNumber}</span>}
                            {check.bankName && <span className="text-xs text-slate-500">({check.bankName})</span>}
                          </td>
                          <td className="p-4 whitespace-nowrap">
                            {check.status === "ODENDI" ? (
                              <div>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-black">
                                  <CheckCircle2 size={13} /> ÖDENDİ
                                </span>
                                {check.account?.name && (
                                  <div className="text-[11px] text-slate-500 mt-0.5">🏦 {check.account.name}</div>
                                )}
                              </div>
                            ) : (
                              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-black border ${isOverdue ? "bg-red-50 text-red-700 border-red-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
                                <Clock size={13} /> {isOverdue ? "VADESİ GEÇTİ" : "BEKLEMEDE"}
                              </span>
                            )}
                          </td>
                          <td className="p-4 font-black text-slate-900 whitespace-nowrap">{formatCurrency(check.amount)}</td>
                          <td className="p-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-2">
                              {check.status === "BEKLEMEDE" ? (
                                <button
                                  onClick={() => {
                                    const defAcc = initialAccounts.find((a) => a.type === "BANKA") || initialAccounts[0];
                                    setPayingCheck(check);
                                    setCheckPayAccountId(defAcc?.id || "");
                                    setCheckPayDate(new Date().toISOString().split("T")[0]);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
                                >
                                  <CheckCircle2 size={14} /> Ödendi (Bankadan Düş)
                                </button>
                              ) : (
                                <button
                                  onClick={async () => {
                                    if (!confirm("Bu çeki tekrar beklemede durumuna alıp banka/kasa hareketini geri almak istiyor musunuz?")) return;
                                    const res = await revertCheckToPending(check.id);
                                    if (res.success) router.refresh();
                                    else alert(res.error);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold flex items-center gap-1"
                                >
                                  <RotateCcw size={13} /> Geri Al
                                </button>
                              )}
                              <button
                                onClick={async () => {
                                  if (!confirm("Bu çek/senet kaydını silmek istiyor musunuz?")) return;
                                  const res = await deleteSupplierPayment(check.id);
                                  if (res.success) router.refresh();
                                  else alert(res.error);
                                }}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SEKME 5: NAKİT AKIŞ PROJEKSİYONU */}
      {activeTab === "forecast" && (
        <div className="space-y-8 animate-in fade-in duration-200">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="premium-card p-6 border-l-4 border-l-blue-500 bg-white">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Şu Anki Kasa (Net)</p>
                <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
                  <Wallet size={16} />
                </div>
              </div>
              <p className="text-2xl font-black text-slate-900 mt-3">{formatCurrency(currentCashBalance)}</p>
              <p className="text-[10px] font-bold text-slate-400 mt-2">Geçmiş Tahsilatlar - Gerçekleşen Giderler</p>
            </div>

            <div className="premium-card p-6 border-l-4 border-l-red-500 bg-white">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">12 Aylık Sabit Gider</p>
                <div className="w-8 h-8 rounded-lg bg-red-50 flex items-center justify-center text-red-500">
                  <Briefcase size={16} />
                </div>
              </div>
              <p className="text-2xl font-black text-slate-900 mt-3">{formatCurrency(totalExpectedExpense)}</p>
              <p className="text-[10px] font-bold text-slate-400 mt-2">
                Maaş &amp; SGK ({formatCurrency(monthlyStaffCost)}/ay) + Bekleyen Çekler ({formatCurrency(pendingChecksTotal)})
              </p>
            </div>

            <div className="premium-card p-6 border-l-4 border-l-amber-500 bg-amber-50/30">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-black text-amber-600 uppercase tracking-widest">Tahsis Edilmemiş Taşeron Borcu</p>
                <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center text-amber-600">
                  <HardHat size={16} />
                </div>
              </div>
              <p className="text-2xl font-black text-amber-700 mt-3">{formatCurrency(unallocatedDebt)}</p>
              <p className="text-[10px] font-bold text-amber-600/70 mt-2">Bu tutar hakediş onaylandıkça ilgili ayın giderine yansıyacaktır.</p>
            </div>
          </div>

          {negativeMonths.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
              <AlertTriangle className="text-red-500 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-red-800">Kritik Kasa Açığı Uyarısı</h4>
                <p className="text-sm text-red-700 mt-1">
                  Geçmişten gelen kasanızdaki para, aşağıdaki aylarda yaşanacak giderleri karşılamaya yetmiyor. Bu aylarda ek finansman gerekebilir:
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {negativeMonths.map((m: any) => (
                    <span key={m.id} className="bg-red-100 text-red-800 text-xs font-bold px-2.5 py-1 rounded-md">
                      {monthNames[m.month]} {m.year} (Kasa: {formatCurrency(m.cumulativeCash)})
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="premium-card p-6 bg-white">
            <h3 className="font-extrabold text-slate-900 mb-6 flex items-center gap-2 border-b border-slate-100 pb-4">
              <TrendingUp className="text-blue-600" />
              Aylık Gelir - Gider Çakıştırması & Kümülatif Nakit
            </h3>
            
            <div className="h-[400px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={chartData}
                  margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fontWeight: 600, fill: '#64748b' }} dy={10} />
                  <YAxis 
                    tickFormatter={(value) => `₺${(value / 1000).toFixed(0)}k`}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fontWeight: 600, fill: '#64748b' }}
                    dx={-10}
                  />
                  <Tooltip 
                    formatter={(value: any) => formatCurrency(Number(value))}
                    cursor={{ fill: '#f8fafc' }}
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  />
                  <Legend wrapperStyle={{ paddingTop: '20px' }} />
                  <Bar dataKey="Gelir" name="Beklenen Tahsilat" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={60} />
                  <Bar dataKey="Gider" name="Giderler (Maaş + Çek/Senet)" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={60} />
                  <Line type="monotone" dataKey="Kümülatif Kasa" name="Kümülatif Kasa" stroke="#3b82f6" strokeWidth={3} dot={{ r: 4, fill: '#3b82f6', strokeWidth: 2, stroke: 'white' }} activeDot={{ r: 6 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ÇEK ÖDENDİ (BANKADAN DÜŞ) MODAL */}
      {payingCheck && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-100">
            <div className="p-5 border-b border-slate-100 bg-emerald-50/70 flex items-center justify-between">
              <h3 className="font-black text-emerald-950 text-lg">Çeki Ödendi Olarak İşaretle</h3>
              <button onClick={() => setPayingCheck(null)} className="p-1.5 text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setLoading(true);
                const res = await markCheckAsPaid(payingCheck.id, checkPayAccountId, checkPayDate);
                setLoading(false);
                if (res.success) {
                  setPayingCheck(null);
                  setSuccessMsg("Çek ödendi olarak işaretlendi ve seçilen hesaptan düşüldü.");
                  router.refresh();
                } else {
                  alert(res.error || "İşlem başarısız.");
                }
              }}
              className="p-6 space-y-4"
            >
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm">
                <div className="font-black text-slate-900">{payingCheck.supplier?.name}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {payingCheck.checkNumber ? `#${payingCheck.checkNumber} • ` : ""}
                  Vade: {payingCheck.dueDate ? formatDate(payingCheck.dueDate) : "-"}
                </div>
                <div className="text-lg font-black text-emerald-700 mt-1">{formatCurrency(payingCheck.amount)}</div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-700 uppercase mb-1">
                  Ödemenin Yapıldığı Banka / Kasa *
                </label>
                <select
                  required
                  value={checkPayAccountId}
                  onChange={(e) => setCheckPayAccountId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-bold"
                >
                  <option value="">Hesap Seçin</option>
                  {initialAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.type}) — {formatCurrency(a.currentBalance)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-700 uppercase mb-1">Ödeme Tarihi *</label>
                <input
                  type="date"
                  required
                  value={checkPayDate}
                  onChange={(e) => setCheckPayDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingCheck(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 font-bold text-slate-600"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  {loading ? "İşleniyor..." : "Ödendi & Hesaptan Düş"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* YENİ HESAP EKLE / DÜZENLE MODAL */}
      {showAddAccountModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-5">
              <h3 className="font-black text-slate-900 text-lg flex items-center gap-2">
                <Landmark className="text-blue-600" />
                {editingAccount ? "Hesabı Düzenle" : "Yeni Hesap / Kasa Ekle"}
              </h3>
              <button 
                onClick={() => {
                  setShowAddAccountModal(false);
                  setEditingAccount(null);
                  resetAccForm();
                }}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full"
              >
                <X size={20} />
              </button>
            </div>

            {errorMsg && <div className="p-3 bg-red-50 text-red-700 text-xs font-bold rounded-xl mb-4">{errorMsg}</div>}

            <form onSubmit={handleSaveAccount} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Hesap Türü</label>
                <select
                  disabled={!!editingAccount}
                  value={accType}
                  onChange={(e) => setAccType(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500 disabled:opacity-60"
                >
                  <option value="BANKA">Banka Hesabı</option>
                  <option value="KASA">Nakit Kasa</option>
                  <option value="ORTAK">Ortak Cari & Sermaye Hesabı</option>
                  <option value="POS">POS & Kredi Kartı Hesabı</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Hesap Adı</label>
                <input
                  type="text"
                  required
                  placeholder={accType === "ORTAK" ? "Örn: Ahmet Bey (Ortak Cari)" : "Örn: Ziraat Bankası Şirket Hesabı"}
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                />
              </div>

              {!editingAccount && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Açılış Bakiyesi (TL)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={accInitialBalance}
                    onChange={(e) => setAccInitialBalance(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                  />
                  <span className="text-[11px] text-slate-400 font-medium">
                    {accType === "ORTAK" ? "* Ortağın bugüne kadar projeye koyduğu toplam net sermaye/alacak." : "* Hesaptaki mevcut bakiye."}
                  </span>
                </div>
              )}

              {accType === "BANKA" && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Banka Adı</label>
                      <input
                        type="text"
                        placeholder="Örn: Ziraat Bankası"
                        value={accBankName}
                        onChange={(e) => setAccBankName(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Şube</label>
                      <input
                        type="text"
                        placeholder="Örn: Kadıköy Şubesi"
                        value={accBranchName}
                        onChange={(e) => setAccBranchName(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">IBAN / Hesap No</label>
                    <input
                      type="text"
                      placeholder="TR00 0000 0000 0000 0000 0000 00"
                      value={accNumber}
                      onChange={(e) => setAccNumber(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-mono outline-none focus:border-blue-500"
                    />
                  </div>
                </>
              )}

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddAccountModal(false);
                    setEditingAccount(null);
                    resetAccForm();
                  }}
                  className="px-5 py-2.5 rounded-xl font-bold text-sm text-slate-600 hover:bg-slate-100 transition-all"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl shadow-md transition-all flex items-center gap-2"
                >
                  {loading ? "Kaydediliyor..." : (editingAccount ? "Güncelle" : "Hesabı Ekle")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
