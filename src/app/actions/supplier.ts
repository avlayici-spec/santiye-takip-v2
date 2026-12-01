"use server";

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";

// 1. Tüm Tedarikçi Carilerini Özet Bakiyeleri ve Hareketleriyle Getir
export async function getSuppliers(includeInactive = false) {
  try {
    const suppliers = await prisma.supplier.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: { name: "asc" },
      include: {
        expenses: {
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          include: {
            site: true,
            project: true,
            category: true,
            subCategory: true,
          },
        },
        payments: {
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          include: {
            account: true,
          },
        },
      },
    });

    return suppliers.map((s) => {
      const totalPurchases = s.expenses.reduce((sum, e) => sum + (e.amount || 0), 0);
      const validPayments = s.payments.filter((p) => p.status !== "IPTAL");
      const totalPayments = validPayments.reduce((sum, p) => sum + (p.amount || 0), 0);

      const pendingChecks = validPayments.filter(
        (p) => (p.paymentMethod === "CEK" || p.paymentMethod === "SENET") && p.status === "BEKLEMEDE"
      );
      const pendingChecksTotal = pendingChecks.reduce((sum, p) => sum + (p.amount || 0), 0);

      // netBalance > 0 => BİZ ALACAKLIYIZ (Avans / Çek Fazlası)
      // netBalance < 0 => BİZ BORÇLUYUZ (Ödenecek)
      const netBalance = (s.openingBalance || 0) + totalPayments - totalPurchases;

      // Birim bazlı toplam miktar özeti (Örn: { "m³": 240, "Ton": 18.5 })
      const unitTotals: Record<string, number> = {};
      s.expenses.forEach((e) => {
        if (e.quantity && e.quantity > 0 && e.unit) {
          unitTotals[e.unit] = (unitTotals[e.unit] || 0) + e.quantity;
        }
      });

      return {
        ...s,
        totalPurchases,
        totalPayments,
        pendingChecksTotal,
        pendingChecksCount: pendingChecks.length,
        netBalance,
        unitTotals,
      };
    });
  } catch (error) {
    console.error("Error fetching suppliers:", error);
    return [];
  }
}

// Hafif tedarikçi listesi (dropdown seçiciler için - Şantiye Giderleri formu)
export async function getSupplierOptions() {
  try {
    const suppliers = await prisma.supplier.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        category: true,
        openingBalance: true,
        expenses: { select: { amount: true } },
        payments: {
          where: { status: { not: "IPTAL" } },
          select: { amount: true },
        },
      },
    });

    return suppliers.map((s) => {
      const totalPurchases = s.expenses.reduce((sum, e) => sum + e.amount, 0);
      const totalPayments = s.payments.reduce((sum, p) => sum + p.amount, 0);
      const netBalance = (s.openingBalance || 0) + totalPayments - totalPurchases;
      return {
        id: s.id,
        name: s.name,
        category: s.category,
        netBalance,
      };
    });
  } catch (error) {
    console.error("Error fetching supplier options:", error);
    return [];
  }
}

// 2. Tüm Verilen Çek / Senetleri Getir
export async function getChecks() {
  try {
    const checks = await prisma.supplierPayment.findMany({
      where: {
        paymentMethod: { in: ["CEK", "SENET"] },
      },
      include: {
        supplier: {
          select: { id: true, name: true, category: true, phone: true },
        },
        account: {
          select: { id: true, name: true, type: true },
        },
      },
      orderBy: [{ status: "asc" }, { dueDate: "asc" }, { date: "desc" }],
    });

    return { success: true, checks };
  } catch (error) {
    console.error("Error fetching checks:", error);
    return { success: false, checks: [] };
  }
}

