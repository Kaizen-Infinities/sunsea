import 'package:flutter/material.dart';
import '../../../models/in_hand_balance_model.dart';
import '../../../services/auth_service.dart';
import '../../../services/dashboard_service.dart';

/// Modal bottom sheet to record Cash Handover / Money Transfer & Route Expenses (POST /handovers).
/// Supports:
/// - Scenario A: Full Money Transfer via UPI (e.g. ₹1,000 transfer, ₹0 expense)
/// - Scenario B: Split Money Transfer + Field Route Expenses (e.g. ₹700 transfer, ₹300 Petrol/Toll)
/// - Error handling for 0 balance, deduction exceeding balance, and 0/0 amounts.
/// - Fully responsive layout with zero RenderFlex overflow on small screens and when keyboard is visible.
class CashHandoverSheet extends StatefulWidget {
  final InHandBalanceModel inHandBalance;
  final Function(InHandBalanceModel updatedBalance)? onSuccess;

  const CashHandoverSheet({
    super.key,
    required this.inHandBalance,
    this.onSuccess,
  });

  static Future<void> show(
    BuildContext context, {
    required InHandBalanceModel inHandBalance,
    Function(InHandBalanceModel updatedBalance)? onSuccess,
  }) {
    return showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => CashHandoverSheet(
        inHandBalance: inHandBalance,
        onSuccess: onSuccess,
      ),
    );
  }

  @override
  State<CashHandoverSheet> createState() => _CashHandoverSheetState();
}

class _CashHandoverSheetState extends State<CashHandoverSheet> {
  final DashboardService _dashboardService = DashboardService();

  late TextEditingController _amountController;
  late TextEditingController _expenseController;
  late TextEditingController _transferredToController;
  late TextEditingController _refController;
  late TextEditingController _remarksController;
  late TextEditingController _expenseRemarksController;

  late String _selectedMode;
  late DateTime _selectedDate;
  bool _isSubmitting = false;
  String? _submitError;

  @override
  void initState() {
    super.initState();
    final inHand = widget.inHandBalance.inHandBalance;
    final initialAmtStr = inHand > 0
        ? (inHand == inHand.truncateToDouble() ? inHand.toInt().toString() : inHand.toString())
        : '0';

    _amountController = TextEditingController(text: initialAmtStr);
    _expenseController = TextEditingController();
    _transferredToController = TextEditingController(text: 'Sunsea Main Account');
    _refController = TextEditingController();
    _remarksController = TextEditingController();
    _expenseRemarksController = TextEditingController();

    _selectedMode = 'UPI';
    _selectedDate = DateTime.now();

    _amountController.addListener(_onAmountChanged);
    _expenseController.addListener(_onAmountChanged);
  }

