import 'package:flutter/material.dart';
import '../../models/daily_entry_model.dart';
import '../../services/daily_route_service.dart';
import '../../widgets/cheque_photo_picker_section.dart';
import '../../widgets/daily_entry_summary_dialog.dart';

/// "Reminders" — a sales rep's active follow-up / promised-payment entries,
/// powered by GET /api/sales-reps/:id/reminders.
///
/// Features:
/// 1. Categorization by Overdue, Due Today, and Upcoming.
/// 2. Live filter tabs to easily view overdue commitments.
/// 3. Direct payment collection from the reminder card (full or partial).
/// 4. Manually mark follow-up as resolved/completed (PUT /reminders/:id/resolve).
/// 5. Delete follow-up entry with voucher/outstanding rollback.
class RemindersPage extends StatefulWidget {
  final VoidCallback? onBack;

  const RemindersPage({super.key, this.onBack});

  @override
  State<RemindersPage> createState() => _RemindersPageState();
}

class _RemindersPageState extends State<RemindersPage> {
  final DailyRouteService _dailyRouteService = DailyRouteService();

  String? _repId;
  List<DailyEntryItem> _reminders = [];
  bool _isLoading = false;
  String? _errorMessage;

  /// Selected filter: 'ALL', 'OVERDUE', 'DUE_TODAY', 'UPCOMING'
  String _selectedFilter = 'ALL';

  /// Entry IDs currently being deleted.
  final Set<String> _deletingIds = {};

  /// Entry IDs currently being marked as resolved.
  final Set<String> _resolvingIds = {};

  @override
  void initState() {
    super.initState();
    _initAndFetch();
  }

