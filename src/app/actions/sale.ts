"use server";

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function getSales() {
  try {
    const units = await prisma.unit.findMany({
      where: {
        status: "SATILDI"
      },
      include: {
        project: true,
        customer: true,
        paymentPlans: {
          orderBy: { dueDate: "asc" }
        },
        commissions: true
      },
      orderBy: { saleDate: "desc" }
    });

    return units.map(u => ({
      id: u.id,
      projectId: u.projectId,
      projectName: u.project?.name,
      unitId: u.id,
      unitNumber: u.unitNumber,
      unitType: u.type,
      floorNumber: u.floorNumber,
      salePrice: u.salePrice,
      saleType: u.paymentPlans.length > 1 ? "TAKSITLI" : "PESIN",
      customer: u.customer,
      paymentPlan: u.paymentPlans,
      commission: u.commissions[0] || null
    }));
  } catch (error) {
    console.error("Error fetching sales:", error);
    return [];
  }
}

export async function getCustomers() {
  try {
    return await prisma.customer.findMany({
      include: {
        units: {
          include: {
            project: true
          }
        }
      },
      orderBy: { name: "asc" }
    });
  } catch (error) {
    console.error("Error fetching customers:", error);
    return [];
  }
}

export async function createCustomer(data: any) {
  try {
    const customer = await prisma.customer.create({
      data: {
        name: data.name,
        phone: data.phone || null,
        email: data.email || null,
        notes: data.notes || null,
      }
    });
    revalidatePath("/satislar");
    return { success: true, customer };
  } catch (error: any) {
    console.error("Error creating customer:", error);
    return { success: false, error: "Müşteri kaydedilirken bir hata oluştu." };
  }
}

export async function updateCustomer(id: string, data: any) {
  try {
    const customer = await prisma.customer.update({
      where: { id },
      data: {
        name: data.name,
        phone: data.phone || null,
        email: data.email || null,
        notes: data.notes || null,
      }
    });
    revalidatePath("/satislar");
    return { success: true, customer };
  } catch (error: any) {
    console.error("Error updating customer:", error);
    return { success: false, error: "Müşteri güncellenirken bir hata oluştu." };
  }
}

export async function collectPayment(installmentId: string, accountId?: string) {
  try {
    const plan = await prisma.paymentPlan.findUnique({
      where: { id: installmentId },
      include: { unit: { include: { project: true, customer: true } } }
    });
    if (!plan) {
      return { success: false, error: "Ödeme taksiti bulunamadı." };
    }

    await prisma.$transaction(async (tx) => {
      await tx.paymentPlan.update({
        where: { id: installmentId },
        data: {
          isPaid: true,
          paidDate: new Date(),
          paidAmount: plan.amount,
          accountId: accountId || null
        }
      });

      if (accountId) {
        const acc = await tx.account.findUnique({ where: { id: accountId } });
        if (acc) {
          const desc = `Daire Tahsilatı (${plan.unit?.project?.name || ""} - Blok/Daire: ${plan.unit?.unitNumber || ""})`;
          await tx.transaction.create({
            data: {
              accountId: acc.id,
              type: "GELIR",
              amount: plan.amount,
              category: "DAIRE_SATISI",
              description: desc,
              date: new Date(),
              paymentPlanId: plan.id
            }
          });

          await tx.account.update({
            where: { id: acc.id },
            data: {
              currentBalance: { increment: plan.amount }
            }
          });
        }
      }
    });
    
    revalidatePath("/satislar");
    revalidatePath("/finans");
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    console.error("Error collecting payment:", error);
    return { success: false };
  }
}

