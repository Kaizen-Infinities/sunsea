import 'package:flutter/material.dart';
import '../../features/customers/models/customer_model.dart';
import '../../features/customers/widgets/customer_filter_sheet.dart';
import '../../models/daily_entry_model.dart';
import '../../services/customer_service.dart';
import '../../services/daily_route_service.dart';
import '../../widgets/cheque_photo_picker_section.dart';
import '../../widgets/daily_entry_summary_dialog.dart';
import '../../services/auth_service.dart';
import '../../services/dashboard_service.dart';
import '../dashboard/widgets/cash_handover_sheet.dart';

class _SheetEntry {
  final int sequence;
  final String customerId;
  final String customerName;
  final String customerCode;
  final String city;
  final double outstandingAmount;
  final String outstandingFormatted;
  final DailyEntryItem? entry;

  _SheetEntry({
    required this.sequence,
    required this.customerId,
    required this.customerName,
    required this.customerCode,
    required this.city,
    required this.outstandingAmount,
    required this.outstandingFormatted,
    required this.entry,
  });
}

class DailyCollectionSheetPage extends StatefulWidget {
  /// If provided, the back-arrow calls this instead of [Navigator.pop].
  /// Use when embedding inside a bottom-nav tab body.
  final VoidCallback? onBack;

  const DailyCollectionSheetPage({super.key, this.onBack});

  @override
  State<DailyCollectionSheetPage> createState() => _DailyCollectionSheetPageState();
}

class _DailyCollectionSheetPageState extends State<DailyCollectionSheetPage> {
  final DailyRouteService _dailyRouteService = DailyRouteService();
  final CustomerService _customerService = CustomerService();
  final TextEditingController _searchController = TextEditingController();

  List<_SheetEntry> _entries = [];
  DailyEntriesData? _dailyData;
  bool _isLoading = false;
  DateTime _selectedDate = DateTime.now();
  String _selectedAreaFilter = 'All Areas';