  void _onAmountChanged() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _amountController.removeListener(_onAmountChanged);
    _expenseController.removeListener(_onAmountChanged);
    _amountController.dispose();
    _expenseController.dispose();
    _transferredToController.dispose();
    _refController.dispose();
    _remarksController.dispose();
    _expenseRemarksController.dispose();
    super.dispose();
  }

  double get _currentTransferAmount =>
      double.tryParse(_amountController.text.replaceAll(',', '').trim()) ?? 0.0;

  double get _currentExpenseAmount =>
      double.tryParse(_expenseController.text.replaceAll(',', '').trim()) ?? 0.0;

  double get _totalDeduction => _currentTransferAmount + _currentExpenseAmount;

  double get _remainingInHand => widget.inHandBalance.inHandBalance - _totalDeduction;

  bool get _isOverDeducted => _totalDeduction > widget.inHandBalance.inHandBalance;

  void _applyFullTransfer() {
    final inHand = widget.inHandBalance.inHandBalance;
    final amtStr = inHand == inHand.truncateToDouble() ? inHand.toInt().toString() : inHand.toString();
    setState(() {
      _amountController.text = amtStr;
      _expenseController.text = '';
      _expenseRemarksController.text = '';
      _submitError = null;
    });
  }

  void _applySplitTransfer() {
    final inHand = widget.inHandBalance.inHandBalance;
    if (inHand <= 0) return;

    // Standard 70% transfer / 30% route expenses split
    final expensePart = (inHand * 0.3).roundToDouble();
    final transferPart = inHand - expensePart;

    setState(() {
      _amountController.text = transferPart == transferPart.truncateToDouble()
          ? transferPart.toInt().toString()
          : transferPart.toString();
      _expenseController.text = expensePart == expensePart.truncateToDouble()
          ? expensePart.toInt().toString()
          : expensePart.toString();
      if (_expenseRemarksController.text.trim().isEmpty) {
        _expenseRemarksController.text = 'Bike Petrol & Toll';
      }
      _submitError = null;
    });
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _selectedDate,
      firstDate: DateTime(2025, 1, 1),
      lastDate: DateTime(2030, 12, 31),
    );
    if (picked != null) {
      setState(() => _selectedDate = picked);
    }
  }

  String _formatDate(DateTime dt) {
    return '${dt.year}-${dt.month.toString().padLeft(2, '0')}-${dt.day.toString().padLeft(2, '0')}';
  }

  Future<void> _handleSubmit() async {
    final inHand = widget.inHandBalance.inHandBalance;

    // Client-side validations matching server requirements
    if (inHand <= 0) {
      setState(() => _submitError =
          'Cannot record transfer or expense. Current in-hand cash balance is ₹0.00');
      return;
    }

    if (_currentTransferAmount <= 0 && _currentExpenseAmount <= 0) {
      setState(() => _submitError =
          'Please enter either a Transfer Amount or an Expense Amount greater than 0');
      return;
    }

    if (_isOverDeducted) {
      setState(() => _submitError =
          'Total deduction (${InHandBalanceModel.formatCurrency(_totalDeduction)}) exceeds available in-hand cash balance (${InHandBalanceModel.formatCurrency(inHand)})');
      return;
    }

    if (_transferredToController.text.trim().isEmpty) {
      setState(() => _submitError = 'Please specify who the cash was transferred to.');
      return;
    }

    if (_currentExpenseAmount > 0 && _expenseRemarksController.text.trim().isEmpty) {
      setState(() => _submitError = 'Please enter route expense remarks (e.g. Bike Petrol & Toll).');
      return;
    }

    setState(() {
      _isSubmitting = true;
      _submitError = null;
    });

    final repId = widget.inHandBalance.repId.isNotEmpty
        ? widget.inHandBalance.repId
        : (AuthService.currentLoggedInUser?.salesRepId ?? '');

    try {
      final dateStr = _formatDate(_selectedDate);
      final response = await _dashboardService.recordHandover(
        repId: repId,
        amount: _currentTransferAmount,
        expenseAmount: _currentExpenseAmount,
        date: dateStr,
        transferredTo: _transferredToController.text.trim(),
        paymentMode: _selectedMode,
        referenceNo: _refController.text.trim().isNotEmpty ? _refController.text.trim() : null,
        remarks: _remarksController.text.trim().isNotEmpty ? _remarksController.text.trim() : null,
        expenseRemarks: _expenseRemarksController.text.trim().isNotEmpty
            ? _expenseRemarksController.text.trim()
            : null,
      );

      if (!mounted) return;

      final successMsg = (response != null && response['message'] is String)
          ? response['message'] as String
          : 'Successfully recorded transfer of ${InHandBalanceModel.formatCurrency(_currentTransferAmount)}. Closing balance: ${InHandBalanceModel.formatCurrency(_remainingInHand)}';

      // Parse and construct updated InHandBalanceModel
      InHandBalanceModel updatedModel;
      if (response != null && response['balance'] is Map<String, dynamic>) {
        updatedModel = InHandBalanceModel.fromApiJson(response['balance'] as Map<String, dynamic>);
      } else {
        final newHandedOver = widget.inHandBalance.totalHandedOver + _totalDeduction;
        final newInHand = widget.inHandBalance.inHandBalance - _totalDeduction;
        updatedModel = InHandBalanceModel(
          repId: widget.inHandBalance.repId,
          repCode: widget.inHandBalance.repCode,
          fullName: widget.inHandBalance.fullName,
          empCode: widget.inHandBalance.empCode,
          ledgerId: widget.inHandBalance.ledgerId,
          totalCollected: widget.inHandBalance.totalCollected,
          totalHandedOver: newHandedOver,
          inHandBalance: newInHand < 0 ? 0.0 : newInHand,
          recentHandovers: widget.inHandBalance.recentHandovers,
          totalVisits: widget.inHandBalance.totalVisits,
          pendingRemindersCount: widget.inHandBalance.pendingRemindersCount,
          nextReminderDate: widget.inHandBalance.nextReminderDate,
        );
      }

      Navigator.pop(context);

      widget.onSuccess?.call(updatedModel);

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: const Color(0xFF16A34A),
          behavior: SnackBarBehavior.floating,
          content: Row(
            children: [
              const Icon(Icons.check_circle_rounded, color: Colors.white, size: 20),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  successMsg,
                  style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
                ),
              ),
            ],
          ),
          duration: const Duration(seconds: 4),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isSubmitting = false;
        _submitError = e
            .toString()
            .replaceFirst('ApiException: ', '')
            .replaceFirst('Exception: ', '');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final mediaQuery = MediaQuery.of(context);
    final bottomInset = mediaQuery.viewInsets.bottom;
    final bottomSafePadding =
        bottomInset > 0 ? 14.0 : mediaQuery.viewPadding.bottom + 16.0;
    final screenHeight = mediaQuery.size.height;

    return AnimatedPadding(
      padding: EdgeInsets.only(bottom: bottomInset),
      duration: const Duration(milliseconds: 180),
      curve: Curves.easeOut,
      child: Container(
        constraints: BoxConstraints(maxHeight: screenHeight * 0.90),
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // ── 1. Top Pinned Header ──
            Container(
              padding: const EdgeInsets.fromLTRB(18, 12, 14, 10),
              decoration: const BoxDecoration(
                border: Border(bottom: BorderSide(color: Color(0xFFF1F5F9), width: 1.2)),
              ),
              child: Column(
                children: [
                  // Center drag pill
                  Center(
                    child: Container(
                      width: 38,
                      height: 4.5,
                      decoration: BoxDecoration(
                        color: const Color(0xFFCBD5E1),
                        borderRadius: BorderRadius.circular(2.5),
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                  // Title and Close Icon Row
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
                      Container(
                        width: 38,
                        height: 38,
                        decoration: BoxDecoration(
                          color: const Color(0xFFEFF6FF),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: const Icon(
                          Icons.currency_exchange_rounded,
                          color: Color(0xFF1D4ED8),
                          size: 20,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Transfer Cash & Expenses',
                              style: TextStyle(
                                fontSize: 16.5,
                                fontWeight: FontWeight.bold,
                                color: Color(0xFF0F172A),
                                letterSpacing: -0.3,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            const SizedBox(height: 1),
                            Text(
                              '${widget.inHandBalance.fullName.toUpperCase()} (${widget.inHandBalance.repCode}) • POST /handovers',
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: Color(0xFF64748B),
                                fontWeight: FontWeight.w500,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close_rounded, size: 22, color: Color(0xFF64748B)),
                        visualDensity: VisualDensity.compact,
                        padding: EdgeInsets.zero,
                        constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
                        onPressed: _isSubmitting ? null : () => Navigator.pop(context),
                      ),
                    ],
                  ),
                ],
              ),
            ),

            // ── 2. Scrollable Body Content ──
            Flexible(
              child: SingleChildScrollView(
                keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                padding: const EdgeInsets.fromLTRB(18, 14, 18, 20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Error Banner
                    if (_submitError != null) ...[
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFEE2E2),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: const Color(0xFFFCA5A5)),
                        ),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Icon(Icons.error_outline_rounded, color: Color(0xFFDC2626), size: 18),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                _submitError!,
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: Color(0xFF991B1B),
                                  height: 1.3,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 12),
                    ],

                    // Available In-Hand Cash Banner (Responsive with FittedBox)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          colors: [Color(0xFFEFF6FF), Color(0xFFDBEAFE)],
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: const Color(0xFFBFDBFE)),
                      ),
                      child: Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(5),
                            decoration: const BoxDecoration(
                              color: Colors.white,
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.account_balance_wallet_rounded,
                              color: Color(0xFF1D4ED8),
                              size: 15,
                            ),
                          ),
                          const SizedBox(width: 8),
                          const Expanded(
                            child: Text(
                              'Available In-Hand Cash',
                              style: TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w600,
                                color: Color(0xFF1E40AF),
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          const SizedBox(width: 8),
                          FittedBox(
                            fit: BoxFit.scaleDown,
                            alignment: Alignment.centerRight,
                            child: Text(
                              widget.inHandBalance.formattedInHand,
                              style: const TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.w900,
                                color: Color(0xFF1E3A8A),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),

                    const SizedBox(height: 12),

                    // Quick Preset Chips (Wrap prevents horizontal overflow on narrow screens)
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        ActionChip(
                          avatar: const Icon(Icons.check_circle_outline, size: 14, color: Color(0xFF1D4ED8)),
                          label: const Text('Full Transfer (100%)', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.bold)),
                          backgroundColor: const Color(0xFFEFF6FF),
                          side: const BorderSide(color: Color(0xFFBFDBFE)),
                          padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                          onPressed: _isSubmitting ? null : _applyFullTransfer,
                        ),
                        ActionChip(
                          avatar: const Icon(Icons.call_split_rounded, size: 14, color: Color(0xFFEA580C)),
                          label: const Text('Split + Expense', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.bold)),
                          backgroundColor: const Color(0xFFFFF7ED),
                          side: const BorderSide(color: Color(0xFFFED7AA)),
                          padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                          onPressed: _isSubmitting ? null : _applySplitTransfer,
                        ),
                      ],
                    ),

                    const SizedBox(height: 12),

                    // Date Selector Row
                    InkWell(
                      onTap: _isSubmitting ? null : _pickDate,
                      borderRadius: BorderRadius.circular(10),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF8FAFC),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: const Color(0xFFE2E8F0)),
                        ),
                        child: Row(
                          children: [
                            const Icon(Icons.calendar_today_rounded, size: 15, color: Color(0xFF1D4ED8)),
                            const SizedBox(width: 8),
                            const Text('Date: ', style: TextStyle(fontSize: 12.5, color: Color(0xFF64748B))),
                            Expanded(
                              child: Text(
                                _formatDate(_selectedDate),
                                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            const Text('Change', style: TextStyle(fontSize: 12, color: Color(0xFF1D4ED8), fontWeight: FontWeight.w600)),
                          ],
                        ),
                      ),
                    ),

                    const SizedBox(height: 12),

                    // Transfer Amount Input
                    const Text(
                      'Transfer Amount (₹) *',
                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Color(0xFF1E293B)),
                    ),
                    const SizedBox(height: 5),
                    TextField(
                      controller: _amountController,
                      enabled: !_isSubmitting,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                      decoration: InputDecoration(
                        prefixIcon: const Icon(Icons.currency_rupee, size: 18, color: Color(0xFF1D4ED8)),
                        hintText: '0.00',
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        isDense: true,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(10),
                          borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                        ),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
                      ),
                    ),

                    const SizedBox(height: 12),

                    Row(
                      children: const [
                        Text(
                          'Route Expense Amount (₹)',
                          style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Color(0xFF1E293B)),
                        ),
                        SizedBox(width: 4),
                        Flexible(
                          child: Text(
                            '(Petrol, Food, Toll)',
                            style: TextStyle(fontSize: 11.5, color: Color(0xFF64748B)),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 5),
                    TextField(
                      controller: _expenseController,
                      enabled: !_isSubmitting,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                      decoration: InputDecoration(
                        prefixIcon: const Icon(Icons.local_gas_station_rounded, size: 18, color: Color(0xFFEA580C)),
                        hintText: 'e.g. 300 (Optional)',
                        hintStyle: const TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        isDense: true,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(10),
                          borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                        ),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
                      ),
                    ),

                    // Conditional Expense Remarks
                    if (_currentExpenseAmount > 0) ...[
                      const SizedBox(height: 10),
                      const Text(
                        'Expense Remarks / Details *',
                        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFFEA580C)),
                      ),
                      const SizedBox(height: 5),
                      TextField(
                        controller: _expenseRemarksController,
                        enabled: !_isSubmitting,
                        style: const TextStyle(fontSize: 13),
                        decoration: InputDecoration(
                          prefixIcon: const Icon(Icons.notes_rounded, size: 17, color: Color(0xFFEA580C)),
                          hintText: 'e.g. Bike Petrol & Toll ₹300',
                          hintStyle: const TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
                          filled: true,
                          fillColor: const Color(0xFFFFFBEB),
                          isDense: true,
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(10),
                            borderSide: const BorderSide(color: Color(0xFFFDE68A)),
                          ),
                          contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        ),
                      ),
                    ],

                    const SizedBox(height: 12),

                    // Transferred To Input
                    const Text(
                      'Transferred To *',
                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Color(0xFF1E293B)),
                    ),
                    const SizedBox(height: 5),
                    TextField(
                      controller: _transferredToController,
                      enabled: !_isSubmitting,
                      style: const TextStyle(fontSize: 13.5),
                      decoration: InputDecoration(
                        prefixIcon: const Icon(Icons.account_balance_rounded, size: 17, color: Color(0xFF64748B)),
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        isDense: true,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(10),
                          borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                        ),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
                      ),
                    ),

                    const SizedBox(height: 12),

                    // Payment Mode Dropdown
                    const Text(
                      'Payment Mode *',
                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Color(0xFF1E293B)),
                    ),
                    const SizedBox(height: 5),
                    DropdownButtonFormField<String>(
                      isExpanded: true,
                      initialValue: _selectedMode,
                      items: const [
                        DropdownMenuItem(value: 'UPI', child: Text('UPI (Google Pay / PhonePe)')),
                        DropdownMenuItem(value: 'Cash', child: Text('Cash Handover')),
                        DropdownMenuItem(value: 'Bank Transfer', child: Text('Bank Transfer (NEFT/IMPS)')),
                        DropdownMenuItem(value: 'Cheque', child: Text('Cheque Deposit')),
                      ],
                      onChanged: _isSubmitting ? null : (v) => setState(() => _selectedMode = v ?? 'UPI'),
                      decoration: InputDecoration(
                        prefixIcon: const Icon(Icons.payment_rounded, size: 17, color: Color(0xFF64748B)),
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        isDense: true,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(10),
                          borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                        ),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      ),
                    ),

                    const SizedBox(height: 12),

                    // Reference / UTR No
                    const Text(
                      'Reference No. / UTR No. (Optional)',
                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Color(0xFF1E293B)),
                    ),
                    const SizedBox(height: 5),
                    TextField(
                      controller: _refController,
                      enabled: !_isSubmitting,
                      style: const TextStyle(fontSize: 13),
                      decoration: InputDecoration(
                        prefixIcon: const Icon(Icons.tag_rounded, size: 17, color: Color(0xFF64748B)),
                        hintText: 'e.g. UPI42891028374 or Cheque No.',
                        hintStyle: const TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        isDense: true,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(10),
                          borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                        ),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      ),
                    ),

                    const SizedBox(height: 12),

                    // Transfer Remarks
                    const Text(
                      'Transfer Remarks / Notes (Optional)',
                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Color(0xFF1E293B)),
                    ),
                    const SizedBox(height: 5),
                    TextField(
                      controller: _remarksController,
                      enabled: !_isSubmitting,
                      style: const TextStyle(fontSize: 13),
                      decoration: InputDecoration(
                        prefixIcon: const Icon(Icons.comment_outlined, size: 17, color: Color(0xFF64748B)),
                        hintText: 'e.g. Google Pay UTR 42891028374 to Sunsea Main Account',
                        hintStyle: const TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        isDense: true,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(10),
                          borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                        ),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      ),
                    ),

                    const SizedBox(height: 16),

                    // ── 3. Live Deduction Breakdown Card (Responsive Rows with FittedBox) ──
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 11),
                      decoration: BoxDecoration(
                        color: _isOverDeducted ? const Color(0xFFFEF2F2) : const Color(0xFFF8FAFC),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(
                          color: _isOverDeducted ? const Color(0xFFFCA5A5) : const Color(0xFFE2E8F0),
                        ),
                      ),
                      child: Column(
                        children: [
                          Row(
                            children: [
                              const Expanded(
                                child: Text('Transfer Amount:', style: TextStyle(fontSize: 12, color: Color(0xFF64748B))),
                              ),
                              FittedBox(
                                fit: BoxFit.scaleDown,
                                alignment: Alignment.centerRight,
                                child: Text(
                                  InHandBalanceModel.formatCurrency(_currentTransferAmount),
                                  style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.bold, color: Color(0xFF1E293B)),
                                ),
                              ),
                            ],
                          ),
                          if (_currentExpenseAmount > 0) ...[
                            const SizedBox(height: 5),
                            Row(
                              children: [
                                const Expanded(
                                  child: Text('Route Expenses:', style: TextStyle(fontSize: 12, color: Color(0xFFEA580C))),
                                ),
                                FittedBox(
                                  fit: BoxFit.scaleDown,
                                  alignment: Alignment.centerRight,
                                  child: Text(
                                    InHandBalanceModel.formatCurrency(_currentExpenseAmount),
                                    style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.bold, color: Color(0xFFEA580C)),
                                  ),
                                ),
                              ],
                            ),
                          ],
                          const Divider(height: 14),
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  'Closing In-Hand Balance:',
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.bold,
                                    color: _isOverDeducted ? const Color(0xFFDC2626) : const Color(0xFF15803D),
                                  ),
                                ),
                              ),
                              FittedBox(
                                fit: BoxFit.scaleDown,
                                alignment: Alignment.centerRight,
                                child: Text(
                                  InHandBalanceModel.formatCurrency(_remainingInHand < 0 ? 0.0 : _remainingInHand),
                                  style: TextStyle(
                                    fontSize: 14.5,
                                    fontWeight: FontWeight.w900,
                                    color: _isOverDeducted ? const Color(0xFFDC2626) : const Color(0xFF15803D),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),

            // ── 4. Bottom Pinned Action Bar ──
            Container(
              padding: EdgeInsets.fromLTRB(18, 12, 18, bottomSafePadding),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: Color(0xFFF1F5F9), width: 1.2)),
              ),
              child: SizedBox(
                width: double.infinity,
                height: 46,
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFF1D4ED8),
                    disabledBackgroundColor: const Color(0xFF93C5FD),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    elevation: 0,
                  ),
                  onPressed: _isSubmitting || _isOverDeducted ? null : _handleSubmit,
                  child: _isSubmitting
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(strokeWidth: 2.2, color: Colors.white),
                        )
                      : Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: const [
                            Icon(Icons.check_circle_rounded, color: Colors.white, size: 18),
                            SizedBox(width: 8),
                            Text(
                              'Record Handover & Transfer',
                              style: TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.bold,
                                color: Colors.white,
                              ),
                            ),
                          ],
                        ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
