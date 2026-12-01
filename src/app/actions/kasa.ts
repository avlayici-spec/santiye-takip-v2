"use server";

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";

let legacyAccountSyncCompleted = false;

// 1. Kasaları ve Banka Hesaplarını Getir (Yoksa varsayılanları oluştur)
export async function getAccounts() {
  try {
    let accounts = await prisma.account.findMany({
      where: { isActive: true },
      orderBy: [
        { type: "asc" },
        { name: "asc" }
      ]
    });

    // Eğer hiç hesap yoksa varsayılan hesapları aç
    if (accounts.length === 0) {
      await prisma.account.createMany({
        data: [
          { name: "Merkez TL Kasası", type: "KASA", currency: "TL", initialBalance: 0, currentBalance: 0 },
          { name: "Şirket Banka Hesabı (TL)", type: "BANKA", currency: "TL", initialBalance: 0, currentBalance: 0 },
          { name: "Firmamız", type: "ORTAK", currency: "TL", initialBalance: 0, currentBalance: 0 },
          { name: "Ortak Firma", type: "ORTAK", currency: "TL", initialBalance: 0, currentBalance: 0 },
        ]
      });

      accounts = await prisma.account.findMany({
        where: { isActive: true },
        orderBy: [
          { type: "asc" },
          { name: "asc" }
        ]
      });
    }

    // Eski kayıtların tek seferlik senkronizasyonu (her sayfa açılışında tekrar çalışmaması için bellekte işaretlenir)
    if (!legacyAccountSyncCompleted) {
      legacyAccountSyncCompleted = true;

      // --- 0. ŞANTİYE ORTAK ÜNVAN SENKRONİZASYONU ---
      const jvSite = await prisma.site.findFirst({
        where: { isJointVenture: true, partnerName: { not: null } }
      });
      if (jvSite && jvSite.partnerName && jvSite.partnerName.trim() !== "" && jvSite.partnerName !== "Ortak Firma") {
        const genericOrtakAcc = accounts.find(a => a.type === "ORTAK" && a.name === "Ortak Firma");
        if (genericOrtakAcc) {
          await prisma.account.update({
            where: { id: genericOrtakAcc.id },
            data: { name: jvSite.partnerName }
          });
          genericOrtakAcc.name = jvSite.partnerName;
        }
      }

      // --- OTOMATİK EKSİK BAĞLANTI TAMAMLAMA VE CARİ SENKRONİZASYONU ---
      const unlinkedExpenses = await prisma.expense.findMany({
        where: {
          accountId: null,
          supplierId: null,
          paidBy: { not: "CARI" },
          OR: [
            { subcontractorPayment: { is: null } },
            { subcontractorPayment: { status: "ODENDI" } }
          ]
        }
      });

      if (unlinkedExpenses.length > 0) {
        const bizAccount = accounts.find(a => a.type === "ORTAK" && (a.name.toLowerCase().includes("firmamız") || a.name.includes("1."))) || accounts.find(a => a.type === "ORTAK" && !a.name.toLowerCase().includes("ortak"));
        const ortakAccount = accounts.find(a => a.type === "ORTAK" && (a.name.toLowerCase().includes("ortak") || a.name.includes("2."))) || accounts.find(a => a.type === "ORTAK");
        const merkezAccount = accounts.find(a => a.type === "KASA" && (a.name.toLowerCase().includes("merkez") || a.name.toLowerCase().includes("havuz"))) || accounts.find(a => a.type === "KASA");

        for (const exp of unlinkedExpenses) {
          let targetAccId: string | null = null;
          let isPartner = false;
          if (exp.paidBy === "ORTAK" && ortakAccount) {
            targetAccId = ortakAccount.id;
            isPartner = true;
          } else if (exp.paidBy === "BIZ" && bizAccount) {
            targetAccId = bizAccount.id;
            isPartner = true;
          } else if (exp.paidBy === "ORTAK_KASA" && merkezAccount) {
            targetAccId = merkezAccount.id;
            isPartner = false;
          }

          if (targetAccId) {
            await prisma.expense.update({
              where: { id: exp.id },
              data: { accountId: targetAccId }
            });
            await prisma.account.update({
              where: { id: targetAccId },
              data: {
                currentBalance: {
                  [isPartner ? "increment" : "decrement"]: exp.amount
                }
              }
            });
            const existingTx = await prisma.transaction.findFirst({ where: { expenseId: exp.id } });
            if (!existingTx) {
              await prisma.transaction.create({
                data: {
                  accountId: targetAccId,
                  type: "GIDER",
                  amount: exp.amount,
                  category: exp.expenseType === "OFIS" ? "OFIS_GIDERI" : "SANTIYE_GIDERI",
                  description: exp.description || (exp.expenseType === "OFIS" ? "Ofis Gideri" : "Şantiye Gideri"),
                  date: exp.date ? new Date(exp.date) : new Date(),
                  expenseId: exp.id
                }
              });
            }
          }
        }

        accounts = await prisma.account.findMany({
          where: { isActive: true },
          orderBy: [{ type: "asc" }, { name: "asc" }]
        });
      }

      await prisma.expense.updateMany({
        where: {
          paidBy: { in: ["BIZ", "ORTAK"] },
          account: {
            type: { in: ["KASA", "BANKA", "POS"] }
          }
        },
        data: {
          paidBy: "ORTAK_KASA"
        }
      });
    }

    // Özet bilgileri hesapla
    const totalCashTL = accounts
      .filter((a) => a.type === "KASA" && a.currency === "TL")
      .reduce((sum, a) => sum + a.currentBalance, 0);

    const totalBankTL = accounts
      .filter((a) => a.type === "BANKA" && a.currency === "TL")
      .reduce((sum, a) => sum + a.currentBalance, 0);

    const totalPartnerContribution = accounts
      .filter((a) => a.type === "ORTAK" && a.currency === "TL")
      .reduce((sum, a) => sum + a.currentBalance, 0);

    return {
      success: true,
      accounts,
      summary: {
        totalCashTL,
        totalBankTL,
        totalPartnerContribution,
        totalLiquidTL: totalCashTL + totalBankTL
      }
    };
  } catch (error) {
    console.error("Error fetching accounts:", error);
    return { success: false, accounts: [], summary: { totalCashTL: 0, totalBankTL: 0, totalPartnerContribution: 0, totalLiquidTL: 0 } };
  }
}