  Future<void> _initAndFetch() async {
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final repId = await _dailyRouteService.resolveEffectiveRepId();
      _repId = repId;
      final reminders = await _dailyRouteService.fetchReminders(repId: repId);
      if (mounted) {
        setState(() {
          _reminders = reminders;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _errorMessage = e.toString().replaceFirst('ApiException: ', '').replaceFirst('Exception: ', '');
        });
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  Future<void> _refresh() async {
    if (_repId == null) {
      await _initAndFetch();
      return;
    }

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final reminders = await _dailyRouteService.fetchReminders(repId: _repId);
      if (mounted) {
        setState(() {
          _reminders = reminders;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _errorMessage = e.toString().replaceFirst('ApiException: ', '').replaceFirst('Exception: ', '');
        });
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  List<DailyEntryItem> get _filteredReminders {
    switch (_selectedFilter) {
      case 'OVERDUE':
        return _reminders.where((r) => r.isOverdue && !r.isResolved).toList();
      case 'DUE_TODAY':
        return _reminders.where((r) => r.isDueToday && !r.isResolved).toList();
      case 'UPCOMING':
        return _reminders.where((r) => r.isUpcoming && !r.isResolved).toList();
      case 'ALL':
      default:
        return _reminders;
    }
  }

  Future<void> _confirmResolve(DailyEntryItem entry) async {
    final customerName = entry.customer?.firmName.isNotEmpty == true
        ? entry.customer!.firmName
        : 'this customer';

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Mark as Resolved?'),
        content: Text(
          'Mark the follow-up for $customerName as resolved? This marks the commitment as closed.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF16A34A)),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Mark Resolved', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
          ),
        ],
      ),
    );

    if (confirmed == true) {
      await _resolveReminder(entry);
    }
  }

  Future<void> _resolveReminder(DailyEntryItem entry) async {
    final repId = _repId;
    if (repId == null || repId.isEmpty) return;

    setState(() => _resolvingIds.add(entry.id));

    try {
      await _dailyRouteService.resolveReminder(repId: repId, entryId: entry.id);
      if (mounted) {
        setState(() {
          _reminders.removeWhere((r) => r.id == entry.id);
          _resolvingIds.remove(entry.id);
        });
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: const Color(0xFF16A34A),
            content: Text(
              'Reminder for ${entry.customer?.firmName.isNotEmpty == true ? entry.customer!.firmName : 'customer'} marked as resolved.',
            ),
            duration: const Duration(seconds: 3),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        setState(() => _resolvingIds.remove(entry.id));
        final err = e.toString().replaceFirst('ApiException: ', '').replaceFirst('Exception: ', '');
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: const Color(0xFFDC2626),
            content: Row(
              children: [
                const Icon(Icons.error_outline_rounded, color: Colors.white, size: 20),
                const SizedBox(width: 8),
                Expanded(child: Text('Failed to resolve reminder: $err')),
              ],
            ),
            duration: const Duration(seconds: 4),
          ),
        );
      }
    }
  }

  Future<void> _confirmDelete(DailyEntryItem entry) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete this reminder?'),
        content: const Text(
          "This will roll back its voucher and restore the customer's outstanding balance.",
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFDC2626)),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Delete', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );

    if (confirmed == true) {
      await _deleteReminder(entry);
    }
  }

  Future<void> _deleteReminder(DailyEntryItem entry) async {
    final repId = _repId;
    if (repId == null || repId.isEmpty) return;

    setState(() => _deletingIds.add(entry.id));

    try {
      await _dailyRouteService.deleteDailyEntry(repId: repId, entryId: entry.id);
      if (mounted) {
        setState(() {
          _reminders.removeWhere((r) => r.id == entry.id);
          _deletingIds.remove(entry.id);
        });
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: const Color(0xFF16A34A),
            content: Text(
              'Reminder for ${entry.customer?.firmName.isNotEmpty == true ? entry.customer!.firmName : 'customer'} deleted.',
            ),
            duration: const Duration(seconds: 3),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        setState(() => _deletingIds.remove(entry.id));
        final err = e.toString().replaceFirst('ApiException: ', '').replaceFirst('Exception: ', '');
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: const Color(0xFFDC2626),
            content: Row(
              children: [
                const Icon(Icons.error_outline_rounded, color: Colors.white, size: 20),
                const SizedBox(width: 8),
                Expanded(child: Text('Failed to delete reminder: $err')),
              ],
            ),
            duration: const Duration(seconds: 4),
          ),
        );
      }
    }
  }

  /// Collect payment directly from the reminder card (supports full or partial payment).
  void _showCollectPaymentSheet(DailyEntryItem entry) {
    final customer = entry.customer;
    final customerName = customer?.displayName.isNotEmpty == true
        ? customer!.displayName
        : (customer?.firmName.isNotEmpty == true ? customer!.firmName : 'Customer');
    final rawAmt = customer?.outstandingAmount ?? 0.0;
    final cleanAmount = rawAmt > 0
        ? (rawAmt == rawAmt.truncateToDouble()
            ? rawAmt.toInt().toString()
            : rawAmt.toStringAsFixed(2))
        : '';
    final amountController = TextEditingController(text: cleanAmount);
    String selectedMode = 'Cash';
    final refController = TextEditingController();
    final remarksController = TextEditingController();
    final followUpNotesController = TextEditingController();
    DateTime nextPromisedDate = DateTime.now().add(const Duration(days: 7));
    String? chequePhotoUrl;
    String? chequePhotoFileId;
    bool isUploadingPhoto = false;
    bool isSubmitting = false;
    String? submitError;

    String formatCurrency(double val) {
      if (val <= 0) return '₹0';
      if (val == val.truncateToDouble()) {
        final whole = val.toInt().toString().replaceAllMapped(
              RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'),
              (m) => '${m[1]},',
            );
        return '₹$whole';
      }
      return '₹${val.toStringAsFixed(2)}';
    }

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) {
        final screenHeight = MediaQuery.sizeOf(ctx).height;
        return StatefulBuilder(
          builder: (ctx, setModalState) {
            final bottomInset = MediaQuery.viewInsetsOf(ctx).bottom;
            final enteredText = amountController.text.replaceAll(',', '').trim();
            final enteredAmt = double.tryParse(enteredText) ?? 0.0;
            final remainingBalance = (rawAmt - enteredAmt).clamp(0.0, double.infinity);
            final isPartial = enteredAmt > 0 && enteredAmt < rawAmt;
            final isFull = enteredAmt >= rawAmt && rawAmt > 0;
            final formattedNextPromised =
                '${nextPromisedDate.year}-${nextPromisedDate.month.toString().padLeft(2, '0')}-${nextPromisedDate.day.toString().padLeft(2, '0')}';

            return Container(
              constraints: BoxConstraints(maxHeight: screenHeight * 0.9),
              decoration: const BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
              ),
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: EdgeInsets.only(bottom: bottomInset),
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Center(
                          child: Container(
                            width: 36,
                            height: 4,
                            decoration: BoxDecoration(
                              color: const Color(0xFFCBD5E1),
                              borderRadius: BorderRadius.circular(2),
                            ),
                          ),
                        ),
                        const SizedBox(height: 14),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text(
                                    'Collect Payment',
                                    style: TextStyle(
                                      fontSize: 18,
                                      fontWeight: FontWeight.bold,
                                      color: Color(0xFF0F172A),
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    customerName,
                                    style: const TextStyle(fontSize: 13, color: Color(0xFF64748B)),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ],
                              ),
                            ),
                            IconButton(
                              icon: const Icon(Icons.close, size: 20),
                              onPressed: isSubmitting ? null : () => Navigator.pop(ctx),
                            ),
                          ],
                        ),
                        if (submitError != null) ...[
                          const SizedBox(height: 10),
                          Container(
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: const Color(0xFFFEE2E2),
                              borderRadius: BorderRadius.circular(8),
                              border: Border.all(color: const Color(0xFFFCA5A5)),
                            ),
                            child: Row(
                              children: [
                                const Icon(Icons.error_outline_rounded, color: Color(0xFFDC2626), size: 18),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    submitError!,
                                    style: const TextStyle(fontSize: 12.5, color: Color(0xFF991B1B)),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                        const Divider(height: 20),

                        // Balance Breakdown
                        Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: const Color(0xFFF8FAFC),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: const Color(0xFFE2E8F0)),
                          ),
                          child: Column(
                            children: [
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  const Expanded(child: Text('Current Outstanding:', style: TextStyle(fontSize: 13, color: Color(0xFF64748B)))),
                                  Text(
                                    formatCurrency(rawAmt),
                                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Color(0xFF1E293B)),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  const Expanded(child: Text('Paying Now:', style: TextStyle(fontSize: 13, color: Color(0xFF64748B)))),
                                  Text(
                                    formatCurrency(enteredAmt),
                                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Color(0xFF16A34A)),
                                  ),
                                ],
                              ),
                              const Divider(height: 16),
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  const Expanded(child: Text('Remaining Outstanding:', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: Color(0xFF0F172A)))),
                                  Text(
                                    formatCurrency(remainingBalance),
                                    style: TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.bold,
                                      color: isFull ? const Color(0xFF16A34A) : (isPartial ? const Color(0xFFD97706) : const Color(0xFF1D4ED8)),
                                    ),
                                  ),
                                ],
                              ),
                              if (isPartial) ...[
                                const SizedBox(height: 10),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                  decoration: BoxDecoration(
                                    color: const Color(0xFFFEF3C7),
                                    borderRadius: BorderRadius.circular(8),
                                    border: Border.all(color: const Color(0xFFFDE68A)),
                                  ),
                                  child: Row(
                                    children: [
                                      const Icon(Icons.info_outline_rounded, size: 16, color: Color(0xFFD97706)),
                                      const SizedBox(width: 6),
                                      Expanded(
                                        child: Text(
                                          'Partial Payment: Balance of ${formatCurrency(remainingBalance)} will remain.',
                                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFFB45309)),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ] else if (isFull) ...[
                                const SizedBox(height: 10),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                  decoration: BoxDecoration(
                                    color: const Color(0xFFDCFCE7),
                                    borderRadius: BorderRadius.circular(8),
                                    border: Border.all(color: const Color(0xFFBBF7D0)),
                                  ),
                                  child: const Row(
                                    children: [
                                      Icon(Icons.check_circle_outline_rounded, size: 16, color: Color(0xFF16A34A)),
                                      SizedBox(width: 6),
                                      Expanded(
                                        child: Text(
                                          'Full Settlement: Outstanding balance will be cleared to ₹0.',
                                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF15803D)),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                        const SizedBox(height: 16),

                        const Text('Collection Amount (₹) *', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B))),
                        const SizedBox(height: 6),
                        TextField(
                          controller: amountController,
                          enabled: !isSubmitting,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                          onChanged: (_) => setModalState(() {}),
                          decoration: InputDecoration(
                            prefixIcon: const Icon(Icons.currency_rupee, size: 20, color: Color(0xFF1D4ED8)),
                            filled: true,
                            fillColor: const Color(0xFFF8FAFC),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          ),
                        ),
                        const SizedBox(height: 14),

                        const Text('Payment Mode *', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B))),
                        const SizedBox(height: 6),
                        DropdownButtonFormField<String>(
                          isExpanded: true,
                          initialValue: selectedMode,
                          items: const [
                            DropdownMenuItem(value: 'Cash', child: Text('Cash')),
                            DropdownMenuItem(value: 'UPI (GPay / PhonePe)', child: Text('UPI (GPay / PhonePe)')),
                            DropdownMenuItem(value: 'Cheque', child: Text('Cheque')),
                            DropdownMenuItem(value: 'Bank Transfer (NEFT/RTGS)', child: Text('Bank Transfer (NEFT/RTGS)')),
                          ],
                          onChanged: (isSubmitting || isUploadingPhoto)
                              ? null
                              : (v) => setModalState(() {
                                    selectedMode = v ?? 'Cash';
                                    submitError = null;
                                  }),
                          decoration: InputDecoration(
                            filled: true,
                            fillColor: const Color(0xFFF8FAFC),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          ),
                        ),
                        const SizedBox(height: 14),

                        Text(
                          selectedMode == 'Cheque'
                              ? 'Cheque Reference No. *'
                              : 'Reference No. (Optional)',
                          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B)),
                        ),
                        const SizedBox(height: 6),
                        TextField(
                          controller: refController,
                          enabled: !isSubmitting,
                          decoration: InputDecoration(
                            hintText: selectedMode == 'Cheque'
                                ? 'Enter Cheque No. (e.g. CHQ-482910)'
                                : 'e.g. RCP-0910-01 or UTR No.',
                            hintStyle: const TextStyle(fontSize: 12.5, color: Color(0xFF94A3B8)),
                            filled: true,
                            fillColor: const Color(0xFFF8FAFC),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          ),
                        ),
                        const SizedBox(height: 14),
                        if (selectedMode == 'Cheque') ...[
                          ChequePhotoPickerSection(
                            dailyRouteService: _dailyRouteService,
                            repId: _repId ?? entry.salesRepId,
                            enabled: !isSubmitting,
                            uploadedUrl: chequePhotoUrl,
                            onPhotoChanged: (res) => setModalState(() {
                              chequePhotoUrl = res?.url;
                              chequePhotoFileId = res?.fileId;
                            }),
                            onUploadingChanged: (val) => setModalState(() {
                              isUploadingPhoto = val;
                            }),
                            onErrorChanged: (err) => setModalState(() {
                              submitError = err;
                            }),
                          ),
                          const SizedBox(height: 14),
                        ],

                        // If Partial Payment, show promised date for remaining balance
                        if (isPartial) ...[
                          Container(
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: const Color(0xFFFFFBEB),
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: const Color(0xFFFDE68A)),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    const Icon(Icons.event_note_rounded, size: 20, color: Color(0xFFD97706)),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Text(
                                        'Follow-up for Remaining ${formatCurrency(remainingBalance)}',
                                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF92400E)),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  'When did the customer promise to pay the remaining ${formatCurrency(remainingBalance)}?',
                                  style: const TextStyle(fontSize: 12, color: Color(0xFFB45309)),
                                ),
                                const SizedBox(height: 12),
                                const Text(
                                  'Promised Payment Date *',
                                  style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Color(0xFF78350F)),
                                ),
                                const SizedBox(height: 6),
                                InkWell(
                                  onTap: isSubmitting
                                      ? null
                                      : () async {
                                          final picked = await showDatePicker(
                                            context: ctx,
                                            initialDate: nextPromisedDate,
                                            firstDate: DateTime.now(),
                                            lastDate: DateTime.now().add(const Duration(days: 365)),
                                          );
                                          if (picked != null) {
                                            setModalState(() => nextPromisedDate = picked);
                                          }
                                        },
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
                                    decoration: BoxDecoration(
                                      color: Colors.white,
                                      borderRadius: BorderRadius.circular(10),
                                      border: Border.all(color: const Color(0xFFFCD34D)),
                                    ),
                                    child: Row(
                                      children: [
                                        const Icon(Icons.calendar_today_rounded, size: 16, color: Color(0xFFD97706)),
                                        const SizedBox(width: 8),
                                        Text(formattedNextPromised, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
                                        const Spacer(),
                                        const Text('Select Date', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFFD97706))),
                                      ],
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 12),
                                const Text(
                                  'Follow-up Commitment Notes',
                                  style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Color(0xFF78350F)),
                                ),
                                const SizedBox(height: 6),
                                TextField(
                                  controller: followUpNotesController,
                                  enabled: !isSubmitting,
                                  decoration: InputDecoration(
                                    hintText: 'e.g. Customer promised balance on next delivery.',
                                    hintStyle: const TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
                                    filled: true,
                                    fillColor: Colors.white,
                                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFFCD34D))),
                                    contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 14),
                        ],

                        const Text('Collection Remarks (Optional)', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B))),
                        const SizedBox(height: 6),
                        TextField(
                          controller: remarksController,
                          enabled: !isSubmitting,
                          decoration: InputDecoration(
                            hintText: 'e.g. Settled outstanding from follow-up reminder',
                            hintStyle: const TextStyle(fontSize: 12.5, color: Color(0xFF94A3B8)),
                            filled: true,
                            fillColor: const Color(0xFFF8FAFC),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          ),
                        ),
                        const SizedBox(height: 20),

                        SizedBox(
                          width: double.infinity,
                          height: 48,
                          child: ElevatedButton(
                            style: ElevatedButton.styleFrom(
                              backgroundColor: isPartial ? const Color(0xFFD97706) : const Color(0xFF1D4ED8),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                            ),
                            onPressed: (isSubmitting || isUploadingPhoto)
                                ? null
                                : () async {
                                    final amount = double.tryParse(amountController.text.replaceAll(',', '').trim());
                                    if (amount == null || amount <= 0) {
                                      setModalState(() => submitError = 'Please enter a valid collection amount.');
                                      return;
                                    }
                                    final isCheque = selectedMode == 'Cheque';
                                    final refTrimmed = refController.text.trim();
                                    if (isCheque) {
                                      if (refTrimmed.isEmpty) {
                                        setModalState(() => submitError = 'Please enter the cheque reference number.');
                                        return;
                                      }
                                      if (chequePhotoUrl == null || chequePhotoUrl!.isEmpty) {
                                        setModalState(() => submitError = 'Please upload a photo of the customer cheque.');
                                        return;
                                      }
                                    }

                                    setModalState(() {
                                      isSubmitting = true;
                                      submitError = null;
                                    });

                                    try {
                                      final todayStr = DateTime.now().toIso8601String().split('T')[0];

                                      final custId = entry.customerId.isNotEmpty
                                          ? entry.customerId
                                          : (entry.customer?.id ?? '');
                                      if (custId.isEmpty) {
                                        setModalState(() {
                                          isSubmitting = false;
                                          submitError = 'Customer ID is missing for this reminder. Please refresh and try again.';
                                        });
                                        return;
                                      }

                                      // Combine user remarks + follow-up notes; no auto-prefix
                                      final userRemarks = remarksController.text.trim();
                                      final followNotes = isPartial ? followUpNotesController.text.trim() : '';
                                      final combinedRemarks = (userRemarks.isNotEmpty && followNotes.isNotEmpty)
                                          ? '$userRemarks | $followNotes'
                                          : userRemarks.isNotEmpty ? userRemarks : followNotes;

                                      final responseData = await _dailyRouteService.saveSingleCustomerEntry(
                                        date: todayStr,
                                        customerId: custId,
                                        collectedAmount: amount,
                                        paymentMode: selectedMode,
                                        referenceNo: refTrimmed,
                                        chequePhotoUrl: isCheque ? chequePhotoUrl : null,
                                        chequePhotoFileId: isCheque ? chequePhotoFileId : null,
                                        promisedDate: isPartial ? formattedNextPromised : null,
                                        remarks: combinedRemarks,
                                        status: isCheque ? 'CHEQUE_PENDING' : 'COMPLETED',
                                      );

                                      // Auto resolve this reminder if full settlement
                                      if (isFull && _repId != null) {
                                        try {
                                          await _dailyRouteService.resolveReminder(
                                            repId: _repId!,
                                            entryId: entry.id,
                                          );
                                        } catch (_) {}
                                      }

                                      if (ctx.mounted) Navigator.pop(ctx);
                                      if (mounted) {
                                        // Use backend-returned outstanding (authoritative after decrement)
                                        final updatedEntry = responseData.entries
                                            .cast<DailyEntryItem?>()
                                            .firstWhere((e) => e?.customerId == custId, orElse: () => null);
                                        final newOutstandingFormatted = updatedEntry?.customer?.formattedOutstanding
                                            ?? formatCurrency(remainingBalance);
                                        await DailyEntrySummaryDialog.show(
                                          context,
                                          title: isPartial ? 'Partial Payment Recorded' : 'Payment Collection Saved',
                                          subtitle: '${formatCurrency(amount)} collected from $customerName.\nUpdated outstanding: $newOutstandingFormatted',
                                          extraNote: isPartial ? 'Promised payment set for $formattedNextPromised.' : null,
                                          data: responseData,
                                        );
                                        await _refresh();
                                      }
                                    } catch (e) {
                                      if (ctx.mounted) {
                                        setModalState(() {
                                          isSubmitting = false;
                                          submitError = e.toString().replaceFirst('ApiException: ', '').replaceFirst('Exception: ', '');
                                        });
                                      }
                                    }
                                  },
                            child: isSubmitting
                                ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                                : Text(
                                    isPartial ? 'Confirm Partial Payment & Set Reminder' : 'Confirm & Save Collection',
                                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Colors.white),
                                  ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            );
          },
        );
      },
    );
  }

  void _handleBack() {
    if (widget.onBack != null) {
      widget.onBack!();
    } else {
      Navigator.pop(context);
    }
  }

  @override
  Widget build(BuildContext context) {
    final topPadding = MediaQuery.paddingOf(context).top;
    final overdueCount = _reminders.where((r) => r.isOverdue && !r.isResolved).length;
    final dueTodayCount = _reminders.where((r) => r.isDueToday && !r.isResolved).length;
    final upcomingCount = _reminders.where((r) => r.isUpcoming && !r.isResolved).length;
    final allCount = _reminders.length;

    final title = (_isLoading || _errorMessage != null) ? 'Reminders' : 'Reminders ($allCount)';

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      body: Column(
        children: [
          // Header
          Container(
            width: double.infinity,
            padding: EdgeInsets.fromLTRB(8, topPadding + 6, 16, 16),
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [Color(0xFF1347C9), Color(0xFF1D5BD8), Color(0xFF2563EB)],
              ),
            ),
            child: Row(
              children: [
                IconButton(
                  icon: const Icon(Icons.arrow_back_rounded, color: Colors.white, size: 24),
                  onPressed: _handleBack,
                ),
                const SizedBox(width: 4),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 19,
                          fontWeight: FontWeight.bold,
                          letterSpacing: -0.3,
                        ),
                      ),
                      const Text(
                        'Customer payment follow-ups & promised dates',
                        style: TextStyle(color: Colors.white70, fontSize: 12.5),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.refresh_rounded, color: Colors.white, size: 22),
                  tooltip: 'Refresh',
                  onPressed: _isLoading ? null : _refresh,
                ),
              ],
            ),
          ),

          // Filter chips
          Container(
            color: Colors.white,
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  _FilterChip(
                    label: 'All',
                    count: allCount,
                    isSelected: _selectedFilter == 'ALL',
                    activeColor: const Color(0xFF1D4ED8),
                    onTap: () => setState(() => _selectedFilter = 'ALL'),
                  ),
                  const SizedBox(width: 8),
                  _FilterChip(
                    label: 'Overdue',
                    count: overdueCount,
                    isSelected: _selectedFilter == 'OVERDUE',
                    activeColor: const Color(0xFFDC2626),
                    badgeColor: const Color(0xFFDC2626),
                    onTap: () => setState(() => _selectedFilter = 'OVERDUE'),
                  ),
                  const SizedBox(width: 8),
                  _FilterChip(
                    label: 'Due Today',
                    count: dueTodayCount,
                    isSelected: _selectedFilter == 'DUE_TODAY',
                    activeColor: const Color(0xFFD97706),
                    badgeColor: const Color(0xFFD97706),
                    onTap: () => setState(() => _selectedFilter = 'DUE_TODAY'),
                  ),
                  const SizedBox(width: 8),
                  _FilterChip(
                    label: 'Upcoming',
                    count: upcomingCount,
                    isSelected: _selectedFilter == 'UPCOMING',
                    activeColor: const Color(0xFF2563EB),
                    badgeColor: const Color(0xFF2563EB),
                    onTap: () => setState(() => _selectedFilter = 'UPCOMING'),
                  ),
                ],
              ),
            ),
          ),
          const Divider(height: 1, color: Color(0xFFE2E8F0)),

          // Body
          Expanded(
            child: _buildBody(),
          ),
        ],
      ),
    );
  }

  Widget _buildBody() {
    if (_isLoading && _reminders.isEmpty) {
      return const Center(
        child: CircularProgressIndicator(color: Color(0xFF1D4ED8)),
      );
    }

    if (_errorMessage != null && _reminders.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 72,
                height: 72,
                decoration: const BoxDecoration(color: Color(0xFFFEE2E2), shape: BoxShape.circle),
                child: const Icon(Icons.error_outline_rounded, size: 34, color: Color(0xFFDC2626)),
              ),
              const SizedBox(height: 16),
              const Text(
                'Could not load reminders',
                style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
              ),
              const SizedBox(height: 4),
              Text(
                _errorMessage!,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 12.5, color: Color(0xFF64748B)),
              ),
              const SizedBox(height: 16),
              ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF1D4ED8),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                ),
                onPressed: _refresh,
                icon: const Icon(Icons.refresh_rounded, color: Colors.white, size: 18),
                label: const Text('Retry', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
              ),
            ],
          ),
        ),
      );
    }

    final filtered = _filteredReminders;

    return RefreshIndicator(
      color: const Color(0xFF1D4ED8),
      onRefresh: _refresh,
      child: filtered.isEmpty
          ? SingleChildScrollView(
              physics: const AlwaysScrollableScrollPhysics(),
              child: Padding(
                padding: const EdgeInsets.only(top: 80),
                child: _EmptyRemindersState(
                  filter: _selectedFilter,
                ),
              ),
            )
          : ListView.builder(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 24),
              itemCount: filtered.length,
              itemBuilder: (context, index) {
                final entry = filtered[index];
                return Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: _ReminderCard(
                    entry: entry,
                    isDeleting: _deletingIds.contains(entry.id),
                    isResolving: _resolvingIds.contains(entry.id),
                    onDelete: () => _confirmDelete(entry),
                    onResolve: () => _confirmResolve(entry),
                    onCollectPayment: () => _showCollectPaymentSheet(entry),
                  ),
                );
              },
            ),
    );
  }
}