// Complex creation for sale:
// 1. Create or connect Customer
// 2. Update Unit to SATILDI
// 3. Create PaymentPlans
// 4. Create Commission
export async function createSale(data: any) {
  try {
    await prisma.$transaction(async (tx) => {
      let customerId = data.customer?.id;
      if (!customerId || customerId === "NEW" || (typeof customerId === "string" && customerId.startsWith("c_"))) {
        // Create new customer
        const newCust = await tx.customer.create({
          data: {
            name: data.customer.name,
            phone: data.customer.phone,
            email: data.customer.email
          }
        });
        customerId = newCust.id;
      }

      // Update Unit
      await tx.unit.update({
        where: { id: data.unitId },
        data: {
          status: "SATILDI",
          salePrice: parseFloat(data.salePrice),
          customerId,
          saleDate: new Date()
        }
      });

      // Create Payment Plans
      for (const plan of data.paymentPlan) {
        const createdPlan = await tx.paymentPlan.create({
          data: {
            unitId: data.unitId,
            amount: parseFloat(plan.amount),
            isPaid: plan.isPaid,
            dueDate: new Date(plan.dueDate),
            paidAmount: plan.isPaid ? parseFloat(plan.amount) : 0,
            paidDate: plan.isPaid ? new Date(plan.paidDate) : null,
            accountId: (plan.isPaid && data.accountId) ? data.accountId : null
          }
        });

        // Eğer peşin ödeme yapıldıysa ve kasa seçildiyse hareketi ekle
        if (plan.isPaid && data.accountId) {
          const acc = await tx.account.findUnique({ where: { id: data.accountId } });
          if (acc) {
            const amt = parseFloat(plan.amount);
            await tx.transaction.create({
              data: {
                accountId: acc.id,
                type: "GELIR",
                amount: amt,
                category: "DAIRE_SATISI",
                description: `Daire Satış Peşinatı / Tahsilatı`,
                date: plan.paidDate ? new Date(plan.paidDate) : new Date(),
                paymentPlanId: createdPlan.id
              }
            });

            await tx.account.update({
              where: { id: acc.id },
              data: { currentBalance: { increment: amt } }
            });
          }
        }
      }

      // Create Commission if exists
      if (data.commission && data.commission.amount > 0) {
        await tx.commission.create({
          data: {
            unitId: data.unitId,
            agentName: data.commission.agent,
            amount: parseFloat(data.commission.amount),
            isPaid: false
          }
        });
      }
    });

    revalidatePath("/satislar");
    revalidatePath("/projeler");
    revalidatePath("/finans");
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    console.error("Error creating sale:", error);
    return { success: false, error: "Satış eklenirken hata oluştu" };
  }
}

export async function updatePaymentPlanAccount(installmentId: string, accountId: string | null) {
  try {
    await prisma.$transaction(async (tx) => {
      const plan = await tx.paymentPlan.findUnique({
        where: { id: installmentId },
        include: { account: true, unit: { include: { project: true } } }
      });
      if (!plan || !plan.isPaid) return;

      // 1. Eski hesap bağlantısını geri al
      if (plan.accountId && plan.account) {
        await tx.account.update({
          where: { id: plan.accountId },
          data: { currentBalance: { decrement: plan.paidAmount || plan.amount } }
        });
        await tx.transaction.deleteMany({
          where: { paymentPlanId: installmentId }
        });
      }

      // 2. Taksit hesabı kimliğini güncelle
      await tx.paymentPlan.update({
        where: { id: installmentId },
        data: { accountId: accountId || null }
      });

      // 3. Yeni hesap seçildiyse bakiyeyi artır ve hareket oluştur
      if (accountId) {
        const acc = await tx.account.findUnique({ where: { id: accountId } });
        if (acc) {
          const amt = plan.paidAmount || plan.amount;
          const desc = `Daire Tahsilatı (${plan.unit?.project?.name || ""} - Daire: ${plan.unit?.unitNumber || ""})`;
          await tx.transaction.create({
            data: {
              accountId: acc.id,
              type: "GELIR",
              amount: amt,
              category: "DAIRE_SATISI",
              description: desc,
              date: plan.paidDate || new Date(),
              paymentPlanId: plan.id
            }
          });

          await tx.account.update({
            where: { id: acc.id },
            data: { currentBalance: { increment: amt } }
          });
        }
      }
    });

    revalidatePath("/satislar");
    revalidatePath("/finans");
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    console.error("Error updating payment plan account:", error);
    return { success: false, error: "Tahsilat hesabı güncellenemedi" };
  }
}

