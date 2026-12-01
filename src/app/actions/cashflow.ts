import prisma from "@/lib/prisma";
import { auth } from "@/auth";

export async function getCashFlowData(monthsToForecast = 6) {
  try {
    const session = await auth();
    if (!session) throw new Error("Yetkisiz");

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    // 1. Generate months array (e.g. "2026-05", "2026-06", ...)
    const forecastMonths = [];
    for (let i = 0; i < monthsToForecast; i++) {
      const d = new Date(currentYear, currentMonth + i, 1);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      forecastMonths.push({
        id: `${year}-${month}`,
        label: `${month}/${year}`,
        year,
        month: d.getMonth(),
        income: 0,
        staffExpense: 0,
        subcontractorExpense: 0,
        checkExpense: 0,
        netCashFlow: 0,
        cumulativeCash: 0,
      });
    }

    const startDate = new Date(currentYear, currentMonth, 1);

    // 2. Run all database queries in parallel instead of sequentially
    const [
      activeStaff,
      pendingIncomes,
      allPaidAggregate,
      allExpenses,
      activeContracts,
      pendingChecks,
    ] = await Promise.all([
      prisma.staff.findMany({
        where: { endDate: null },
      }),
      prisma.paymentPlan.findMany({
        where: {
          isPaid: false,
          dueDate: {
            gte: startDate,
          },
        },
      }),
      prisma.paymentPlan.aggregate({
        _sum: { paidAmount: true },
      }),
      prisma.expense.aggregate({
        _sum: { amount: true },
      }),
      prisma.subcontractorContract.findMany({
        where: { status: "AKTIF" },
        include: { payments: true },
      }),
      prisma.supplierPayment.findMany({
        where: {
          paymentMethod: { in: ["CEK", "SENET"] },
          status: "BEKLEMEDE",
        },
      }),
    ]);

    const monthlyStaffCost = activeStaff.reduce(
      (sum, s) => sum + s.salary + s.insurancePremium,
      0
    );

    const totalCollected = allPaidAggregate._sum.paidAmount || 0;
    const totalSpent = allExpenses._sum.amount || 0;
    const pendingChecksTotal = pendingChecks.reduce((sum, c) => sum + c.amount, 0);

    let currentCashBalance = totalCollected - totalSpent;

    // 3. Group Incomes & Pending Checks into Forecast Months
    forecastMonths.forEach((fm) => {
      fm.staffExpense = monthlyStaffCost;

      const monthIncomes = pendingIncomes.filter((p) => {
        const pDate = new Date(p.dueDate);
        return pDate.getFullYear() === fm.year && pDate.getMonth() === fm.month;
      });
      fm.income = monthIncomes.reduce(
        (sum, p) => sum + (p.amount - p.paidAmount),
        0
      );

      const monthChecks = pendingChecks.filter((c) => {
        if (!c.dueDate) return false;
        const cDate = new Date(c.dueDate);
        return cDate.getFullYear() === fm.year && cDate.getMonth() === fm.month;
      });
      fm.checkExpense = monthChecks.reduce((sum, c) => sum + c.amount, 0);

      fm.netCashFlow =
        fm.income - fm.staffExpense - fm.subcontractorExpense - fm.checkExpense;
      currentCashBalance += fm.netCashFlow;
      fm.cumulativeCash = currentCashBalance;
    });

    // 4. Calculate Unallocated Subcontractor Debt
    let totalSubcontractorDebt = 0;
    activeContracts.forEach((contract) => {
      const paid = contract.payments.reduce((sum, p) => sum + p.amount, 0);
      const remaining = contract.totalAmount - paid;
      if (remaining > 0) {
        totalSubcontractorDebt += remaining;
      }
    });

    return {
      success: true,
      data: {
        forecast: forecastMonths,
        unallocatedDebt: totalSubcontractorDebt,
        monthlyStaffCost,
        pendingChecksTotal,
        currentCashBalance: totalCollected - totalSpent,
      },
    };
  } catch (error) {
    console.error("Error fetching cash flow data:", error);
    return { success: false, error: "Nakit akışı hesaplanamadı." };
  }
}