// 3. Yeni Tedarikçi Carisi Oluştur
export async function createSupplier(data: {
  name: string;
  category?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  taxOffice?: string;
  taxNo?: string;
  address?: string;
  notes?: string;
  openingBalance?: number;
}) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    if (!data.name || !data.name.trim()) {
      return { success: false, error: "Firma / Cari adı zorunludur." };
    }

    const supplier = await prisma.supplier.create({
      data: {
        name: data.name.trim(),
        category: data.category?.trim() || null,
        contactPerson: data.contactPerson?.trim() || null,
        phone: data.phone?.trim() || null,
        email: data.email?.trim() || null,
        taxOffice: data.taxOffice?.trim() || null,
        taxNo: data.taxNo?.trim() || null,
        address: data.address?.trim() || null,
        notes: data.notes?.trim() || null,
        openingBalance: parseFloat(String(data.openingBalance || 0)) || 0,
      },
    });

    revalidatePath("/cariler");
    revalidatePath("/giderler");
    return { success: true, supplier };
  } catch (error: any) {
    console.error("Error creating supplier:", error);
    return { success: false, error: "Cari hesap oluşturulamadı." };
  }
}

// 4. Tedarikçi Carisini Güncelle
export async function updateSupplier(
  id: string,
  data: {
    name: string;
    category?: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    taxOffice?: string;
    taxNo?: string;
    address?: string;
    notes?: string;
    openingBalance?: number;
  }
) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    const supplier = await prisma.supplier.update({
      where: { id },
      data: {
        name: data.name.trim(),
        category: data.category?.trim() || null,
        contactPerson: data.contactPerson?.trim() || null,
        phone: data.phone?.trim() || null,
        email: data.email?.trim() || null,
        taxOffice: data.taxOffice?.trim() || null,
        taxNo: data.taxNo?.trim() || null,
        address: data.address?.trim() || null,
        notes: data.notes?.trim() || null,
        openingBalance: parseFloat(String(data.openingBalance || 0)) || 0,
      },
    });

    // Bağlı giderlerdeki metin adını da güncel tut
    await prisma.expense.updateMany({
      where: { supplierId: id },
      data: { supplier: supplier.name },
    });

    revalidatePath("/cariler");
    revalidatePath("/giderler");
    revalidatePath("/finans");
    return { success: true, supplier };
  } catch (error: any) {
    console.error("Error updating supplier:", error);
    return { success: false, error: "Cari hesap güncellenemedi." };
  }
}

// 5. Tedarikçi Carisini Sil veya Pasife Al
export async function deleteSupplier(id: string) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    const [expenseCount, paymentCount] = await Promise.all([
      prisma.expense.count({ where: { supplierId: id } }),
      prisma.supplierPayment.count({ where: { supplierId: id } }),
    ]);

    if (expenseCount > 0 || paymentCount > 0) {
      return {
        success: false,
        error:
          "Bu cari hesaba bağlı malzeme alımı veya ödeme/çek kaydı bulunduğu için silinemez. Önce bağlı kayıtları düzenleyin veya silin.",
      };
    }

    await prisma.supplier.delete({ where: { id } });

    revalidatePath("/cariler");
    revalidatePath("/giderler");
    return { success: true };
  } catch (error: any) {
    console.error("Error deleting supplier:", error);
    return { success: false, error: "Cari hesap silinemedi." };
  }
}