// 2. Yeni Hesap (Kasa / Banka / Ortak) Ekle
export async function createAccount(data: {
  name: string;
  type: string; // KASA, BANKA, ORTAK, POS
  currency: string;
  initialBalance?: number;
  accountNumber?: string;
  bankName?: string;
  branchName?: string;
}) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    const initBal = data.initialBalance || 0;
    const account = await prisma.account.create({
      data: {
        name: data.name,
        type: data.type,
        currency: data.currency || "TL",
        initialBalance: initBal,
        currentBalance: initBal,
        accountNumber: data.accountNumber || null,
        bankName: data.bankName || null,
        branchName: data.branchName || null,
      }
    });

    // Eğer açılış bakiyesi 0'dan büyükse ilk açılış hareketi logla
    if (initBal > 0) {
      await prisma.transaction.create({
        data: {
          accountId: account.id,
          type: "GELIR",
          amount: initBal,
          category: "ACILIS_BAKIYESI",
          description: "Hesap Açılış Bakiyesi"
        }
      });
    }

    revalidatePath("/finans");
    revalidatePath("/");
    return { success: true, account };
  } catch (error: any) {
    console.error("Error creating account:", error);
    return { success: false, error: "Hesap oluşturulamadı." };
  }
}

// 3. Hesap Güncelle
export async function updateAccount(id: string, data: {
  name: string;
  type: string;
  currency: string;
  accountNumber?: string;
  bankName?: string;
  branchName?: string;
}) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    const account = await prisma.account.update({
      where: { id },
      data: {
        name: data.name,
        type: data.type,
        currency: data.currency,
        accountNumber: data.accountNumber || null,
        bankName: data.bankName || null,
        branchName: data.branchName || null,
      }
    });
    revalidatePath("/finans");
    revalidatePath("/");
    return { success: true, account };
  } catch (error) {
    console.error("Error updating account:", error);
    return { success: false, error: "Hesap güncellenemedi." };
  }
}

