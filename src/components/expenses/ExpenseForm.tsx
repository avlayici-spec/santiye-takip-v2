"use client";

import { useState } from "react";
import { X, Save, AlertTriangle, Truck, CreditCard, Package } from "lucide-react";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";

const UNIT_OPTIONS = [
  "m³",
  "Ton",
  "kg",
  "Adet",
  "m²",
  "m",
  "Paket",
  "Torba",
  "Sefer",
  "Palet",
  "Saat",
  "Gün",
];

export function ExpenseForm({
  expense,
  defaultSupplierId,
  projects,
  categories,
  sites = [],
  accounts = [],
  suppliers = [],
  onClose,
  onSave,
}: {
  expense?: any;
  defaultSupplierId?: string;
  projects: any[];
  categories: any[];
  sites?: any[];
  accounts?: any[];
  suppliers?: any[];
  onClose: () => void;
  onSave: (data: any) => void;
}) {
  const defaultCategory =
    categories.find((c) => !c.name.includes("Ofis") && !c.name.includes("Genel")) ||
    categories[0];
  const defaultSubCategory =
    defaultCategory && defaultCategory.subCategories.length > 0
      ? defaultCategory.subCategories[0]
      : null;

  const initialIsCari =
    expense?.paidBy === "CARI" ||
    Boolean(expense?.supplierId) ||
    Boolean(defaultSupplierId);

  const [paymentMode, setPaymentMode] = useState<"PESIN" | "CARI">(
    initialIsCari ? "CARI" : "PESIN"
  );

  const [formData, setFormData] = useState({
    id: expense?.id || "",
    siteId: expense?.siteId || expense?.project?.siteId || "",
    projectId: expense?.projectId || "",
    categoryId: expense?.categoryId || defaultCategory?.id || "",
    subCategoryId: expense?.subCategoryId || defaultSubCategory?.id || "",
    amount: expense?.amount?.toString() || "",
    quantity: expense?.quantity != null ? String(expense.quantity) : "",
    unit: expense?.unit || "m³",
    unitPrice: expense?.unitPrice != null ? String(expense.unitPrice) : "",
    date: expense?.date
      ? new Date(expense.date).toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0],
    description: expense?.description || "",
    documentNo: expense?.documentNo || "",
    supplier: expense?.supplier || "",
    supplierId: expense?.supplierId || defaultSupplierId || "",
    paidBy: initialIsCari ? "CARI" : expense?.paidBy || "BIZ",
    accountId: initialIsCari ? "" : expense?.accountId || "",
    expenseType: "SANTIYE",
  });

  const handleCategoryChange = (categoryId: string) => {
    const selectedCat = categories.find((c) => c.id === categoryId);
    const firstSub = selectedCat?.subCategories[0]?.id || "";
    setFormData((prev) => ({
      ...prev,
      categoryId,
      subCategoryId: firstSub,
    }));
  };

  // Miktar & Birim Fiyat değişince tutarı otomatik hesapla
  const handleQuantityChange = (val: string) => {
    const q = parseFloat(val);
    const up = parseFloat(formData.unitPrice);
    const nextAmount =
      !isNaN(q) && q > 0 && !isNaN(up) && up > 0
        ? (q * up).toFixed(2)
        : formData.amount;
    setFormData((prev) => ({ ...prev, quantity: val, amount: nextAmount }));
  };

  const handleUnitPriceChange = (val: string) => {
    const up = parseFloat(val);
    const q = parseFloat(formData.quantity);
    const nextAmount =
      !isNaN(q) && q > 0 && !isNaN(up) && up > 0
        ? (q * up).toFixed(2)
        : formData.amount;
    setFormData((prev) => ({ ...prev, unitPrice: val, amount: nextAmount }));
  };

  const handleAmountChange = (val: string) => {
    const amt = parseFloat(val);
    const q = parseFloat(formData.quantity);
    const nextUnitPrice =
      !isNaN(amt) && amt > 0 && !isNaN(q) && q > 0
        ? (amt / q).toFixed(2)
        : formData.unitPrice;
    setFormData((prev) => ({ ...prev, amount: val, unitPrice: nextUnitPrice }));
  };

  const visibleCategories = categories.filter(
    (cat) => !cat.name.includes("Ofis") && !cat.name.includes("Genel")
  );

  const activeSiteForExp =
    sites?.find((s) => s.id === formData.siteId) ||
    sites?.find((s) => s.isJointVenture && s.partnerName);
  const partnerTitle =
    activeSiteForExp?.partnerName ||
    accounts?.find(
      (a) =>
        a.type === "ORTAK" &&
        !a.name.toLowerCase().includes("firmamız") &&
        !a.name.includes("1.")
    )?.name ||
    "Ortak Firma";

  const selectedAccount =
    paymentMode === "PESIN"
      ? accounts?.find((a) => a.id === formData.accountId)
      : null;
  const currentAmount = parseFloat(formData.amount.toString()) || 0;
  const isInsufficientBalance =
    paymentMode === "PESIN" &&
    selectedAccount &&
    (selectedAccount.type === "KASA" ||
      selectedAccount.type === "BANKA" ||
      selectedAccount.name?.toLowerCase().includes("merkez")) &&
    selectedAccount.currentBalance < currentAmount;

  const selectedSupplierObj = suppliers.find((s) => s.id === formData.supplierId);
  const wasOriginallyPesin = Boolean(expense && expense.accountId && expense.paidBy !== "CARI");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.siteId) {
      alert("Lütfen bir Şantiye seçin.");
      return;
    }
    if (paymentMode === "CARI" && !formData.supplierId) {
      alert("Cari hesaba işlemek için lütfen bir Tedarikçi Carisi seçin.");
      return;
    }
    if (isInsufficientBalance) {
      const confirmSave = confirm(
        `⚠️ Kasada Yeterli Bakiye Yok!\n\nSeçilen kasanın mevcut bakiyesi (${new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(selectedAccount.currentBalance)}), bu harcama tutarı (${new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(currentAmount)}) için yetersizdir.\n\n💡 Öneri: Ortaklar kasaya sermaye/para koysun, ödemeyi direkt '${partnerTitle} Ödedi / Firmamız Ödedi' olarak seçin veya Cari Hesaba İşle seçeneğini kullanın.\n\nYine de eksi bakiyeyle işleme devam etmek istiyor musunuz?`
      );
      if (!confirmSave) return;
    }

    const qtyNum = formData.quantity ? parseFloat(formData.quantity) : null;
    const unitPriceNum = formData.unitPrice ? parseFloat(formData.unitPrice) : null;

    onSave({
      ...formData,
      paymentMode,
      paidBy: paymentMode === "CARI" ? "CARI" : formData.paidBy === "CARI" ? "BIZ" : formData.paidBy,
      accountId: paymentMode === "CARI" ? null : formData.accountId || null,
      supplierId: paymentMode === "CARI" ? formData.supplierId : null,
      supplier:
        paymentMode === "CARI"
          ? selectedSupplierObj?.name || formData.supplier
          : formData.supplier,
      quantity: qtyNum && !isNaN(qtyNum) ? qtyNum : null,
      unit: qtyNum && !isNaN(qtyNum) ? formData.unit : null,
      unitPrice: unitPriceNum && !isNaN(unitPriceNum) ? unitPriceNum : null,
      amount: parseFloat(formData.amount.toString()) || 0,
      date: new Date(formData.date),
    });
  };

  const activeCategoryObj = categories.find((c) => c.id === formData.categoryId);

  useKeyboardShortcuts({
    onSave: () => {
      const form = document.getElementById("expense-form") as HTMLFormElement;
      if (form) form.requestSubmit();
    },
    onClose,
  });

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[94vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50 shrink-0">
          <h2 className="text-xl font-bold text-slate-900">
            {expense ? "Gider / Malzeme Alımını Düzenle" : "Yeni Şantiye Gideri / Malzeme Alımı"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-2 rounded-full hover:bg-white transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <form id="expense-form" onSubmit={handleSubmit} className="p-6 md:p-7 space-y-5 overflow-y-auto">
          {/* Ödeme Şekli Seçimi: Peşin vs Cari */}
          <div className="space-y-2">
            <label className="text-xs font-black text-slate-500 uppercase tracking-wider block">
              İşlem / Ödeme Türü
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setPaymentMode("PESIN");
                  setFormData((prev) => ({
                    ...prev,
                    paidBy: prev.paidBy === "CARI" ? "BIZ" : prev.paidBy,
                  }));
                }}
                className={`p-3 rounded-xl border-2 text-left transition-all flex items-center gap-3 ${
                  paymentMode === "PESIN"
                    ? "bg-slate-900 text-white border-slate-900 shadow-md"
                    : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    paymentMode === "PESIN" ? "bg-white/15 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  <CreditCard size={18} />
                </div>
                <div>
                  <div className="text-xs font-black">Peşin / Kasadan Ödendi</div>
                  <div className={`text-[11px] ${paymentMode === "PESIN" ? "text-slate-300" : "text-slate-400"}`}>
                    Kasa, Banka veya Ortaktan hemen düşer
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPaymentMode("CARI");
                  setFormData((prev) => ({
                    ...prev,
                    paidBy: "CARI",
                    accountId: "",
                  }));
                }}
                className={`p-3 rounded-xl border-2 text-left transition-all flex items-center gap-3 ${
                  paymentMode === "CARI"
                    ? "bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-500/20"
                    : "bg-white text-slate-700 border-slate-200 hover:border-indigo-300"
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    paymentMode === "CARI" ? "bg-white/15 text-white" : "bg-indigo-50 text-indigo-600"
                  }`}
                >
                  <Truck size={18} />
                </div>
                <div>
                  <div className="text-xs font-black">Cari Hesaba İşle (Vadeli / Avanstan)</div>
                  <div className={`text-[11px] ${paymentMode === "CARI" ? "text-indigo-100" : "text-slate-400"}`}>
                    Demir, Beton vb. cariye işlenir, kasadan düşmez
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Cari Seçici (Cari Modu Aktifse) */}
          {paymentMode === "CARI" && (
            <div className="p-4 rounded-xl bg-indigo-50/80 border border-indigo-200 space-y-2.5">
              <label className="text-xs font-black text-indigo-900 uppercase tracking-wider flex items-center gap-1.5">
                <Truck size={14} /> Tedarikçi Carisi Seçin *
              </label>
              {suppliers.length === 0 ? (
                <div className="p-3 bg-white rounded-lg border border-indigo-200 text-xs font-bold text-amber-800">
                  Henüz kayıtlı tedarikçi carisi yok. Önce sol menüdeki <b>Cariler &amp; Tedarikçiler</b> sayfasından cari hesap açınız.
                </div>
              ) : (
                <select
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-indigo-200 bg-white text-sm font-bold text-slate-900 focus:outline-none focus:border-indigo-600"
                  value={formData.supplierId}
                  onChange={(e) => {
                    const sId = e.target.value;
                    const sup = suppliers.find((s) => s.id === sId);
                    setFormData((prev) => ({
                      ...prev,
                      supplierId: sId,
                      supplier: sup?.name || prev.supplier,
                    }));
                  }}
                >
                  <option value="">Tedarikçi Carisi Seçin...</option>
                  {suppliers.map((s) => {
                    const bal = s.netBalance || 0;
                    const balLabel =
                      bal > 0.01
                        ? `🟢 Alacaklıyız: +${new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(bal)}`
                        : bal < -0.01
                        ? `🔴 Borçluyuz: ${new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Math.abs(bal))}`
                        : "⚪ 0 ₺";
                    return (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.category ? `(${s.category})` : ""} — {balLabel}
                      </option>
                    );
                  })}
                </select>
              )}

              {wasOriginallyPesin && (
                <p className="text-[11px] font-bold text-indigo-800 bg-white/80 p-2.5 rounded-lg border border-indigo-100">
                  🔄 Bu kayıt daha önce <b>Peşin/Kasadan</b> girilmişti. Kaydettiğinizde eski kasa/banka tutarı otomatik iade edilir ve bu harcama seçilen tedarikçi carisine aktarılır.
                </p>
              )}
            </div>
          )}

          {/* Şantiye ve Blok Seçimleri */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-bold text-slate-700">Şantiye *</label>
              <select
                required
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/5 focus:border-slate-900 transition-all bg-white font-semibold text-slate-800"
                value={formData.siteId}
                onChange={(e) => {
                  const sId = e.target.value;
                  setFormData((prev) => ({
                    ...prev,
                    siteId: sId,
                    projectId: "",
                  }));
                }}
              >
                <option value="" disabled>
                  Şantiye Seçin
                </option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-bold text-slate-700">Blok / Proje</label>
              <select
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/5 focus:border-slate-900 transition-all bg-white font-semibold text-slate-800"
                value={formData.projectId}
                onChange={(e) => setFormData({ ...formData, projectId: e.target.value })}
              >
                {formData.siteId ? (
                  <>
                    <option value="">Ortak Gider (Şantiye Geneli)</option>
                    {projects
                      .filter((p) => p.siteId === formData.siteId)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </>
                ) : (
                  <option value="">Önce Şantiye Seçin</option>
                )}
              </select>
            </div>
          </div>

          {/* Kategoriler */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-bold text-slate-700">Ana Kategori</label>
              <select
                required
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/5 focus:border-slate-900 transition-all bg-white"
                value={formData.categoryId}
                onChange={(e) => handleCategoryChange(e.target.value)}
              >
                {visibleCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-bold text-slate-700">Alt Kategori</label>
              <select
                required
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/5 focus:border-slate-900 transition-all bg-white"
                value={formData.subCategoryId}
                onChange={(e) => setFormData({ ...formData, subCategoryId: e.target.value })}
              >
                {activeCategoryObj?.subCategories.map((sub: any) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Miktar, Birim ve Birim Fiyat (Opsiyonel) */}
          <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/70 space-y-2.5">
            <label className="text-xs font-black text-blue-900 uppercase tracking-wider flex items-center gap-1.5">
              <Package size={14} /> Malzeme Miktarı &amp; Birim Fiyat (Opsiyonel — Otomatik Tutar Hesaplar)
            </label>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">Miktar</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Örn: 120"
                  className="w-full px-3 py-2 rounded-lg border border-blue-200 bg-white text-sm font-bold"
                  value={formData.quantity}
                  onChange={(e) => handleQuantityChange(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">Birim</label>
                <select
                  className="w-full px-3 py-2 rounded-lg border border-blue-200 bg-white text-sm font-bold"
                  value={formData.unit}
                  onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">Birim Fiyat (₺)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Örn: 3200"
                  className="w-full px-3 py-2 rounded-lg border border-blue-200 bg-white text-sm font-bold"
                  value={formData.unitPrice}
                  onChange={(e) => handleUnitPriceChange(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Tutar ve Tarih */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-bold text-slate-700">Toplam Tutar (₺) *</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
                  ₺
                </span>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="0,00"
                  className="w-full pl-8 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/5 focus:border-slate-900 transition-all font-extrabold"
                  value={formData.amount}
                  onChange={(e) => handleAmountChange(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-bold text-slate-700">Gider / İrsaliye Tarihi *</label>
              <input
                type="date"
                required
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/5 focus:border-slate-900 transition-all"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
              />
            </div>
          </div>

          {/* Fiş / Belge No ve Satıcı Adı */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-bold text-slate-700">Fiş / Fatura / İrsaliye No</label>
              <input
                type="text"
                placeholder="Örn: F-12345 veya İRS-2026-0012"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/5 focus:border-slate-900 transition-all font-semibold text-slate-800"
                value={formData.documentNo}
                onChange={(e) => setFormData({ ...formData, documentNo: e.target.value })}
              />
            </div>

            {paymentMode === "PESIN" && (
              <div className="space-y-1.5">
                <label className="text-sm font-bold text-slate-700">Kimden Alındı (Firma/Şahıs)</label>
                <input
                  type="text"
                  placeholder="Örn: Yılmazlar Beton A.Ş."
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/5 focus:border-slate-900 transition-all font-semibold text-slate-800"
                  value={formData.supplier}
                  onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                />
              </div>
            )}
          </div>

          {/* Peşin Ödeme Kasa / Banka / Ortak Seçimleri */}
          {paymentMode === "PESIN" && (
            <>
              <div className="space-y-2 p-3.5 bg-indigo-50/70 border border-indigo-200/60 rounded-xl">
                <label className="text-xs font-black text-indigo-800 uppercase tracking-wider block">
                  🏦 Ödemenin Çıktığı Kasa / Banka / Ortak
                </label>
                <select
                  className="w-full px-3 py-2 rounded-lg border border-indigo-200 focus:outline-none focus:ring-2 focus:ring-indigo-900/10 focus:border-indigo-600 bg-white text-xs font-bold text-slate-800"
                  value={formData.accountId}
                  onChange={(e) => {
                    const val = e.target.value;
                    const acc = accounts?.find((a) => a.id === val);
                    let newPaidBy = formData.paidBy;
                    if (acc) {
                      if (acc.type === "ORTAK") {
                        if (
                          acc.name.toLowerCase().includes("ortak") ||
                          acc.name.toLowerCase().includes(partnerTitle.toLowerCase()) ||
                          acc.name.includes("2.")
                        ) {
                          newPaidBy = "ORTAK";
                        } else {
                          newPaidBy = "BIZ";
                        }
                      } else {
                        newPaidBy = "ORTAK_KASA";
                      }
                    }
                    setFormData({ ...formData, accountId: val, paidBy: newPaidBy });
                  }}
                >
                  <option value="">Seçilmedi (Harici / Eski İşlem)</option>
                  {accounts?.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.type})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2 p-3.5 bg-amber-50/70 border border-amber-200/60 rounded-xl">
                <label className="text-xs font-black text-amber-800 uppercase tracking-wider block">
                  💳 Ödemeyi Yapan Taraf (Ortaklık Hesabı)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { value: "BIZ", label: "🏢 Firmamız Ödedi" },
                    { value: "ORTAK", label: `🤝 ${partnerTitle} Ödedi` },
                    { value: "ORTAK_KASA", label: "🏦 Kasa / Banka" },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        let newAccId = formData.accountId;
                        if (opt.value === "ORTAK") {
                          const ortakAcc =
                            accounts?.find(
                              (a) =>
                                a.type === "ORTAK" &&
                                (a.name.toLowerCase().includes(partnerTitle.toLowerCase()) ||
                                  a.name.toLowerCase().includes("ortak") ||
                                  a.name.includes("2."))
                            ) || accounts?.find((a) => a.type === "ORTAK");
                          if (ortakAcc) newAccId = ortakAcc.id;
                        } else if (opt.value === "ORTAK_KASA") {
                          const currentAcc = accounts?.find((a) => a.id === formData.accountId);
                          if (!currentAcc || currentAcc.type === "ORTAK") {
                            const merkezAcc =
                              accounts?.find(
                                (a) =>
                                  a.type === "KASA" &&
                                  (a.name.toLowerCase().includes("merkez") ||
                                    a.name.toLowerCase().includes("havuz"))
                              ) ||
                              accounts?.find((a) => a.type === "KASA" || a.type === "BANKA");
                            if (merkezAcc) newAccId = merkezAcc.id;
                          }
                        } else if (opt.value === "BIZ") {
                          const bizAcc =
                            accounts?.find(
                              (a) =>
                                a.type === "ORTAK" &&
                                (a.name.toLowerCase().includes("firmamız") ||
                                  a.name.includes("1."))
                            ) ||
                            accounts?.find(
                              (a) => a.type === "ORTAK" && !a.name.toLowerCase().includes("ortak")
                            );
                          if (bizAcc) newAccId = bizAcc.id;
                        }
                        setFormData({ ...formData, paidBy: opt.value, accountId: newAccId });
                      }}
                      className={`py-2 px-2 rounded-lg text-xs font-black border transition-all truncate text-left ${
                        formData.paidBy === opt.value
                          ? "bg-amber-600 text-white border-amber-600 shadow-sm"
                          : "bg-white text-slate-700 border-amber-200/80 hover:border-amber-400"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <label className="text-sm font-bold text-slate-700">Açıklama / Detay</label>
            <textarea
              rows={2}
              placeholder="Örn: C30 beton dökümü 2. kat tabliye veya Ø14 nervürlü demir sevkiyatı..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/5 focus:border-slate-900 transition-all resize-none"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>

          {isInsufficientBalance && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 animate-in fade-in duration-200">
              <AlertTriangle className="text-red-600 w-5 h-5 flex-shrink-0 mt-0.5" />
              <div className="text-xs text-red-800 space-y-1 w-full">
                <p className="font-bold text-sm text-red-900">⚠️ Kasada Yeterli Bakiye Yok!</p>
                <p>
                  Seçilen kasanın bakiyesi (
                  <b className="font-extrabold text-red-950">
                    {new Intl.NumberFormat("tr-TR", {
                      style: "currency",
                      currency: "TRY",
                    }).format(selectedAccount.currentBalance)}
                  </b>
                  ), bu harcama tutarı (
                  <b className="font-extrabold text-red-950">
                    {new Intl.NumberFormat("tr-TR", {
                      style: "currency",
                      currency: "TRY",
                    }).format(currentAmount)}
                  </b>
                  ) için yetersiz.
                </p>
              </div>
            </div>
          )}

          <div className="flex gap-4 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-6 py-3 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50 transition-colors flex items-center justify-center gap-1.5 group"
            >
              <span>Vazgeç</span>
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-slate-100 text-slate-500 rounded border border-slate-300">
                ESC
              </kbd>
            </button>
            <button
              type="submit"
              className="flex-1 bg-slate-900 text-white px-6 py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-slate-800 transition-colors shadow-lg shadow-slate-900/10 group"
            >
              <Save size={18} />
              <span>{paymentMode === "CARI" ? "Cariye & Maliyete Kaydet" : "Gideri Kaydet"}</span>
              <kbd className="ml-1 px-1.5 py-0.5 text-[10px] font-mono bg-slate-800 text-slate-300 rounded border border-slate-700">
                F2
              </kbd>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
