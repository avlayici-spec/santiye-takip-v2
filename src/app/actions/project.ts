"use server";

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";

export async function getProjects() {
  try {
    const [projects, siteCommonExpenses] = await Promise.all([
      prisma.project.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          site: true,
          expenses: true,
          units: true
        }
      }),
      prisma.expense.findMany({
        where: {
          projectId: null,
          siteId: { not: null }
        }
      })
    ]);

    return projects.map((p: any) => {
      const directExpense = p.expenses.reduce((sum: number, e: any) => sum + e.amount, 0);

      // Şantiye ortak giderlerinden (projectId: null, siteId: p.siteId) bu bloğa düşen payı hesapla
      let allocatedSiteCommonExpense = 0;
      if (p.siteId) {
        const siblingProjects = projects.filter((sp: any) => sp.siteId === p.siteId);
        const totalSiteCommon = siteCommonExpenses
          .filter((e: any) => e.siteId === p.siteId)
          .reduce((sum: number, e: any) => sum + e.amount, 0);

        if (totalSiteCommon > 0 && siblingProjects.length > 0) {
          const totalSiteEstimatedCost = siblingProjects.reduce((sum: number, sp: any) => sum + (sp.estimatedCost || 0), 0);
          if (totalSiteEstimatedCost > 0) {
            allocatedSiteCommonExpense = totalSiteCommon * ((p.estimatedCost || 0) / totalSiteEstimatedCost);
          } else {
            allocatedSiteCommonExpense = totalSiteCommon / siblingProjects.length;
          }
        }
      }

      return {
        ...p,
        actualExpense: directExpense + allocatedSiteCommonExpense
      };
    });
  } catch (error) {
    console.error("Error fetching projects:", error);
    return [];
  }
}

export async function createProject(data: any) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    const project = await prisma.project.create({
      data: {
        name: data.name,
        ownerName: data.ownerName,
        type: data.type,
        basementCount: parseInt(data.basementCount) || 0,
        basementType: data.basementType || "ORTAK_ALAN",
        zeroCount: parseInt(data.zeroCount) || 1,
        normalCount: parseInt(data.normalCount) || 0,
        roofCount: parseInt(data.roofCount) || 0,
        estimatedCost: data.estimatedCost ? parseFloat(data.estimatedCost) : null,
        estimatedEndDate: data.estimatedEndDate ? new Date(data.estimatedEndDate) : null,
        siteId: data.siteId || null,
        totalConstructionArea: data.totalConstructionArea ? parseFloat(data.totalConstructionArea) : null,
        constructionModel: data.constructionModel || "ARSA_BIZIM",
        landownerShare: data.landownerShare ? parseFloat(data.landownerShare) : null,
        isJointVenture: data.isJointVenture || false,
        partnerName: data.partnerName || null,
        ourShare: data.ourShare !== undefined ? parseFloat(data.ourShare) : 100,
        partnerShare: data.partnerShare !== undefined ? parseFloat(data.partnerShare) : 0,
      },
      include: {
        site: true,
        expenses: true,
        units: true
      }
    });

    if (data.isJointVenture && data.partnerName && data.partnerName.trim() !== "" && data.partnerName !== "Ortak Firma") {
      const existingAcc = await prisma.account.findFirst({ where: { type: "ORTAK", name: data.partnerName } });
      if (!existingAcc) {
        const genericOrtakAcc = await prisma.account.findFirst({ where: { type: "ORTAK", name: "Ortak Firma" } });
        if (genericOrtakAcc) {
          await prisma.account.update({ where: { id: genericOrtakAcc.id }, data: { name: data.partnerName } });
        } else {
          await prisma.account.create({
            data: { name: data.partnerName, type: "ORTAK", currency: "TL", initialBalance: 0, currentBalance: 0 }
          });
        }
      }
    }

    revalidatePath("/finans");
    revalidatePath("/giderler");
    revalidatePath("/projeler");
    revalidatePath("/santiyeler");
    revalidatePath("/");
    return {
      success: true,
      project: {
        ...project,
        actualExpense: 0
      }
    };
  } catch (error) {
    console.error("Error creating project:", error);
    return { success: false, error: "Projeyi oluştururken hata oluştu" };
  }
}