// 6. Cariye Ödeme / Avans / Çek / Senet Ekle
export async function createSupplierPayment(data: {
  supplierId: string;
  amount: number;
  date?: string;
  paymentMethod: "NAKIT" | "HAVALE" | "ORTAK" | "CEK" | "SENET";
  description?: string;
  accountId?: string;
  checkNumber?: string;
  bankName?: string;
  dueDate?: string;
  alreadyPaid?: boolean;
}) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    const amt = parseFloat(String(data.amount));
    if (isNaN(amt) || amt <= 0) {
      return { success: false, error: "Geçerli bir tutar giriniz." };
    }

    const isCheckOrNote = data.paymentMethod === "CEK" || data.paymentMethod === "SENET";
    if (!isCheckOrNote && !data.accountId) {
      return { success: false, error: "Lütfen ödemenin yapıldığı Kasa, Banka veya Ortak hesabını seçiniz." };
    }
    if (isCheckOrNote && !data.dueDate) {
      return { success: false, error: "Çek / Senet için vade tarihi zorunludur." };
    }
    if (isCheckOrNote && data.alreadyPaid && !data.accountId) {
      return { success: false, error: "Ödenmiş çek/senet için ilgili banka/kasa hesabını seçiniz." };
    }

    const result = await prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.findUnique({ where: { id: data.supplierId } });
      if (!supplier) throw new Error("Cari hesap bulunamadı.");

      const txDate = data.date ? new Date(data.date) : new Date();
      const status = isCheckOrNote ? (data.alreadyPaid ? "ODENDI" : "BEKLEMEDE") : "ODENDI";
      const shouldCreateTransaction = status === "ODENDI" && !!data.accountId;

      const payment = await tx.supplierPayment.create({
        data: {
          supplierId: data.supplierId,
          amount: amt,
          date: txDate,
          paymentMethod: data.paymentMethod,
          description: data.description?.trim() || null,
          accountId: data.accountId || null,
          checkNumber: isCheckOrNote ? data.checkNumber?.trim() || null : null,
          bankName: isCheckOrNote ? data.bankName?.trim() || null : null,
          dueDate: isCheckOrNote && data.dueDate ? new Date(data.dueDate) : null,
          status,
          paidDate: status === "ODENDI" ? txDate : null,
        },
        include: {
          account: true,
          supplier: true,
        },
      });

      if (shouldCreateTransaction && data.accountId) {
        const acc = await tx.account.findUnique({ where: { id: data.accountId } });
        if (!acc) throw new Error("Seçilen hesap bulunamadı.");

        const isPartner = acc.type === "ORTAK";
        const methodLabel =
          data.paymentMethod === "CEK"
            ? `Çek Ödemesi${data.checkNumber ? ` (#${data.checkNumber})` : ""}`
            : data.paymentMethod === "SENET"
            ? `Senet Ödemesi${data.checkNumber ? ` (#${data.checkNumber})` : ""}`
            : data.paymentMethod === "HAVALE"
            ? "Havale/EFT Cari Ödemesi"
            : data.paymentMethod === "ORTAK"
            ? "Ortak Cari Ödemesi"
            : "Nakit Cari Ödemesi";

        await tx.transaction.create({
          data: {
            accountId: acc.id,
            type: "GIDER",
            amount: amt,
            category: isCheckOrNote ? "CEK_ODEMESI" : "CARI_ODEME",
            description: `${supplier.name} — ${methodLabel}${data.description ? ` (${data.description})` : ""}`,
            date: txDate,
            supplierPaymentId: payment.id,
          },
        });

        await tx.account.update({
          where: { id: acc.id },
          data: {
            currentBalance: {
              [isPartner ? "increment" : "decrement"]: amt,
            },
          },
        });
      }

      return payment;
    });

    revalidatePath("/cariler");
    revalidatePath("/finans");
    revalidatePath("/giderler");
    revalidatePath("/");
    return { success: true, payment: result };
  } catch (error: any) {
    console.error("Error creating supplier payment:", error);
    return { success: false, error: error.message || "Ödeme kaydedilemedi." };
  }
}

