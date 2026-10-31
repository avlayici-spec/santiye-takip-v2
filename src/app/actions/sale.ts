"use server";

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";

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
          orderBy: { dueDate: "asc" },
          include: { account: true }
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
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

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
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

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
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    const plan = await prisma.paymentPlan.findUnique({
      where: { id: installmentId },
      include: { unit: { include: { project: true, customer: true } } }
    });
    if (!plan) {
      return { success: false, error: "Ödeme taksiti bulunamadı." };
    }
    if (plan.isPaid) {
      return { success: false, error: "Bu taksit zaten tahsil edilmiş." };
    }

    await prisma.$transaction(async (tx) => {
      let targetAcc = accountId
        ? await tx.account.findUnique({ where: { id: accountId } })
        : null;

      if (!targetAcc) {
        targetAcc =
          await tx.account.findFirst({
            where: { isActive: true, type: "KASA", OR: [{ name: { contains: "Merkez" } }, { name: { contains: "Kasa" } }] }
          }) ||
          await tx.account.findFirst({
            where: { isActive: true, type: { in: ["KASA", "BANKA"] } }
          });
      }

      await tx.paymentPlan.update({
        where: { id: installmentId },
        data: {
          isPaid: true,
          paidDate: new Date(),
          paidAmount: plan.amount,
          accountId: targetAcc?.id || null
        }
      });

      if (targetAcc) {
        const desc = `Daire Tahsilatı (${plan.unit?.project?.name || ""} - Daire: ${plan.unit?.unitNumber || ""}${plan.unit?.customer?.name ? ` - ${plan.unit.customer.name}` : ""})`;
        await tx.transaction.create({
          data: {
            accountId: targetAcc.id,
            type: "GELIR",
            amount: plan.amount,
            category: "DAIRE_SATISI",
            description: desc,
            date: new Date(),
            paymentPlanId: plan.id
          }
        });

        await tx.account.update({
          where: { id: targetAcc.id },
          data: {
            currentBalance: { increment: plan.amount }
          }
        });
      }
    });
    
    revalidatePath("/satislar");
    revalidatePath("/raporlar");
    revalidatePath("/finans");
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    console.error("Error collecting payment:", error);
    return { success: false, error: "Tahsilat kaydedilirken hata oluştu." };
  }
}

export async function createSale(data: any) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    await prisma.$transaction(async (tx) => {
      let customerId = data.customer?.id;
      if (!customerId || customerId === "NEW" || (typeof customerId === "string" && customerId.startsWith("c_"))) {
        const newCust = await tx.customer.create({
          data: {
            name: data.customer.name,
            phone: data.customer.phone,
            email: data.customer.email
          }
        });
        customerId = newCust.id;
      }

      const unit = await tx.unit.update({
        where: { id: data.unitId },
        data: {
          status: "SATILDI",
          salePrice: parseFloat(data.salePrice),
          customerId,
          saleDate: new Date()
        },
        include: { project: true }
      });

      let targetAcc = data.accountId
        ? await tx.account.findUnique({ where: { id: data.accountId } })
        : null;

      if (!targetAcc) {
        targetAcc =
          await tx.account.findFirst({
            where: { isActive: true, type: "KASA", OR: [{ name: { contains: "Merkez" } }, { name: { contains: "Kasa" } }] }
          }) ||
          await tx.account.findFirst({
            where: { isActive: true, type: { in: ["KASA", "BANKA"] } }
          });
      }

      // Create Payment Plans
      for (const plan of data.paymentPlan) {
        const amt = parseFloat(plan.amount);
        const createdPlan = await tx.paymentPlan.create({
          data: {
            unitId: data.unitId,
            amount: amt,
            isPaid: plan.isPaid,
            dueDate: new Date(plan.dueDate),
            paidAmount: plan.isPaid ? amt : 0,
            paidDate: plan.isPaid ? new Date(plan.paidDate || new Date()) : null,
            accountId: (plan.isPaid && targetAcc) ? targetAcc.id : null
          }
        });

        // Eğer peşin ödeme yapıldıysa kasa/banka hareketini ekle
        if (plan.isPaid && targetAcc) {
          await tx.transaction.create({
            data: {
              accountId: targetAcc.id,
              type: "GELIR",
              amount: amt,
              category: "DAIRE_SATISI",
              description: `Daire Satış Tahsilatı (${unit.project?.name || ""} - Daire: ${unit.unitNumber})`,
              date: plan.paidDate ? new Date(plan.paidDate) : new Date(),
              paymentPlanId: createdPlan.id
            }
          });

          await tx.account.update({
            where: { id: targetAcc.id },
            data: { currentBalance: { increment: amt } }
          });
        }
      }

      // Create Commission if exists
      if (data.commission && parseFloat(data.commission.amount) > 0) {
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
    revalidatePath("/raporlar");
    revalidatePath("/finans");
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    console.error("Error creating sale:", error);
    return { success: false, error: "Satış eklenirken hata oluştu" };
  }
}

export async function payCommission(commissionId: string, accountId?: string) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    await prisma.$transaction(async (tx) => {
      const comm = await tx.commission.findUnique({
        where: { id: commissionId },
        include: { unit: { include: { project: true } } }
      });

      if (!comm) {
        throw new Error("Komisyon kaydı bulunamadı.");
      }
      if (comm.isPaid) {
        throw new Error("Bu komisyon zaten ödenmiş.");
      }

      await tx.commission.update({
        where: { id: commissionId },
        data: {
          isPaid: true,
          paymentDate: new Date()
        }
      });

      let targetAcc = accountId
        ? await tx.account.findUnique({ where: { id: accountId } })
        : null;

      if (!targetAcc) {
        targetAcc =
          await tx.account.findFirst({
            where: { isActive: true, type: "KASA", OR: [{ name: { contains: "Merkez" } }, { name: { contains: "Kasa" } }] }
          }) ||
          await tx.account.findFirst({
            where: { isActive: true, type: { in: ["KASA", "BANKA"] } }
          });
      }

      if (targetAcc) {
        const isPartner = targetAcc.type === "ORTAK";
        await tx.transaction.create({
          data: {
            accountId: targetAcc.id,
            type: "GIDER",
            amount: comm.amount,
            category: "KOMISYON_ODEMESI",
            description: `Emlakçı Komisyon Ödemesi: ${comm.agentName} (${comm.unit?.project?.name || ""} - Daire: ${comm.unit?.unitNumber || ""})`,
            date: new Date()
          }
        });

        await tx.account.update({
          where: { id: targetAcc.id },
          data: {
            currentBalance: {
              [isPartner ? "increment" : "decrement"]: comm.amount
            }
          }
        });
      }
    });

    revalidatePath("/satislar");
    revalidatePath("/raporlar");
    revalidatePath("/finans");
    revalidatePath("/");
    return { success: true };
  } catch (error: any) {
    console.error("Error paying commission:", error);
    return { success: false, error: error.message || "Komisyon ödemesi kaydedilemedi." };
  }
}
