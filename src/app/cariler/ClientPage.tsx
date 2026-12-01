"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Truck,
  Plus,
  Search,
  Phone,
  User,
  FileText,
  CreditCard,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  RotateCcw,
  Printer,
  Package,
  Building2,
  Banknote,
  Landmark,
  ScrollText,
  Users,
  Save,
} from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  createSupplier,
  updateSupplier,
  deleteSupplier,
  createSupplierPayment,
  markCheckAsPaid,
  revertCheckToPending,
  deleteSupplierPayment,
} from "@/app/actions/supplier";
import { createExpense, updateExpense, deleteExpense } from "@/app/actions/expense";
import { ExpenseForm } from "@/components/expenses/ExpenseForm";

const SUPPLIER_CATEGORIES = [
  "Demir / Çelik",
  "Hazır Beton",
  "Kereste & Kalıp",
  "Hırdavat & Nalbur",
  "Elektrik Malzemesi",
  "Mekanik & Tesisat",
  "Boya & Seramik",
  "Hafriyat & Nakliye",
  "Diğer",
];

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  NAKIT: "Nakit (Kasa)",
  HAVALE: "Havale / EFT",
  ORTAK: "Ortak Ödemesi",
  CEK: "Verilen Çek",
  SENET: "Verilen Senet",
};