class _FilterChip extends StatelessWidget {
  final String label;
  final int count;
  final bool isSelected;
  final Color activeColor;
  final Color? badgeColor;
  final VoidCallback onTap;

  const _FilterChip({
    required this.label,
    required this.count,
    required this.isSelected,
    required this.activeColor,
    this.badgeColor,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(20),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
        decoration: BoxDecoration(
          color: isSelected ? activeColor : const Color(0xFFF1F5F9),
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: isSelected ? activeColor : const Color(0xFFE2E8F0),
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              label,
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: isSelected ? FontWeight.bold : FontWeight.w600,
                color: isSelected ? Colors.white : const Color(0xFF475569),
              ),
            ),
            const SizedBox(width: 6),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
              decoration: BoxDecoration(
                color: isSelected
                    ? Colors.white.withValues(alpha: 0.25)
                    : (badgeColor != null && count > 0 ? badgeColor!.withValues(alpha: 0.15) : const Color(0xFFCBD5E1)),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                count.toString(),
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.bold,
                  color: isSelected
                      ? Colors.white
                      : (badgeColor != null && count > 0 ? badgeColor : const Color(0xFF475569)),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

String _formatCurrency(double amount) {
  if (amount <= 0) return '₹0';
  if (amount == amount.truncateToDouble()) {
    final whole = amount.toInt().toString().replaceAllMapped(
          RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'),
          (m) => '${m[1]},',
        );
    return '₹$whole';
  }
  return '₹${amount.toStringAsFixed(2)}';
}

class _ReminderCard extends StatelessWidget {
  final DailyEntryItem entry;
  final bool isDeleting;
  final bool isResolving;
  final VoidCallback onDelete;
  final VoidCallback onResolve;
  final VoidCallback onCollectPayment;

  const _ReminderCard({
    required this.entry,
    required this.isDeleting,
    required this.isResolving,
    required this.onDelete,
    required this.onResolve,
    required this.onCollectPayment,
  });

  @override
  Widget build(BuildContext context) {
    final customer = entry.customer;
    final firmName = customer?.displayName.isNotEmpty == true
        ? customer!.displayName
        : (customer?.firmName.isNotEmpty == true ? customer!.firmName : 'Customer #${entry.customerId}');
    final city = customer?.city ?? '';
    final outstanding = customer != null ? _formatCurrency(customer.outstandingAmount) : '₹0';

    // Status evaluation
    final isResolved = entry.isResolved;
    final isOverdue = entry.isOverdue && !isResolved;
    final isDueToday = entry.isDueToday && !isResolved;

    Color badgeBg;
    Color badgeFg;
    String badgeText;
    IconData badgeIcon;

    if (isResolved) {
      badgeBg = const Color(0xFFDCFCE7);
      badgeFg = const Color(0xFF16A34A);
      badgeText = 'Resolved';
      badgeIcon = Icons.check_circle_rounded;
    } else if (isOverdue) {
      badgeBg = const Color(0xFFFEE2E2);
      badgeFg = const Color(0xFFDC2626);
      badgeText = entry.daysOverdue > 0 ? 'Overdue (${entry.daysOverdue}d)' : 'Overdue';
      badgeIcon = Icons.warning_amber_rounded;
    } else if (isDueToday) {
      badgeBg = const Color(0xFFFEF3C7);
      badgeFg = const Color(0xFFD97706);
      badgeText = 'Due Today';
      badgeIcon = Icons.schedule_rounded;
    } else {
      badgeBg = const Color(0xFFEFF6FF);
      badgeFg = const Color(0xFF2563EB);
      badgeText = entry.formattedPromisedDate.isNotEmpty ? entry.formattedPromisedDate : 'Upcoming';
      badgeIcon = Icons.event_rounded;
    }

    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: isOverdue ? const Color(0xFFFCA5A5) : const Color(0xFFE2E8F0),
          width: isOverdue ? 1.2 : 1,
        ),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF0F172A).withValues(alpha: 0.04),
            blurRadius: 8,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Top Row: Avatar + Customer Name + Status Badge
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 36,
                  height: 36,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: isOverdue ? const Color(0xFFFEE2E2) : const Color(0xFFFEF3C7),
                    shape: BoxShape.circle,
                  ),
                  child: Icon(
                    isOverdue ? Icons.event_busy_rounded : Icons.event_note_rounded,
                    size: 19,
                    color: isOverdue ? const Color(0xFFDC2626) : const Color(0xFFD97706),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        firmName,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.bold,
                          color: Color(0xFF0F172A),
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      if (city.isNotEmpty) ...[
                        const SizedBox(height: 2),
                        Row(
                          children: [
                            const Icon(Icons.location_on_outlined, size: 13, color: Color(0xFF64748B)),
                            const SizedBox(width: 3),
                            Flexible(
                              child: Text(
                                city,
                                style: const TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(width: 6),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: badgeBg,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(badgeIcon, size: 13, color: badgeFg),
                      const SizedBox(width: 4),
                      Text(
                        badgeText,
                        style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.bold, color: badgeFg),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),

            // Chips
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _InfoChip(
                  icon: Icons.account_balance_wallet_outlined,
                  label: 'Outstanding: $outstanding',
                  color: const Color(0xFF1E40AF),
                  bgColor: const Color(0xFFEFF6FF),
                ),
                if (entry.formattedPromisedDate.isNotEmpty ||
                    (entry.promisedDate != null && entry.promisedDate!.isNotEmpty))
                  _InfoChip(
                    icon: Icons.calendar_today_rounded,
                    label: 'Promised: ${entry.formattedPromisedDate.isNotEmpty ? entry.formattedPromisedDate : entry.promisedDate}',
                    color: isOverdue ? const Color(0xFFDC2626) : const Color(0xFFD97706),
                    bgColor: isOverdue ? const Color(0xFFFEF2F2) : const Color(0xFFFFFBEB),
                  ),
                if (entry.collectedAmount > 0)
                  _InfoChip(
                    icon: Icons.payments_rounded,
                    label: 'Partial paid: ${entry.formattedCollectedAmount}',
                    color: const Color(0xFF16A34A),
                    bgColor: const Color(0xFFF0FDF4),
                  ),
              ],
            ),

            if (entry.followUpReason != null && entry.followUpReason!.trim().isNotEmpty) ...[
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6.5),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF2F2),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: const Color(0xFFFECACA)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.label_important_outline_rounded, size: 14, color: Color(0xFFDC2626)),
                    const SizedBox(width: 6),
                    const Text(
                      'Reason: ',
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFFDC2626)),
                    ),
                    Expanded(
                      child: Text(
                        entry.followUpReason!,
                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF991B1B)),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
              ),
            ],

            if (entry.followUpNotes.isNotEmpty) ...[
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: const Color(0xFFF8FAFC),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: Text(
                  entry.followUpNotes,
                  style: const TextStyle(fontSize: 12.5, color: Color(0xFF334155)),
                ),
              ),
            ],

            const Divider(height: 20),

            // Action Buttons Bar
            Row(
              children: [
                Expanded(
                  child: ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF1D4ED8),
                      padding: const EdgeInsets.symmetric(vertical: 10),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                      elevation: 0,
                    ),
                    icon: const Icon(Icons.payments_rounded, size: 16, color: Colors.white),
                    label: const Text(
                      'Collect Payment',
                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.bold, color: Colors.white),
                    ),
                    onPressed: isDeleting || isResolving ? null : onCollectPayment,
                  ),
                ),
                const SizedBox(width: 8),
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: const Color(0xFF16A34A),
                    side: const BorderSide(color: Color(0xFF86EFAC)),
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                  ),
                  icon: isResolving
                      ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2, color: Color(0xFF16A34A)))
                      : const Icon(Icons.check_circle_outline_rounded, size: 16),
                  label: const Text('Resolve', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                  onPressed: isDeleting || isResolving ? null : onResolve,
                ),
                const SizedBox(width: 4),
                IconButton(
                  icon: isDeleting
                      ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Color(0xFFDC2626)))
                      : const Icon(Icons.delete_outline_rounded, color: Color(0xFFDC2626), size: 20),
                  tooltip: 'Delete',
                  onPressed: isDeleting || isResolving ? null : onDelete,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _InfoChip extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color color;
  final Color? bgColor;

  const _InfoChip({
    required this.icon,
    required this.label,
    required this.color,
    this.bgColor,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      constraints: const BoxConstraints(maxWidth: 280),
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4.5),
      decoration: BoxDecoration(
        color: bgColor ?? const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: color.withValues(alpha: 0.2)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13, color: color),
          const SizedBox(width: 5),
          Flexible(
            child: Text(
              label,
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: color),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ),
        ],
      ),
    );
  }
}

class _EmptyRemindersState extends StatelessWidget {
  final String filter;

  const _EmptyRemindersState({this.filter = 'ALL'});

  @override
  Widget build(BuildContext context) {
    String message = "You're all caught up — no follow-ups are due right now.";
    if (filter == 'OVERDUE') {
      message = 'Great job! There are no overdue follow-ups.';
    } else if (filter == 'DUE_TODAY') {
      message = 'No payment follow-ups scheduled for today.';
    } else if (filter == 'UPCOMING') {
      message = 'No upcoming follow-up reminders scheduled.';
    }

    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 72,
              height: 72,
              decoration: const BoxDecoration(color: Color(0xFFF1F5F9), shape: BoxShape.circle),
              child: const Icon(Icons.celebration_outlined, size: 34, color: Color(0xFF94A3B8)),
            ),
            const SizedBox(height: 16),
            const Text(
              'No reminders found 🎉',
              style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
            ),
            const SizedBox(height: 4),
            Text(
              message,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 12.5, color: Color(0xFF64748B)),
            ),
          ],
        ),
      ),
    );
  }
}