export async function updateProject(id: string, data: any) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    const project = await prisma.project.update({
      where: { id },
      data: {
        name: data.name,
        ownerName: data.ownerName,
        type: data.type,
        basementCount: parseInt(data.basementCount) || 0,
        basementType: data.basementType || "ORTAK_ALAN",
        zeroCount: parseInt(data.zeroCount) || 1,
        normalCount: parseInt(data.normalCount) || 0,
        roofCount: parseInt(data.roofCount) || 0,
        estimatedCost: data.estimatedCost ? parseFloat(data.estimatedCost) : null,
        estimatedEndDate: data.estimatedEndDate ? new Date(data.estimatedEndDate) : null,
        siteId: data.siteId || null,
        totalConstructionArea: data.totalConstructionArea ? parseFloat(data.totalConstructionArea) : null,
        constructionModel: data.constructionModel || "ARSA_BIZIM",
        landownerShare: data.landownerShare ? parseFloat(data.landownerShare) : null,
        isJointVenture: data.isJointVenture || false,
        partnerName: data.partnerName || null,
        ourShare: data.ourShare !== undefined ? parseFloat(data.ourShare) : 100,
        partnerShare: data.partnerShare !== undefined ? parseFloat(data.partnerShare) : 0,
      },
      include: {
        site: true,
        expenses: true,
        units: true
      }
    });

    if (data.isJointVenture && data.partnerName && data.partnerName.trim() !== "" && data.partnerName !== "Ortak Firma") {
      const existingAcc = await prisma.account.findFirst({ where: { type: "ORTAK", name: data.partnerName } });
      if (!existingAcc) {
        const genericOrtakAcc = await prisma.account.findFirst({ where: { type: "ORTAK", name: "Ortak Firma" } });
        if (genericOrtakAcc) {
          await prisma.account.update({ where: { id: genericOrtakAcc.id }, data: { name: data.partnerName } });
        } else {
          await prisma.account.create({
            data: { name: data.partnerName, type: "ORTAK", currency: "TL", initialBalance: 0, currentBalance: 0 }
          });
        }
      }
    }

    revalidatePath("/finans");
    revalidatePath("/giderler");
    revalidatePath("/projeler");
    revalidatePath("/santiyeler");
    revalidatePath("/");
    return {
      success: true,
      project: {
        ...project,
        actualExpense: project.expenses.reduce((sum: number, e: any) => sum + e.amount, 0)
      }
    };
  } catch (error) {
    console.error("Error updating project:", error);
    return { success: false, error: "Projeyi güncellerken hata oluştu" };
  }
}

export async function deleteProject(id: string) {
  try {
    const session = await auth();
    if (!session) return { success: false, error: "Yetkisiz işlem." };

    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        units: {
          include: {
            paymentPlans: true,
            commissions: true,
          }
        },
        expenses: true,
        contracts: true,
      }
    });

    if (!project) {
      return { success: false, error: "Blok bulunamadı." };
    }

    const hasActiveUnits = project.units.some(u => 
      u.status !== "SATILIK" || 
      u.customerId !== null || 
      u.paymentPlans.length > 0 || 
      u.commissions.length > 0
    );

    const hasExpenses = project.expenses.length > 0;
    const hasContracts = project.contracts.length > 0;

    if (hasActiveUnits || hasExpenses || hasContracts) {
      return { 
        success: false, 
        error: "Bu blokta satış, gider veya taşeron sözleşmesi kaydı bulunmaktadır. Sadece hiç işlem görmemiş (boş) bloklar silinebilir." 
      };
    }

    await prisma.project.delete({
      where: { id }
    });

    revalidatePath("/projeler");
    revalidatePath("/santiyeler");
    revalidatePath("/");
    return { success: true };
  } catch (error: any) {
    console.error("Error deleting project:", error);
    return { success: false, error: "Blok silinirken bir hata oluştu: " + error.message };
  }
}