export default function ClientPage({
  initialSuppliers,
  initialChecks,
  accounts = [],
  sites = [],
  projects = [],
  categories = [],
}: {
  initialSuppliers: any[];
  initialChecks: any[];
  accounts?: any[];
  sites?: any[];
  projects?: any[];
  categories?: any[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"suppliers" | "checks">("suppliers");

  // Filtreler
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [balanceFilter, setBalanceFilter] = useState<"ALL" | "DEBT" | "CREDIT" | "ZERO">("ALL");
  const [checkStatusFilter, setCheckStatusFilter] = useState<"BEKLEMEDE" | "ODENDI" | "ALL">("BEKLEMEDE");

  // Mesajlar
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Cari Ekle / Düzenle Modalı
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<any | null>(null);
  const [supForm, setSupForm] = useState({
    name: "",
    category: "Demir / Çelik",
    contactPerson: "",
    phone: "",
    email: "",
    taxOffice: "",
    taxNo: "",
    address: "",
    notes: "",
    openingDirection: "DEBT" as "DEBT" | "CREDIT",
    openingAmount: "",
  });

  // Ödeme / Çek Ver Modalı
  const [paymentModalSupplier, setPaymentModalSupplier] = useState<any | null>(null);
  const [payForm, setPayForm] = useState({
    paymentMethod: "HAVALE" as "NAKIT" | "HAVALE" | "ORTAK" | "CEK" | "SENET",
    amount: "",
    date: new Date().toISOString().split("T")[0],
    accountId: "",
    checkNumber: "",
    bankName: "",
    dueDate: "",
    alreadyPaid: false,
    description: "",
  });

  // Çek Ödeme (Bankadan Düş) Modalı
  const [payingCheck, setPayingCheck] = useState<any | null>(null);
  const [checkPayAccountId, setCheckPayAccountId] = useState("");
  const [checkPayDate, setCheckPayDate] = useState(new Date().toISOString().split("T")[0]);

  // Ekstre Detay Modalı
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);

  // Malzeme Alımı (ExpenseForm) Modalı
  const [expenseModalState, setExpenseModalState] = useState<{
    open: boolean;
    supplierId?: string;
    expense?: any;
  }>({ open: false });

  const selectedSupplier = useMemo(
    () => initialSuppliers.find((s) => s.id === selectedSupplierId) || null,
    [initialSuppliers, selectedSupplierId]
  );

  const supplierOptions = useMemo(
    () =>
      initialSuppliers.map((s) => ({
        id: s.id,
        name: s.name,
        category: s.category,
        netBalance: s.netBalance,
      })),
    [initialSuppliers]
  );

  const showNotice = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4500);
  };

  // Özet İstatistikler
  const totalDebt = initialSuppliers
    .filter((s) => s.netBalance < 0)
    .reduce((sum, s) => sum + Math.abs(s.netBalance), 0);

  const totalCredit = initialSuppliers
    .filter((s) => s.netBalance > 0)
    .reduce((sum, s) => sum + s.netBalance, 0);

  const pendingChecks = initialChecks.filter((c) => c.status === "BEKLEMEDE");
  const pendingChecksTotal = pendingChecks.reduce((sum, c) => sum + c.amount, 0);

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const overdueChecksCount = pendingChecks.filter(
    (c) => c.dueDate && new Date(c.dueDate) < todayStart
  ).length;

  // Filtrelenmiş Cariler
  const filteredSuppliers = initialSuppliers.filter((s) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.name.toLowerCase().includes(q) ||
      (s.contactPerson && s.contactPerson.toLowerCase().includes(q)) ||
      (s.phone && s.phone.toLowerCase().includes(q)) ||
      (s.category && s.category.toLowerCase().includes(q));

    const matchesCategory = categoryFilter === "ALL" || s.category === categoryFilter;
    const matchesBalance =
      balanceFilter === "ALL" ||
      (balanceFilter === "DEBT" && s.netBalance < -0.01) ||
      (balanceFilter === "CREDIT" && s.netBalance > 0.01) ||
      (balanceFilter === "ZERO" && Math.abs(s.netBalance) <= 0.01);

    return matchesSearch && matchesCategory && matchesBalance;
  });

  // Filtrelenmiş Çekler
  const filteredChecks = initialChecks.filter((c) => {
    if (checkStatusFilter !== "ALL" && c.status !== checkStatusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.supplier?.name?.toLowerCase().includes(q) ||
      c.checkNumber?.toLowerCase().includes(q) ||
      c.bankName?.toLowerCase().includes(q) ||
      c.description?.toLowerCase().includes(q)
    );
  });

  // Cari Formu Açma
  const openNewSupplierModal = () => {
    setEditingSupplier(null);
    setSupForm({
      name: "",
      category: "Demir / Çelik",
      contactPerson: "",
      phone: "",
      email: "",
      taxOffice: "",
      taxNo: "",
      address: "",
      notes: "",
      openingDirection: "DEBT",
      openingAmount: "",
    });
    setShowSupplierModal(true);
  };

  const openEditSupplierModal = (sup: any) => {
    setEditingSupplier(sup);
    const ob = sup.openingBalance || 0;
    setSupForm({
      name: sup.name || "",
      category: sup.category || "Diğer",
      contactPerson: sup.contactPerson || "",
      phone: sup.phone || "",
      email: sup.email || "",
      taxOffice: sup.taxOffice || "",
      taxNo: sup.taxNo || "",
      address: sup.address || "",
      notes: sup.notes || "",
      openingDirection: ob > 0 ? "CREDIT" : "DEBT",
      openingAmount: ob !== 0 ? String(Math.abs(ob)) : "",
    });
    setShowSupplierModal(true);
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const rawAmt = parseFloat(supForm.openingAmount) || 0;
    const signedOpeningBalance =
      supForm.openingDirection === "CREDIT" ? rawAmt : -rawAmt;

    const payload = {
      name: supForm.name,
      category: supForm.category,
      contactPerson: supForm.contactPerson,
      phone: supForm.phone,
      email: supForm.email,
      taxOffice: supForm.taxOffice,
      taxNo: supForm.taxNo,
      address: supForm.address,
      notes: supForm.notes,
      openingBalance: signedOpeningBalance,
    };

    const res = editingSupplier
      ? await updateSupplier(editingSupplier.id, payload)
      : await createSupplier(payload);

    setLoading(false);
    if (res.success) {
      setShowSupplierModal(false);
      showNotice(
        "success",
        editingSupplier ? "Cari hesap güncellendi." : "Yeni tedarikçi carisi oluşturuldu."
      );
      router.refresh();
    } else {
      showNotice("error", res.error || "İşlem başarısız.");
    }
  };

  const handleDeleteSupplier = async (sup: any) => {
    if (!confirm(`"${sup.name}" cari hesabını silmek istediğinizden emin misiniz?`)) return;
    setLoading(true);
    const res = await deleteSupplier(sup.id);
    setLoading(false);
    if (res.success) {
      if (selectedSupplierId === sup.id) setSelectedSupplierId(null);
      showNotice("success", "Cari hesap silindi.");
      router.refresh();
    } else {
      showNotice("error", res.error || "Silinemedi.");
    }
  };

  // Ödeme / Çek Modalı Aç
  const openPaymentModal = (sup: any, defaultMethod: "HAVALE" | "CEK" = "HAVALE") => {
    const defaultBank = accounts.find((a) => a.type === "BANKA") || accounts.find((a) => a.type === "KASA");
    setPaymentModalSupplier(sup);
    setPayForm({
      paymentMethod: defaultMethod,
      amount: "",
      date: new Date().toISOString().split("T")[0],
      accountId: defaultMethod === "CEK" ? "" : defaultBank?.id || "",
      checkNumber: "",
      bankName: defaultBank?.bankName || "",
      dueDate: "",
      alreadyPaid: false,
      description: "",
    });
  };

  const handlePaymentMethodChange = (method: "NAKIT" | "HAVALE" | "ORTAK" | "CEK" | "SENET") => {
    let nextAcc = payForm.accountId;
    if (method === "NAKIT") {
      nextAcc = accounts.find((a) => a.type === "KASA")?.id || "";
    } else if (method === "HAVALE") {
      nextAcc = accounts.find((a) => a.type === "BANKA")?.id || "";
    } else if (method === "ORTAK") {
      nextAcc = accounts.find((a) => a.type === "ORTAK")?.id || "";
    } else {
      nextAcc = "";
    }
    setPayForm((prev) => ({
      ...prev,
      paymentMethod: method,
      accountId: nextAcc,
    }));
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalSupplier) return;
    setLoading(true);

    const res = await createSupplierPayment({
      supplierId: paymentModalSupplier.id,
      amount: parseFloat(payForm.amount) || 0,
      date: payForm.date,
      paymentMethod: payForm.paymentMethod,
      accountId: payForm.accountId || undefined,
      checkNumber: payForm.checkNumber || undefined,
      bankName: payForm.bankName || undefined,
      dueDate: payForm.dueDate || undefined,
      alreadyPaid: payForm.alreadyPaid,
      description: payForm.description || undefined,
    });

    setLoading(false);
    if (res.success) {
      setPaymentModalSupplier(null);
      showNotice(
        "success",
        payForm.paymentMethod === "CEK" || payForm.paymentMethod === "SENET"
          ? "Çek/Senet kaydedildi ve cari bakiyeye yansıtıldı."
          : "Ödeme kaydedildi, cari ve kasa/banka bakiyesi güncellendi."
      );
      router.refresh();
    } else {
      showNotice("error", res.error || "Ödeme kaydedilemedi.");
    }
  };

  // Bekleyen Çeki Ödendi İşaretle
  const openPayCheckModal = (check: any) => {
    const defaultBank =
      accounts.find((a) => a.id === check.accountId) ||
      accounts.find((a) => a.type === "BANKA") ||
      accounts.find((a) => a.type === "KASA");
    setPayingCheck(check);
    setCheckPayAccountId(defaultBank?.id || "");
    setCheckPayDate(new Date().toISOString().split("T")[0]);
  };

  const handleConfirmCheckPaid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingCheck) return;
    setLoading(true);
    const res = await markCheckAsPaid(payingCheck.id, checkPayAccountId, checkPayDate);
    setLoading(false);
    if (res.success) {
      setPayingCheck(null);
      showNotice("success", "Çek ödendi olarak işaretlendi ve seçilen hesaptan düşüldü.");
      router.refresh();
    } else {
      showNotice("error", res.error || "İşlem başarısız.");
    }
  };

  const handleRevertCheck = async (check: any) => {
    if (!confirm("Bu çeki tekrar 'Beklemede' durumuna alıp banka/kasa hareketini geri almak istiyor musunuz?")) return;
    setLoading(true);
    const res = await revertCheckToPending(check.id);
    setLoading(false);
    if (res.success) {
      showNotice("success", "Çek tekrar beklemede durumuna alındı, bakiye iade edildi.");
      router.refresh();
    } else {
      showNotice("error", res.error || "İşlem başarısız.");
    }
  };

  const handleDeletePayment = async (payment: any) => {
    if (!confirm("Bu ödeme / çek kaydını silmek istediğinize emin misiniz? (Kasa/banka hareketi varsa bakiyeye iade edilir)")) return;
    setLoading(true);
    const res = await deleteSupplierPayment(payment.id);
    setLoading(false);
    if (res.success) {
      showNotice("success", "Ödeme kaydı silindi.");
      router.refresh();
    } else {
      showNotice("error", res.error || "Silinemedi.");
    }
  };

  // Cariden Doğrudan Malzeme Alımı (ExpenseForm) Kaydetme
  const handleSaveExpense = async (data: any) => {
    setLoading(true);
    const res = expenseModalState.expense
      ? await updateExpense(expenseModalState.expense.id, data)
      : await createExpense(data);
    setLoading(false);
    if (res.success) {
      setExpenseModalState({ open: false });
      showNotice(
        "success",
        expenseModalState.expense
          ? "Malzeme alımı güncellendi."
          : "Malzeme alımı şantiye maliyetine ve cari ekstresine işlendi."
      );
      router.refresh();
    } else {
      showNotice("error", res.error || "Kaydedilemedi.");
    }
  };

  const handleDeleteExpenseFromLedger = async (exp: any) => {
    if (!confirm("Bu malzeme alımı kaydını silmek istediğinize emin misiniz?")) return;
    setLoading(true);
    const res = await deleteExpense(exp.id);
    setLoading(false);
    if (res.success) {
      showNotice("success", "Malzeme alımı silindi.");
      router.refresh();
    } else {
      showNotice("error", res.error || "Silinemedi.");
    }
  };

  // Seçili Cari için Birleştirilmiş Yürüyen Bakiye Ekstresi Hesaplama
  const ledgerRows = useMemo(() => {
    if (!selectedSupplier) return [];

    const items: any[] = [];

    if (selectedSupplier.openingBalance && selectedSupplier.openingBalance !== 0) {
      items.push({
        id: "opening-balance",
        date: selectedSupplier.createdAt,
        kind: "OPENING",
        title: "Devir / Açılış Bakiyesi",
        subtitle: selectedSupplier.openingBalance > 0 ? "Alacaklı (Avans) Devri" : "Borç Devri",
        debit: selectedSupplier.openingBalance < 0 ? Math.abs(selectedSupplier.openingBalance) : 0,
        credit: selectedSupplier.openingBalance > 0 ? selectedSupplier.openingBalance : 0,
        sortTime: 0,
      });
    }

    selectedSupplier.expenses.forEach((e: any) => {
      items.push({
        id: `exp-${e.id}`,
        rawId: e.id,
        raw: e,
        date: e.date,
        kind: "EXPENSE",
        title: `${e.category?.name || e.categoryName || "Malzeme"}${e.subCategory?.name || e.subCategoryName ? ` / ${e.subCategory?.name || e.subCategoryName}` : ""}`,
        subtitle: [
          e.site?.name,
          e.project?.name || (e.site ? "Şantiye Geneli" : null),
          e.description,
        ]
          .filter(Boolean)
          .join(" • "),
        documentNo: e.documentNo,
        quantityText:
          e.quantity && e.unit
            ? `${e.quantity} ${e.unit}${e.unitPrice ? ` × ${formatCurrency(e.unitPrice)}` : ""}`
            : null,
        debit: e.amount, // Malzeme alımı = Borçlanmamız
        credit: 0,
        sortTime: new Date(e.date).getTime(),
      });
    });

    selectedSupplier.payments
      .filter((p: any) => p.status !== "IPTAL")
      .forEach((p: any) => {
        const isCheck = p.paymentMethod === "CEK" || p.paymentMethod === "SENET";
        items.push({
          id: `pay-${p.id}`,
          rawId: p.id,
          raw: p,
          date: p.date,
          kind: "PAYMENT",
          paymentMethod: p.paymentMethod,
          status: p.status,
          dueDate: p.dueDate,
          title: PAYMENT_METHOD_LABELS[p.paymentMethod] || p.paymentMethod,
          subtitle: [
            p.checkNumber ? `No: ${p.checkNumber}` : null,
            p.bankName,
            p.account?.name,
            p.description,
          ]
            .filter(Boolean)
            .join(" • "),
          debit: 0,
          credit: p.amount, // Ödeme / Çek = Alacaklanmamız / Borç düşümü
          sortTime: new Date(p.date).getTime(),
        });
      });

    // Kronolojik sırala (eskiden yeniye) ve yürüyen bakiye hesapla
    items.sort((a, b) => a.sortTime - b.sortTime);
    let running = 0;
    const withBalance = items.map((item) => {
      running = running + item.credit - item.debit;
      return { ...item, runningBalance: running };
    });

    // Ekranda en yeni üstte gözüksün
    return withBalance.reverse();
  }, [selectedSupplier]);

  return (
    <div className="space-y-8 animate-in fade-in duration-300 pb-16">
      {/* Üst Başlık */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20">
              <Truck size={22} />
            </div>
            Cariler & Tedarikçiler
          </h1>
          <p className="text-slate-500 mt-1 font-medium">
            Demir, beton ve malzeme tedarikçi carileri, avans/alacak bakiyeleri ve verilen çek/senet takibi.
          </p>
        </div>

        <button
          onClick={openNewSupplierModal}
          className="bg-slate-900 hover:bg-slate-800 text-white font-bold px-5 py-3 rounded-xl shadow-lg shadow-slate-900/10 transition-all flex items-center gap-2 self-start md:self-auto"
        >
          <Plus size={18} />
          Yeni Cari Hesap Aç
        </button>
      </div>

      {/* Bildirim */}
      {feedback && (
        <div
          className={`p-4 rounded-xl border font-bold text-sm flex items-center justify-between print:hidden ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="p-1 opacity-70 hover:opacity-100">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Özet Kartları */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 print:hidden">
        <div className="premium-card p-5 border-l-4 border-l-slate-900 bg-white">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-slate-400 uppercase tracking-wider">
              Aktif Tedarikçi Carisi
            </span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Truck size={18} />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 mt-3">{initialSuppliers.length} Firma</p>
          <p className="text-xs font-medium text-slate-500 mt-1">
            {initialSuppliers.filter((s) => s.netBalance < -0.01).length} borçlu •{" "}
            {initialSuppliers.filter((s) => s.netBalance > 0.01).length} alacaklı
          </p>
        </div>

        <div className="premium-card p-5 border-l-4 border-l-red-500 bg-white">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-red-500 uppercase tracking-wider">
              Toplam Borcumuz (Ödenecek)
            </span>
            <div className="w-9 h-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
              <ArrowUpRight size={18} />
            </div>
          </div>
          <p className="text-2xl font-black text-red-600 mt-3">{formatCurrency(totalDebt)}</p>
          <p className="text-xs font-medium text-slate-500 mt-1">Tedarikçilere açık kalan borç</p>
        </div>

        <div className="premium-card p-5 border-l-4 border-l-emerald-500 bg-white">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-emerald-600 uppercase tracking-wider">
              Toplam Alacağımız (Avans)
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <ArrowDownLeft size={18} />
            </div>
          </div>
          <p className="text-2xl font-black text-emerald-600 mt-3">{formatCurrency(totalCredit)}</p>
          <p className="text-xs font-medium text-slate-500 mt-1">Önden verilen çek/avans fazlası</p>
        </div>

        <div className="premium-card p-5 border-l-4 border-l-amber-500 bg-white">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-amber-600 uppercase tracking-wider">
              Bekleyen Çek / Senet
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <ScrollText size={18} />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 mt-3">{formatCurrency(pendingChecksTotal)}</p>
          <p className="text-xs font-medium mt-1">
            {overdueChecksCount > 0 ? (
              <span className="text-red-600 font-bold">
                ⚠️ {overdueChecksCount} adet vadesi geçmiş • Toplam {pendingChecks.length} adet
              </span>
            ) : (
              <span className="text-slate-500">{pendingChecks.length} adet vadesi bekleyen evrak</span>
            )}
          </p>
        </div>
      </div>

      {/* Sekmeler + Arama Çubuğu */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-3 print:hidden">
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab("suppliers")}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
              activeTab === "suppliers"
                ? "bg-slate-900 text-white shadow-md"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Truck size={18} />
            Tedarikçi Carileri ({initialSuppliers.length})
          </button>

          <button
            onClick={() => setActiveTab("checks")}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
              activeTab === "checks"
                ? "bg-amber-600 text-white shadow-md shadow-amber-500/20"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <ScrollText size={18} />
            Verilen Çekler & Senetler ({pendingChecks.length} Bekleyen)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder={activeTab === "suppliers" ? "Cari veya yetkili ara..." : "Firma, çek no, banka ara..."}
              className="pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium focus:outline-none focus:border-slate-900 w-60"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {activeTab === "suppliers" ? (
            <>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700"
              >
                <option value="ALL">Tüm Sektörler</option>
                {SUPPLIER_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={balanceFilter}
                onChange={(e) => setBalanceFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700"
              >
                <option value="ALL">Tüm Bakiyeler</option>
                <option value="DEBT">🔴 Borçluyuz</option>
                <option value="CREDIT">🟢 Alacaklıyız (Avans)</option>
                <option value="ZERO">⚪ Kapalı (0 TL)</option>
              </select>
            </>
          ) : (
            <select
              value={checkStatusFilter}
              onChange={(e) => setCheckStatusFilter(e.target.value as any)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700"
            >
              <option value="BEKLEMEDE">⏳ Bekleyenler</option>
              <option value="ODENDI">✅ Ödenenler</option>
              <option value="ALL">Tüm Çek/Senetler</option>
            </select>
          )}
        </div>
      </div>

      {/* SEKME 1: TEDARİKÇİ CARİLERİ */}
      {activeTab === "suppliers" && (
        <div className="print:hidden">
          {filteredSuppliers.length === 0 ? (
            <div className="premium-card p-12 text-center bg-white space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                <Truck size={28} />
              </div>
              <h3 className="text-lg font-extrabold text-slate-800">
                {initialSuppliers.length === 0
                  ? "Henüz Tedarikçi Carisi Açılmamış"
                  : "Aramanıza uygun cari bulunamadı"}
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Demir, hazır beton, kereste, hırdavat vb. tedarikçilerinize cari hesap açarak malzeme alımlarını, avanslarınızı ve verdiğiniz çekleri tek ekrandan takip edebilirsiniz.
              </p>
              {initialSuppliers.length === 0 && (
                <button
                  onClick={openNewSupplierModal}
                  className="mt-2 inline-flex items-center gap-2 bg-slate-900 text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:bg-slate-800"
                >
                  <Plus size={16} /> İlk Cariyi Oluştur
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {filteredSuppliers.map((sup) => {
                const isCredit = sup.netBalance > 0.01;
                const isDebt = sup.netBalance < -0.01;
                const unitEntries = Object.entries(sup.unitTotals || {}) as [string, number][];

                return (
                  <div
                    key={sup.id}
                    className="premium-card p-6 bg-white border border-slate-200/80 hover:border-slate-300 transition-all flex flex-col justify-between gap-5"
                  >
                    {/* Kart Üstü */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-lg font-black text-slate-900 truncate">
                            {sup.name}
                          </h3>
                          {sup.category && (
                            <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-black bg-indigo-50 text-indigo-700 border border-indigo-100">
                              {sup.category}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-4 text-xs font-semibold text-slate-500 flex-wrap">
                          {sup.contactPerson && (
                            <span className="flex items-center gap-1">
                              <User size={13} /> {sup.contactPerson}
                            </span>
                          )}
                          {sup.phone && (
                            <span className="flex items-center gap-1">
                              <Phone size={13} /> {sup.phone}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Net Bakiye Rozeti */}
                      <div
                        className={`px-3.5 py-2 rounded-xl border text-right shrink-0 ${
                          isCredit
                            ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                            : isDebt
                            ? "bg-red-50 border-red-200 text-red-800"
                            : "bg-slate-50 border-slate-200 text-slate-600"
                        }`}
                      >
                        <div className="text-[10px] font-black uppercase tracking-wider">
                          {isCredit
                            ? "🟢 ALACAKLIYIZ (AVANS)"
                            : isDebt
                            ? "🔴 BORÇLUYUZ"
                            : "⚪ HESAP KAPALI"}
                        </div>
                        <div className="text-lg font-black mt-0.5">
                          {isCredit ? "+" : ""}
                          {formatCurrency(Math.abs(sup.netBalance))}
                        </div>
                      </div>
                    </div>

                    {/* Özet Sayılar */}
                    <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                      <div>
                        <span className="text-[10px] font-black text-slate-400 uppercase block">
                          Malzeme Alımı
                        </span>
                        <span className="text-sm font-black text-slate-900">
                          {formatCurrency(sup.totalPurchases)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-black text-slate-400 uppercase block">
                          Ödeme & Çek
                        </span>
                        <span className="text-sm font-black text-indigo-700">
                          {formatCurrency(sup.totalPayments)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-black text-slate-400 uppercase block">
                          Bekleyen Çek
                        </span>
                        <span className="text-sm font-black text-amber-700">
                          {formatCurrency(sup.pendingChecksTotal)}
                        </span>
                      </div>
                    </div>

                    {/* Birim Bazlı Toplam Alınan Malzeme Miktarı */}
                    {unitEntries.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-black text-slate-400 uppercase flex items-center gap-1 mr-1">
                          <Package size={12} /> Toplam Miktar:
                        </span>
                        {unitEntries.map(([unit, qty]) => (
                          <span
                            key={unit}
                            className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100 text-xs font-extrabold"
                          >
                            {new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(qty)} {unit}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Alt Aksiyon Butonları */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => setSelectedSupplierId(sup.id)}
                          className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 flex items-center gap-1.5"
                        >
                          <FileText size={14} /> Cari Ekstre
                        </button>
                        <button
                          onClick={() =>
                            setExpenseModalState({ open: true, supplierId: sup.id })
                          }
                          className="px-3 py-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 text-xs font-bold flex items-center gap-1.5"
                        >
                          <Package size={14} /> Malzeme Al
                        </button>
                        <button
                          onClick={() => openPaymentModal(sup, "HAVALE")}
                          className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-xs font-bold flex items-center gap-1.5"
                        >
                          <CreditCard size={14} /> Ödeme / Çek Ver
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEditSupplierModal(sup)}
                          className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                          title="Cariyi Düzenle"
                        >
                          <Edit3 size={16} />
                        </button>
                        <button
                          onClick={() => handleDeleteSupplier(sup)}
                          className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                          title="Cariyi Sil"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SEKME 2: VERİLEN ÇEKLER & SENETLER */}
      {activeTab === "checks" && (
        <div className="premium-card overflow-hidden bg-white print:hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <h3 className="font-extrabold text-slate-900 text-sm uppercase tracking-wider flex items-center gap-2">
              <ScrollText size={18} className="text-amber-600" />
              Verilen Çek & Senet Vade Takibi ({filteredChecks.length})
            </h3>
          </div>

          {filteredChecks.length === 0 ? (
            <div className="p-12 text-center text-slate-400 font-bold">
              Bu filtreye uygun çek veya senet kaydı bulunamadı.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/50">
                    <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">Vade Tarihi</th>
                    <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">Tedarikçi Cari</th>
                    <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">Evrak Bilgisi</th>
                    <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">Durum</th>
                    <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">Tutar</th>
                    <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {filteredChecks.map((check) => {
                    const due = check.dueDate ? new Date(check.dueDate) : null;
                    const daysLeft = due
                      ? Math.ceil((due.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24))
                      : null;
                    const isOverdue = check.status === "BEKLEMEDE" && daysLeft !== null && daysLeft < 0;
                    const isSoon = check.status === "BEKLEMEDE" && daysLeft !== null && daysLeft >= 0 && daysLeft <= 7;

                    return (
                      <tr key={check.id} className="hover:bg-slate-50/40 transition-colors">
                        <td className="p-4 whitespace-nowrap">
                          <div className="font-extrabold text-sm text-slate-900">
                            {check.dueDate ? formatDate(check.dueDate) : "-"}
                          </div>
                          {check.status === "BEKLEMEDE" && daysLeft !== null && (
                            <div
                              className={`text-[11px] font-bold mt-0.5 ${
                                isOverdue
                                  ? "text-red-600"
                                  : isSoon
                                  ? "text-amber-600"
                                  : "text-slate-400"
                              }`}
                            >
                              {isOverdue
                                ? `${Math.abs(daysLeft)} gün gecikti!`
                                : daysLeft === 0
                                ? "Vadesi BUGÜN!"
                                : `${daysLeft} gün kaldı`}
                            </div>
                          )}
                        </td>
                        <td className="p-4">
                          <button
                            onClick={() => setSelectedSupplierId(check.supplierId)}
                            className="font-extrabold text-sm text-indigo-700 hover:underline text-left"
                          >
                            {check.supplier?.name}
                          </button>
                          <div className="text-[11px] text-slate-400 font-semibold">
                            Veriliş: {formatDate(check.date)}
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-black uppercase">
                              {check.paymentMethod === "SENET" ? "SENET" : "ÇEK"}
                            </span>
                            {check.checkNumber && (
                              <span className="text-xs font-extrabold text-slate-800">
                                #{check.checkNumber}
                              </span>
                            )}
                            {check.bankName && (
                              <span className="text-xs font-semibold text-slate-500">
                                ({check.bankName})
                              </span>
                            )}
                          </div>
                          {check.description && (
                            <p className="text-xs text-slate-500 mt-1">{check.description}</p>
                          )}
                        </td>
                        <td className="p-4 whitespace-nowrap">
                          {check.status === "ODENDI" ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-black">
                                <CheckCircle2 size={13} /> ÖDENDİ
                              </span>
                              {check.account?.name && (
                                <div className="text-[11px] text-slate-500 font-semibold">
                                  🏦 {check.account.name}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-black border ${
                                isOverdue
                                  ? "bg-red-50 text-red-700 border-red-200"
                                  : isSoon
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : "bg-blue-50 text-blue-700 border-blue-200"
                              }`}
                            >
                              {isOverdue ? <AlertTriangle size={13} /> : <Clock size={13} />}
                              {isOverdue ? "VADESİ GEÇTİ" : "BEKLEMEDE"}
                            </span>
                          )}
                        </td>
                        <td className="p-4 font-black text-slate-900 text-sm whitespace-nowrap">
                          {formatCurrency(check.amount)}
                        </td>
                        <td className="p-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            {check.status === "BEKLEMEDE" ? (
                              <button
                                onClick={() => openPayCheckModal(check)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
                              >
                                <CheckCircle2 size={14} /> Ödendi (Bankadan Düş)
                              </button>
                            ) : (
                              <button
                                onClick={() => handleRevertCheck(check)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-bold flex items-center gap-1"
                                title="Tekrar Beklemede Yap"
                              >
                                <RotateCcw size={13} /> Geri Al
                              </button>
                            )}
                            <button
                              onClick={() => handleDeletePayment(check)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                              title="Sil"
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
      )}

      {/* MODAL 1: CARİ EKSTRE DETAY */}
      {selectedSupplier && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden print:max-h-none print:shadow-none">
            {/* Header */}
            <div className="p-6 border-b border-slate-100 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-black text-slate-900">{selectedSupplier.name}</h2>
                  {selectedSupplier.category && (
                    <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-indigo-100 text-indigo-700">
                      {selectedSupplier.category}
                    </span>
                  )}
                </div>
                <p className="text-xs font-semibold text-slate-500 mt-1">
                  {[
                    selectedSupplier.contactPerson,
                    selectedSupplier.phone,
                    selectedSupplier.taxOffice && selectedSupplier.taxNo
                      ? `${selectedSupplier.taxOffice} VD / ${selectedSupplier.taxNo}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" • ") || "Cari Hesap Ekstresi"}
                </p>
              </div>

              <div className="flex items-center gap-2 print:hidden">
                <button
                  onClick={() =>
                    setExpenseModalState({ open: true, supplierId: selectedSupplier.id })
                  }
                  className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Package size={14} /> + Malzeme Alımı
                </button>
                <button
                  onClick={() => openPaymentModal(selectedSupplier, "HAVALE")}
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <CreditCard size={14} /> + Ödeme / Çek Ver
                </button>
                <button
                  onClick={() => window.print()}
                  className="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  title="Ekstreyi Yazdır"
                >
                  <Printer size={16} />
                </button>
                <button
                  onClick={() => setSelectedSupplierId(null)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-white"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Özet Şerit */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-5 bg-white border-b border-slate-100">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-black text-slate-400 uppercase block">
                  Toplam Malzeme Alımı
                </span>
                <span className="text-base font-black text-slate-900">
                  {formatCurrency(selectedSupplier.totalPurchases)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-100">
                <span className="text-[10px] font-black text-indigo-500 uppercase block">
                  Toplam Ödeme & Çek
                </span>
                <span className="text-base font-black text-indigo-700">
                  {formatCurrency(selectedSupplier.totalPayments)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-100">
                <span className="text-[10px] font-black text-amber-600 uppercase block">
                  Bekleyen Çek / Senet
                </span>
                <span className="text-base font-black text-amber-700">
                  {formatCurrency(selectedSupplier.pendingChecksTotal)}
                </span>
              </div>
              <div
                className={`p-3 rounded-xl border ${
                  selectedSupplier.netBalance > 0.01
                    ? "bg-emerald-50 border-emerald-200"
                    : selectedSupplier.netBalance < -0.01
                    ? "bg-red-50 border-red-200"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <span className="text-[10px] font-black uppercase block opacity-75">
                  {selectedSupplier.netBalance > 0.01
                    ? "NET DURUM: ALACAKLIYIZ"
                    : selectedSupplier.netBalance < -0.01
                    ? "NET DURUM: BORÇLUYUZ"
                    : "NET DURUM: KAPALI"}
                </span>
                <span
                  className={`text-base font-black ${
                    selectedSupplier.netBalance > 0.01
                      ? "text-emerald-700"
                      : selectedSupplier.netBalance < -0.01
                      ? "text-red-700"
                      : "text-slate-700"
                  }`}
                >
                  {selectedSupplier.netBalance > 0.01 ? "+" : ""}
                  {formatCurrency(Math.abs(selectedSupplier.netBalance))}
                </span>
              </div>
            </div>

            {/* Ekstre Tablosu */}
            <div className="flex-1 overflow-y-auto p-5">
              {ledgerRows.length === 0 ? (
                <div className="p-12 text-center text-slate-400 font-bold">
                  Bu cari hesapta henüz hareket bulunmamaktadır.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50">
                        <th className="p-3 text-[10px] font-black text-slate-400 uppercase border-b border-slate-100">Tarih</th>
                        <th className="p-3 text-[10px] font-black text-slate-400 uppercase border-b border-slate-100">İşlem / Detay</th>
                        <th className="p-3 text-[10px] font-black text-slate-400 uppercase border-b border-slate-100">Miktar</th>
                        <th className="p-3 text-[10px] font-black text-red-400 uppercase border-b border-slate-100 text-right">Alım (Borç)</th>
                        <th className="p-3 text-[10px] font-black text-emerald-500 uppercase border-b border-slate-100 text-right">Ödeme / Çek</th>
                        <th className="p-3 text-[10px] font-black text-slate-500 uppercase border-b border-slate-100 text-right">Yürüyen Bakiye</th>
                        <th className="p-3 text-[10px] font-black text-slate-400 uppercase border-b border-slate-100 text-right print:hidden">İşlem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {ledgerRows.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50/50">
                          <td className="p-3 whitespace-nowrap font-semibold text-slate-600">
                            {formatDate(row.date)}
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                  row.kind === "EXPENSE"
                                    ? "bg-red-50 text-red-700"
                                    : row.kind === "PAYMENT"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {row.title}
                              </span>
                              {row.documentNo && (
                                <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                                  🧾 {row.documentNo}
                                </span>
                              )}
                              {row.dueDate && (
                                <span
                                  className={`text-[10px] font-black px-1.5 py-0.5 rounded ${
                                    row.status === "ODENDI"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  Vade: {formatDate(row.dueDate)} ({row.status === "ODENDI" ? "Ödendi" : "Bekliyor"})
                                </span>
                              )}
                            </div>
                            {row.subtitle && (
                              <div className="text-xs text-slate-500 mt-0.5">{row.subtitle}</div>
                            )}
                          </td>
                          <td className="p-3 whitespace-nowrap text-xs font-bold text-blue-700">
                            {row.quantityText || "-"}
                          </td>
                          <td className="p-3 whitespace-nowrap text-right font-extrabold text-red-600">
                            {row.debit > 0 ? formatCurrency(row.debit) : "-"}
                          </td>
                          <td className="p-3 whitespace-nowrap text-right font-extrabold text-emerald-600">
                            {row.credit > 0 ? formatCurrency(row.credit) : "-"}
                          </td>
                          <td className="p-3 whitespace-nowrap text-right font-black">
                            <span
                              className={
                                row.runningBalance > 0.01
                                  ? "text-emerald-700"
                                  : row.runningBalance < -0.01
                                  ? "text-red-700"
                                  : "text-slate-500"
                              }
                            >
                              {row.runningBalance > 0.01
                                ? `+${formatCurrency(row.runningBalance)} (Alacak)`
                                : row.runningBalance < -0.01
                                ? `${formatCurrency(Math.abs(row.runningBalance))} (Borç)`
                                : "0,00 ₺"}
                            </span>
                          </td>
                          <td className="p-3 whitespace-nowrap text-right print:hidden">
                            {row.kind === "EXPENSE" && (
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  onClick={() =>
                                    setExpenseModalState({ open: true, expense: row.raw })
                                  }
                                  className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                                  title="Düzenle"
                                >
                                  <Edit3 size={14} />
                                </button>
                                <button
                                  onClick={() => handleDeleteExpenseFromLedger(row.raw)}
                                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                                  title="Sil"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            )}
                            {row.kind === "PAYMENT" && (
                              <div className="flex items-center justify-end gap-1">
                                {(row.paymentMethod === "CEK" || row.paymentMethod === "SENET") &&
                                  row.status === "BEKLEMEDE" && (
                                    <button
                                      onClick={() =>
                                        openPayCheckModal({
                                          ...row.raw,
                                          supplier: selectedSupplier,
                                        })
                                      }
                                      className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700"
                                    >
                                      Ödendi
                                    </button>
                                  )}
                                <button
                                  onClick={() => handleDeletePayment(row.raw)}
                                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                                  title="Sil"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: YENİ / DÜZENLE CARİ */}
      {showSupplierModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden">
            <div className="p-6 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <h2 className="text-xl font-black text-slate-900">
                {editingSupplier ? "Cari Hesabı Düzenle" : "Yeni Tedarikçi Carisi Aç"}
              </h2>
              <button
                onClick={() => setShowSupplierModal(false)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-white"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier} className="p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-700 uppercase">Firma / Cari Adı *</label>
                  <input
                    required
                    type="text"
                    placeholder="Örn: Yılmazlar Hazır Beton A.Ş."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-semibold text-sm"
                    value={supForm.name}
                    onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-700 uppercase">Sektör / Malzeme Grubu</label>
                  <select
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-semibold text-sm bg-white"
                    value={supForm.category}
                    onChange={(e) => setSupForm({ ...supForm, category: e.target.value })}
                  >
                    {SUPPLIER_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-700 uppercase">Yetkili Kişi</label>
                  <input
                    type="text"
                    placeholder="Ad Soyad"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                    value={supForm.contactPerson}
                    onChange={(e) => setSupForm({ ...supForm, contactPerson: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-700 uppercase">Telefon</label>
                  <input
                    type="text"
                    placeholder="05XX XXX XX XX"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                    value={supForm.phone}
                    onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-700 uppercase">Vergi Dairesi</label>
                  <input
                    type="text"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                    value={supForm.taxOffice}
                    onChange={(e) => setSupForm({ ...supForm, taxOffice: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-700 uppercase">Vergi / TC No</label>
                  <input
                    type="text"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                    value={supForm.taxNo}
                    onChange={(e) => setSupForm({ ...supForm, taxNo: e.target.value })}
                  />
                </div>
              </div>

              {/* Devir / Açılış Bakiyesi */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <label className="text-xs font-black text-slate-700 uppercase block">
                  Devir / Açılış Bakiyesi (Opsiyonel)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSupForm({ ...supForm, openingDirection: "DEBT" })}
                    className={`py-2 px-3 rounded-lg text-xs font-black border ${
                      supForm.openingDirection === "DEBT"
                        ? "bg-red-600 text-white border-red-600"
                        : "bg-white text-slate-600 border-slate-200"
                    }`}
                  >
                    🔴 Borçluyuz (Eski Borç)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSupForm({ ...supForm, openingDirection: "CREDIT" })}
                    className={`py-2 px-3 rounded-lg text-xs font-black border ${
                      supForm.openingDirection === "CREDIT"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white text-slate-600 border-slate-200"
                    }`}
                  >
                    🟢 Alacaklıyız (Avansımız Var)
                  </button>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0,00 ₺ (Boş bırakılırsa 0 TL başlar)"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-bold"
                  value={supForm.openingAmount}
                  onChange={(e) => setSupForm({ ...supForm, openingAmount: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-700 uppercase">Notlar</label>
                <textarea
                  rows={2}
                  placeholder="IBAN, teslimat notları vb."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm resize-none"
                  value={supForm.notes}
                  onChange={(e) => setSupForm({ ...supForm, notes: e.target.value })}
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSupplierModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center justify-center gap-2"
                >
                  <Save size={16} />
                  {loading ? "Kaydediliyor..." : "Cariyi Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: CARİYE ÖDEME / AVANS / ÇEK VER */}
      {paymentModalSupplier && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden">
            <div className="p-6 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-black text-slate-900">Ödeme / Avans / Çek Ver</h2>
                <p className="text-xs font-bold text-indigo-700 mt-0.5">
                  {paymentModalSupplier.name} • Mevcut:{" "}
                  {paymentModalSupplier.netBalance > 0.01
                    ? `${formatCurrency(paymentModalSupplier.netBalance)} Alacaklıyız`
                    : paymentModalSupplier.netBalance < -0.01
                    ? `${formatCurrency(Math.abs(paymentModalSupplier.netBalance))} Borçluyuz`
                    : "0,00 ₺"}
                </p>
              </div>
              <button
                onClick={() => setPaymentModalSupplier(null)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-white"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="p-6 space-y-4">
              {/* Ödeme Yöntemi */}
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-700 uppercase block">Ödeme Yöntemi</label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {[
                    { key: "HAVALE", label: "Havale/EFT", icon: Landmark },
                    { key: "NAKIT", label: "Nakit", icon: Banknote },
                    { key: "CEK", label: "Çek Ver", icon: ScrollText },
                    { key: "SENET", label: "Senet Ver", icon: FileText },
                    { key: "ORTAK", label: "Ortak", icon: Users },
                  ].map((m) => {
                    const Icon = m.icon;
                    const active = payForm.paymentMethod === m.key;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => handlePaymentMethodChange(m.key as any)}
                        className={`p-2.5 rounded-xl border text-xs font-black flex flex-col items-center gap-1 transition-all ${
                          active
                            ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                            : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                        }`}
                      >
                        <Icon size={16} />
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-700 uppercase">Tutar (₺) *</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="0,00"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-black text-base"
                    value={payForm.amount}
                    onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-700 uppercase">
                    {payForm.paymentMethod === "CEK" || payForm.paymentMethod === "SENET"
                      ? "Veriliş Tarihi *"
                      : "Ödeme Tarihi *"}
                  </label>
                  <input
                    required
                    type="date"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-semibold text-sm"
                    value={payForm.date}
                    onChange={(e) => setPayForm({ ...payForm, date: e.target.value })}
                  />
                </div>
              </div>

              {/* Çek / Senet Ek Alanları */}
              {payForm.paymentMethod === "CEK" || payForm.paymentMethod === "SENET" ? (
                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
                  <div className="text-xs font-black text-amber-800 uppercase">
                    🧾 {payForm.paymentMethod === "CEK" ? "Çek" : "Senet"} Bilgileri
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700">Vade Tarihi *</label>
                      <input
                        required
                        type="date"
                        className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-white text-sm font-bold"
                        value={payForm.dueDate}
                        onChange={(e) => setPayForm({ ...payForm, dueDate: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700">Evrak / Seri No</label>
                      <input
                        type="text"
                        placeholder="Örn: 0458921"
                        className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-white text-sm"
                        value={payForm.checkNumber}
                        onChange={(e) => setPayForm({ ...payForm, checkNumber: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700">Banka Adı</label>
                      <input
                        type="text"
                        placeholder="Örn: Garanti BBVA"
                        className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-white text-sm"
                        value={payForm.bankName}
                        onChange={(e) => setPayForm({ ...payForm, bankName: e.target.value })}
                      />
                    </div>
                  </div>
                  <p className="text-[11px] font-semibold text-amber-900">
                    💡 Bu tutar tedarikçi carisine <b>anında ödeme/avans olarak</b> işlenir (alacaklıysanız yeşil görünür). Banka hesabınızdan ise çekin vadesi gelip <b>&quot;Ödendi&quot;</b> işaretlediğinizde düşer.
                  </p>

                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={payForm.alreadyPaid}
                      onChange={(e) => setPayForm({ ...payForm, alreadyPaid: e.target.checked })}
                      className="rounded"
                    />
                    Bu çek/senet geçmişte zaten ödendi (hemen banka/kasadan düş)
                  </label>

                  {payForm.alreadyPaid && (
                    <select
                      required
                      className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-white text-sm font-bold"
                      value={payForm.accountId}
                      onChange={(e) => setPayForm({ ...payForm, accountId: e.target.value })}
                    >
                      <option value="">Ödendiği Hesabı Seçin</option>
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.type}) — {formatCurrency(a.currentBalance)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-700 uppercase">
                    Ödemenin Çıktığı Hesap *
                  </label>
                  <select
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-bold"
                    value={payForm.accountId}
                    onChange={(e) => setPayForm({ ...payForm, accountId: e.target.value })}
                  >
                    <option value="">Hesap Seçin</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.type}) — Bakiye: {formatCurrency(a.currentBalance)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-700 uppercase">Açıklama</label>
                <input
                  type="text"
                  placeholder="Örn: Demir bağlantısı avans çeki veya Beton cari ödemesi"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  value={payForm.description}
                  onChange={(e) => setPayForm({ ...payForm, description: e.target.value })}
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentModalSupplier(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-2"
                >
                  <CheckCircle2 size={16} />
                  {loading ? "Kaydediliyor..." : "Ödemeyi Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: ÇEK ÖDENDİ (BANKADAN DÜŞ) */}
      {payingCheck && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="p-5 border-b border-slate-100 bg-emerald-50/70 flex items-center justify-between">
              <h3 className="text-lg font-black text-emerald-950">Çeki Ödendi Olarak İşaretle</h3>
              <button
                onClick={() => setPayingCheck(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleConfirmCheckPaid} className="p-6 space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm space-y-1">
                <div className="font-black text-slate-900">{payingCheck.supplier?.name}</div>
                <div className="text-xs text-slate-500">
                  {payingCheck.checkNumber ? `Evrak No: #${payingCheck.checkNumber} • ` : ""}
                  Vade: {payingCheck.dueDate ? formatDate(payingCheck.dueDate) : "-"}
                </div>
                <div className="text-lg font-black text-emerald-700 pt-1">
                  {formatCurrency(payingCheck.amount)}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-700 uppercase">
                  Ödemenin Yapıldığı Banka / Kasa / Ortak *
                </label>
                <select
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-bold"
                  value={checkPayAccountId}
                  onChange={(e) => setCheckPayAccountId(e.target.value)}
                >
                  <option value="">Hesap Seçin</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.type}) — {formatCurrency(a.currentBalance)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-700 uppercase">Ödeme Tarihi *</label>
                <input
                  required
                  type="date"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold"
                  value={checkPayDate}
                  onChange={(e) => setCheckPayDate(e.target.value)}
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

      {/* MODAL 5: CARİDEN DOĞRUDAN MALZEME ALIMI (ExpenseForm) */}
      {expenseModalState.open && (
        <ExpenseForm
          expense={expenseModalState.expense}
          defaultSupplierId={expenseModalState.supplierId}
          projects={projects}
          categories={categories}
          sites={sites}
          accounts={accounts}
          suppliers={supplierOptions}
          onClose={() => setExpenseModalState({ open: false })}
          onSave={handleSaveExpense}
        />
      )}
    </div>
  );
}