// 4. Hesap Sil veya Pasif Yap
export async function deleteAccount(id: string) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    const txCount = await prisma.transaction.count({
      where: { accountId: id }
    });

    if (txCount > 0) {
      // İşlem geçmişi varsa sadece pasif yap
      await prisma.account.update({
        where: { id },
        data: { isActive: false }
      });
      revalidatePath("/finans");
      revalidatePath("/");
      return { success: true, message: "Hesapta geçmiş işlemler bulunduğu için pasif duruma alındı." };
    } else {
      // İşlem yoksa tamamen sil
      await prisma.account.delete({
        where: { id }
      });
      revalidatePath("/finans");
      revalidatePath("/");
      return { success: true, message: "Hesap tamamen silindi." };
    }
  } catch (error) {
    console.error("Error deleting account:", error);
    return { success: false, error: "Hesap silinemedi." };
  }
}

// 5. Hesap Ekstresi (Hareketleri) Getir
export async function getTransactions(filters?: {
  accountId?: string;
  type?: string;
  category?: string;
  limit?: number;
}) {
  try {
    const where: any = {};
    if (filters?.accountId && filters.accountId !== "ALL") {
      where.accountId = filters.accountId;
    }
    if (filters?.type && filters.type !== "ALL") {
      where.type = filters.type;
    }
    if (filters?.category && filters.category !== "ALL") {
      where.category = filters.category;
    }

    const transactions = await prisma.transaction.findMany({
      where,
      include: {
        account: true,
        expense: {
          include: {
            project: true,
            site: true
          }
        },
        paymentPlan: {
          include: {
            unit: {
              include: {
                project: true,
                customer: true
              }
            }
          }
        },
        supplierPayment: {
          include: {
            supplier: true
          }
        }
      },
      orderBy: { date: "desc" },
      take: filters?.limit || 100
    });

    return { success: true, transactions };
  } catch (error) {
    console.error("Error fetching transactions:", error);
    return { success: false, transactions: [] };
  }
}

// 6. Manuel Gelir/Gider veya Ortak Sermaye İşlemi Ekle
export async function createManualTransaction(data: {
  accountId: string;
  type: "GELIR" | "GIDER";
  amount: number;
  category: string;
  description?: string;
  date?: string;
  partnerAccountId?: string; // Eğer "ORTAK_SERMAYESI" veya "ORTAK_CEKIMI" ise
}) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    const amt = parseFloat(data.amount.toString());
    if (isNaN(amt) || amt <= 0) {
      return { success: false, error: "Geçerli bir tutar giriniz." };
    }

    await prisma.$transaction(async (tx) => {
      const txDate = data.date ? new Date(data.date) : new Date();

      // 1. Ana hesaba hareketi ekle
      const mainTx = await tx.transaction.create({
        data: {
          accountId: data.accountId,
          type: data.type,
          amount: amt,
          category: data.category,
          description: data.description || null,
          date: txDate
        }
      });

      // Ana kasanın bakiyesini güncelle
      await tx.account.update({
        where: { id: data.accountId },
        data: {
          currentBalance: {
            [data.type === "GELIR" ? "increment" : "decrement"]: amt
          }
        }
      });

      // 2. Eğer Ortak Sermaye Girişi/Çıkışı seçildiyse ortak hesabını da güncelle
      if (data.partnerAccountId && data.partnerAccountId !== "NONE") {
        const partnerTxType = data.type === "GELIR" ? "GELIR" : "GIDER";
        const partnerDesc = data.type === "GELIR" 
          ? `Kasaya Sermaye Girişi (${data.description || ""})` 
          : `Kasadan Kar/Para Çekimi (${data.description || ""})`;

        const partnerTx = await tx.transaction.create({
          data: {
            accountId: data.partnerAccountId,
            type: partnerTxType,
            amount: amt,
            category: "ORTAK_SERMAYE",
            description: partnerDesc,
            date: txDate,
            transferPairId: mainTx.id
          }
        });

        await tx.transaction.update({
          where: { id: mainTx.id },
          data: { transferPairId: partnerTx.id }
        });

        // Ortağın katkı bakiyesini güncelle (Sermaye koyduysa +, Çektiyse -)
        await tx.account.update({
          where: { id: data.partnerAccountId },
          data: {
            currentBalance: {
              [data.type === "GELIR" ? "increment" : "decrement"]: amt
            }
          }
        });
      }
    });

    revalidatePath("/finans");
    revalidatePath("/");
    return { success: true };
  } catch (error: any) {
    console.error("Error creating manual transaction:", error);
    return { success: false, error: "İşlem kaydedilemedi." };
  }
}