  @override
  void initState() {
    super.initState();
    _selectedDate = DateTime.now();
    _fetchData();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  List<String> get _availableAreas {
    final areas = _entries
        .map((e) => e.city.trim())
        .where((c) => c.isNotEmpty)
        .toSet()
        .toList()
      ..sort();
    return areas;
  }

  List<_SheetEntry> get _filteredEntries {
    final query = _searchController.text.trim().toLowerCase();
    return _entries.where((e) {
      if (_selectedAreaFilter != 'All Areas' &&
          e.city.trim().toLowerCase() != _selectedAreaFilter.trim().toLowerCase()) {
        return false;
      }
      if (query.isNotEmpty) {
        final nameMatch = e.customerName.toLowerCase().contains(query);
        final codeMatch = e.customerCode.toLowerCase().contains(query);
        final cityMatch = e.city.toLowerCase().contains(query);
        if (!nameMatch && !codeMatch && !cityMatch) {
          return false;
        }
      }
      return true;
    }).toList();
  }

  void _showFilterSheet() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => CustomerFilterSheet(
        title: 'Filter by Area',
        allLabel: 'All Areas',
        selectedLocation: _selectedAreaFilter,
        availableLocations: _availableAreas,
        onResetAll: () {
          setState(() => _selectedAreaFilter = 'All Areas');
        },
        onLocationSelected: (area) {
          setState(() => _selectedAreaFilter = area);
        },
      ),
    );
  }

  String _formatDateYmd(DateTime dt) {
    return '${dt.year}-${dt.month.toString().padLeft(2, '0')}-${dt.day.toString().padLeft(2, '0')}';
  }

  Future<void> _fetchData([DateTime? targetDate]) async {
    final dt = targetDate ?? _selectedDate;
    final dateStr = _formatDateYmd(dt);

    setState(() => _isLoading = true);

    try {
      final results = await Future.wait<dynamic>([
        _dailyRouteService.fetchDailyEntries(date: dateStr).then<DailyEntriesData?>((v) => v).catchError((e) {
          debugPrint('⚠️ [CollectionSheet] Daily entries error: $e');
          return null;
        }),
        _customerService.fetchAssignedCustomers(),
      ]);

      final data = results[0] as DailyEntriesData?;
      final customers = results[1] as List<CustomerModel>;

      // Build unified sheet entries
      final Map<String, DailyEntryItem> entriesMap = {};
      if (data != null) {
        for (final e in data.entries) {
          if (!entriesMap.containsKey(e.customerId)) {
            entriesMap[e.customerId] = e;
          }
        }
      }

      final List<_SheetEntry> unified = [];
      int seq = 1;
      final Set<String> seen = {};

      for (final c in customers) {
        seen.add(c.id);
        final outstandingDouble = double.tryParse(c.outstanding.replaceAll('₹', '').replaceAll(',', '').trim()) ?? 0.0;
        unified.add(_SheetEntry(
          sequence: seq++,
          customerId: c.id,
          customerName: c.name,
          customerCode: '',
          city: c.location,
          outstandingAmount: outstandingDouble,
          outstandingFormatted: c.outstanding,
          entry: entriesMap[c.id],
        ));
      }

      // Append ad-hoc entries not in assigned customers
      for (final e in entriesMap.values) {
        if (!seen.contains(e.customerId)) {
          unified.add(_SheetEntry(
            sequence: seq++,
            customerId: e.customerId,
            customerName: e.customer?.displayName ?? e.customer?.firmName ?? 'Customer',
            customerCode: e.customer?.customerCode ?? '',
            city: e.customer?.city ?? '',
            outstandingAmount: e.customer?.outstandingAmount ?? 0.0,
            outstandingFormatted: e.customer?.formattedOutstanding ?? '₹0',
            entry: e,
          ));
        }
      }

      if (mounted) {
        setState(() {
          _dailyData = data;
          _entries = unified;
          _selectedDate = dt;
        });
      }
    } catch (e) {
      debugPrint('⚠️ [CollectionSheet] Error: $e');
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _selectedDate,
      firstDate: DateTime(2025, 1, 1),
      lastDate: DateTime(2030, 12, 31),
    );
    if (picked != null) {
      _fetchData(picked);
    }
  }

  Future<void> _openTransferCash() async {
    final repId = _dailyData?.salesRep?.id ?? AuthService.currentLoggedInUser?.salesRepId;
    try {
      final inHand = await DashboardService().fetchInHandBalance(repId: repId);
      if (!mounted) return;
      CashHandoverSheet.show(
        context,
        inHandBalance: inHand,
        onSuccess: (updated) {
          _fetchData();
        },
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: const Color(0xFFDC2626),
          content: Text(
            e.toString().replaceFirst('ApiException: ', '').replaceFirst('Exception: ', ''),
          ),
        ),
      );
    }
  }

  void _onTapEntry(_SheetEntry sheetEntry) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) {
        final screenHeight = MediaQuery.sizeOf(ctx).height;
        return Container(
          constraints: BoxConstraints(maxHeight: screenHeight * 0.85),
          child: Material(
            color: Colors.white,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
            child: SafeArea(
              top: false,
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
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
                    Text(
                      sheetEntry.customerName,
                      style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                    ),
                    const SizedBox(height: 2),
                    Text('${sheetEntry.city} • Outstanding: ${sheetEntry.outstandingFormatted}', style: const TextStyle(fontSize: 13, color: Color(0xFF64748B))),
                    const Divider(height: 24),
                    ListTile(
                      leading: Container(
                        padding: const EdgeInsets.all(8),
                        decoration: const BoxDecoration(color: Color(0xFFDCFCE7), shape: BoxShape.circle),
                        child: const Icon(Icons.payments_rounded, color: Color(0xFF16A34A), size: 20),
                      ),
                      title: const Text('Collect Payment', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14.5)),
                      subtitle: const Text('Record Cash, UPI, or Cheque collection', style: TextStyle(fontSize: 12)),
                      trailing: const Icon(Icons.chevron_right_rounded, color: Color(0xFF94A3B8)),
                      onTap: () {
                        Navigator.pop(ctx);
                        _showCollectPaymentSheet(sheetEntry);
                      },
                    ),
                    ListTile(
                      leading: Container(
                        padding: const EdgeInsets.all(8),
                        decoration: const BoxDecoration(color: Color(0xFFFEF3C7), shape: BoxShape.circle),
                        child: const Icon(Icons.event_note_rounded, color: Color(0xFFD97706), size: 20),
                      ),
                      title: const Text('Record Follow-up / Not Paid', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14.5)),
                      subtitle: const Text('Set customer promised payment date', style: TextStyle(fontSize: 12)),
                      trailing: const Icon(Icons.chevron_right_rounded, color: Color(0xFF94A3B8)),
                      onTap: () {
                        Navigator.pop(ctx);
                        _showFollowUpSheet(sheetEntry);
                      },
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }

  void _showCollectPaymentSheet(_SheetEntry sheetEntry) {
    final rawAmt = sheetEntry.outstandingAmount;
    final cleanAmount = rawAmt > 0
        ? (rawAmt == rawAmt.truncateToDouble() ? rawAmt.toInt().toString() : rawAmt.toStringAsFixed(2))
        : '';

    final List<_PayLine> lines = [_PayLine(mode: 'Cash', amount: cleanAmount)];
    final remarksController = TextEditingController();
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

            double parseAmt(TextEditingController c) =>
                double.tryParse(c.text.replaceAll(',', '').trim()) ?? 0.0;

            final totalPaying = lines.fold<double>(0, (s, l) => s + parseAmt(l.amountCtrl));
            final chequeTotal = lines
                .where((l) => l.mode == 'Cheque')
                .fold<double>(0, (s, l) => s + parseAmt(l.amountCtrl));
            final nonChequeTotal = totalPaying - chequeTotal;
            final remainingBalance = (rawAmt - nonChequeTotal).clamp(0.0, double.infinity);
            final isPartial = nonChequeTotal > 0 && nonChequeTotal < rawAmt;
            final isFull = nonChequeTotal >= rawAmt && rawAmt > 0;
            final anyUploading = lines.any((l) => l.uploadingPhoto);

            Widget buildLineCard(int i) {
              final line = lines[i];
              return Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Text(
                          'Payment ${i + 1}',
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.bold,
                            color: Color(0xFF1E293B),
                          ),
                        ),
                        const Spacer(),
                        if (lines.length > 1)
                          IconButton(
                            icon: const Icon(Icons.delete_outline, color: Color(0xFFDC2626), size: 20),
                            padding: EdgeInsets.zero,
                            constraints: const BoxConstraints(),
                            onPressed: (isSubmitting || anyUploading)
                                ? null
                                : () => setModalState(() {
                                      lines.removeAt(i).dispose();
                                    }),
                          ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    DropdownButtonFormField<String>(
                      isExpanded: true,
                      initialValue: line.mode,
                      items: const [
                        DropdownMenuItem(value: 'Cash', child: Text('Cash')),
                        DropdownMenuItem(value: 'UPI (GPay / PhonePe)', child: Text('UPI (GPay / PhonePe)')),
                        DropdownMenuItem(value: 'Cheque', child: Text('Cheque')),
                      ],
                      onChanged: (isSubmitting || line.uploadingPhoto)
                          ? null
                          : (v) => setModalState(() {
                                line.mode = v ?? 'Cash';
                                submitError = null;
                              }),
                      decoration: InputDecoration(
                        labelText: 'Payment Mode *',
                        labelStyle: const TextStyle(fontSize: 12.5, color: Color(0xFF64748B)),
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(10),
                            borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: line.amountCtrl,
                      enabled: !isSubmitting,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                      onChanged: (_) => setModalState(() {}),
                      decoration: InputDecoration(
                        labelText: 'Amount (₹) *',
                        labelStyle: const TextStyle(fontSize: 12.5, color: Color(0xFF64748B)),
                        prefixIcon: const Icon(Icons.currency_rupee, size: 20, color: Color(0xFF1D4ED8)),
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(10),
                            borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: line.refCtrl,
                      enabled: !isSubmitting,
                      decoration: InputDecoration(
                        labelText: line.mode == 'Cheque'
                            ? 'Cheque Reference No. *'
                            : 'Reference No. (Optional)',
                        labelStyle: const TextStyle(fontSize: 12.5, color: Color(0xFF64748B)),
                        hintText: line.mode == 'Cheque'
                            ? 'Enter Cheque No. (e.g. CHQ-482910)'
                            : 'e.g. RCP-0910-01 or UTR No.',
                        hintStyle: const TextStyle(fontSize: 12.5, color: Color(0xFF94A3B8)),
                        filled: true,
                        fillColor: const Color(0xFFF8FAFC),
                        border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(10),
                            borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                      ),
                    ),
                    if (line.mode == 'Cheque') ...[
                      const SizedBox(height: 10),
                      ChequePhotoPickerSection(
                        dailyRouteService: _dailyRouteService,
                        repId: _dailyData?.salesRep?.id,
                        enabled: !isSubmitting,
                        uploadedUrl: line.chequePhotoUrl,
                        onPhotoChanged: (res) => setModalState(() {
                          line.chequePhotoUrl = res?.url;
                          line.chequePhotoFileId = res?.fileId;
                        }),
                        onUploadingChanged: (val) => setModalState(() => line.uploadingPhoto = val),
                        onErrorChanged: (err) => setModalState(() => submitError = err),
                      ),
                    ],
                  ],
                ),
              );
            }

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
                                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    sheetEntry.customerName,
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
                                Expanded(child: Text(submitError!, style: const TextStyle(fontSize: 12.5, color: Color(0xFF991B1B)))),
                              ],
                            ),
                          ),
                        ],
                        const Divider(height: 20),
                        // ── Summary Box ──────────────────────────────────────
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
                                  const SizedBox(width: 8),
                                  Text(
                                    sheetEntry.outstandingFormatted,
                                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Color(0xFF1E293B)),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  const Expanded(child: Text('Paying Now:', style: TextStyle(fontSize: 13, color: Color(0xFF64748B)))),
                                  const SizedBox(width: 8),
                                  Text(
                                    formatCurrency(totalPaying),
                                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Color(0xFF16A34A)),
                                  ),
                                ],
                              ),
                              const Divider(height: 16),
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  const Expanded(child: Text('Remaining Outstanding:', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: Color(0xFF0F172A)))),
                                  const SizedBox(width: 8),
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
                              if (chequeTotal > 0) ...[
                                const SizedBox(height: 10),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                  decoration: BoxDecoration(
                                    color: const Color(0xFFEFF6FF),
                                    borderRadius: BorderRadius.circular(8),
                                    border: Border.all(color: const Color(0xFFBFDBFE)),
                                  ),
                                  child: Row(
                                    children: [
                                      const Icon(Icons.info_outline_rounded, size: 16, color: Color(0xFF1D4ED8)),
                                      const SizedBox(width: 6),
                                      Expanded(
                                        child: Text(
                                          'Cheque of ${formatCurrency(chequeTotal)} is pending clearance — it will reduce the balance once cleared.',
                                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF1D4ED8)),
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
                        // ── Payment Lines Header ─────────────────────────────
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text(
                              'Payment Details *',
                              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B)),
                            ),
                            TextButton.icon(
                              onPressed: (isSubmitting || anyUploading)
                                  ? null
                                  : () => setModalState(() => lines.add(_PayLine(mode: 'Cash'))),
                              icon: const Icon(Icons.add, size: 16),
                              label: const Text('Add Payment'),
                              style: TextButton.styleFrom(
                                foregroundColor: const Color(0xFF1D4ED8),
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        // ── Per-line Cards ───────────────────────────────────
                        for (int i = 0; i < lines.length; i++) buildLineCard(i),
                        const SizedBox(height: 6),
                        // ── Remarks ──────────────────────────────────────────
                        const Text('Collection Remarks (Optional)', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B))),
                        const SizedBox(height: 6),
                        TextField(
                          controller: remarksController,
                          enabled: !isSubmitting,
                          decoration: InputDecoration(
                            hintText: 'e.g. Collected cash against outstanding invoice',
                            hintStyle: const TextStyle(fontSize: 12.5, color: Color(0xFF94A3B8)),
                            filled: true,
                            fillColor: const Color(0xFFF8FAFC),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          ),
                        ),
                        const SizedBox(height: 20),
                        // ── Submit Button ────────────────────────────────────
                        SizedBox(
                          width: double.infinity,
                          height: 48,
                          child: ElevatedButton(
                            style: ElevatedButton.styleFrom(
                              backgroundColor: isPartial ? const Color(0xFFD97706) : const Color(0xFF1D4ED8),
                              disabledBackgroundColor: const Color(0xFF93C5FD),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                            ),
                            onPressed: (isSubmitting || anyUploading)
                                ? null
                                : () async {
                                    double parseAmtLocal(TextEditingController c) =>
                                        double.tryParse(c.text.replaceAll(',', '').trim()) ?? 0.0;

                                    final validLines = lines
                                        .where((l) => parseAmtLocal(l.amountCtrl) > 0)
                                        .toList();

                                    if (validLines.isEmpty) {
                                      setModalState(() => submitError = 'Please enter at least one payment amount.');
                                      return;
                                    }

                                    final custId = sheetEntry.customerId;
                                    if (custId.isEmpty) {
                                      setModalState(() => submitError = 'Customer ID is missing for this entry.');
                                      return;
                                    }

                                    for (final l in validLines) {
                                      if (l.mode == 'Cheque') {
                                        if (l.refCtrl.text.trim().isEmpty) {
                                          setModalState(() => submitError = 'Please enter the cheque reference number for each cheque payment.');
                                          return;
                                        }
                                        if ((l.chequePhotoUrl ?? '').isEmpty) {
                                          setModalState(() => submitError = 'Please upload a photo for each cheque payment.');
                                          return;
                                        }
                                      }
                                    }

                                    setModalState(() {
                                      isSubmitting = true;
                                      submitError = null;
                                    });

                                    try {
                                      final dateStr = _formatDateYmd(_selectedDate);
                                      final combinedRemarks = remarksController.text.trim();

                                      final entries = <Map<String, dynamic>>[];
                                      for (final l in validLines) {
                                        final isChq = l.mode == 'Cheque';
                                        entries.add({
                                          'customerId': custId,
                                          'collectedAmount': parseAmtLocal(l.amountCtrl),
                                          'paymentMode': DailyRouteService.normalizePaymentMode(l.mode),
                                          'referenceNo': l.refCtrl.text.trim(),
                                          if (isChq && (l.chequePhotoUrl ?? '').isNotEmpty) 'chequePhotoUrl': l.chequePhotoUrl,
                                          if (isChq && (l.chequePhotoFileId ?? '').isNotEmpty) 'chequePhotoFileId': l.chequePhotoFileId,
                                          'promisedDate': null,
                                          'remarks': combinedRemarks,
                                          'status': isChq ? 'CHEQUE_PENDING' : 'COMPLETED',
                                        });
                                      }

                                      final responseData = await _dailyRouteService.saveDailyEntries(
                                        date: dateStr,
                                        entries: entries,
                                      );

                                      if (ctx.mounted) Navigator.pop(ctx);
                                      if (mounted) {
                                        final updatedEntry = responseData.entries
                                            .cast<DailyEntryItem?>()
                                            .firstWhere((e) => e?.customerId == custId, orElse: () => null);
                                        final newOutstandingFormatted = updatedEntry?.customer?.formattedOutstanding
                                            ?? formatCurrency(remainingBalance);
                                        await DailyEntrySummaryDialog.show(
                                          context,
                                          title: 'Collection Saved & Voucher Created',
                                          subtitle: '${formatCurrency(totalPaying)} received from ${sheetEntry.customerName}.\nUpdated outstanding: $newOutstandingFormatted',
                                          extraNote: null,
                                          data: responseData,
                                        );
                                        if (!mounted) return;
                                        if (widget.onBack != null) {
                                          widget.onBack!();
                                        } else {
                                          Navigator.popUntil(context, (route) => route.isFirst);
                                        }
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
                                : const Text(
                                    'Confirm & Save Collection',
                                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Colors.white),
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
    ).whenComplete(() {
      for (final l in lines) {
        l.dispose();
      }
      remarksController.dispose();
    });
  }

  void _showFollowUpSheet(_SheetEntry sheetEntry) {
    DateTime promisedDate = DateTime.now().add(const Duration(days: 3));
    String selectedReason = 'Payment Delay';
    final List<String> reasons = const [
      'Payment Delay',
      'Shop Closed',
      'Owner Not Available',
      'Cash Crunch / Insufficient Funds',
      'Disputed Invoice / Goods Issue',
      'Cheque Under Processing',
      'Other Reason',
    ];
    final remarksController = TextEditingController(text: 'Customer requested follow-up.');
    bool isSubmitting = false;
    String? submitError;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) {
        final screenHeight = MediaQuery.sizeOf(ctx).height;
        return StatefulBuilder(
          builder: (ctx, setModalState) {
            final bottomInset = MediaQuery.viewInsetsOf(ctx).bottom;
            final formattedPromised =
                '${promisedDate.year}-${promisedDate.month.toString().padLeft(2, '0')}-${promisedDate.day.toString().padLeft(2, '0')}';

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
                                    'Record Follow-up / Not Paid',
                                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(sheetEntry.customerName, style: const TextStyle(fontSize: 13, color: Color(0xFF64748B)), overflow: TextOverflow.ellipsis),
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
                                Expanded(child: Text(submitError!, style: const TextStyle(fontSize: 12.5, color: Color(0xFF991B1B)))),
                              ],
                            ),
                          ),
                        ],
                        const Divider(height: 20),
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: const Color(0xFFEFF6FF),
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: const Color(0xFFDBEAFE)),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  const Expanded(
                                    child: Text(
                                      'Outstanding Balance Reference:',
                                      style: TextStyle(fontSize: 12.5, color: Color(0xFF1E40AF)),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Flexible(
                                    child: Text(
                                      sheetEntry.outstandingFormatted,
                                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Color(0xFF1D4ED8)),
                                      textAlign: TextAlign.right,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 6),
                              const Row(
                                children: [
                                  Icon(Icons.lock_clock_rounded, size: 14, color: Color(0xFF2563EB)),
                                  SizedBox(width: 6),
                                  Expanded(
                                    child: Text(
                                      'Recording a promised payment date will not reduce the outstanding balance.',
                                      style: TextStyle(fontSize: 11.5, color: Color(0xFF1E40AF)),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 14),
                        const Text('Promised Payment Date *', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B))),
                        const SizedBox(height: 6),
                        InkWell(
                          onTap: isSubmitting
                              ? null
                              : () async {
                                  final picked = await showDatePicker(
                                    context: ctx,
                                    initialDate: promisedDate,
                                    firstDate: DateTime.now(),
                                    lastDate: DateTime.now().add(const Duration(days: 365)),
                                  );
                                  if (picked != null) {
                                    setModalState(() => promisedDate = picked);
                                  }
                                },
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF8FAFC),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: const Color(0xFFE2E8F0)),
                            ),
                            child: Row(
                              children: [
                                const Icon(Icons.calendar_today_rounded, size: 18, color: Color(0xFF1D4ED8)),
                                const SizedBox(width: 10),
                                Text(formattedPromised, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                                const Spacer(),
                                const Text('Change', style: TextStyle(fontSize: 12.5, color: Color(0xFF1D4ED8), fontWeight: FontWeight.bold)),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: 14),
                        const Text('Follow-up Reason *', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B))),
                        const SizedBox(height: 6),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12),
                          decoration: BoxDecoration(
                            color: const Color(0xFFF8FAFC),
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: const Color(0xFFE2E8F0)),
                          ),
                          child: DropdownButtonHideUnderline(
                            child: DropdownButton<String>(
                              value: selectedReason,
                              isExpanded: true,
                              icon: const Icon(Icons.keyboard_arrow_down_rounded, color: Color(0xFF64748B)),
                              items: reasons.map((r) {
                                return DropdownMenuItem<String>(
                                  value: r,
                                  child: Text(r, style: const TextStyle(fontSize: 13.5, color: Color(0xFF0F172A))),
                                );
                              }).toList(),
                              onChanged: isSubmitting ? null : (val) {
                                if (val != null) {
                                  setModalState(() => selectedReason = val);
                                }
                              },
                            ),
                          ),
                        ),
                        const SizedBox(height: 14),
                        const Text('Follow-up Notes / Commitment', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B))),
                        const SizedBox(height: 6),
                        TextField(
                          controller: remarksController,
                          enabled: !isSubmitting,
                          decoration: InputDecoration(
                            hintText: 'e.g. Shop visited. Owner committed to pay on promised date.',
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
                              backgroundColor: const Color(0xFFD97706),
                              disabledBackgroundColor: const Color(0xFFFDE68A),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                            ),
                            onPressed: isSubmitting
                                ? null
                                : () async {
                                    final custId = sheetEntry.customerId;
                                    if (custId.isEmpty) {
                                      setModalState(() => submitError = 'Customer ID is missing for this entry.');
                                      return;
                                    }

                                    setModalState(() {
                                      isSubmitting = true;
                                      submitError = null;
                                    });

                                    try {
                                      final dateStr = _formatDateYmd(_selectedDate);
                                      final combinedRemarks = remarksController.text.trim().isNotEmpty
                                          ? '[$selectedReason] ${remarksController.text.trim()}'
                                          : '[$selectedReason]';

                                      final responseData = await _dailyRouteService.saveSingleCustomerEntry(
                                        entryId: sheetEntry.entry?.id,
                                        date: dateStr,
                                        customerId: custId,
                                        collectedAmount: 0.0,
                                        paymentMode: 'FOLLOWUP_ONLY',
                                        promisedDate: formattedPromised,
                                        remarks: combinedRemarks,
                                        status: 'COMPLETED',
                                      );

                                      if (ctx.mounted) Navigator.pop(ctx);
                                      if (mounted) {
                                        await DailyEntrySummaryDialog.show(
                                          context,
                                          title: 'Follow-up Reminder Saved',
                                          subtitle: 'Promised payment date registered for ${sheetEntry.customerName} on $formattedPromised.\nOutstanding balance remains ${sheetEntry.outstandingFormatted}.',
                                          extraNote: 'Added to Reminders list for follow-up.',
                                          data: responseData,
                                        );
                                        await _fetchData(_selectedDate);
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
                                : const Text('Confirm & Save Follow-up', style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Colors.white)),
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

  Future<void> _onDeleteEntry(_SheetEntry sheetEntry) async {
    final entry = sheetEntry.entry;
    if (entry == null || entry.id.isEmpty) return;

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete Entry'),
        content: Text('Remove ${sheetEntry.customerName} from today\'s sheet?'),
        actions: [
          TextButton(
            child: const Text('Cancel'),
            onPressed: () => Navigator.pop(ctx, false),
          ),
          TextButton(
            child: const Text('Delete', style: TextStyle(color: Color(0xFFDC2626))),
            onPressed: () => Navigator.pop(ctx, true),
          ),
        ],
      ),
    );

    if (confirmed != true || !mounted) return;

    final repId = _dailyData?.salesRep?.id ??
        AuthService.currentLoggedInUser?.salesRepId ??
        await _dailyRouteService.resolveEffectiveRepId();

    try {
      await _dailyRouteService.deleteDailyEntry(repId: repId, entryId: entry.id);
      _fetchData(_selectedDate);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(e.toString()),
            backgroundColor: const Color(0xFFDC2626),
          ),
        );
      }
    }
  }

  Widget _buildHeader() {
    final topPadding = MediaQuery.paddingOf(context).top;
    final repName = _dailyData?.salesRep?.fullName ?? 'Sales Rep';
    final repCode = _dailyData?.salesRep?.repCode ?? '';
    final dateStr = '${_selectedDate.day}/${_selectedDate.month}/${_selectedDate.year}';

    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [Color(0xFF1347C9), Color(0xFF1D5BD8), Color(0xFF2563EB)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
      ),
      padding: EdgeInsets.fromLTRB(8, topPadding + 6, 8, 16),
      child: Row(
        children: [
          IconButton(
            icon: const Icon(Icons.arrow_back, color: Colors.white),
            onPressed: () {
              if (widget.onBack != null) {
                widget.onBack!();
              } else {
                Navigator.pop(context);
              }
            },
          ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Daily Collection Sheet', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Colors.white)),
                Text(
                  repCode.isNotEmpty ? '$repName ($repCode) • $dateStr' : '$repName • $dateStr',
                  style: const TextStyle(fontSize: 12.5, color: Color(0xFFE0E7FF)),
                  overflow: TextOverflow.ellipsis,
                  maxLines: 1,
                ),
              ],
            ),
          ),
          IconButton(
            icon: const Icon(Icons.calendar_month, color: Colors.white),
            onPressed: _pickDate,
          ),
          IconButton(
            icon: const Icon(Icons.currency_exchange, color: Colors.white),
            onPressed: _openTransferCash,
          ),
        ],
      ),
    );
  }

  Widget _buildSummaryPill() {
    if (_dailyData == null) return const SizedBox.shrink();
    final summary = _dailyData!.summary;
    return Container(
      margin: const EdgeInsets.fromLTRB(12, 12, 12, 0),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: const Color(0xFFEFF6FF),
        border: Border.all(color: const Color(0xFFBFDBFE)),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        children: [
          const Icon(Icons.insights_rounded, color: Color(0xFF1D4ED8), size: 18),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              '${summary.formattedTotalCollected} Collected • ${summary.totalVisits} Visits • ${summary.totalReminders} Reminders',
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1D4ED8)),
            ),
          ),
          if (_isLoading) const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)),
        ],
      ),
    );
  }

  Widget _buildFooter() {
    final totalCollected = _dailyData?.summary.formattedTotalCollected ?? '₹0';
    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(top: BorderSide(color: Color(0xFFE2E8F0))),
      ),
      padding: EdgeInsets.fromLTRB(16, 12, 16, 12 + MediaQuery.paddingOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text('Total Collected Today', style: TextStyle(fontSize: 13, color: Color(0xFF64748B))),
              Text(totalCollected, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildSearchAndFilterBar() {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
      child: Row(
        children: [
          Expanded(
            child: Container(
              height: 42,
              decoration: BoxDecoration(
                color: const Color(0xFFF1F5F9),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: const Color(0xFFE2E8F0),
                  width: 0.8,
                ),
              ),
              child: TextField(
                controller: _searchController,
                onChanged: (_) => setState(() {}),
                style: const TextStyle(fontSize: 13.5),
                decoration: InputDecoration(
                  hintText: 'Search customer...',
                  hintStyle: const TextStyle(
                    fontSize: 13,
                    color: Color(0xFF94A3B8),
                  ),
                  prefixIcon: const Icon(
                    Icons.search,
                    size: 20,
                    color: Color(0xFF64748B),
                  ),
                  suffixIcon: _searchController.text.isNotEmpty
                      ? IconButton(
                          icon: const Icon(Icons.clear, size: 16),
                          onPressed: () {
                            _searchController.clear();
                            setState(() {});
                          },
                        )
                      : null,
                  border: InputBorder.none,
                  contentPadding: const EdgeInsets.symmetric(vertical: 10),
                ),
              ),
            ),
          ),
          const SizedBox(width: 10),
          InkWell(
            onTap: _showFilterSheet,
            borderRadius: BorderRadius.circular(12),
            child: Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(
                color: _selectedAreaFilter != 'All Areas'
                    ? const Color(0xFFEFF6FF)
                    : const Color(0xFFF1F5F9),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: _selectedAreaFilter != 'All Areas'
                      ? const Color(0xFF1D4ED8)
                      : const Color(0xFFE2E8F0),
                ),
              ),
              child: Icon(
                Icons.filter_alt_outlined,
                size: 22,
                color: _selectedAreaFilter != 'All Areas'
                    ? const Color(0xFF1D4ED8)
                    : const Color(0xFF475569),
              ),
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final visibleEntries = _filteredEntries;

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      body: Column(
        children: [
          _buildHeader(),
          _buildSummaryPill(),
          _buildSearchAndFilterBar(),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => _fetchData(_selectedDate),
              child: _isLoading && _entries.isEmpty
                  ? const Center(child: CircularProgressIndicator())
                  : _entries.isEmpty
                      ? _EmptyState()
                      : visibleEntries.isEmpty
                          ? ListView(
                              physics: const AlwaysScrollableScrollPhysics(),
                              children: const [
                                SizedBox(height: 80),
                                Center(
                                  child: Column(
                                    children: [
                                      Icon(Icons.search_off_rounded, size: 42, color: Color(0xFF94A3B8)),
                                      SizedBox(height: 10),
                                      Text(
                                        'No matching customers found',
                                        style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600, color: Color(0xFF475569)),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            )
                          : ListView.builder(
                              itemCount: visibleEntries.length,
                              padding: const EdgeInsets.fromLTRB(16, 12, 16, 100),
                              itemBuilder: (ctx, idx) => _SheetEntryCard(
                                entry: visibleEntries[idx],
                                onTap: () => _onTapEntry(visibleEntries[idx]),
                                onDelete: () => _onDeleteEntry(visibleEntries[idx]),
                              ),
                            ),
            ),
          ),
          _buildFooter(),
        ],
      ),
    );
  }
}

class _SheetEntryCard extends StatelessWidget {
  final _SheetEntry entry;
  final VoidCallback onTap;
  final VoidCallback onDelete;

  const _SheetEntryCard({
    required this.entry,
    required this.onTap,
    required this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    final hasEntry = entry.entry != null;
    final collectedAmount = entry.entry?.collectedAmount ?? 0.0;
    final promisedDate = entry.entry?.promisedDate;
    final remarks = entry.entry?.remarks ?? '';

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFE2E8F0)),
        boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.04), blurRadius: 6, offset: const Offset(0, 2))],
      ),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  Container(
                    width: 30,
                    height: 30,
                    decoration: const BoxDecoration(color: Color(0xFFEFF6FF), shape: BoxShape.circle),
                    child: Center(
                      child: Text('#${entry.sequence}', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF1D4ED8))),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(entry.customerName, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)), overflow: TextOverflow.ellipsis),
                            ),
                            if (entry.customerCode.isNotEmpty) ...[
                              const SizedBox(width: 4),
                              Text('(${entry.customerCode})', style: const TextStyle(fontSize: 11.5, color: Color(0xFF64748B))),
                            ],
                          ],
                        ),
                        const SizedBox(height: 2),
                        Row(
                          children: [
                            const Icon(Icons.location_on_outlined, size: 13, color: Color(0xFF64748B)),
                            const SizedBox(width: 3),
                            Text(entry.city, style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))),
                          ],
                        ),
                      ],
                    ),
                  ),
                  if (hasEntry && entry.entry!.id.isNotEmpty)
                    IconButton(
                      icon: const Icon(Icons.delete_outline_rounded, size: 18, color: Color(0xFFDC2626)),
                      onPressed: onDelete,
                      splashRadius: 20,
                    ),
                ],
              ),
              const SizedBox(height: 10),
              const Divider(height: 1, color: Color(0xFFE2E8F0)),
              const SizedBox(height: 10),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Outstanding', style: TextStyle(fontSize: 11, color: Color(0xFF64748B))),
                      Text(entry.outstandingFormatted, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF1E293B))),
                    ],
                  ),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      const Text('Collected', style: TextStyle(fontSize: 11, color: Color(0xFF64748B))),
                      Text(
                        collectedAmount > 0 ? _formatCurrency(collectedAmount) : '—',
                        style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: collectedAmount > 0 ? const Color(0xFF16A34A) : const Color(0xFF94A3B8)),
                      ),
                    ],
                  ),
                ],
              ),
              const SizedBox(height: 8),
              if (hasEntry) ...[
                Row(
                  children: [
                    if (entry.entry!.paymentMode.isNotEmpty) ...[
                      _ModeChip(entry.entry!.paymentMode),
                      const SizedBox(width: 8),
                    ],
                    if (entry.entry!.referenceNo.isNotEmpty)
                      Text('Ref: ${entry.entry!.referenceNo}', style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))),
                  ],
                ),
              ],
              if (promisedDate != null && promisedDate.isNotEmpty) ...[
                const SizedBox(height: 6),
                Row(
                  children: [
                    const Icon(Icons.calendar_today_rounded, size: 14, color: Color(0xFFD97706)),
                    const SizedBox(width: 4),
                    Text('Promised: ${_formatPromisedDate(promisedDate)}', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Color(0xFFD97706))),
                  ],
                ),
              ],
              if (remarks.isNotEmpty) ...[
                const SizedBox(height: 6),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFF7ED),
                    border: Border.all(color: const Color(0xFFE97706), width: 0.5),
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Text(remarks, style: const TextStyle(fontSize: 11.5, color: Color(0xFF92400E)), maxLines: 2, overflow: TextOverflow.ellipsis),
                ),
              ],
              const SizedBox(height: 8),
              Align(
                alignment: Alignment.centerRight,
                child: _statusChip(hasEntry, collectedAmount, promisedDate),
              ),
            ],
          ),
        ),
      ),
    );
  }

  String _formatCurrency(double val) {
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

  String _formatPromisedDate(String dateStr) {
    try {
      final dt = DateTime.parse(dateStr);
      return '${_monthName(dt.month)} ${dt.day}, ${dt.year}';
    } catch (_) {
      return dateStr;
    }
  }

  String _monthName(int m) => const ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1];

  Widget _statusChip(bool hasEntry, double collectedAmount, String? promisedDate) {
    if (!hasEntry || collectedAmount == 0) {
      if (promisedDate != null && promisedDate.isNotEmpty) {
        return Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
          decoration: BoxDecoration(color: const Color(0xFFFEF3C7), borderRadius: BorderRadius.circular(6)),
          child: const Text('Follow-up', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Color(0xFFD97706))),
        );
      }
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(color: const Color(0xFFF1F5F9), borderRadius: BorderRadius.circular(6)),
        child: const Text('Pending Visit', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Color(0xFF64748B))),
      );
    }
    if (promisedDate != null && promisedDate.isNotEmpty) {
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(color: const Color(0xFFFEF3C7), borderRadius: BorderRadius.circular(6)),
        child: const Text('Partial', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Color(0xFFD97706))),
      );
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(color: const Color(0xFFDCFCE7), borderRadius: BorderRadius.circular(6)),
      child: const Text('Collected', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Color(0xFF16A34A))),
    );
  }
}