// 7. Bekleyen Çek / Senedi Ödendi Olarak İşaretle (Bankadan / Kasadan Düş)
export async function markCheckAsPaid(
  paymentId: string,
  accountId: string,
  paidDate?: string
) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    if (!accountId) {
      return { success: false, error: "Lütfen çekin ödendiği banka veya kasa hesabını seçiniz." };
    }

    await prisma.$transaction(async (tx) => {
      const payment = await tx.supplierPayment.findUnique({
        where: { id: paymentId },
        include: { supplier: true, transaction: true },
      });

      if (!payment) throw new Error("Çek/Senet kaydı bulunamadı.");
      if (payment.status === "ODENDI" || payment.transaction) {
        throw new Error("Bu çek/senet zaten ödenmiş durumda.");
      }

      const acc = await tx.account.findUnique({ where: { id: accountId } });
      if (!acc) throw new Error("Seçilen hesap bulunamadı.");

      const payDate = paidDate ? new Date(paidDate) : new Date();
      const isPartner = acc.type === "ORTAK";
      const docType = payment.paymentMethod === "SENET" ? "Senet" : "Çek";

      await tx.supplierPayment.update({
        where: { id: paymentId },
        data: {
          status: "ODENDI",
          accountId: acc.id,
          paidDate: payDate,
        },
      });

      await tx.transaction.create({
        data: {
          accountId: acc.id,
          type: "GIDER",
          amount: payment.amount,
          category: "CEK_ODEMESI",
          description: `${payment.supplier.name} — ${docType} Ödemesi${payment.checkNumber ? ` (#${payment.checkNumber})` : ""}${payment.description ? ` (${payment.description})` : ""}`,
          date: payDate,
          supplierPaymentId: payment.id,
        },
      });

      await tx.account.update({
        where: { id: acc.id },
        data: {
          currentBalance: {
            [isPartner ? "increment" : "decrement"]: payment.amount,
          },
        },
      });
    });

    revalidatePath("/cariler");
    revalidatePath("/finans");
    revalidatePath("/");
    return { success: true };
  } catch (error: any) {
    console.error("Error marking check as paid:", error);
    return { success: false, error: error.message || "Çek ödenemedi." };
  }
}

// 8. Ödenmiş Çek / Senedi Tekrar Beklemede Durumuna Al (Banka Hareketini Geri Al)
export async function revertCheckToPending(paymentId: string) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    await prisma.$transaction(async (tx) => {
      const payment = await tx.supplierPayment.findUnique({
        where: { id: paymentId },
        include: { account: true, transaction: true },
      });

      if (!payment) throw new Error("Kayıt bulunamadı.");
      if (payment.paymentMethod !== "CEK" && payment.paymentMethod !== "SENET") {
        throw new Error("Sadece çek veya senetler beklemede durumuna alınabilir.");
      }

      if (payment.status === "ODENDI" && payment.accountId && payment.account) {
        const isPartner = payment.account.type === "ORTAK";
        await tx.account.update({
          where: { id: payment.accountId },
          data: {
            currentBalance: {
              [isPartner ? "decrement" : "increment"]: payment.amount,
            },
          },
        });
      }

      if (payment.transaction) {
        await tx.transaction.delete({ where: { id: payment.transaction.id } });
      }

      await tx.supplierPayment.update({
        where: { id: paymentId },
        data: {
          status: "BEKLEMEDE",
          paidDate: null,
        },
      });
    });

    revalidatePath("/cariler");
    revalidatePath("/finans");
    revalidatePath("/");
    return { success: true };
  } catch (error: any) {
    console.error("Error reverting check:", error);
    return { success: false, error: error.message || "İşlem geri alınamadı." };
  }
}

// 9. Cari Ödemesini / Çeki Sil (Varsa Kasa/Banka Bakiyesini Otomatik İade Et)
export async function deleteSupplierPayment(paymentId: string) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    await prisma.$transaction(async (tx) => {
      const payment = await tx.supplierPayment.findUnique({
        where: { id: paymentId },
        include: { account: true, transaction: true },
      });

      if (!payment) throw new Error("Ödeme kaydı bulunamadı.");

      if (payment.status === "ODENDI" && payment.accountId && payment.account && payment.transaction) {
        const isPartner = payment.account.type === "ORTAK";
        await tx.account.update({
          where: { id: payment.accountId },
          data: {
            currentBalance: {
              [isPartner ? "decrement" : "increment"]: payment.amount,
            },
          },
        });
      }

      if (payment.transaction) {
        await tx.transaction.delete({ where: { id: payment.transaction.id } });
      }

      await tx.supplierPayment.delete({ where: { id: paymentId } });
    });

    revalidatePath("/cariler");
    revalidatePath("/finans");
    revalidatePath("/");
    return { success: true };
  } catch (error: any) {
    console.error("Error deleting supplier payment:", error);
    return { success: false, error: error.message || "Ödeme silinemedi." };
  }
}