// 7. Hesaplar Arası Transfer
export async function transferMoney(data: {
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  description?: string;
  date?: string;
}) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    const amt = parseFloat(data.amount.toString());
    if (isNaN(amt) || amt <= 0) {
      return { success: false, error: "Geçerli bir tutar giriniz." };
    }
    if (data.fromAccountId === data.toAccountId) {
      return { success: false, error: "Aynı hesaplar arasında transfer yapılamaz." };
    }

    await prisma.$transaction(async (tx) => {
      const fromAcc = await tx.account.findUnique({ where: { id: data.fromAccountId } });
      const toAcc = await tx.account.findUnique({ where: { id: data.toAccountId } });

      if (!fromAcc || !toAcc) {
        throw new Error("Hesaplar bulunamadı.");
      }

      const txDate = data.date ? new Date(data.date) : new Date();
      const desc = data.description || `Transfer: ${fromAcc.name} -> ${toAcc.name}`;

      // Çıkış hareketi
      const txOut = await tx.transaction.create({
        data: {
          accountId: data.fromAccountId,
          type: "TRANSFER_CIKIS",
          amount: amt,
          category: "TRANSFER",
          description: `Transfer -> ${toAcc.name} (${desc})`,
          date: txDate
        }
      });

      // Giriş hareketi
      const txIn = await tx.transaction.create({
        data: {
          accountId: data.toAccountId,
          type: "TRANSFER_GIRIS",
          amount: amt,
          category: "TRANSFER",
          description: `Transfer <- ${fromAcc.name} (${desc})`,
          date: txDate,
          transferPairId: txOut.id
        }
      });

      // İlk hareketin pair id'sini güncelle
      await tx.transaction.update({
        where: { id: txOut.id },
        data: { transferPairId: txIn.id }
      });

      // Bakiyeleri güncelle
      await tx.account.update({
        where: { id: data.fromAccountId },
        data: { currentBalance: { decrement: amt } }
      });

      await tx.account.update({
        where: { id: data.toAccountId },
        data: { currentBalance: { increment: amt } }
      });
    });

    revalidatePath("/finans");
    revalidatePath("/");
    return { success: true };
  } catch (error: any) {
    console.error("Error transferring money:", error);
    return { success: false, error: error.message || "Transfer yapılamadı." };
  }
}

// 8. Manuel İşlem veya Transfer Hareketi Sil / İptal Et
export async function deleteTransaction(id: string) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    await prisma.$transaction(async (tx) => {
      const targetTx = await tx.transaction.findUnique({
        where: { id },
        include: { account: true }
      });

      if (!targetTx) {
        throw new Error("İşlem bulunamadı.");
      }

      if (targetTx.expenseId || targetTx.paymentPlanId || targetTx.supplierPaymentId) {
        throw new Error("Gider, satış taksidi veya cari/çek ödemesine bağlı hareketler ilgili modülden silinmelidir.");
      }

      const revertSingleTx = async (t: any) => {
        const isIncrease = t.type === "GELIR" || t.type === "TRANSFER_GIRIS";
        await tx.account.update({
          where: { id: t.accountId },
          data: {
            currentBalance: {
              [isIncrease ? "decrement" : "increment"]: t.amount
            }
          }
        });
        await tx.transaction.delete({ where: { id: t.id } });
      };

      if (targetTx.transferPairId) {
        const pairTx = await tx.transaction.findUnique({
          where: { id: targetTx.transferPairId }
        });
        if (pairTx) {
          await revertSingleTx(pairTx);
        }
      }

      await revertSingleTx(targetTx);
    });

    revalidatePath("/finans");
    revalidatePath("/");
    return { success: true };
  } catch (error: any) {
    console.error("Error deleting transaction:", error);
    return { success: false, error: error.message || "İşlem silinemedi." };
  }
}
