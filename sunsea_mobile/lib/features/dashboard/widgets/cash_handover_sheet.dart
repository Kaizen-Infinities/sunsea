import 'package:flutter/material.dart';
import '../../../core/constants/api_constants.dart';
import '../../../models/in_hand_balance_model.dart';
import '../../../services/auth_service.dart';
import '../../../services/dashboard_service.dart';

/// Modal bottom sheet to record Cash Handover / Money Transfer & Route Expenses (POST /handovers).
/// Supports:
/// - Scenario A: Full Money Transfer via UPI (e.g. ₹1,000 transfer, ₹0 expense)
/// - Scenario B: Split Money Transfer + Field Route Expenses (e.g. ₹700 transfer, ₹300 Petrol/Toll)
/// - Scenario C: Pending Cheque Handover — select one or more pending cheques to hand over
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

  // Cheque selection state
  final Set<String> _selectedChequeIds = {};

  bool get _isChequeMode => _selectedMode == 'Cheque';

  double get _selectedChequesTotal =>
      widget.inHandBalance.pendingCheques
          .where((c) => _selectedChequeIds.contains(c.id))
          .fold(0.0, (s, c) => s + c.collectedAmount);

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

  double get _currentTransferAmount {
    if (_isChequeMode) return 0.0;
    return double.tryParse(_amountController.text.replaceAll(',', '').trim()) ?? 0.0;
  }

  double get _currentExpenseAmount =>
      double.tryParse(_expenseController.text.replaceAll(',', '').trim()) ?? 0.0;

  double get _totalDeduction => _currentTransferAmount + _currentExpenseAmount;

  double get _remainingInHand => widget.inHandBalance.inHandBalance - _totalDeduction;

  bool get _isOverDeducted =>
      !_isChequeMode && _totalDeduction > widget.inHandBalance.inHandBalance;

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

  /// Builds a full image URL from a potentially relative cheque photo URL.
  /// If the url starts with 'http', use as-is. Otherwise prefix with the server origin.
  String _buildImageUrl(String url) {
    if (url.startsWith('http')) return url;
    // Strip '/api' suffix from base URL to get server origin for static files
    final base = ApiConstants.baseUrl;
    final origin = base.endsWith('/api') ? base.substring(0, base.length - 4) : base;
    final path = url.startsWith('/') ? url : '/$url';
    return '$origin$path';
  }

  void _showChequePhotoDialog(String photoUrl) {
    final fullUrl = _buildImageUrl(photoUrl);
    showDialog(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: Colors.black87,
        insetPadding: const EdgeInsets.all(16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Header row with close button
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 4, 4),
              child: Row(
                children: [
                  const Expanded(
                    child: Text(
                      'Cheque Photo',
                      style: TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.bold,
                        fontSize: 14,
                      ),
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.close_rounded, color: Colors.white70, size: 20),
                    visualDensity: VisualDensity.compact,
                    padding: EdgeInsets.zero,
                    constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
                    onPressed: () => Navigator.of(ctx).pop(),
                  ),
                ],
              ),
            ),
            // Interactive image viewer
            ConstrainedBox(
              constraints: BoxConstraints(
                maxHeight: MediaQuery.of(context).size.height * 0.65,
              ),
              child: InteractiveViewer(
                child: Image.network(
                  fullUrl,
                  fit: BoxFit.contain,
                  loadingBuilder: (context, child, loadingProgress) {
                    if (loadingProgress == null) return child;
                    return SizedBox(
                      height: 200,
                      child: Center(
                        child: CircularProgressIndicator(
                          value: loadingProgress.expectedTotalBytes != null
                              ? loadingProgress.cumulativeBytesLoaded /
                                  loadingProgress.expectedTotalBytes!
                              : null,
                          color: const Color(0xFFD97706),
                          strokeWidth: 2.5,
                        ),
                      ),
                    );
                  },
                  errorBuilder: (context, error, stackTrace) => const SizedBox(
                    height: 120,
                    child: Center(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.broken_image_rounded, color: Colors.white38, size: 40),
                          SizedBox(height: 8),
                          Text(
                            'Could not load image',
                            style: TextStyle(color: Colors.white54, fontSize: 13),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
  }

  Future<void> _handleSubmit() async {
    final inHand = widget.inHandBalance.inHandBalance;

    if (_isChequeMode) {
      // Cheque mode validations
      if (_selectedChequeIds.isEmpty && _currentExpenseAmount <= 0) {
        setState(() => _submitError =
            'Please select at least one Pending Cheque to hand over');
        return;
      }

      if (_selectedChequeIds.isNotEmpty && _transferredToController.text.trim().isEmpty) {
        setState(() => _submitError =
            'Please enter recipient / target account for cheque handover');
        return;
      }

      if (_currentExpenseAmount > 0 && _expenseRemarksController.text.trim().isEmpty) {
        setState(() => _submitError = 'Please enter route expense remarks (e.g. Bike Petrol & Toll).');
        return;
      }
    } else {
      // Non-cheque mode validations (original logic)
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
        chequeEntryIds: _isChequeMode ? _selectedChequeIds.toList() : const [],
      );

      if (!mounted) return;

      final successMsg = (response != null && response['message'] is String)
          ? response['message'] as String
          : _isChequeMode
              ? 'Successfully recorded cheque handover for ${_selectedChequeIds.length} cheque(s) totalling ${InHandBalanceModel.formatCurrency(_selectedChequesTotal)}.'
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
          cashAmount: widget.inHandBalance.cashAmount,
          cashCount: widget.inHandBalance.cashCount,
          upiAmount: widget.inHandBalance.upiAmount,
          upiCount: widget.inHandBalance.upiCount,
          chequeAmount: widget.inHandBalance.chequeAmount,
          chequeCount: widget.inHandBalance.chequeCount,
          pendingCheques: widget.inHandBalance.pendingCheques,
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

  /// Builds the pending cheque selection list shown when payment mode is 'Cheque'.
  Widget _buildPendingChequeList() {
    final cheques = widget.inHandBalance.pendingCheques;
    final selectedTotal = _selectedChequesTotal;
    final selectedTotalStr = InHandBalanceModel.formatCurrency(selectedTotal);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Section header
        Row(
          children: [
            Expanded(
              child: Text(
                'SELECT PENDING CHEQUE(S) TO HAND OVER (${cheques.length})',
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  color: Color(0xFF64748B),
                  letterSpacing: 0.3,
                ),
              ),
            ),
            if (_selectedChequeIds.isNotEmpty) ...[
              const SizedBox(width: 6),
              Text(
                'Selected: $selectedTotalStr',
                style: const TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFFD97706),
                ),
              ),
            ],
          ],
        ),
        const SizedBox(height: 6),
        Container(
          constraints: const BoxConstraints(maxHeight: 180),
          decoration: BoxDecoration(
            color: const Color(0xFFF8FAFC),
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: const Color(0xFFE2E8F0)),
          ),
          child: cheques.isEmpty
              ? const Padding(
                  padding: EdgeInsets.symmetric(vertical: 24, horizontal: 12),
                  child: Center(
                    child: Text(
                      'No pending cheques found for this Sales Rep.',
                      style: TextStyle(
                        fontSize: 12.5,
                        color: Color(0xFF64748B),
                      ),
                      textAlign: TextAlign.center,
                    ),
                  ),
                )
              : SingleChildScrollView(
                  child: Column(
                    children: cheques.map((c) {
                      final isSelected = _selectedChequeIds.contains(c.id);
                      return _buildChequeRow(c, isSelected);
                    }).toList(),
                  ),
                ),
        ),
        const SizedBox(height: 12),
      ],
    );
  }

  Widget _buildChequeRow(PendingChequeItem c, bool isSelected) {
    final hasRef = c.referenceNo != null && c.referenceNo!.isNotEmpty;
    final hasPhoto = c.chequePhotoUrl != null && c.chequePhotoUrl!.isNotEmpty;

    return InkWell(
      onTap: _isSubmitting
          ? null
          : () => setState(() {
                if (isSelected) {
                  _selectedChequeIds.remove(c.id);
                } else {
                  _selectedChequeIds.add(c.id);
                }
                _syncChequeSelectionState();
              }),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            Checkbox(
              value: isSelected,
              activeColor: const Color(0xFFD97706),
              materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
              visualDensity: VisualDensity.compact,
              onChanged: _isSubmitting
                  ? null
                  : (val) => setState(() {
                        if (val == true) {
                          _selectedChequeIds.add(c.id);
                        } else {
                          _selectedChequeIds.remove(c.id);
                        }
                        _syncChequeSelectionState();
                      }),
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    c.customerName,
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.bold,
                      color: Color(0xFF0F172A),
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: 1),
                  Text(
                    hasRef ? '${c.entryDate}  • Chq: ${c.referenceNo}' : c.entryDate,
                    style: const TextStyle(
                      fontSize: 11,
                      color: Color(0xFF64748B),
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ],
              ),
            ),
            if (hasPhoto) ...[
              TextButton(
                style: TextButton.styleFrom(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  minimumSize: Size.zero,
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  foregroundColor: const Color(0xFF1D4ED8),
                ),
                onPressed: _isSubmitting ? null : () => _showChequePhotoDialog(c.chequePhotoUrl!),
                child: const Text(
                  'View Photo',
                  style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
                ),
              ),
            ],
            const SizedBox(width: 4),
            Text(
              c.formattedAmount,
              style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.bold,
                color: Color(0xFFD97706),
                fontFeatures: [FontFeature.tabularFigures()],
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// Syncs the amount field and ref field based on current cheque selection.
  void _syncChequeSelectionState() {
    final total = _selectedChequesTotal;
    final totalStr = total == total.truncateToDouble()
        ? total.toInt().toString()
        : total.toStringAsFixed(2);
    _amountController.text = totalStr;

    // Auto-fill ref from selected cheques' referenceNo values (comma-joined)
    final refs = widget.inHandBalance.pendingCheques
        .where((c) => _selectedChequeIds.contains(c.id))
        .map((c) => c.referenceNo ?? '')
        .where((r) => r.isNotEmpty)
        .join(', ');
    _refController.text = refs;
  }

  // ── Summary Card helpers ──────────────────────────────────────────────────

  Widget _buildPresetButton({
    required IconData icon,
    required String label,
    required Color bg,
    required Color border,
    required Color fg,
    required VoidCallback? onTap,
  }) {
    return InkWell(
      borderRadius: BorderRadius.circular(10),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: border),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 14, color: fg),
            const SizedBox(width: 6),
            Flexible(
              child: Text(
                label,
                style: TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                  color: fg,
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.center,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildBreakdownCard({
    required String title,
    required String badge,
    required String amount,
    required Color bg,
    required Color border,
    required Color accent,
  }) {
    return Container(
      padding: const EdgeInsets.all(8),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            title,
            style: TextStyle(
              fontSize: 9,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.2,
              color: accent,
              height: 1.15,
            ),
            maxLines: 2,
            softWrap: true,
            overflow: TextOverflow.visible,
          ),
          const SizedBox(height: 4),
          Align(
            alignment: Alignment.centerLeft,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
              decoration: BoxDecoration(
                color: accent.withValues(alpha: 0.15),
                borderRadius: BorderRadius.circular(6),
              ),
              child: Text(
                badge,
                style: TextStyle(
                  fontSize: 8.5,
                  fontWeight: FontWeight.w700,
                  color: accent,
                ),
                maxLines: 1,
              ),
            ),
          ),
          const SizedBox(height: 6),
          FittedBox(
            alignment: Alignment.centerLeft,
            fit: BoxFit.scaleDown,
            child: Text(
              amount,
              style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w800,
                color: Color(0xFF0F172A),
              ),
              maxLines: 1,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSummaryCard() {
    final ib = widget.inHandBalance;
    final cashBadge = '${ib.cashCount}';
    final upiBadge = '${ib.upiCount} ${ib.upiCount == 1 ? "entry" : "entries"}';
    final chequeBadge = '${ib.chequeCount} chq${ib.chequeCount == 1 ? "" : "s"}';

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Header row: icon badge + label/amount
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: const Color(0xFFEFF6FF),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(
                  Icons.account_balance_wallet_rounded,
                  color: Color(0xFF1D4ED8),
                  size: 20,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'TRANSFERABLE BALANCE (CASH + UPI)',
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.4,
                        color: Color(0xFF64748B),
                      ),
                    ),
                    const SizedBox(height: 2),
                    FittedBox(
                      alignment: Alignment.centerLeft,
                      fit: BoxFit.scaleDown,
                      child: Text(
                        ib.formattedInHand,
                        style: const TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.w900,
                          color: Color(0xFF0F172A),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          // Three breakdown mini-cards
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(
                  child: _buildBreakdownCard(
                    title: 'CASH COLLECTED',
                    badge: cashBadge,
                    amount: InHandBalanceModel.formatCurrency(ib.cashAmount),
                    bg: const Color(0xFFF0FDF4),
                    border: const Color(0xFFDCFCE7),
                    accent: const Color(0xFF16A34A),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _buildBreakdownCard(
                    title: 'UPI COLLECTED',
                    badge: upiBadge,
                    amount: InHandBalanceModel.formatCurrency(ib.upiAmount),
                    bg: const Color(0xFFEFF6FF),
                    border: const Color(0xFFBFDBFE),
                    accent: const Color(0xFF2563EB),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _buildBreakdownCard(
                    title: 'CHEQUE (PENDING)',
                    badge: chequeBadge,
                    amount: InHandBalanceModel.formatCurrency(ib.chequeAmount),
                    bg: const Color(0xFFFFF7ED),
                    border: const Color(0xFFFED7AA),
                    accent: const Color(0xFFD97706),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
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

                    // Summary Card (replaces old "Available In-Hand Cash" banner)
                    _buildSummaryCard(),

                    const SizedBox(height: 12),

                    // Quick Preset Buttons — side by side, full width
                    // Only show for non-cheque modes
                    if (!_isChequeMode) ...[
                      Row(
                        children: [
                          Expanded(
                            child: _buildPresetButton(
                              icon: Icons.check_circle_outline,
                              label: 'Full Transfer (100%)',
                              bg: const Color(0xFFEFF6FF),
                              border: const Color(0xFFBFDBFE),
                              fg: const Color(0xFF1D4ED8),
                              onTap: _isSubmitting ? null : _applyFullTransfer,
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: _buildPresetButton(
                              icon: Icons.call_split_rounded,
                              label: 'Split + Expense',
                              bg: const Color(0xFFFFF7ED),
                              border: const Color(0xFFFED7AA),
                              fg: const Color(0xFFEA580C),
                              onTap: _isSubmitting ? null : _applySplitTransfer,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                    ],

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
                    Text(
                      _isChequeMode ? 'Selected Cheque Total (₹)' : 'Transfer Amount (₹) *',
                      style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Color(0xFF1E293B)),
                    ),
                    const SizedBox(height: 5),
                    TextField(
                      controller: _amountController,
                      enabled: !_isSubmitting && !_isChequeMode,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                      decoration: InputDecoration(
                        prefixIcon: const Icon(Icons.currency_rupee, size: 18, color: Color(0xFF1D4ED8)),
                        hintText: '0.00',
                        filled: true,
                        fillColor: _isChequeMode ? const Color(0xFFF1F5F9) : const Color(0xFFF8FAFC),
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
                      style: const TextStyle(
                        fontSize: 13.5,
                        color: Color(0xFF0F172A),
                      ),
                      items: const [
                        DropdownMenuItem(
                          value: 'UPI',
                          child: Text(
                            'UPI (GPay / PhonePe)',
                            overflow: TextOverflow.ellipsis,
                            maxLines: 1,
                          ),
                        ),
                        DropdownMenuItem(
                          value: 'Cash',
                          child: Text(
                            'Cash Handover',
                            overflow: TextOverflow.ellipsis,
                            maxLines: 1,
                          ),
                        ),
                        DropdownMenuItem(
                          value: 'Bank Transfer',
                          child: Text(
                            'Bank Transfer',
                            overflow: TextOverflow.ellipsis,
                            maxLines: 1,
                          ),
                        ),
                        DropdownMenuItem(
                          value: 'Cheque',
                          child: Text(
                            'Cheque Deposit',
                            overflow: TextOverflow.ellipsis,
                            maxLines: 1,
                          ),
                        ),
                      ],
                      onChanged: _isSubmitting
                          ? null
                          : (v) => setState(() {
                                _selectedMode = v ?? 'UPI';
                                if (_selectedMode != 'Cheque') {
                                  _selectedChequeIds.clear();
                                  _refController.clear();
                                }
                              }),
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

                    // Pending Cheque Selection List (only in Cheque mode)
                    if (_isChequeMode) _buildPendingChequeList(),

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
                    // Only show deduction card in non-cheque mode (cheque mode has no cash impact)
                    if (!_isChequeMode)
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
