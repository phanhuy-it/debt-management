import React, { useMemo, useState } from 'react';
import { ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid, PieChart, Pie, Cell, LineChart, Line } from 'recharts';
import { Loan, LoanType, LoanStatus, CreditCard, FixedExpense, Income, Investment, InvestmentType, Payment } from '../types';
import { Calendar, TrendingUp, TrendingDown, DollarSign, ArrowLeft, ArrowRight } from 'lucide-react';
import { Amount, useAmountVisibility } from './AmountVisibility';
import { getLoanFirstPaymentMonthStart } from '../utils/dateUtils';

interface StatisticsProps {
  loans: Loan[];
  creditCards: CreditCard[];
  fixedExpenses: FixedExpense[];
  incomes: Income[];
  investments: Investment[];
}

// Helper function để kiểm tra payment có thuộc tháng được chọn không
const isPaymentInMonth = (paymentDate: string, targetYear: number, targetMonth: number): boolean => {
  const date = new Date(paymentDate);
  // Normalize về local time để tránh vấn đề timezone
  const localYear = date.getFullYear();
  const localMonth = date.getMonth();
  return localYear === targetYear && localMonth === targetMonth;
};

// Helper function để kiểm tra khoản vay có đang active trong tháng được chọn không
const isLoanActiveInMonth = (loan: Loan, targetYear: number, targetMonth: number): boolean => {
  // Chỉ tính các khoản vay đang active
  if (loan.status !== LoanStatus.ACTIVE) return false;
  
  // Kiểm tra xem tháng được chọn có nằm trong kỳ hạn vay không
  const startDate = getLoanFirstPaymentMonthStart(loan);
  const targetDate = new Date(targetYear, targetMonth, 1);
  
  // Tính số tháng từ startDate đến targetDate
  const monthsDiff = (targetDate.getFullYear() - startDate.getFullYear()) * 12 + 
                     (targetDate.getMonth() - startDate.getMonth());
  
  // Khoản vay active nếu tháng được chọn >= kỳ đầu tiên và:
  // - interestOnly: không giới hạn số tháng (tính tiếp cho tới khi user đánh dấu COMPLETED)
  // - termMonths > 0: < termMonths
  if (monthsDiff < 0) return false;
  if (loan.interestOnly) return true;
  if (!loan.termMonths || loan.termMonths <= 0) return true;
  return monthsDiff < loan.termMonths;
};

// Helper function để format số tiền cho biểu đồ (chia cho 1 triệu)
const formatChartAmount = (value: number): string => {
  return (value / 1000000).toFixed(1) + 'M';
};

