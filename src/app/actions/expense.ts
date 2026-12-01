"use server";

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";

export async function getExpenses(expenseType?: "SANTIYE" | "OFIS") {
  try {
    const expenses = await prisma.expense.findMany({
      where: expenseType ? { expenseType } : undefined,
      orderBy: [
        { date: "desc" },
        { createdAt: "desc" }
      ],
      include: {
        project: true,
        site: true,
        category: true,
        subCategory: true,
        account: true,
        supplierRef: true,
      }
    });

    return expenses.map((e: any) => ({
      ...e,
      projectName: e.project?.name || e.site?.name || "Bilinmeyen Şantiye",
      categoryName: e.category?.name || e.categoryName,
      subCategoryName: e.subCategory?.name || e.subCategoryName,
      supplier: e.supplierRef?.name || e.supplier,
    }));
  } catch (error) {
    console.error("Error fetching expenses:", error);
    return [];
  }
}

export async function createExpense(data: any) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem" };

    const result = await prisma.$transaction(async (tx) => {
      const isCari = data.paidBy === "CARI" || (data.paymentMode === "CARI");
      let targetAccountId = isCari ? null : (data.accountId || null);
      let resolvedPaidBy = isCari ? "CARI" : (data.paidBy || "BIZ");
      let resolvedSupplierId = isCari && data.supplierId ? data.supplierId : null;
      let resolvedSupplierName = data.supplier || null;

      if (resolvedSupplierId) {
        const sup = await tx.supplier.findUnique({ where: { id: resolvedSupplierId } });
        if (sup) {
          resolvedSupplierName = sup.name;
        }
      }

      if (!isCari) {
        if (targetAccountId) {
          const chosenAcc = await tx.account.findUnique({ where: { id: targetAccountId } });
          if (chosenAcc) {
            if (chosenAcc.type === "ORTAK") {
              const isPartnerFirm = chosenAcc.name.toLowerCase().includes("ortak") || chosenAcc.name.includes("2.");
              resolvedPaidBy = isPartnerFirm ? "ORTAK" : "BIZ";
            } else {
              resolvedPaidBy = "ORTAK_KASA";
            }
          }
        } else if (data.paidBy) {
          if (data.paidBy === "ORTAK") {
            const ortakAcc = await tx.account.findFirst({
              where: { isActive: true, type: "ORTAK", OR: [{ name: { contains: "Ortak" } }, { name: { contains: "2." } }] }
            }) || await tx.account.findFirst({ where: { isActive: true, type: "ORTAK" } });
            if (ortakAcc) targetAccountId = ortakAcc.id;
          } else if (data.paidBy === "BIZ") {
            const bizAcc = await tx.account.findFirst({
              where: { isActive: true, type: "ORTAK", OR: [{ name: { contains: "Firmamız" } }, { name: { contains: "1." } }] }
            }) || await tx.account.findFirst({ where: { isActive: true, type: "ORTAK", NOT: { name: { contains: "Ortak" } } } });
            if (bizAcc) targetAccountId = bizAcc.id;
          } else if (data.paidBy === "ORTAK_KASA") {
            const merkezAcc = await tx.account.findFirst({
              where: { isActive: true, type: "KASA", OR: [{ name: { contains: "Merkez" } }, { name: { contains: "Havuz" } }] }
            }) || await tx.account.findFirst({ where: { isActive: true, type: "KASA" } });
            if (merkezAcc) targetAccountId = merkezAcc.id;
          }
        }
      }

      const expType = (data.projectId || data.siteId) ? "SANTIYE" : "OFIS";
      const amt = data.amount ? parseFloat(data.amount) : 0;
      const expDate = data.date ? new Date(data.date) : new Date();
      const qty = data.quantity !== undefined && data.quantity !== "" && data.quantity !== null
        ? parseFloat(data.quantity)
        : null;
      const uPrice = data.unitPrice !== undefined && data.unitPrice !== "" && data.unitPrice !== null
        ? parseFloat(data.unitPrice)
        : null;

      const expense = await tx.expense.create({
        data: {
          siteId: data.siteId || null,
          projectId: data.projectId || null,
          categoryId: data.categoryId,
          subCategoryId: data.subCategoryId,
          amount: amt,
          date: expDate,
          description: data.description,
          documentNo: data.documentNo || null,
          supplier: resolvedSupplierName,
          supplierId: resolvedSupplierId,
          quantity: qty && !isNaN(qty) ? qty : null,
          unit: data.unit?.trim() || null,
          unitPrice: uPrice && !isNaN(uPrice) ? uPrice : null,
          paidBy: resolvedPaidBy,
          accountId: targetAccountId,
          expenseType: expType
        },
        include: {
          project: true,
          site: true,
          category: true,
          subCategory: true,
          account: true,
          supplierRef: true,
        }
      });

      if (!isCari && targetAccountId) {
        const acc = await tx.account.findUnique({ where: { id: targetAccountId } });
        if (acc) {
          const isPartner = acc.type === "ORTAK";

          await tx.transaction.create({
            data: {
              accountId: acc.id,
              type: "GIDER",
              amount: amt,
              category: expType === "OFIS" ? "OFIS_GIDERI" : "SANTIYE_GIDERI",
              description: data.description || (expType === "OFIS" ? "Ofis Gideri" : "Şantiye Gideri"),
              date: expDate,
              expenseId: expense.id
            }
          });

          await tx.account.update({
            where: { id: acc.id },
            data: {
              currentBalance: {
                [isPartner ? "increment" : "decrement"]: amt
              }
            }
          });
        }
      }

      // Eğer personel ödemesi bilgileri varsa otomatik olarak tahakkuk ve ödeme kaydı oluştur/ilişkilendir
      if (data.staffId && data.paymentType && data.period) {
        const staff = await tx.staff.findUnique({
          where: { id: data.staffId }
        });

        if (staff) {
          let accrual = await tx.staffAccrual.findUnique({
            where: {
              staffId_period: {
                staffId: data.staffId,
                period: data.period
              }
            }
          });

          if (!accrual) {
            accrual = await tx.staffAccrual.create({
              data: {
                staffId: data.staffId,
                period: data.period,
                salary: staff.salary,
                insurancePremium: staff.insurancePremium
              }
            });
          }

          await tx.staffPayment.create({
            data: {
              staffId: data.staffId,
              accrualId: accrual.id,
              amount: amt,
              date: expDate,
              description: data.description || `${data.period} dönemi ${data.paymentType === "MAAS" ? "Maaş" : "SGK"} Ödemesi`,
              paymentType: data.paymentType,
              expenseId: expense.id
            }
          });
        }
      }

      return expense;
    });

    revalidatePath("/giderler");
    revalidatePath("/cariler");
    revalidatePath("/projeler");
    revalidatePath("/analiz");
    revalidatePath("/ofis");
    revalidatePath("/finans");
    revalidatePath("/");
    return {
      success: true,
      expense: {
        ...result,
        projectName: result.project?.name || result.site?.name || "Bilinmeyen Şantiye",
        categoryName: result.category?.name || result.categoryName,
        subCategoryName: result.subCategory?.name || result.subCategoryName,
        supplier: result.supplierRef?.name || result.supplier,
      },
    };
  } catch (error) {
    console.error("Error creating expense:", error);
    return { success: false, error: "Gider eklenirken hata oluştu" };
  }
}