class _ModeChip extends StatelessWidget {
  final String mode;

  const _ModeChip(this.mode);

  @override
  Widget build(BuildContext context) {
    final (bgColor, textColor, label) = _getModeStyle(mode);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(color: bgColor, borderRadius: BorderRadius.circular(6)),
      child: Text(label, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: textColor)),
    );
  }

  (Color, Color, String) _getModeStyle(String m) => switch (m.toUpperCase()) {
        'CASH' => (const Color(0xFFDCFCE7), const Color(0xFF166534), 'Cash'),
        'UPI' || 'UPI (GPAY / PHONEPE)' => (const Color(0xFFEDE9FE), const Color(0xFF5B21B6), 'UPI'),
        'CHEQUE' => (const Color(0xFFDBEAFE), const Color(0xFF1E40AF), 'Cheque'),
        'BANK_TRANSFER' || 'BANK TRANSFER (NEFT/RTGS)' => (const Color(0xFFCCFBF1), const Color(0xFF0F766E), 'Bank'),
        'FOLLOWUP_ONLY' => (const Color(0xFFFEF3C7), const Color(0xFF92400E), 'Follow-up'),
        _ => (const Color(0xFFF1F5F9), const Color(0xFF475569), m),
      };
}

class _EmptyState extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Container(
            width: 72,
            height: 72,
            decoration: const BoxDecoration(color: Color(0xFFF1F5F9), shape: BoxShape.circle),
            child: const Icon(Icons.map_outlined, size: 36, color: Color(0xFF94A3B8)),
          ),
          const SizedBox(height: 16),
          const Text('No route entries', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
          const SizedBox(height: 4),
          const Text('Assigned customers and today\'s collections will appear here.', style: TextStyle(fontSize: 13, color: Color(0xFF64748B))),
        ],
      ),
    );
  }
}

/// Represents a single payment line in the split-payment collect sheet.
class _PayLine {
  String mode; // 'Cash' | 'UPI (GPay / PhonePe)' | 'Cheque'
  final TextEditingController amountCtrl;
  final TextEditingController refCtrl;
  String? chequePhotoUrl;
  String? chequePhotoFileId;
  bool uploadingPhoto;

  _PayLine({this.mode = 'Cash', String amount = ''})
      : amountCtrl = TextEditingController(text: amount),
        refCtrl = TextEditingController(),
        uploadingPhoto = false;

  void dispose() {
    amountCtrl.dispose();
    refCtrl.dispose();
  }
}