const Statistics: React.FC<StatisticsProps> = ({ loans, creditCards, fixedExpenses, incomes, investments }) => {
  const { formatAmount, isHidden } = useAmountVisibility();
  const chartHidden = isHidden('stats-total-income') || isHidden('stats-total-expenses') || isHidden('stats-balance');
  const [selectedMonth, setSelectedMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  // Chuyển tháng trước/sau
  const changeMonth = (direction: 'prev' | 'next') => {
    setSelectedMonth(prev => {
      const newDate = new Date(prev);
      if (direction === 'prev') {
        newDate.setMonth(newDate.getMonth() - 1);
      } else {
        newDate.setMonth(newDate.getMonth() + 1);
      }
      return newDate;
    });
  };

  // Tính toán thống kê cho tháng được chọn
  const monthlyStats = useMemo(() => {
    const year = selectedMonth.getFullYear();
    const month = selectedMonth.getMonth();
    
    // Thu nhập trong tháng (bao gồm rút tiền đầu tư)
    const incomePayments = incomes.flatMap(income => 
      income.payments.filter(p => isPaymentInMonth(p.date, year, month))
    );
    const totalIncomeFromIncomes = incomePayments.reduce((sum, p) => sum + p.amount, 0);
    
    // Đầu tư: Rút tiền = thu nhập, Nạp tiền = chi tiêu
    const depositInvestments = investments.filter(inv => 
      inv.type === InvestmentType.DEPOSIT && 
      inv.status === LoanStatus.ACTIVE &&
      isPaymentInMonth(inv.date, year, month)
    );
    const totalDepositInvestments = depositInvestments.reduce((sum, inv) => sum + inv.amount, 0);
    
    const withdrawInvestments = investments.filter(inv => 
      inv.type === InvestmentType.WITHDRAW && 
      inv.status === LoanStatus.ACTIVE &&
      isPaymentInMonth(inv.date, year, month)
    );
    const totalWithdrawInvestments = withdrawInvestments.reduce((sum, inv) => sum + inv.amount, 0);
    
    // Tổng thu nhập (bao gồm rút tiền đầu tư)
    const totalIncome = totalIncomeFromIncomes + totalWithdrawInvestments;

    // Chi tiêu từ khoản vay ngân hàng - tính theo monthlyPayment (số tiền trả góp hàng tháng)
    // Tính tất cả các khoản vay đang active trong tháng, dù đã trả hay chưa
    let totalLoanPayments = 0;
    const loanPayments: Payment[] = [];
    loans
      .filter(loan => (loan.type === LoanType.BANK || loan.type === LoanType.APP) && loan.monthlyPayment > 0)
      .forEach(loan => {
        // Kiểm tra xem khoản vay có đang active trong tháng này không
        if (isLoanActiveInMonth(loan, year, month)) {
          // Tính monthlyPayment cho tất cả các khoản vay active trong tháng
          totalLoanPayments += loan.monthlyPayment;
          // Lưu thông tin để hiển thị chi tiết (tạo payment giả để hiển thị)
          loanPayments.push({
            id: `loan-${loan.id}-${year}-${month}`,
            date: new Date(year, month, loan.monthlyDueDate).toISOString(),
            amount: loan.monthlyPayment,
            note: `Trả góp hàng tháng - ${loan.name}`
          });
        }
      });

    // Chi tiêu từ thẻ tín dụng
    const cardPayments = creditCards.flatMap(card =>
      card.payments.filter(p => {
        const isBorrow = p.id.startsWith('borrow-') || (p.note && p.note.includes('Vay thêm'));
        if (isBorrow) return false;
        return isPaymentInMonth(p.date, year, month);
      })
    );
    const totalCardPayments = cardPayments.reduce((sum, p) => sum + p.amount, 0);

    // Chi tiêu cố định
    const expensePayments = fixedExpenses.flatMap(expense =>
      expense.payments.filter(p => isPaymentInMonth(p.date, year, month))
    );
    const totalExpensePayments = expensePayments.reduce((sum, p) => sum + p.amount, 0);

    // Tổng chi tiêu (bao gồm nạp tiền đầu tư)
    const totalExpenses = totalLoanPayments + totalCardPayments + totalExpensePayments + totalDepositInvestments;

    // Số dư
    const balance = totalIncome - totalExpenses;

    // Chi tiết theo loại
    const expensesByType = [
      { name: 'Khoản vay', value: totalLoanPayments, color: '#3B82F6' },
      { name: 'Thẻ tín dụng', value: totalCardPayments, color: '#8B5CF6' },
      { name: 'Chi tiêu cố định', value: totalExpensePayments, color: '#F59E0B' },
      { name: 'Đầu tư (Nạp tiền)', value: totalDepositInvestments, color: '#10B981' }
    ].filter(item => item.value > 0);

    return {
      totalIncome,
      totalExpenses,
      balance,
      expensesByType,
      totalLoanPayments,
      totalCardPayments,
      totalExpensePayments,
      totalDepositInvestments,
      totalWithdrawInvestments,
      depositInvestments,
      withdrawInvestments,
      incomePayments,
      loanPayments,
      cardPayments,
      expensePayments
    };
  }, [loans, creditCards, fixedExpenses, incomes, investments, selectedMonth]);

  // Tính toán thống kê 6 tháng gần nhất
  const last6MonthsStats = useMemo(() => {
    const stats: Array<{
      month: string;
      income: number;
      expenses: number;
      balance: number;
    }> = [];

    for (let i = 5; i >= 0; i--) {
      const date = new Date(selectedMonth);
      date.setMonth(date.getMonth() - i);
      const year = date.getFullYear();
      const month = date.getMonth();

      // Thu nhập (bao gồm rút tiền đầu tư)
      const incomePayments = incomes.flatMap(income =>
        income.payments.filter(p => isPaymentInMonth(p.date, year, month))
      );
      const incomeFromIncomes = incomePayments.reduce((sum, p) => sum + p.amount, 0);
      
      // Đầu tư: Rút tiền = thu nhập
      const withdrawInvestments = investments.filter(inv => 
        inv.type === InvestmentType.WITHDRAW && 
        inv.status === LoanStatus.ACTIVE &&
        isPaymentInMonth(inv.date, year, month)
      );
      const incomeFromWithdraw = withdrawInvestments.reduce((sum, inv) => sum + inv.amount, 0);
      const income = incomeFromIncomes + incomeFromWithdraw;

      // Chi tiêu
      // Khoản vay ngân hàng - tính theo monthlyPayment cho tất cả khoản vay active trong tháng
      let loanExpenses = 0;
      loans
        .filter(loan => (loan.type === LoanType.BANK || loan.type === LoanType.APP) && loan.monthlyPayment > 0)
        .forEach(loan => {
          // Tính monthlyPayment cho tất cả các khoản vay active trong tháng
          if (isLoanActiveInMonth(loan, year, month)) {
            loanExpenses += loan.monthlyPayment;
          }
        });
      
      const cardPayments = creditCards.flatMap(card =>
        card.payments.filter(p => {
          const isBorrow = p.id.startsWith('borrow-') || (p.note && p.note.includes('Vay thêm'));
          if (isBorrow) return false;
          return isPaymentInMonth(p.date, year, month);
        })
      );
      const expensePayments = fixedExpenses.flatMap(expense =>
        expense.payments.filter(p => isPaymentInMonth(p.date, year, month))
      );
      
      // Đầu tư: Nạp tiền = chi tiêu
      const depositInvestments = investments.filter(inv => 
        inv.type === InvestmentType.DEPOSIT && 
        inv.status === LoanStatus.ACTIVE &&
        isPaymentInMonth(inv.date, year, month)
      );
      const expensesFromDeposit = depositInvestments.reduce((sum, inv) => sum + inv.amount, 0);

      const expenses = loanExpenses +
        cardPayments.reduce((sum, p) => sum + p.amount, 0) +
        expensePayments.reduce((sum, p) => sum + p.amount, 0) +
        expensesFromDeposit;

      stats.push({
        month: date.toLocaleDateString('vi-VN', { month: 'short', year: 'numeric' }),
        income,
        expenses,
        balance: income - expenses
      });
    }

    return stats;
  }, [loans, creditCards, fixedExpenses, incomes, investments, selectedMonth]);

  const monthLabel = selectedMonth.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header với chọn tháng */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Calendar className="text-blue-600" size={24} />
            Thống kê chi tiêu & thu nhập
          </h2>
        </div>
        <div className="flex items-center justify-center gap-4">
          <button
            onClick={() => changeMonth('prev')}
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
            title="Tháng trước"
          >
            <ArrowLeft size={20} className="text-slate-600" />
          </button>
          <div className="text-xl font-semibold text-slate-800 min-w-[200px] text-center">
            {monthLabel}
          </div>
          <button
            onClick={() => changeMonth('next')}
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
            title="Tháng sau"
          >
            <ArrowRight size={20} className="text-slate-600" />
          </button>
        </div>
      </div>

      {/* Tổng quan tháng */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-emerald-50 to-emerald-100 p-6 rounded-xl shadow-sm border border-emerald-200">
          <div className="flex items-center gap-3 mb-2">
            <TrendingUp className="text-emerald-600" size={24} />
            <h3 className="text-lg font-semibold text-slate-800">Tổng thu nhập</h3>
          </div>
          <p className="text-3xl font-bold text-emerald-600">
            <Amount value={monthlyStats.totalIncome} id="stats-total-income" />
          </p>
          <p className="text-sm text-slate-600 mt-2">
            {monthlyStats.incomePayments.length + monthlyStats.withdrawInvestments.length} giao dịch
          </p>
        </div>

        <div className="bg-gradient-to-br from-red-50 to-red-100 p-6 rounded-xl shadow-sm border border-red-200">
          <div className="flex items-center gap-3 mb-2">
            <TrendingDown className="text-red-600" size={24} />
            <h3 className="text-lg font-semibold text-slate-800">Tổng chi tiêu</h3>
          </div>
          <p className="text-3xl font-bold text-red-600">
            <Amount value={monthlyStats.totalExpenses} id="stats-total-expenses" />
          </p>
          <p className="text-sm text-slate-600 mt-2">
            {monthlyStats.loanPayments.length + monthlyStats.cardPayments.length + monthlyStats.expensePayments.length + monthlyStats.depositInvestments.length} giao dịch
          </p>
        </div>

        <div className={`bg-gradient-to-br p-6 rounded-xl shadow-sm border ${
          monthlyStats.balance >= 0
            ? 'from-emerald-50 to-emerald-100 border-emerald-200'
            : 'from-red-50 to-red-100 border-red-200'
        }`}>
          <div className="flex items-center gap-3 mb-2">
            <DollarSign className={monthlyStats.balance >= 0 ? 'text-emerald-600' : 'text-red-600'} size={24} />
            <h3 className="text-lg font-semibold text-slate-800">Số dư</h3>
          </div>
          <p className={`text-3xl font-bold ${monthlyStats.balance >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            <Amount value={Math.abs(monthlyStats.balance)} id="stats-balance" />
          </p>
          <p className={`text-sm mt-2 ${monthlyStats.balance >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
            {monthlyStats.balance >= 0 ? 'Dư' : 'Thiếu'}
          </p>
        </div>
      </div>

      {/* Biểu đồ phân bổ chi tiêu */}
      {monthlyStats.expensesByType.length > 0 && (
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
          <h3 className="text-lg font-semibold text-slate-800 mb-4">Phân bổ chi tiêu</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={monthlyStats.expensesByType}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {monthlyStats.expensesByType.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number) => formatChartAmount(value)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-col justify-center gap-4">
              {monthlyStats.expensesByType.map((item, index) => (
                <div key={index} className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-lg">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-4 h-4 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-medium text-slate-800">{item.name}</span>
                  </div>
                  <span className="font-bold text-slate-900">
                    <Amount value={item.value} id={`stats-expense-${index}`} />
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Biểu đồ xu hướng 6 tháng */}
      <div className="cashflow-race-track bg-white p-6 rounded-xl shadow-sm border border-slate-100">
        <div className="cashflow-track-header">
          <div>
            <p className="cashflow-track-kicker">CASH FLOW CIRCUIT / 06 LAPS</p>
            <h3>Đường đua dòng tiền</h3>
            <p className="cashflow-track-description">6 tháng đến {monthLabel}. Thu–chi theo giao dịch, riêng khoản vay theo kỳ thanh toán dự kiến.</p>
          </div>
          <span className="cashflow-track-flag" aria-hidden="true" />
        </div>
        <div className="cashflow-track-legend" aria-hidden="true">
          <span><i className="track-key-income" /> Thu nhập</span>
          <span><i className="track-key-expenses" /> Chi tiêu</span>
          <span><i className="track-key-balance" /> Số dư</span>
        </div>
        {chartHidden ? (
          <div className="cashflow-track-hidden">Hiển thị thu nhập, chi tiêu và số dư để xem biểu đồ.</div>
        ) : (
          <>
            <div className="cashflow-track-chart" aria-hidden="true">
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={last6MonthsStats} margin={{ top: 16, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke="#373a3f" strokeDasharray="4 8" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: '#b2b7bc', fontSize: 11 }} tickLine={false} axisLine={{ stroke: '#4d5155' }} />
                  <YAxis width={48} tick={{ fill: '#b2b7bc', fontSize: 11 }} tickFormatter={formatChartAmount} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(value: number) => formatAmount(value, 'stats-total-income')} labelStyle={{ color: '#f0efec' }} />
                  <Line type="monotone" dataKey="income" stroke="#79d8ad" strokeWidth={3} name="Thu nhập" dot={{ r: 4, strokeWidth: 2, fill: '#191b1f' }} activeDot={{ r: 6 }} isAnimationActive={false} />
                  <Line type="monotone" dataKey="expenses" stroke="#ff805f" strokeWidth={3} name="Chi tiêu" dot={{ r: 4, strokeWidth: 2, fill: '#191b1f' }} activeDot={{ r: 6 }} isAnimationActive={false} />
                  <Line type="monotone" dataKey="balance" stroke="#80c9f3" strokeWidth={2} strokeDasharray="6 4" name="Số dư" dot={{ r: 3, strokeWidth: 2, fill: '#191b1f' }} activeDot={{ r: 6 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <details className="cashflow-track-details">
              <summary>Xem dữ liệu từng tháng</summary>
              <div className="cashflow-track-table-wrap">
                <table>
                  <thead><tr><th>Tháng</th><th>Thu nhập</th><th>Chi tiêu</th><th>Số dư</th></tr></thead>
                  <tbody>
                    {last6MonthsStats.map(month => (
                      <tr key={month.month}>
                        <td>{month.month}</td>
                        <td>{formatAmount(month.income, 'stats-total-income')}</td>
                        <td>{formatAmount(month.expenses, 'stats-total-expenses')}</td>
                        <td>{formatAmount(month.balance, 'stats-balance')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </div>

      {/* Chi tiết theo loại */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Chi tiết thu nhập */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
          <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
            <TrendingUp className="text-emerald-600" size={20} />
            Chi tiết thu nhập
          </h3>
          {monthlyStats.incomePayments.length === 0 && monthlyStats.totalWithdrawInvestments === 0 ? (
            <p className="text-slate-500 text-center py-4">Không có giao dịch thu nhập trong tháng này</p>
          ) : (
            <div className="space-y-4">
              {incomes.map(income => {
                const payments = income.payments.filter(p => 
                  isPaymentInMonth(p.date, selectedMonth.getFullYear(), selectedMonth.getMonth())
                );
                if (payments.length === 0) return null;
                const total = payments.reduce((sum, p) => sum + p.amount, 0);
                return (
                  <div key={income.id} className="flex items-center justify-between p-3 bg-emerald-50 rounded-lg">
                    <span className="font-medium text-slate-800">{income.name}</span>
                    <span className="font-bold text-emerald-600">
                      <Amount value={total} id={`stats-income-${income.id}`} />
                    </span>
                  </div>
                );
              })}
              {monthlyStats.totalWithdrawInvestments > 0 && (
                <div>
                  <h4 className="text-sm font-semibold text-slate-600 mb-2">Đầu tư (Rút tiền)</h4>
                  <div className="space-y-2">
                    {monthlyStats.withdrawInvestments.map(investment => (
                      <div key={investment.id} className="flex items-center justify-between p-2 bg-emerald-50 rounded-lg">
                        <span className="text-sm font-medium text-slate-800">{investment.name}</span>
                        <span className="text-sm font-bold text-emerald-600">
                          <Amount value={investment.amount} id={`stats-withdraw-${investment.id}`} />
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Chi tiết chi tiêu */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
          <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
            <TrendingDown className="text-red-600" size={20} />
            Chi tiết chi tiêu
          </h3>
          <div className="space-y-4">
            {monthlyStats.totalLoanPayments > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-slate-600 mb-2">Khoản vay</h4>
                <div className="space-y-2">
                  {loans
                    .filter(loan => (loan.type === LoanType.BANK || loan.type === LoanType.APP) && loan.monthlyPayment > 0)
                    .map(loan => {
                      // Kiểm tra xem khoản vay có đang active trong tháng này không
                      if (!isLoanActiveInMonth(loan, selectedMonth.getFullYear(), selectedMonth.getMonth())) {
                        return null;
                      }
                      // Hiển thị monthlyPayment (số tiền trả góp hàng tháng) cho tất cả khoản vay active
                      return (
                        <div key={loan.id} className="flex items-center justify-between p-2 bg-blue-50 rounded-lg">
                          <span className="text-sm font-medium text-slate-800">{loan.name}</span>
                          <span className="text-sm font-bold text-blue-600">
                            <Amount value={loan.monthlyPayment} id={`stats-loan-${loan.id}`} />
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {monthlyStats.totalCardPayments > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-slate-600 mb-2">Thẻ tín dụng</h4>
                <div className="space-y-2">
                  {creditCards.map(card => {
                    const payments = card.payments.filter(p => {
                      const isBorrow = p.id.startsWith('borrow-') || (p.note && p.note.includes('Vay thêm'));
                      if (isBorrow) return false;
                      return isPaymentInMonth(p.date, selectedMonth.getFullYear(), selectedMonth.getMonth());
                    });
                    if (payments.length === 0) return null;
                    const total = payments.reduce((sum, p) => sum + p.amount, 0);
                    return (
                      <div key={card.id} className="flex items-center justify-between p-2 bg-purple-50 rounded-lg">
                        <span className="text-sm font-medium text-slate-800">{card.name}</span>
                        <span className="text-sm font-bold text-purple-600">
                          <Amount value={total} id={`stats-card-${card.id}`} />
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {monthlyStats.totalExpensePayments > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-slate-600 mb-2">Chi tiêu cố định</h4>
                <div className="space-y-2">
                  {fixedExpenses.map(expense => {
                    const payments = expense.payments.filter(p => 
                      isPaymentInMonth(p.date, selectedMonth.getFullYear(), selectedMonth.getMonth())
                    );
                    if (payments.length === 0) return null;
                    const total = payments.reduce((sum, p) => sum + p.amount, 0);
                    return (
                      <div key={expense.id} className="flex items-center justify-between p-2 bg-orange-50 rounded-lg">
                        <span className="text-sm font-medium text-slate-800">{expense.name}</span>
                        <span className="text-sm font-bold text-orange-600">
                          <Amount value={total} id={`stats-expense-${expense.id}`} />
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {monthlyStats.totalDepositInvestments > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-slate-600 mb-2">Đầu tư (Nạp tiền)</h4>
                <div className="space-y-2">
                  {monthlyStats.depositInvestments.map(investment => (
                    <div key={investment.id} className="flex items-center justify-between p-2 bg-emerald-50 rounded-lg">
                      <span className="text-sm font-medium text-slate-800">{investment.name}</span>
                      <span className="text-sm font-bold text-emerald-600">
                        <Amount value={investment.amount} id={`stats-deposit-${investment.id}`} />
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {monthlyStats.totalExpenses === 0 && (
              <p className="text-slate-500 text-center py-4">Không có giao dịch chi tiêu trong tháng này</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Statistics;