export async function updateExpense(id: string, data: any) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem" };

    const result = await prisma.$transaction(async (tx) => {
      // 1. Önce mevcut gideri ve eski hesap bağlantısını al
      const oldExp = await tx.expense.findUnique({
        where: { id },
        include: { account: true }
      });

      // 2. Eski bir hesap bağlantısı varsa, o hesabın bakiyesini geri al ve eski hareketi sil
      if (oldExp && oldExp.accountId && oldExp.account) {
        const isPartner = oldExp.account.type === "ORTAK";
        await tx.account.update({
          where: { id: oldExp.accountId },
          data: {
            currentBalance: {
              [isPartner ? "decrement" : "increment"]: oldExp.amount
            }
          }
        });
        await tx.transaction.deleteMany({
          where: { expenseId: id }
        });
      }

      // 3. Yeni ödeme modu (Cari vs Peşin) ve hesap bilgisini belirle
      const isCari = data.paidBy === "CARI" || (data.paymentMode === "CARI");
      let targetAccountId = isCari ? null : (data.accountId || null);
      let resolvedPaidBy = isCari ? "CARI" : (data.paidBy || "BIZ");
      let resolvedSupplierId = isCari && data.supplierId ? data.supplierId : null;
      let resolvedSupplierName = data.supplier || null;

      if (resolvedSupplierId) {
        const sup = await tx.supplier.findUnique({ where: { id: resolvedSupplierId } });
        if (sup) {
          resolvedSupplierName = sup.name;
        }
      }

      if (!isCari) {
        if (targetAccountId) {
          const chosenAcc = await tx.account.findUnique({ where: { id: targetAccountId } });
          if (chosenAcc) {
            if (chosenAcc.type === "ORTAK") {
              const isPartnerFirm = chosenAcc.name.toLowerCase().includes("ortak") || chosenAcc.name.includes("2.");
              resolvedPaidBy = isPartnerFirm ? "ORTAK" : "BIZ";
            } else {
              resolvedPaidBy = "ORTAK_KASA";
            }
          }
        } else if (data.paidBy) {
          if (data.paidBy === "ORTAK") {
            const ortakAcc = await tx.account.findFirst({
              where: { isActive: true, type: "ORTAK", OR: [{ name: { contains: "Ortak" } }, { name: { contains: "2." } }] }
            }) || await tx.account.findFirst({ where: { isActive: true, type: "ORTAK" } });
            if (ortakAcc) targetAccountId = ortakAcc.id;
          } else if (data.paidBy === "BIZ") {
            const bizAcc = await tx.account.findFirst({
              where: { isActive: true, type: "ORTAK", OR: [{ name: { contains: "Firmamız" } }, { name: { contains: "1." } }] }
            }) || await tx.account.findFirst({ where: { isActive: true, type: "ORTAK", NOT: { name: { contains: "Ortak" } } } });
            if (bizAcc) targetAccountId = bizAcc.id;
          } else if (data.paidBy === "ORTAK_KASA") {
            const merkezAcc = await tx.account.findFirst({
              where: { isActive: true, type: "KASA", OR: [{ name: { contains: "Merkez" } }, { name: { contains: "Havuz" } }] }
            }) || await tx.account.findFirst({ where: { isActive: true, type: "KASA" } });
            if (merkezAcc) targetAccountId = merkezAcc.id;
          }
        }
      }

      const expType = (data.projectId || data.siteId) ? "SANTIYE" : "OFIS";
      const amt = data.amount ? parseFloat(data.amount) : 0;
      const expDate = data.date ? new Date(data.date) : new Date();
      const qty = data.quantity !== undefined && data.quantity !== "" && data.quantity !== null
        ? parseFloat(data.quantity)
        : null;
      const uPrice = data.unitPrice !== undefined && data.unitPrice !== "" && data.unitPrice !== null
        ? parseFloat(data.unitPrice)
        : null;

      // 4. Gideri güncelle
      const expense = await tx.expense.update({
        where: { id },
        data: {
          siteId: data.siteId || null,
          projectId: data.projectId || null,
          categoryId: data.categoryId,
          subCategoryId: data.subCategoryId,
          amount: amt,
          date: expDate,
          description: data.description,
          documentNo: data.documentNo || null,
          supplier: resolvedSupplierName,
          supplierId: resolvedSupplierId,
          quantity: qty && !isNaN(qty) ? qty : null,
          unit: data.unit?.trim() || null,
          unitPrice: uPrice && !isNaN(uPrice) ? uPrice : null,
          paidBy: resolvedPaidBy,
          accountId: targetAccountId,
          expenseType: expType
        },
        include: {
          project: true,
          site: true,
          category: true,
          subCategory: true,
          account: true,
          supplierRef: true,
        }
      });

      if (!isCari && targetAccountId) {
        const acc = await tx.account.findUnique({ where: { id: targetAccountId } });
        if (acc) {
          const isPartner = acc.type === "ORTAK";

          await tx.transaction.create({
            data: {
              accountId: acc.id,
              type: "GIDER",
              amount: amt,
              category: expType === "OFIS" ? "OFIS_GIDERI" : "SANTIYE_GIDERI",
              description: data.description || (expType === "OFIS" ? "Ofis Gideri" : "Şantiye Gideri"),
              date: expDate,
              expenseId: expense.id
            }
          });

          await tx.account.update({
            where: { id: acc.id },
            data: {
              currentBalance: {
                [isPartner ? "increment" : "decrement"]: amt
              }
            }
          });
        }
      }

      // Eğer personel ödemesi güncelleniyorsa ödeme tablosundaki tutarı ve ödeme tipini de güncelle
      const updateStaffPayData: any = {
        amount: amt,
        date: expDate,
        description: data.description
      };
      if (data.paymentType) {
        updateStaffPayData.paymentType = data.paymentType;
      }
      await tx.staffPayment.updateMany({
        where: { expenseId: id },
        data: updateStaffPayData
      });

      return expense;
    });

    revalidatePath("/giderler");
    revalidatePath("/cariler");
    revalidatePath("/projeler");
    revalidatePath("/analiz");
    revalidatePath("/ofis");
    revalidatePath("/finans");
    revalidatePath("/");
    return {
      success: true,
      expense: {
        ...result,
        projectName: result.project?.name || result.site?.name || "Bilinmeyen Şantiye",
        categoryName: result.category?.name || result.categoryName,
        subCategoryName: result.subCategory?.name || result.subCategoryName,
        supplier: result.supplierRef?.name || result.supplier,
      },
    };
  } catch (error) {
    console.error("Error updating expense:", error);
    return { success: false, error: "Gider güncellenirken hata oluştu" };
  }
}

export async function deleteExpense(id: string) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem" };

    await prisma.$transaction(async (tx) => {
      const exp = await tx.expense.findUnique({
        where: { id },
        include: { account: true, transaction: true }
      });

      if (exp && exp.accountId && exp.account) {
        const isPartner = exp.account.type === "ORTAK";
        await tx.account.update({
          where: { id: exp.accountId },
          data: {
            currentBalance: {
              [isPartner ? "decrement" : "increment"]: exp.amount
            }
          }
        });
      }

      await tx.transaction.deleteMany({ where: { expenseId: id } });
      await tx.staffPayment.deleteMany({ where: { expenseId: id } });
      await tx.expense.delete({ where: { id } });
    });

    revalidatePath("/giderler");
    revalidatePath("/cariler");
    revalidatePath("/projeler");
    revalidatePath("/analiz");
    revalidatePath("/ofis");
    revalidatePath("/finans");
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    console.error("Error deleting expense:", error);
    return { success: false, error: "Gider silinirken hata oluştu" };
  }
}
